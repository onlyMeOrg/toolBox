import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples, pairs, separate } from '../data/visual-pairs.mjs';
import { cards } from '../data/visual-library.mjs';
import { blocks, plan, score, shortcut, runMapping } from '../data/mapping.mjs';
import { checkConfig } from '../transfer.mjs';

test('a post hoc request-only rule solves the Atlas, with opposite positional imbalances',()=>{
	const counts={pt:[0,0,0],en:[0,0,0]};
	for (const e of examples('named')) {
		const user=e.prompt.split('<|im_start|>user\n')[1].split('\n');
		const options=JSON.parse(user[4].split(' ∈ ')[1].split('<|')[0]);
		const i=shortcut(user[0],options);
		assert.deepEqual(options[i],JSON.parse(e.answer.split('<|')[0]).value);
		counts[e.lang][i]++;
	}
	assert.deepEqual(counts,{pt:[4,3,1],en:[1,3,4]});
});

test('pairs differ only by mapping, no key in context, position balanced within language',()=>{
	assert.equal(blocks.length,6);
	for (const lang of ['pt','en']) {
		const counts=[[0,0,0],[0,0,0]];
		for (const b of blocks.filter(b=>b.lang===lang)) {
			assert.ok(cards.some(c=>c.id===b.ref));
			assert.doesNotMatch(b.tip,/[0-9]|https?:/);
			assert.notEqual(...b.keys);
			b.keys.forEach((k,i)=>counts[i][k]++);
			const rows=plan().filter(r=>r.block===b.id);
			assert.equal(rows.length,5);
			assert.equal(new Set(rows.map(r=>r.seed)).size,1);
			const hidden=rows.find(r=>r.arm==='hidden').prompt;
			for (const arm of ['bare','card']) {
				const group=rows.filter(r=>r.arm===arm);
				assert.equal(group.length,2);
				for (const r of group) {
					assert.ok(r.prompt.includes(b.maps[r.map]));
					assert.equal(r.prompt.includes(b.tip),arm==='card');
					assert.equal(r.prompt.replace(b.maps[r.map]+'\n','').replace(b.tip+'\n',''),hidden);
				}
			}
		}
		assert.deepEqual(counts,[[1,1,1],[1,1,1]]);
	}
	const read=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
	separate([...pairs,...blocks.filter(b=>b.family==='moire')],[...read('visual-reserve'),...read('mapping-reserve')]);
});

test('pair credit requires two correct letters and complete, unique rows',()=>{
	const answers=plan().map(r=>({id:r.id,output:'ABC'[r.key??0]}));
	assert.equal(score(answers).bare.pairs,6);
	assert.equal(score(answers).hidden.pairs,0);
	const fixed=score(answers.map(r=>({...r,output:'A'})));
	assert.equal(fixed.card.pairs,0);
	assert.equal(fixed.bare.correct,4);
	assert.throws(()=>score(answers.slice(1)));
	assert.throws(()=>score([...answers.slice(1),answers[1]]));
	assert.throws(()=>score(answers.map(r=>({...r,id:'unknown'}))));
	assert.equal(score(answers.map(r=>({...r,output:'AB'}))).bare.valid,0);
});

test('single-call diagnostic, common budget and effective seeds, no extra treatments',async()=>{
	const q=new URLSearchParams('transfer=mapping&calls=1&seed=7&cpu=1&temp=0.3');
	checkConfig(q);
	q.set('recipes','1');
	assert.throws(()=>checkConfig(q));
	const requests=[];
	const {tasks,mapping}=await runMapping({createCompletion:async opts=>{
		requests.push(opts);
		return {choices:[{text:'B'}],usage:{prompt_tokens:90,completion_tokens:1}};
	}});
	assert.equal(requests.length,30);
	assert.equal(mapping.card.pairs,0);
	assert.deepEqual(requests.map(r=>r.prompt),plan().map(r=>r.prompt));
	assert.ok(requests.every((r,i)=>r.seed===plan()[i].seed && r.temperature===.3 && r.max_tokens===2));
	assert.equal(tasks.length,30);
});

test('all three options have real programs and only the requested effect passes per mapping',async()=>{
	const { verify, reference }=await import('../data/render-mapping.mjs');
	const judge=async task=>({stage:'rendered',frames:task.times.map(t=>reference(task.family,task.effective,t))});
	const checks=await verify(judge);
	assert.equal(checks.length,18);
	for (const b of blocks) {
		for (const [m,k] of b.keys.entries()) {
			const hits=checks.filter(c=>c.family===b.family && c.map===m && c.pass);
			assert.deepEqual(hits.map(c=>c.value),[b.options[k]]);
		}
	}
	await assert.rejects(verify(async t=>judge({...t,effective:t.value})),/mismatch/);
	await assert.rejects(verify(async t=>judge({...t,times:t.times.map(()=>0)})),/mismatch/);
});

test('post hoc letter probe varies only the requested letter and uses the diagnostic sampler',async()=>{
	checkConfig(new URLSearchParams('transfer=mapping-probe&calls=1&seed=7&cpu=1&temp=0.3'));
	const calls=[];
	const {mapping}=await runMapping({createCompletion:async opts=>{
		calls.push(opts);
		return {choices:[{text:'A'}]};
	}},true);
	assert.deepEqual(mapping,{copied:1,total:3});
	assert.equal(calls.length,3);
	assert.ok(calls.every(c=>c.grammar==='root ::= [ABC]\n' && c.seed===7002 && c.max_tokens===2));
});
