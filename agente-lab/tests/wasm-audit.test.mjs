import test from 'node:test';
import assert from 'node:assert/strict';
import {
	assertWasmMagic,
	auditWasmBinary,
	hashRgbaPixels,
	parseWasmSections,
} from '../wasm-audit.mjs';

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

function encodeSection(id, payload) {
	return [id, ...uLeb(payload.length), ...payload];
}

function buildModuleWithCustomSections({ features = [], includeName = false, codeImmediateFd = false } = {}) {
	const sections = [];
	// Type 0: () -> i32
	sections.push(encodeSection(1, [1, 0x60, 0, 1, 0x7f]));
	// Function 0 -> type 0
	sections.push(encodeSection(3, [1, 0]));
	// Export "val" -> func 0
	sections.push(encodeSection(7, [1, ...encodeString('val'), 0x00, 0x00]));
	// Code section: i32.const 125 (0xfd em LEB128 assinado de 2 bytes: 0xfd 0x00 -> +125)
	// Garante que 0xFD dentro de imediato escalar NÃO gera falso positivo de SIMD128.
	const expr = codeImmediateFd ? [0x00, 0x41, 0xfd, 0x00, 0x0b] : [0x00, 0x41, 0x2a, 0x0b];
	sections.push(encodeSection(10, [1, ...uLeb(expr.length), ...expr]));

	if (includeName) {
		sections.push(encodeSection(0, [...encodeString('name'), 0x00]));
	}
	if (features.length > 0) {
		const featPayload = [
			...encodeString('target_features'),
			...uLeb(features.length),
			...features.flatMap((entry) => [entry.charCodeAt(0), ...encodeString(entry.slice(1))]),
		];
		sections.push(encodeSection(0, featPayload));
	}
	return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...sections.flat()]);
}

test('assertWasmMagic accepts Wasm v1 and diagnoses HTML SPA fallback (<!DO)', () => {
	const valid = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
	assert.doesNotThrow(() => assertWasmMagic(valid, 'app.wasm'));

	const html = new TextEncoder().encode('<!DOCTYPE html><html></html>');
	assert.throws(() => assertWasmMagic(html, '/pkg/app.wasm'), /<!DO/);

	const truncated = new Uint8Array([0x00, 0x61, 0x73]);
	assert.throws(() => assertWasmMagic(truncated, 'short.wasm'), /truncated|magic/i);

	const wrongVersion = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x02, 0x00, 0x00, 0x00]);
	assert.throws(() => assertWasmMagic(wrongVersion, 'v2.wasm'), /version/i);
});

test('parseWasmSections parses standard/custom sections and target_features without 0xFD false positives', () => {
	const scalarWithFdImmediate = buildModuleWithCustomSections({
		features: ['+bulk-memory', '+mutable-globals'],
		includeName: true,
		codeImmediateFd: true,
	});
	const parsed = parseWasmSections(scalarWithFdImmediate);
	assert.deepEqual(
		parsed.sections.map((s) => s.name),
		['type', 'function', 'export', 'code', 'custom "name"', 'custom "target_features"']
	);
	assert.deepEqual(parsed.targetFeatures, ['+bulk-memory', '+mutable-globals']);
	assert.equal(parsed.hasSimd128Feature, false);
	assert.equal(parsed.hasNameSection, true);

	const simdModule = buildModuleWithCustomSections({
		features: ['+bulk-memory', '+simd128'],
	});
	const parsedSimd = parseWasmSections(simdModule);
	assert.equal(parsedSimd.hasSimd128Feature, true);
	assert.equal(parsedSimd.hasNameSection, false);

	// Seção truncada deve lançar RangeError explícito em vez de laço infinito ou leitura silenciosa.
	const truncatedSection = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x20, 0x00]);
	assert.throws(() => parseWasmSections(truncatedSection), RangeError);
});

test('auditWasmBinary measures raw/Brotli sizes, validates Wasm and enforces size budgets', () => {
	const mod = buildModuleWithCustomSections({
		features: ['+simd128'],
		includeName: false,
	});
	const report = auditWasmBinary(mod, { maxRawBytes: 1024, maxBrotliBytes: 512 });
	assert.equal(report.ok, true);
	assert.equal(report.valid, true);
	assert.equal(report.rawBytes, mod.byteLength);
	assert.ok(report.brotliQ5Bytes > 0);
	assert.ok(report.brotliQ11Bytes > 0);
	assert.equal(report.hasSimd128Feature, true);
	assert.deepEqual(report.violations, []);

	const tight = auditWasmBinary(mod, { maxRawBytes: 16, maxBrotliBytes: 8 });
	assert.equal(tight.ok, false);
	assert.equal(tight.violations.length, 2);
});

test('hashRgbaPixels computes bit-exact SHA-256 golden hash and detects 1-bit pixel drift', () => {
	const tileA = new Uint8Array(64 * 48 * 4);
	tileA.fill(255);
	const tileB = tileA.slice();
	assert.equal(hashRgbaPixels(tileA), hashRgbaPixels(tileB));
	assert.match(hashRgbaPixels(tileA), /^[0-9a-f]{64}$/);

	tileB[1024] ^= 1;
	assert.notEqual(hashRgbaPixels(tileA), hashRgbaPixels(tileB));
});
