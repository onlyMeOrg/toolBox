import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TASKS, TILE_HEAD } from '../tasks.mjs';
import { TASKS2, tileMatches } from '../tasks2.mjs';
import { auditWasmBinary, hashRgbaPixels } from '../wasm-audit.mjs';

const LAB_DIR = new URL('../', import.meta.url).pathname;

function buildMinimalSolidTileWasm(r, g, b) {
	const uLeb = (n) => {
		const out = [];
		let v = n >>> 0;
		do {
			let byte = v & 0x7f;
			v >>>= 7;
			if (v !== 0) byte |= 0x80;
			out.push(byte);
		} while (v !== 0);
		return out;
	};
	const sLeb = (n) => {
		const out = [];
		let v = n | 0;
		for (;;) {
			const byte = v & 0x7f;
			v >>= 7;
			if ((v === 0 && (byte & 0x40) === 0) || (v === -1 && (byte & 0x40) !== 0)) {
				out.push(byte);
				return out;
			}
			out.push(byte | 0x80);
		}
	};
	const vec = (items) => [...uLeb(items.length), ...items.flat()];
	const str = (s) => {
		const bytes = Array.from(new TextEncoder().encode(s));
		return [...uLeb(bytes.length), ...bytes];
	};
	const sec = (id, payload) => [id, ...uLeb(payload.length), ...payload];
	const body = (locals, expr) => {
		const content = [...vec(locals), ...expr, 0x0b];
		return [...uLeb(content.length), ...content];
	};

	// Escreve 64*48 pixels RGBA (12288 bytes) a partir do offset 1024 na memória linear.
	const pixelValue = (r | (g << 8) | (b << 16) | (255 << 24)) | 0;
	const frameExpr = [
		0x41, ...sLeb(1024), 0x21, 0x01, // local 1 = ptr
		0x02, 0x40, 0x03, 0x40,
		0x20, 0x01, 0x41, ...sLeb(1024 + 64 * 48 * 4), 0x4f, 0x0d, 0x01,
		0x20, 0x01, 0x41, ...sLeb(pixelValue), 0x36, 0x02, 0x00, // i32.store align=4
		0x20, 0x01, 0x41, 0x04, 0x6a, 0x21, 0x01,
		0x0c, 0x00, 0x0b, 0x0b,
		0x41, ...sLeb(1024),
	];

	return new Uint8Array([
		0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
		...sec(1, vec([
			[0x60, 2, 0x7f, 0x7f, 0],    // init(w, h)
			[0x60, 1, 0x7f, 1, 0x7f],    // frame(t_ms) -> ptr
		])),
		...sec(3, vec([[0x00], [0x01]])),
		...sec(5, vec([[0x00, 0x01]])),
		...sec(7, vec([
			[...str('memory'), 0x02, 0x00],
			[...str('init'), 0x00, 0x00],
			[...str('frame'), 0x00, 0x01],
		])),
		...sec(10, vec([
			body([], []),
			body([[1, 0x7f]], frameExpr),
		])),
	]);
}

test('tile catalog solutions keep clean std-only footprint without crate leaks', () => {
	const tiles = [...TASKS, ...TASKS2].filter((t) => t.kind === 'tile');
	assert.ok(tiles.length >= 24);
	for (const task of tiles) {
		assert.ok(task.solution.startsWith(TILE_HEAD), `${task.id} must use TILE_HEAD`);
		assert.doesNotMatch(task.solution, /\bgetrandom\b|\bserde_json\b|\bregex\b/, `${task.id} must stay dependency-free`);
	}
});

test('verify.html enforces WASI UTF-8, wasm32 panic=abort trap and tile golden hash determinism', () => {
	const html = readFileSync(resolve(LAB_DIR, 'verify.html'), 'utf8');
	assert.match(html, /wasi_utf8_args/);
	assert.match(html, /wasm32_panic_abort/);
	assert.match(html, /tile_wasm_audit_and_golden/);
});

test('wasm-audit.mjs enforces 350 KiB Brotli budget and bit-exact 64x48 RGBA golden hashes', async () => {
	const wasmBytes = buildMinimalSolidTileWasm(12, 34, 56);
	const report = auditWasmBinary(wasmBytes, { maxBrotliBytes: 350 * 1024 });
	assert.equal(report.ok, true, `unexpected budget violations: ${report.violations.join('; ')}`);
	assert.equal(report.valid, true);

	const runTileOnce = async () => {
		const { instance } = await WebAssembly.instantiate(wasmBytes);
		instance.exports.init(64, 48);
		const ptr = instance.exports.frame(0) >>> 0;
		const px = new Uint8Array(instance.exports.memory.buffer, ptr, 64 * 48 * 4).slice();
		return { px, hash: hashRgbaPixels(px) };
	};

	const first = await runTileOnce();
	const second = await runTileOnce();
	assert.equal(first.px.byteLength, 64 * 48 * 4);
	assert.equal(first.hash, second.hash, 'tile RGBA golden hash must be deterministic');

	const solidCheck = {
		check: (px, w, h) => px.length === w * h * 4 && px[0] === 12 && px[1] === 34 && px[2] === 56 && px[3] === 255,
	};
	assert.equal(tileMatches(solidCheck, { px: first.px }), true);
});
