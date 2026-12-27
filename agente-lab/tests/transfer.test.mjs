import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, score, checkConfig } from '../transfer.mjs';

test('paired languages share checks, fixed repairs and two distinct seeds', () => {
	const rows = plan();
	assert.equal(rows.length, 16);
	assert.equal(new Set(rows.map(r => r.id)).size, 16);
	for (let i = 0; i < 16; i += 2) {
		assert.equal(rows[i].solution, rows[i+1].solution);
		assert.notEqual(rows[i].ask, rows[i+1].ask);
	}
	assert.equal(rows.filter(r => r.broken).length, 4);
	const p = new URLSearchParams('transfer=1&calls=1&cpu=1&seed=1&temp=0.3');
	checkConfig(p);
	p.set('seed', '2'); checkConfig(p);
	for (const k of ['recipes','parity','only','retry','few','shard','seed','calls']) {
		const bad = new URLSearchParams(p); bad.set(k, '3');
		assert.throws(() => checkConfig(bad));
	}
});

test('temporal oracle rejects a freeze, a correct last frame alone, alpha drift and stale views', () => {
	const task = plan().find(t => t.id === 'signal-en');
	const fill = rgb => new Uint8Array(Array.from({length:3072}, () => [...rgb,255]).flat());
	const r = fill([255,0,0]), g = fill([0,255,0]), b = fill([0,0,255]);
	const result = { frames:[r,r,g,g,b], lastFrameGrowth:65536, viewBytes:131072, memoryBytes:131072 };
	assert.ok(score(task,result).pass);
	for (const frames of [[b,b,b,b,b],[g,r,g,g,b],[b],[]]) assert.ok(!score(task,{...result,frames}).pass);
	assert.ok(!score(task,{...result,viewBytes:65536}).pass);
	assert.ok(!score(task,{...result,lastFrameGrowth:0}).pass);
	r[3] = 0;
	assert.deepEqual(score(task,result).errors,[1,1,0,0,0]);
});

test('curriculum requires a working reference and the intended failure before emitting pairs', async () => {
	const { curriculum } = await import('../data/transfer-curriculum.mjs');
	const rows = await curriculum(async (task,code) => ({
		stage:code===task.solution?'pass':task.stage, diags:[{level:'error', code:'E0308', message:'mismatch'}]
	}));
	assert.equal(new Set(rows.map(r=>r.prompt)).size,16);
	assert.equal(rows.filter(r=>r.kind==='write').length,8);
	assert.equal(rows.filter(r=>r.stage==='compile').length,4);
	assert.equal(rows.filter(r=>['test','wrong'].includes(r.stage)).length,4);
	assert.ok(rows.every(r=>r.answer.endsWith('\n```<|im_end|>')));
	for (const r of rows) for (const t of plan()) assert.ok(!r.prompt.includes(t.ask));
	await assert.rejects(curriculum(async()=>({stage:'pass'})));
	await assert.rejects(curriculum(async()=>({stage:'compile'})));
});

test('paired report rejects a missing row, a changed seed and a contradictory frame', async () => {
	const { auditTasks } = await import('../transfer-report.mjs');
	const { chatml,TILE_NOTE } = await import('../prompt.mjs');
	const { TILE_HEAD } = await import('../tasks.mjs');
	const { createHash } = await import('node:crypto');
	const rows = plan().map((t,i) => {
		const prompt = chatml(t.ask+(t.rgba?TILE_NOTE:''), t.rgba?TILE_HEAD:'');
		return { id:t.id, kind:t.kind, pass:true, direct:'pass', last:'pass', autofixes:0, modelCalls:1,
			frameErrors:t.rgba && [0,0,0,0,0], steps:[{ what:t.broken?'repair':'write', promptTokens:100,
				tokens:12, genMs:500, temperature:0.3, effectiveSeed:1002+i,
				promptSha256:createHash('sha256').update(prompt).digest('hex') }] };
	});
	assert.equal(auditTasks(rows,1).length,16);
	assert.throws(()=>auditTasks(rows.slice(1),1));
	assert.throws(()=>auditTasks(rows,2));
	rows.at(-1).frameErrors[1]=1;
	assert.throws(()=>auditTasks(rows,1));
});
