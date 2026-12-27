import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { plan } from './transfer.mjs';
import { chatml,TILE_NOTE } from './prompt.mjs';
import { TILE_HEAD } from './tasks.mjs';

const hash = input => createHash('sha256').update(input).digest('hex');
const digest = /^[a-f0-9]{64}$/;

export function auditTasks(tasks,seed,expected=plan()) {
	assert.equal(tasks.length,expected.length);
	return expected.map((t,i) => {
		const row = tasks[i], s = row.steps[0];
		const prompt = chatml(t.ask+(t.kind==='tile'?TILE_NOTE:''),t.kind==='tile'?TILE_HEAD:'');
		assert.deepEqual([row.id,row.kind,row.modelCalls,s.what,s.temperature,s.effectiveSeed,s.promptSha256],
			[t.id,t.kind,1,t.broken?'repair':'write',0.3,seed*1000+i+2,hash(prompt)]);
		assert.equal(row.pass,row.last==='pass');
		assert.equal(row.autofixes,row.steps.length-1);
		assert.ok(row.steps.slice(1).every(r=>r.what==='autofix'));
		assert.equal(row.direct,row.autofixes?'compile':row.last);
		assert.ok(['pass','compile',...(t.kind==='tile'?['run','wrong']:['test'])].includes(row.last));
		if (t.rgba && ['pass','wrong'].includes(row.last)) {
			assert.equal(row.frameErrors.length,t.times.length);
			assert.ok(row.frameErrors.every(n=>Number.isInteger(n) && n>=0 && n<=3072));
			assert.equal(row.pass,row.frameErrors.every(n=>!n));
		}
		for (const n of [s.genMs,s.tokens,s.promptTokens]) assert.ok(Number.isSafeInteger(n) && n>0);
		assert.ok(s.tokens<=600 && s.promptTokens+600<=4096);
		const base = [t.id,s.effectiveSeed,row.direct,row.last,row.autofixes,s.promptTokens,s.tokens,s.genMs];
		if (!t.field) return [...base,row.frameErrors?.join('/')??''];
		const {shape,motion,contrast,loop} = row.visual??{};
		if (['wrong','pass'].includes(row.last)) {
			assert.equal(row.visual.pass,row.pass);
			assert.equal(row.pass,shape>=0.85 && motion>=0.75 && contrast>=0.5 && loop<=0.03);
		}
		return [...base,shape,motion,contrast,loop];
	});
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
	const dir = process.argv[2], files = JSON.parse(readFileSync(join(dir,'models.json'),'utf8'));
	const review = process.argv.includes('--review'), visual = process.argv.includes('--visual');
	assert.ok(!(review && visual));
	const expected = visual ? (await import('./visual.mjs')).compositions()
		: review ? (await import('./review.mjs')).review() : plan();
	const models = visual ? ['2-tuned','2-art','3-tuned','3-art']
		: review ? ['2-tuned','3-tuned','2-plus','3-plus','2-standard','3-standard','2-low','3-low']
		: ['2-raw','3-raw','2-tuned','3-tuned'];
	if (!visual && !review && !process.argv.includes('--baseline')) models.push('2-plus','3-plus');
	const seeds = visual?[5]:review?[3,4]:[1,2];
	const transfer = visual?'visual':review?'review':1;
	const metrics = visual?['shape','motion','contrast','loop']:['wrongPixels'];
	assert.equal(new Set(models.map(k=>files[k])).size,models.length);
	const rows = [['model','id','seed','direct','final','fixes','input','output','genMs',...metrics]];
	let reference;
	for (const key of models) for (const seed of seeds) {
		const {tasks,summary:s,provenance:p} = JSON.parse(readFileSync(join(dir,key+seed+'.json'),'utf8'));
		for (const [k,v] of Object.entries({seed,transfer,cpu:true,temp:0.3,calls:1,recipes:0,few:false,retry:0,
			tasks:expected.length,pass:tasks.filter(t=>t.pass).length,model:'q'+key+'-q5.gguf'})) assert.equal(s[k],v,k);
		assert.match(p.modelSha256,digest);
		assert.equal(p.modelSha256,files[key]);
		assert.equal(p.seedPolicy,'legacy-global-counter-v1');
		assert.equal(p.runtime.packageVersion,'4.1.0');
		assert.equal(p.runtime.threads,4);
		for (const id of [p.runtime.wasmSha256,p.runtime.indexSha256,p.compiler.workerSha256,p.compiler.manifestSha256]) assert.match(id,digest);
		assert.equal(p.promptsSha256,hash(JSON.stringify(tasks.map(t=>[t.id,t.steps[0].promptSha256]))));
		const common = [p.host,p.runtime,p.compiler,p.promptsSha256,tasks.map(t=>t.steps[0].promptTokens)];
		reference ??= common;
		assert.deepEqual(common,reference);
		for (const row of auditTasks(tasks,seed,expected)) rows.push([key,...row]);
	}
	console.log(rows.map(r=>r.join(',')).join('\n'));
}
