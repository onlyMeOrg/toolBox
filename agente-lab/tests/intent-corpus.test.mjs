import assert from 'node:assert/strict';
import test from 'node:test';
import { intentCorpus, separated } from '../data/intent-corpus.mjs';
import { studies } from '../data/equations.mjs';
import { compositions } from '../visual.mjs';

test('keep bilingual briefs, variants and repairs together, reject leakage by family or program',()=>{
	const rows=intentCorpus();
	assert.equal(rows.length,8);
	assert.equal(new Set(rows.map(r=>r.family)).size,4);
	assert.ok(separated(rows,[...studies,...compositions()]));
	assert.equal(rows.filter(r=>r.split==='candidate').length,4);
	for (const r of rows) {
		assert.notEqual(r.en,r.pt);
		assert.ok(r.feedback.en && r.feedback.pt);
		assert.notEqual(r.solution,r.broken);
		assert.ok(!/k=|sin\(|cos\(/.test(r.en+r.pt));
	}
	const changed=structuredClone(rows.map(({family,solution,broken,split})=>({family,solution,broken,split})));
	changed[0].split='dev';
	assert.throws(()=>separated(changed,[]));
	changed[0].split='candidate';
	changed[0].solution=' // repeat\n'+changed.at(-1).broken;
	assert.throws(()=>separated(changed,[]));
});


test('budget only uses candidate families, keeps translations attached and excludes reserved solutions',async()=>{
	const {candidateExamples}=await import('../data/intent-corpus.mjs');
	const rows=candidateExamples();
	assert.equal(rows.length,16);
	assert.equal(new Set(rows.map(r=>r.id)).size,16);
	assert.equal(new Set(rows.map(r=>r.answer)).size,4);
	assert.equal(rows.filter(r=>r.stage==='wrong').length,8);
	assert.ok(rows.every(r=>/^(spiral|fold)-/.test(r.id) && r.answer.endsWith('```<|im_end|>')));
});
