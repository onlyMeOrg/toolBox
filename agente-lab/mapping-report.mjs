// Compacta duas rodadas locais, preservando as respostas por chamada na ordem do plano.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plan, probes, score } from './data/mapping.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const read=file=>JSON.parse(readFileSync(file,'utf8'));

export function compact(reports,schedule) {
	assert.equal(reports.length,2);
	const promptsSha256=hash(JSON.stringify(schedule.map(r=>[r.id,hash(r.prompt)])));
	const {modelSha256:_,...common}=reports[0].provenance;
	const probe=schedule[0].id==='copy-A';
	assert.equal(common.promptsSha256,promptsSha256);
	assert.equal(common.seedPolicy,'mapping-paired-v1');
	for (const h of [common.runtime.wasmSha256,common.runtime.indexSha256,common.compiler.manifestSha256,
		common.compiler.workerSha256]) assert.match(h,/^[a-f0-9]{64}$/);
	assert.equal(common.runtime.threads,2);
	const runs=reports.map(({summary,tasks,provenance})=>{
		const {modelSha256,...rest}=provenance;
		assert.match(modelSha256,/^[a-f0-9]{64}$/);
		assert.deepEqual(rest,common);
		assert.equal(summary.transfer,probe?'mapping-probe':'mapping');
		assert.ok(summary.cpu && summary.calls===1 && summary.temp===.3 && summary.seed===7 &&
			summary.recipes===0 && summary.retry===0 && !summary.few && summary.shard==='0/1');
		assert.equal(tasks.length,schedule.length);
		for (const [i,t] of tasks.entries()) {
			const [s]=t.steps,r=schedule[i];
			assert.ok(t.steps.length===1 && t.modelCalls===1 && t.id===r.id && s.effectiveSeed===r.seed && s.temperature===.3);
			assert.equal(s.promptSha256,hash(r.prompt));
			assert.equal(s.outputSha256,hash(t.output));
			assert.ok(s.promptTokens>0 && s.promptTokens+2<=4096 && s.tokens>0 && s.tokens<=2);
		}
		const metrics=probe?{copied:tasks.filter((t,i)=>t.output===schedule[i].key).length,total:tasks.length}:score(tasks);
		assert.deepEqual(metrics,summary.mapping);
		const values=key=>tasks.map(t=>t.steps[0][key]);
		return {model:summary.model,modelSha256,metrics,answers:tasks.map(t=>t.output),loadMs:summary.loadMs,
			input:values('promptTokens'),generated:values('tokens'),genMs:values('genMs')};
	});
	assert.notEqual(runs[0].modelSha256,runs[1].modelSha256);
	return {...common,seeds:schedule.map(r=>r.seed),runs};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
	const [frames,...files]=process.argv.slice(2);
	assert.equal(files.length,4);
	const pilot=compact(files.slice(0,2).map(read),plan());
	const probe=compact(files.slice(2).map(read),probes());
	assert.deepEqual(pilot.runtime,probe.runtime);
	assert.deepEqual(pilot.compiler,probe.compiler);
	assert.deepEqual(pilot.runs.map(r=>r.modelSha256),probe.runs.map(r=>r.modelSha256));
	console.log(JSON.stringify({frames:read(frames),pilot,probe},null,2).replace(/\[\s*(?:\d+|"[ABC]")(?:,\s*(?:\d+|"[ABC]"))+\s*\]/g,s=>JSON.stringify(JSON.parse(s))));
}
