import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, compositions, framesAt } from '../visual.mjs';
import { visualPairs } from '../data/equations.mjs';
import { copyParameter, evaluateContrast, repairCases } from '../data/contrast.mjs';

test('a lifted black level hides in the old correlation, only enforce explicit dark masks', () => {
	const lantern = compositions().find(t => t.id === 'lantern-pt');
	const lit = framesAt((...args) => .4 + .6 * lantern.field(...args));
	assert.equal(assess(lantern, lit).pass, true);
	const measured = evaluateContrast(lantern, lit);
	assert.equal(measured.background, 11555);
	assert.equal(measured.bright, 11555);
	assert.equal(measured.pass, false);
	const dark = framesAt((...args) => .16 + .84 * lantern.field(...args));
	for (const px of dark) for (let i=0;i<px.length;i+=4) {
		px[i+1]=px[i]; px[i]=9;
	}
	assert.equal(evaluateContrast(lantern, dark).pass, true);
	assert.equal(evaluateContrast(lantern, dark.slice(1)).pass, false);
	const tide = compositions()[0];
	assert.equal(evaluateContrast(tide,framesAt((...a)=>.4+.6*tide.field(...a))).pass,true);
});

test('literal-only baseline repairs the four legacy answers, no solution lookup', async () => {
	const {rows} = await visualPairs(async (t,code) => ({
		stage: code===t.solution ? 'pass' : code.includes('(x-32.0,y as f32') ? 'compile' : 'wrong'
	}));
	const legacy = rows.filter(r => r.stage==='wrong');
	assert.equal(legacy.length,4);
	for (const r of legacy) {
		const fixed=copyParameter(r.prompt);
		assert.equal(fixed.match(/let k:f32=([\d.]+)/)[1],r.answer.match(/let k:f32=([\d.]+)/)[1]);
		assert.equal(fixed.includes('This attempt'),false);
	}
});

test('new development contrasts include both directions and independent faults', () => {
	const rows=repairCases();
	assert.equal(new Set(rows.map(r=>r.id)).size,12);
	for (const family of new Set(rows.map(r=>r.target.family))) {
		const group=rows.filter(r=>r.target.family===family);
		assert.deepEqual(group.map(r=>r.change),[1,-1,0]);
		for (const row of group) {
			assert.equal(copyParameter(row.prompt),row.broken);
			assert.notEqual(row.broken,row.target.solution);
			assert.ok(!row.prompt.split('This attempt')[0].includes('k='));
		}
	}
});
