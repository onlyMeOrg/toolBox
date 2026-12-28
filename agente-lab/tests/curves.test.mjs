import test from 'node:test';
import assert from 'node:assert/strict';
import { curveTasks, emit, measure, runPairs } from '../curves.mjs';

test('only bounded numeric plans can reach the emitter',()=>{
	const input=[8,0,0,5,2,255,160,40];
	assert.match(emit(JSON.stringify(input)),/forbid\(unsafe_code\)/);
	for (const bad of ['null','{}','[NaN]','["panic!()"]',JSON.stringify(input)+' extra',
		JSON.stringify(input.slice(1)),JSON.stringify([19,...input.slice(1)]),
		JSON.stringify([8,0,0,5,0,255,0,0]),JSON.stringify([8,0,0,5,2,256,0,0]),
		JSON.stringify([8,0,0,5,2,'4',0,0])]) assert.throws(()=>emit(bad));
});

test('free colour within a family, coherent motion, distinct silhouette and opaque frames',()=>{
	const [arch,valley]=curveTasks();
	const render=t=>{
		const px=new Uint8Array(12288);
		for(let x=0;x<64;x++) for(let y=0;y<48;y++){
			const mid=20+Math.abs(x-32)/3+4*Math.sin(t*Math.PI/500);
			px.set(Math.abs(y-mid)<2?[246,170,33,255]:[6,5,10,255],4*(y*64+x));
		}
		return px;
	};
	const frames=arch.times.map(render);
	assert.ok(!measure(arch,arch.times.map(t=>render(t*5%1000))).pass);
	assert.ok(measure(arch,frames).pass);
	assert.ok(!measure(valley,frames).pass);
	assert.ok(!measure(arch,frames.slice(1)).pass);
	assert.ok(!measure(arch,frames.map(()=>frames[0])).pass);
	frames.at(-1)[0]=200;
	assert.ok(!measure(arch,frames).pass);
	frames.at(-1)[0]=6;
	frames[2][3]=0;
	assert.ok(!measure(arch,frames).pass);
});

test('paired seeds and order, no compilation fallback for invalid plans',async()=>{
	const calls=[];
	const engine={createCompletion:async options=>{
		calls.push(options);
		return {choices:[{text:'invalid'}],usage:{completion_tokens:1,prompt_tokens:42}};
	}};
	const tasks=await runPairs(engine,async()=>({stage:'compile',diags:[]}));
	assert.deepEqual(calls.map(c=>c.seed),[6002,6002,6003,6003,6004,6004,6005,6005]);
	assert.deepEqual(tasks.map(t=>t.last),['compile','invalid','invalid','compile','invalid','compile','compile','invalid']);
	assert.ok(calls.every(c=>c.temperature===.3 && c.max_tokens===600));
	for (let i=0;i<8;i+=2) {
		assert.ok(calls.slice(i,i+2).every(c=>c.prompt.includes(curveTasks()[i/2].ask)));
		assert.equal(tasks[i].steps[0].promptSha256.length,64);
	}
});

test('the archived measurement retains paired seeds and prompts and never repairs invalid outputs',async()=>{
	const {readFileSync}=await import('node:fs');
	const {createHash}=await import('node:crypto');
	const report=JSON.parse(readFileSync(new URL('../results/curves.json',import.meta.url),'utf8'));
	const engine={createCompletion:async()=>({choices:[{text:'invalid'}]})};
	const expected=await runPairs(engine,async()=>({stage:'compile'}));
	assert.equal(report.models.length,2);
	assert.equal(report.provenance.runtime.threads,2);
	for (const model of report.models) {
		assert.equal(model.rows.length,8);
		for (const [i,row] of model.rows.entries()) {
			assert.equal(row.id,expected[i].id);
			assert.equal(row.effectiveSeed,expected[i].steps[0].effectiveSeed);
			assert.equal(row.promptSha256,expected[i].steps[0].promptSha256);
			assert.ok(row.promptTokens+row.tokens<=4096 && row.tokens<=600 && row.genMs>0);
			if (row.id.endsWith('plan')) {
				assert.equal(createHash('sha256').update(row.plan).digest('hex'),row.outputSha256);
				assert.throws(()=>emit(row.plan));
				assert.equal(row.stage,'invalid');
			}
		}
	}
});
