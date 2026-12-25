import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	measureWasmBytes,
	parseTargetFeatures,
	profileWasmFiles,
} from './profile-wasm.mjs';

function uLeb(n) {
	const out = [];
	let v = n >>> 0;
	do {
		let b = v & 0x7f;
		v >>>= 7;
		if (v !== 0) b |= 0x80;
		out.push(b);
	} while (v !== 0);
	return out;
}

function encodeString(s) {
	const bytes = Array.from(new TextEncoder().encode(s));
	return [...uLeb(bytes.length), ...bytes];
}

function buildWasm({ features = [], paddingBytes = 0 } = {}) {
	const sections = [];
	if (features.length > 0) {
		const payload = [
			...encodeString('target_features'),
			...uLeb(features.length),
			...features.flatMap((f) => [f.charCodeAt(0), ...encodeString(f.slice(1))]),
		];
		sections.push(0, ...uLeb(payload.length), ...payload);
	}
	if (paddingBytes > 0) {
		const payload = [...encodeString('name'), ...new Array(paddingBytes).fill(0x41)];
		sections.push(0, ...uLeb(payload.length), ...payload);
	}
	return Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...sections]);
}

test('measureWasmBytes validates Wasm v1 header, rejects HTML fallback (<!DO) and measures Brotli', () => {
	const valid = buildWasm({ paddingBytes: 64 });
	const stats = measureWasmBytes(valid, 'rustc.wasm');
	assert.equal(stats.raw, valid.length);
	assert.ok(stats.brotli > 0 && stats.brotli < stats.raw);

	const html = Buffer.from('<!DOCTYPE html><html></html>');
	assert.throws(() => measureWasmBytes(html, 'rustc.wasm'), /<!DO/);
});

test('parseTargetFeatures extracts pre-strip Wasm target_features accurately', () => {
	const unstripped = buildWasm({ features: ['+atomics', '+bulk-memory', '+simd128'] });
	assert.deepEqual(parseTargetFeatures(unstripped), ['+atomics', '+bulk-memory', '+simd128']);

	const stripped = buildWasm();
	assert.deepEqual(parseTargetFeatures(stripped), []);
});

test('profileWasmFiles renders size delta, pre-strip target_features and twiggy sections', () => {
	const dir = mkdtempSync(join(tmpdir(), 'toolbox-profile-'));
	const beforePath = join(dir, 'rustc.wasm');
	const afterPath = join(dir, 'rustc.stripped.wasm');
	const beforeBytes = buildWasm({ features: ['+atomics', '+simd128'], paddingBytes: 128 });
	const afterBytes = buildWasm();
	writeFileSync(beforePath, beforeBytes);
	writeFileSync(afterPath, afterBytes);

	try {
		const calls = [];
		const markdown = profileWasmFiles(beforePath, afterPath, {
			runTwiggy: (args) => {
				calls.push(args);
				return { status: 0, stdout: `mock output for ${args[0]}\n`, stderr: '' };
			},
		});

		assert.deepEqual(calls, [
			['top', '-n', '20', beforePath],
			['dominators', '-r', '15', beforePath],
			['monos', '-m', '15', '-n', '5', beforePath],
		]);
		assert.match(markdown, /## rustc\.wasm: tamanho em bytes/);
		assert.match(markdown, /\+atomics, \+simd128/);
		assert.match(markdown, /\| Delta \(depois − antes\) \| -/);
		assert.match(markdown, /### Itens maiores[\s\S]*mock output for top/);
		assert.match(markdown, /### Dominadores[\s\S]*mock output for dominators/);
		assert.match(markdown, /### Monomorfizações[\s\S]*mock output for monos/);

		// Falha no twiggy deve propagar erro explícito com o subcomando que falhou.
		assert.throws(
			() => profileWasmFiles(beforePath, afterPath, {
				runTwiggy: () => ({ status: 1, stdout: '', stderr: 'invalid wasm section' }),
			}),
			/twiggy top: invalid wasm section/
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
