import test from 'node:test';
import assert from 'node:assert/strict';
import { probes } from '../data/mapping.mjs';
import { runLetters, classify, positions, suffix } from '../letter-format.mjs';

function fake(answer) {
	const calls=[],encoded=[];
	return {
		calls,encoded,
		async tokenize(text,opts) {
			assert.deepEqual(opts,{parseSpecial:true,withPieces:true});
			encoded.push(text);
			return [{id:1,piece:text}];
		},
		async createCompletion(opts) {
			assert.ok(encoded.includes(opts.prompt));
			calls.push(opts);
			return {choices:[{text:answer(opts),finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:2,total_tokens:3}};
		},
	};
}

test('preserve #45 and vary only the 19 bytes after the assistant header',async()=>{
	const engine=fake(()=> 'A');
	const result=await runLetters(engine);
	assert.equal(engine.calls.length,15);
	assert.equal(suffix,'<think>\n\n</think>\n\n');
	assert.equal(Buffer.byteLength(suffix),19);
	for (const r of probes()) {
		for (const end of ['',suffix]) {
			assert.deepEqual(engine.calls.slice(0,6).find(c=>c.prompt===r.prompt+end),
				{prompt:r.prompt+end,seed:7002,temperature:.3,grammar:'root ::= [ABC]\n',max_tokens:2});
		}
		for (const sep of ['',' ','\n']) assert.ok(engine.encoded.includes(sep+r.key));
	}
	assert.equal(result.next,'whitespace');
	const extra=engine.calls.slice(6);
	assert.ok(extra.every(c=>c.max_tokens===3 && c.prompt.endsWith(suffix)));
	for (const grammar of ['root ::= [ABC]\n','root ::= [ \\t\\r\\n]? [ABC]\n',undefined])
		assert.equal(extra.filter(c=>c.grammar===grammar).length,3);
});

test('one optional leading whitespace, no trimming of malformed or missing output',()=>{
	for (const text of [' A','\nA','\rA','\tA']) {
		assert.deepEqual(classify(text,'A'),{exact:false,optional:true});
	}
	for (const text of ['A\n','A ','  A','AB','X','B',undefined,null]) {
		assert.deepEqual(classify(text,'A'),{exact:false,optional:false});
	}
});

test('only successful native copying unlocks matched PT/EN positions',async()=>{
	const engine=fake(({prompt})=>prompt.endsWith(suffix)?prompt.match(/letter: ([ABC])/)?.[1]??'B':'A');
	const result=await runLetters(engine);
	assert.equal(result.next,'positions');
	assert.equal(engine.calls.length,12);
	for (const [i,r] of positions().entries()) {
		const mate=positions()[i^1];
		assert.notEqual(r.lang,mate.lang);
		assert.equal(r.order,mate.order);
		assert.equal(r.key,mate.key);
		assert.equal(r.seed,mate.seed);
		assert.equal(engine.calls[6+i].prompt,r.prompt);
	}
});

test('fail closed before sampling if pieces or load seed are incompatible',async()=>{
	for (const change of [{seed:0},{tokenize:async()=>[1,2]}]) {
		const e=Object.assign(fake(()=> 'A'),change);
		await assert.rejects(runLetters(e));
		assert.equal(e.calls.length,0);
	}
});

test('Coder control uses raw prompts only and stops on unsuccessful copying',async()=>{
	const e=fake(({prompt})=>prompt.match(/letter: ([ABC])/)?.[1]??'A');
	const r=await runLetters(e,true);
	assert.equal(r.next,'positions');
	assert.equal(e.calls.length,9);
	assert.ok(e.calls.every(c=>!c.prompt.includes(suffix)));
	assert.deepEqual(e.calls.slice(3).map(c=>c.prompt+suffix),positions().map(r=>r.prompt));
	const fail=fake(()=> 'A');
	assert.equal((await runLetters(fail,true)).next,'stop');
	assert.equal(fail.calls.length,3);
});

test('missing usage or finish does not unlock position tests',async()=>{
	for (const missing of ['usage','finish_reason']) {
		const e=fake(({prompt})=>prompt.match(/letter: ([ABC])/)?.[1]);
		const original=e.createCompletion;
		e.createCompletion=async opts=>{
			const res=await original(opts);
			delete res[missing];
			delete res.choices[0][missing];
			return res;
		};
		assert.equal((await runLetters(e)).next,'whitespace');
	}
});

test('replay both browser traces against current prompts, bytes, seeds and pinned assets',async()=>{
	const {readFileSync}=await import('node:fs');
	const read=name=>JSON.parse(readFileSync(new URL('../results/'+name+'.json',import.meta.url)));
	const {pilot}=read('mapping');
	for (const coder of [false,true]) {
		const {model,modelSha256,runtime,load,...trace}=read(coder?'letters-coder':'letters-qwen3');
		assert.equal(model,coder?'q2-tuned-q5.gguf':'q3-tuned-q5.gguf');
		assert.equal(modelSha256,pilot.runs.find(r=>r.model===model).modelSha256);
		assert.equal(runtime.indexSha256,pilot.runtime.indexSha256);
		assert.equal(runtime.wasmSha256,pilot.runtime.mainSha256);
		assert.equal(runtime.version,'4.1.0');
		assert.deepEqual(load,{n_ctx:4096,n_threads:2,n_gpu_layers:0});
		let n=0;
		const replay=await runLetters({
			async tokenize(text) {
				const token=Object.values(trace.tokens).find(t=>t.text===text);
				assert.equal(token.pieces.join(''),text);
				return token.ids.map((id,i)=>({id,piece:token.pieces[i]}));
			},
			async createCompletion(opts) {
				const c=trace.calls[n++];
				assert.equal(opts.prompt,trace.tokens[c.input].text);
				assert.equal(c.finish,'stop');
				assert.equal(c.usage.prompt_tokens,trace.tokens[c.input].ids.length);
				assert.equal(c.usage.completion_tokens,2);
				return {choices:[{text:c.text,finish_reason:c.finish}],usage:c.usage};
			},
		},coder);
		assert.deepEqual(replay,trace);
		assert.equal(n,coder?9:12);
		const outputs=arm=>trace.calls.filter(c=>c.arm===arm).map(c=>c.text).join('');
		assert.equal(outputs('raw'),coder?'ABC':'AAA');
		if (!coder) assert.equal(outputs('native'),'ABC');
		assert.equal(outputs('position'),coder?'AAACCA':'AAAAAA');
	}
});
