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
