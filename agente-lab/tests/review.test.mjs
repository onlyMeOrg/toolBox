import test from 'node:test';
import assert from 'node:assert/strict';
import { review, lateTimes, lateControl, assertSeparate } from '../review.mjs';
import { score } from '../transfer.mjs';

test('holdout, retention, and late boundary control are distinct', () => {
	const tasks = review();
	assert.equal(tasks.length,12);
	assert.equal(new Set(tasks.map(t=>t.id)).size,12);
	assert.equal(tasks.filter(t=>t.retention).length,4);
	assert.ok(lateTimes.includes(201) && lateTimes.includes(300) && lateTimes.includes(1000));
	const task = lateControl();
	const frames = lateTimes.map(t=>new Uint8Array(Array.from({length:3072},()=>task.rgba(0,0,t)).flat()));
	const data = {frames,lastFrameGrowth:65536,viewBytes:131072,memoryBytes:131072};
	assert.ok(score(task,data).pass);
	frames[lateTimes.indexOf(201)] = frames[0];
	assert.ok(!score(task,data).pass);
	assert.throws(()=>assertSeparate([{solution:'fn a() { 3 }'}],[{solution:'fn a(){//variant\n 3}'}]));
	assert.throws(()=>assertSeparate([{solution:'fn a(){}',ask:'Hi!'}],[{solution:'fn b(){}',ask:' Hi! '}]));
});

test('review uses separate seeds and refuses extra treatments', async () => {
	const {checkConfig} = await import('../transfer.mjs');
	const q = new URLSearchParams('transfer=review&seed=3&calls=1&cpu=1&temp=0.3');
	checkConfig(q);
	q.set('seed','4'); checkConfig(q);
	q.set('seed','1'); assert.throws(()=>checkConfig(q));
	q.set('seed','3'); q.set('recipes','1'); assert.throws(()=>checkConfig(q));
});

test('review curriculum separates holdout and dev from eight verified solutions', async () => {
	const { examples, dev } = await import('../data/review-curriculum.mjs');
	const { curriculum } = await import('../data/transfer-curriculum.mjs');
	assertSeparate(review(),examples);
	assertSeparate(review(),dev);
	assertSeparate(dev,examples);
	assert.equal(examples.filter(t=>t.replay).length,2);
	const rows = await curriculum(async(t,s)=>({stage:s===t.solution?'pass':t.stage,
		diags:[{level:'error',code:'E0308',message:'types'}]}),examples);
	assert.equal(rows.length,16);
	assert.equal(rows.filter(r=>r.stage==='compile').length,4);
	assert.equal(rows.filter(r=>r.stage==='wrong').length,3);
});

test('audit reconstructs all review prompts at the fixed seed', async () => {
	const {auditTasks} = await import('../transfer-report.mjs');
	const {chatml,TILE_NOTE}=await import('../prompt.mjs');
	const {TILE_HEAD}=await import('../tasks.mjs');
	const {createHash}=await import('node:crypto');
	const rows=review().map((t,i)=>({
		id:t.id,kind:t.kind,pass:true,modelCalls:1,autofixes:0,direct:'pass',last:'pass',
		frameErrors:t.times?.map(()=>0),steps:[{what:'write',temperature:0.3,effectiveSeed:3002+i,genMs:10,
			tokens:12,promptTokens:100,promptSha256:createHash('sha256').update(chatml(t.ask+(t.rgba?TILE_NOTE:''),t.rgba?TILE_HEAD:'')).digest('hex')}]
	}));
	assert.equal(auditTasks(rows,3,review()).length,12);
	assert.throws(()=>auditTasks(rows,4,review()));
});
