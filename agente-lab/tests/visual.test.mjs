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
