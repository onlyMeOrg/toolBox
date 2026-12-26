import test from 'node:test';
import assert from 'node:assert/strict';
import { chatml } from '../prompt.mjs';
import { holdout, format, checkConfig } from '../parity.mjs';

test('four families stay in the same seed slots in both language blocks', () => {
	const a = holdout('a'), b = holdout('b');
	assert.deepEqual(a.map(t => t.id), ['leap-en', 'braille-pt', 'parking-pt', 'barcode-en']);
	assert.deepEqual(b.map(t => t.id), ['leap-pt', 'braille-en', 'parking-en', 'barcode-pt']);
	for (const [i, row] of a.entries()) {
		assert.notEqual(row.ask, b[i].ask);
		assert.equal(row.tests, b[i].tests);
		assert.equal(row.kind, b[i].kind);
	}
	assert.throws(() => holdout('c'));
});

test('full RGBA verification detects a single pixel and validates the independent grids', () => {
	for (const task of holdout('a').filter(t => t.kind === 'tile')) {
		const px = new Uint8Array(64 * 48 * 4);
		for (let i = 0; i < 3072; i++) {
			const x = i % 64, y = Math.floor(i / 64);
			const on = task.id.startsWith('braille') ? (x < 32 ? y < 16 || y >= 32 : y >= 16 && y < 32) :
				[1, 4, 5, 7].includes(Math.floor(x / 8));
			px.set(on ? [255,255,255,255] : [0,0,0,255], i * 4);
		}
		assert.equal(task.check(px,64,48), true);
		px[995] = 0;
		assert.equal(task.check(px,64,48), false);
	}
});

test('separate non-thinking header, no other treatment or subset allowed', () => {
	const q = new URLSearchParams({ parity: 'a-common', seed: '1', temp: '0.3', cpu: '1', calls: '1' });
	checkConfig(q);
	for (const key of ['recipes', 'only', 'shard', 'few', 'modelPilot', 'retry', 'parity']) {
		const changed = new URLSearchParams(q);
		changed.set(key, '2');
		assert.throws(() => checkConfig(changed));
	}
	const plain = chatml('test', '');
	assert.equal(format(plain, 'a-common'), plain);
	assert.equal(format(plain, 'b-off'), plain.replace('assistant\n', 'assistant\n<think>\n\n</think>\n\n'));
});

test('parity audit rejects prompt, seed, model and runtime drift', async () => {
	const { audit, pair } = await import('../parity-report.mjs');
	const { createHash } = await import('node:crypto');
	const { TILE_HEAD } = await import('../tasks.mjs');
	const { TILE_NOTE } = await import('../prompt.mjs');
	const digest = s => createHash('sha256').update(s).digest('hex');
	function fixture() {
		return ['2a','3a','3aoff','3boff','3b','2b'].map(key => {
			const parity = key[1] + (key.endsWith('off') ? '-off' : '-common');
			const tasks = holdout(key[1]).map(({ id, kind, ask }, i) => {
				const tile = kind === 'tile';
				const prompt = format(chatml(ask + (tile ? TILE_NOTE : ''), tile ? TILE_HEAD : ''), parity);
				return { id, kind, set: 1, pass: true, last: 'pass', modelCalls: 1, autofixes: 0, ...(tile && { wrongPixels: 0 }),
					steps: [{ what: 'write', temperature: 0.3, effectiveSeed: 1002 + i, promptSha256: digest(prompt), tokens: 10, promptTokens: 100, genMs: 30 }] };
			});
			const hash = digest('fixture');
			return { tasks, summary: { tasks: 4, parity, seed: 1, calls: 1, temp: 0.3, cpu: true, recipes: 0, few: false, retry: 0, pass: 4 },
				provenance: { checkoutHead: hash.slice(0, 40), modelSha256: digest(key[0]), seedPolicy: 'legacy-global-counter-v1',
					runtime: { wasmSha256: hash, indexSha256: hash, threads: 4, packageVersion: '4.1.0' },
					compiler: { tag: 'test', workerSha256: hash, manifestSha256: hash },
					host: { platform: 'darwin', browserVersion: 'test', arch: 'arm64' },
					taskSources: { tasksSha256: hash, tasks2Sha256: hash },
					catalogSha256: digest(JSON.stringify(tasks.map(t => [t.id, t.kind, t.set]))),
					promptsSha256: digest(JSON.stringify(tasks.map(t => [t.id, t.steps[0].promptSha256]))) } };
		});
	}
	assert.equal(audit(fixture()).length, 24);
	for (const change of [
		r => r.tasks[0].steps[0].effectiveSeed++,
		r => r.tasks[0].steps[0].promptSha256 = digest('wrong'),
		r => r.provenance.modelSha256 = digest('other'),
		r => r.provenance.runtime.threads++,
		r => r.summary.tasks--,
		r => delete r.provenance.catalogSha256,
		r => r.tasks[1].wrongPixels = 1,
		r => delete r.provenance.compiler.workerSha256,
	]) {
		const runs = fixture();
		change(runs[3]);
		assert.throws(() => audit(runs));
	}
	const raw = fixture(), tuned = fixture();
	for (const { provenance: p } of tuned) p.modelSha256 = digest(p.modelSha256);
	assert.equal(pair(raw, tuned).length, 24);
	assert.throws(() => pair(raw, raw));
	for (const change of [
		r => r.provenance.compiler.tag = 'other',
		r => r.provenance.host.browserVersion = 'other',
		r => r.tasks[0].steps[0].promptTokens++,
	]) {
		const drift = structuredClone(tuned);
		drift.forEach(change);
		assert.throws(() => pair(raw, drift));
	}
});
