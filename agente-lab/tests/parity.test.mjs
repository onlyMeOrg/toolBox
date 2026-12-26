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
