import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { format, holdout } from './parity.mjs';
import { chatml, TILE_NOTE } from './prompt.mjs';
import { TILE_HEAD } from './tasks.mjs';

const order = ['2a', '3a', '3aoff', '3boff', '3b', '2b'];
const sha = text => createHash('sha256').update(text).digest('hex');
const digest = /^[0-9a-f]{64}$/;

export function audit(runs) {
	assert.equal(runs.length, order.length);
	const ref = runs[0].provenance;
	assert.match(ref.checkoutHead, /^[0-9a-f]{40}$/);
	assert.notEqual(ref.modelSha256, runs[1].provenance.modelSha256);
	for (const hash of [ref.taskSources.tasksSha256, ref.taskSources.tasks2Sha256, ref.runtime.wasmSha256, ref.runtime.indexSha256, ref.compiler.workerSha256, ref.compiler.manifestSha256]) {
		assert.match(hash, digest);
	}
	assert.equal(ref.runtime.packageVersion, '4.1.0');
	assert.equal(ref.runtime.threads, 4);
	return runs.flatMap(({ summary: s, provenance: p, tasks }, n) => {
		const key = order[n], block = key[1];
		const parity = block + (key.endsWith('off') ? '-off' : '-common');
		const settings = { parity, seed: 1, calls: 1, temp: 0.3, cpu: true, recipes: 0, few: false, retry: 0 };
		for (const [k, value] of Object.entries(settings)) assert.equal(s[k], value, k);
		assert.match(p.modelSha256, digest);
		assert.equal(p.modelSha256, runs[key[0] === '2' ? 0 : 1].provenance.modelSha256);
		assert.equal(p.seedPolicy, 'legacy-global-counter-v1');
		for (const k of ['checkoutHead', 'runtime', 'compiler', 'host', 'taskSources']) assert.deepEqual(p[k], ref[k], k);
		const plan = holdout(block);
		assert.equal(tasks.length, plan.length);
		assert.equal(s.tasks, tasks.length);
		assert.equal(p.catalogSha256, sha(JSON.stringify(plan.map(t => [t.id, t.kind, 1]))));
		assert.equal(s.pass, tasks.filter(t => t.pass).length);
		assert.equal(p.promptsSha256, sha(JSON.stringify(tasks.map(t => [t.id, t.steps[0].promptSha256]))));
		return tasks.map((t, i) => {
			const { id, kind, ask } = plan[i], tile = kind === 'tile', step = t.steps[0];
			const prompt = chatml(ask + (tile ? TILE_NOTE : ''), tile ? TILE_HEAD : '');
			assert.deepEqual([t.id, t.kind, t.set, t.modelCalls, step.what, step.effectiveSeed, step.temperature],
				[id, kind, 1, 1, 'write', 1002 + i, 0.3]);
			assert.equal(step.promptSha256, sha(format(prompt, parity)));
			assert.ok(['compile', 'test', 'run', 'wrong', 'pass'].includes(t.last));
			assert.equal(t.pass, t.last === 'pass');
			assert.equal(t.autofixes, t.steps.length - 1);
			assert.ok(t.steps.slice(1).every(s => s.what === 'autofix'));
			if (tile && ['pass', 'wrong'].includes(t.last)) {
				assert.ok(Number.isInteger(t.wrongPixels) && t.wrongPixels >= 0 && t.wrongPixels <= 3072);
				assert.equal(t.pass, t.wrongPixels === 0);
			}
			for (const count of [step.promptTokens, step.tokens, step.genMs]) assert.ok(Number.isSafeInteger(count) && count > 0);
			assert.ok(step.promptTokens + 600 <= 4096 && step.tokens <= 600);
			return { key, id, seed: step.effectiveSeed, initialCompile: !t.autofixes && t.last !== 'compile',
				finalCompile: t.last !== 'compile', stage: t.last, wrongPixels: t.wrongPixels ?? null,
				input: step.promptTokens, output: step.tokens, generationMs: step.genMs };
		});
	});
}

export function pair(raw, tuned) {
	const before = audit(raw), after = audit(tuned);
	assert.equal(new Set([...raw, ...tuned].map(r => r.provenance.modelSha256)).size, 4);
	for (const k of ['runtime', 'compiler', 'host', 'taskSources']) {
		assert.deepEqual(raw[0].provenance[k], tuned[0].provenance[k], k);
	}
	return before.map((row, i) => {
		assert.equal(row.input, after[i].input);
		return { before: row, after: after[i] };
	});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const load = dir => order.map(k => JSON.parse(readFileSync(join(dir, k + '.json'), 'utf8')));
	const runs = load(process.argv[2]);
	const rows = process.argv[3] ? pair(runs, load(process.argv[3])) : audit(runs);
	console.log(JSON.stringify(rows, null, 2));
}
