import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { curveTasks, measure } from '../curves.mjs';
import { assessIntent, classify } from '../curve-contracts.mjs';

const bridge=curveTasks()[0];
function frames(profile, cold=false) {
	return bridge.times.map(t=>{
		const frame=new Uint8Array(12288);
		for (let x=0;x<64;x++) for (let y=0;y<48;y++) {
			const d=y-23.5-profile((x-31.5)/31.5)-5*Math.sin((t%1000)*Math.PI/500);
			const v=Math.round(255*Math.max(0,1-Math.abs(d)/3));
			frame.set(cold?[0,0,v,255]:[v,0,0,255],4*(64*y+x));
		}
		return frame;
	});
}

test('only demand a smooth apex when requested, not one particular equation',()=>{
	const task={...bridge,profile:'smooth',tint:1};
	for (const height of [9,18]) {
		const fold=frames(u=>height*Math.abs(u));
		assert.ok(measure(bridge,fold).pass);
		assert.equal(assessIntent(task,fold).pass,false);
		assert.ok(assessIntent({...task,profile:'fold'},fold).pass);
		assert.ok(assessIntent({...task,profile:undefined},fold).pass);
	}
	for (const f of [u=>9*u*u,u=>5*(1-Math.cos(Math.PI*u)),u=>9*u**4,
		u=>12*(Math.hypot(u,.25)-.25)]) {
		const result=assessIntent(task,frames(f));
		assert.ok(result.pass,JSON.stringify(result));
		assert.equal(assessIntent({...task,profile:'fold'},frames(f)).pass,false);
	}
	assert.equal(assessIntent(task,[]).pass,false);
});

test('independent requests for tint and bend',()=>{
	for (const sign of [-1,1]) for (const tint of [-1,1]) {
		const px=frames(u=>sign*9*u*u,tint===-1);
		assert.ok(assessIntent({...bridge,sign,tint},px).pass);
		assert.ok(!assessIntent({...bridge,sign,tint:-tint},px).pass);
		assert.ok(!assessIntent({...bridge,sign:-sign,tint},px).pass);
	}
});

test('historical answers distinguish syntax, fields and legal values',()=>{
	const {models}=JSON.parse(readFileSync(new URL('../results/curves.json',import.meta.url),'utf8'));
	const plans=models.flatMap(m=>m.rows.filter(r=>r.plan).map(r=>classify(r.plan)));
	assert.deepEqual(['json','slots','bounded'].map(k=>plans.filter(r=>r[k]).length),[8,5,0]);
	assert.equal(classify('bad').json,false);
	assert.equal(classify('[0,0,0,0,1,0,0,255]').bounded,true);
});


test('an ignored literal blocks generation and no answer is clamped',async()=>{
	const {runGrammar}=await import('../curve-grammar.mjs');
	const never=()=>assert.fail('unexpected compiler call');
	let n=0;
	await assert.rejects(runGrammar({createCompletion:async()=>{n++;return {choices:[{text:'ignored'}]};}},never),/literal/);
	assert.equal(n,1);
	const requests=[];
	const engine={createCompletion:async options=>{
		requests.push(options);
		const text=['X9','Y3'][requests.length-1]??'19,0,0,5,3,255,170,40]';
		return {choices:[{text}]};
	}};
	await assert.rejects(runGrammar(engine,never),/bounds/);
	assert.equal(requests.length,3);
});

test('same constraints for every prompt, using paired effective seeds and a separate format example',async()=>{
	const {runGrammar}=await import('../curve-grammar.mjs');
	const requests=[];
	const engine={createCompletion:async opt=>{
		requests.push(opt);
		return {choices:[{text:['X9','Y3'][requests.length-1]??'0,0,0,0,1,0,0,0]'}]};
	}};
	const {tasks}=await runGrammar(engine,async t=>{
		assert.equal(t.intent,true);
		return {stage:'wrong',visual:{pass:false}};
	});
	assert.equal(tasks.length,8);
	assert.equal(new Set(requests.slice(2).map(r=>r.grammar)).size,1);
	assert.deepEqual(requests.slice(2).map(r=>r.seed),[6002,6002,6003,6003,6004,6004,6005,6005]);
	for (let i=0;i<8;i+=2) {
		const pair=requests.slice(i+2,i+4);
		assert.equal(pair.filter(r=>r.prompt.includes('Example')).length,1);
		assert.ok(pair.every(r=>r.prompt.includes(curveTasks()[i/2].ask)));
	}
});
