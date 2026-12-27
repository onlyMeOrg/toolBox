import test from 'node:test';
import assert from 'node:assert/strict';
import { compositions, assess, framesAt } from '../visual.mjs';

test('art direction tolerates palette changes but requires shape, motion, alpha and complete frames',()=>{
	for (const task of compositions()) {
		const frames = framesAt(task.field);
		assert.ok(assess(task,frames).pass);
		for (const px of frames) for (let i=0;i<px.length;i+=4) {
			px[i+2]=px[i]; px[i]=0;
		}
		assert.ok(assess(task,frames).pass);
		assert.ok(!assess(task,frames.slice(1)).pass);
		assert.ok(!assess(task,frames.map(()=>frames[0])).pass);
		assert.ok(!assess(task,framesAt(()=>0.4)).pass);
		assert.ok(!assess(task,framesAt((x,y,t)=>task.field(y,x,t))).pass);
		frames[0][3]=100;
		assert.ok(!assess(task,frames).pass);
	}
});

test('visual pairs vary a parameter, reject their opposite and keep held compositions separate',async()=>{
	const {studies,checkStudy}=await import('../data/equations.mjs');
	const {assertSeparate}=await import('../review.mjs');
	assertSeparate(studies,compositions());
	assert.equal(studies.length,8);
	for (const [i,s] of studies.entries()) {
		const other=studies[i^1];
		assert.ok(checkStudy(s,framesAt(s.field),false));
		assert.ok(!checkStudy(s,framesAt(other.field),false));
		assert.notEqual(s.en,s.pt);
		assert.equal(s.family,other.family);
	}
});

test('composition runs reject mixing training conditions', async()=>{
	const {checkConfig}=await import('../transfer.mjs');
	const q=new URLSearchParams('transfer=visual&seed=5&cpu=1&calls=1&temp=0.3');
	checkConfig(q);
	q.set('retry','1');
	assert.throws(()=>checkConfig(q));
});

test('visual audit rejects a pass without measurements and a frozen sequence',async()=>{
	const {auditTasks}=await import('../transfer-report.mjs');
	const {chatml,TILE_NOTE}=await import('../prompt.mjs');
	const {TILE_HEAD}=await import('../tasks.mjs');
	const {createHash}=await import('node:crypto');
	const rows=compositions().map((t,i)=>({
		id:t.id,kind:t.kind,pass:true,modelCalls:1,autofixes:0,direct:'pass',last:'pass',
		visual:assess(t,framesAt(t.field)),steps:[{what:'write',temperature:0.3,effectiveSeed:5002+i,genMs:10,
			tokens:12,promptTokens:100,promptSha256:createHash('sha256').update(chatml(t.ask+TILE_NOTE,TILE_HEAD)).digest('hex')}]
	}));
	assert.equal(auditTasks(rows,5,compositions())[0].length,12);
	rows[0].visual.motion=0;
	assert.throws(()=>auditTasks(rows,5,compositions()));
	delete rows[0].visual;
	assert.throws(()=>auditTasks(rows,5,compositions()));
});
