import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cards, sources, lookup } from '../data/visual-library.mjs';
import { pairs, examples, separate, emitStudy, scoreStudy, instants } from '../data/visual-pairs.mjs';

const reserve=JSON.parse(readFileSync(new URL('../data/visual-reserve.json',import.meta.url)));

test('retrieve only requested concepts, no URL or worked answer in the prompt',()=>{
	assert.ok(cards.length>=8);
	for (const c of cards) {
		assert.ok(c.refs.every(id=>sources[id].url.startsWith('https:') && sources[id].rights));
		for (const lang of ['en','pt']) {
			const text=lookup(c.id,lang);
			assert.ok(text.length>40 && text.length<=340 && !text.includes('https://'));
		}
	}
	assert.equal(lookup('unrelated','pt'),'');
	assert.throws(()=>lookup('pulse','de'));
});

test('keep families, programs, generators and effects apart, including renamed variants',()=>{
	separate(pairs,reserve);
	for (const key of ['family','generator','semantic']) {
		assert.throws(()=>separate(pairs,[...reserve,{...reserve[0],[key]:pairs[0][key]}]));
	}
	assert.throws(()=>separate([...pairs,{...pairs[0],family:'renamed',generator:'alias',semantic:'different'}],reserve));
	assert.throws(()=>separate(pairs,[...reserve,{...reserve[0],pt:pairs[0].pt}]));
});

test('named and positional formats have identical meaning and no reserve answers',()=>{
	const rows=examples('named'), positional=examples('tuple');
	assert.equal(rows.length,16);
	assert.equal(rows.filter(r=>r.kind==='repair').length,8);
	assert.equal(new Set(rows.map(r=>r.prompt)).size,16);
	assert.equal(rows.filter(r=>r.lang==='pt').length,8);
	assert.throws(()=>examples('other'));
	for (const [i,r] of rows.entries()) {
		const a=JSON.parse(r.answer.split('<|im_end|>')[0]);
		const b=JSON.parse(positional[i].answer.split('<|im_end|>')[0]);
		assert.deepEqual(Object.values(a),b);
		assert.ok(a.effect.length>10);
		assert.equal(r.id,positional[i].id);
		assert.ok(!reserve.some(t=>r.prompt.includes(t[r.lang])));
	}
});

test('reference pixels pass and a one-parameter edit, frozen time and bad alpha fail',()=>{
	for (const row of pairs) {
		const px=instants.map(t=>row.render(t));
		assert.equal(scoreStudy(row,px).pass,true);
		assert.equal(scoreStudy(row,instants.map(t=>row.other.render(t))).pass,false);
		assert.equal(scoreStudy(row,px.map(()=>px[0])).pass,false);
		assert.match(emitStudy(row),/forbid\(unsafe_code\)/);
		px[0][3]=0;
		assert.equal(scoreStudy(row,px).pass,false);
	}
});


test('repairs include a visual symptom and more options than the two opposing answers',()=>{
	for (const row of examples('named').filter(r=>r.kind==='repair')) {
		const choices=JSON.parse(row.prompt.split(' ∈ ')[1].split('\n')[0]);
		assert.ok(choices.length>=3);
		assert.match(row.prompt,/Observado|Observed/);
	}
});

test('a constant slot cannot solve more than three of eight writes or repairs',()=>{
	for (const kind of ['write','repair']) {
		const counts=[0,0,0];
		for (const r of examples('named').filter(t=>t.kind===kind)) {
			const choices=JSON.parse(r.prompt.split(' ∈ ')[1].split(/[<\n]/)[0]);
			const answer=JSON.parse(r.answer.split('<')[0]).value;
			const i=choices.findIndex(c=>JSON.stringify(c)===JSON.stringify(answer));
			assert.ok(i>=0);
			counts[i]++;
		}
		assert.deepEqual(counts.sort(),[2,3,3]);
	}
});

test('pair diagnostics separate the changed attribute from the invariant',async()=>{
	const {diagnose}=await import('../data/visual-pairs.mjs');
	for (const pair of pairs.filter(t=>t.index===0)) {
		const a=instants.map(t=>pair.render(t)),b=instants.map(t=>pair.other.render(t));
		assert.ok(diagnose(pair.family,a,b).pass);
		assert.ok(!diagnose(pair.family,b,a).pass);
		assert.ok(!diagnose(pair.family,a,a).pass);
	}
});

test('the evidence identifies the exact source, named and positional datasets and rendered sheet',async()=>{
	const {createHash}=await import('node:crypto');
	const read=path=>readFileSync(new URL('../'+path,import.meta.url));
	const digest=value=>createHash('sha256').update(value).digest('hex');
	const {render,budget}=JSON.parse(read('results/atlas.json'));
	for (const [name,hash] of Object.entries(render.sources)) assert.equal(digest(read('data/'+name)),hash);
	assert.equal(digest(read('results/atlas.png')),render.files['atlas.png']);
	assert.deepEqual(render.programs,pairs.map(t=>[t.id,digest(emitStudy(t))]));
	for (const format of ['named','tuple']) {
		const hash=digest(JSON.stringify(examples(format))+'\n');
		assert.equal(hash,render.files[format+'.json']);
		assert.equal(hash,budget[format].dataSha256);
	}
	assert.deepEqual(budget.named.order,budget.tuple.order);
	assert.equal(render.checks.length,8);
	assert.ok(render.checks.every(r=>r.loop && r.errors.every(n=>n===0) && r.opposite.some(n=>n>0)));
	assert.equal(render.checks.filter(r=>r.pair?.pass).length,4);
});
