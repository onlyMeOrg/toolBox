// Zero-dependency WebAssembly v1 binary auditor: magic bytes, sections, target_features,
// Brotli size budgets and bit-exact RGBA golden hashes for 64x48 tile outputs.
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants } from 'node:zlib';

const SECTION_NAMES = [
	'custom',
	'type',
	'import',
	'function',
	'table',
	'memory',
	'global',
	'export',
	'start',
	'element',
	'code',
	'data',
	'data count',
	'tag',
];

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function toUint8Array(input) {
	if (input instanceof Uint8Array) return input;
	if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
	if (input instanceof ArrayBuffer) return new Uint8Array(input);
	throw new TypeError('Expected Uint8Array, ArrayBufferView or ArrayBuffer');
}

function readUleb128(bytes, state, limit) {
	let value = 0;
	let shift = 0;
	for (;;) {
		if (state.offset >= limit) throw new RangeError('Unexpected EOF while reading LEB128');
		const byte = bytes[state.offset++];
		value += (byte & 0x7f) * 2 ** shift;
		if (byte < 0x80) return value;
		shift += 7;
		if (shift > 35) throw new RangeError('LEB128 integer overflow');
	}
}

function readUtf8Name(bytes, state, limit) {
	const len = readUleb128(bytes, state, limit);
	if (state.offset + len > limit) throw new RangeError('Truncated UTF-8 name in Wasm section');
	const text = utf8Decoder.decode(bytes.subarray(state.offset, state.offset + len));
	state.offset += len;
	return text;
}

export function assertWasmMagic(input, label = '<buffer>') {
	const bytes = toUint8Array(input);
	if (bytes.byteLength < 8) {
		const ascii = String.fromCharCode(...bytes.subarray(0, 4));
		throw new Error(`Invalid Wasm payload in ${label}: truncated magic header (${bytes.byteLength} bytes, prefix '${ascii}')`);
	}
	const isMagic = bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d;
	if (!isMagic) {
		const ascii = String.fromCharCode(...bytes.subarray(0, 4));
		throw new Error(`Invalid Wasm payload in ${label}: expected '\\0asm', got '${ascii}'`);
	}
	const isV1 = bytes[4] === 0x01 && bytes[5] === 0x00 && bytes[6] === 0x00 && bytes[7] === 0x00;
	if (!isV1) {
		const version = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
		throw new Error(`Unsupported Wasm version in ${label}: expected 1, got ${version}`);
	}
}

export function parseWasmSections(input) {
	const bytes = toUint8Array(input);
	assertWasmMagic(bytes);

	const state = { offset: 8 };
	const sections = [];
	const targetFeatures = [];
	let hasNameSection = false;

	while (state.offset < bytes.byteLength) {
		const id = bytes[state.offset++];
		const size = readUleb128(bytes, state, bytes.byteLength);
		const start = state.offset;
		const end = start + size;
		if (end > bytes.byteLength) {
			throw new RangeError(`Truncated Wasm section id=${id}: declared ${size} bytes, only ${bytes.byteLength - start} available`);
		}

		let name = SECTION_NAMES[id] ?? `id ${id}`;
		if (id === 0) {
			const customState = { offset: start };
			const customName = readUtf8Name(bytes, customState, end);
			name = `custom "${customName}"`;
			if (customName === 'name') hasNameSection = true;
			// A seção customizada "target_features" registra exatamente as features habilitadas no link.
			if (customName === 'target_features') {
				const count = readUleb128(bytes, customState, end);
				for (let i = 0; i < count; i++) {
					if (customState.offset >= end) throw new RangeError('Truncated target_features entry');
					const prefix = String.fromCharCode(bytes[customState.offset++]);
					const feature = readUtf8Name(bytes, customState, end);
					targetFeatures.push(`${prefix}${feature}`);
				}
			}
		}

		const slice = bytes.subarray(start, end);
		const sha256 = createHash('sha256').update(slice).digest('hex');
		sections.push({ id, name, size, sha256 });
		state.offset = end;
	}

	return {
		sections,
		targetFeatures,
		hasNameSection,
		hasSimd128Feature: targetFeatures.includes('+simd128'),
		hasRelaxedSimdFeature: targetFeatures.includes('+relaxed-simd'),
	};
}

export function auditWasmBinary(input, { maxRawBytes = null, maxBrotliBytes = null } = {}) {
	const bytes = toUint8Array(input);
	assertWasmMagic(bytes);

	const parsed = parseWasmSections(bytes);
	const valid = WebAssembly.validate(bytes);
	const rawBytes = bytes.byteLength;
	const brotliQ5Bytes = brotliCompressSync(bytes, {
		params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
	}).length;
	const brotliQ11Bytes = brotliCompressSync(bytes, {
		params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
	}).length;

	const violations = [];
	if (!valid) violations.push('WebAssembly.validate() returned false');
	if (maxRawBytes !== null && rawBytes > maxRawBytes) {
		violations.push(`rawBytes ${rawBytes} exceeds budget ${maxRawBytes}`);
	}
	if (maxBrotliBytes !== null && brotliQ11Bytes > maxBrotliBytes) {
		violations.push(`brotliQ11Bytes ${brotliQ11Bytes} exceeds budget ${maxBrotliBytes}`);
	}

	return {
		ok: violations.length === 0,
		valid,
		rawBytes,
		brotliQ5Bytes,
		brotliQ11Bytes,
		violations,
		...parsed,
	};
}

export function hashRgbaPixels(pixels) {
	const bytes = toUint8Array(pixels);
	return createHash('sha256').update(bytes).digest('hex');
}
