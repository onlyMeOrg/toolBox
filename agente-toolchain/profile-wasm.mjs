// Relatório de tamanho e features Wasm. Mede os mesmos bytes que entram e saem do strip; não altera artefatos.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const WASM_HEADER = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const DEFAULT_BROTLI_QUALITY = 5;
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function readUleb128(bytes, state, limit) {
	let value = 0;
	let shift = 0;
	for (;;) {
		if (state.offset >= limit) throw new RangeError('Unexpected EOF in Wasm LEB128');
		const byte = bytes[state.offset++];
		value += (byte & 0x7f) * 2 ** shift;
		if (byte < 0x80) return value;
		shift += 7;
		if (shift > 35) throw new RangeError('LEB128 overflow');
	}
}

function readUtf8Name(bytes, state, limit) {
	const len = readUleb128(bytes, state, limit);
	if (state.offset + len > limit) throw new RangeError('Truncated UTF-8 name in Wasm section');
	const text = utf8Decoder.decode(bytes.subarray(state.offset, state.offset + len));
	state.offset += len;
	return text;
}

export function measureWasmBytes(bytes, label = '<buffer>', quality = DEFAULT_BROTLI_QUALITY) {
	const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
	if (buf.length < WASM_HEADER.length || !buf.subarray(0, WASM_HEADER.length).equals(WASM_HEADER)) {
		const prefix = String.fromCharCode(...buf.subarray(0, 4));
		throw new Error(`Esperado um módulo Wasm v1 em ${label} (recebido '${prefix}')`);
	}
	return {
		raw: buf.length,
		brotli: brotliCompressSync(buf, {
			params: { [constants.BROTLI_PARAM_QUALITY]: quality },
		}).length,
	};
}

export function parseTargetFeatures(bytes) {
	const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
	if (buf.length < WASM_HEADER.length || !buf.subarray(0, WASM_HEADER.length).equals(WASM_HEADER)) {
		return [];
	}
	const state = { offset: 8 };
	const features = [];
	while (state.offset < buf.length) {
		const id = buf[state.offset++];
		const size = readUleb128(buf, state, buf.length);
		const start = state.offset;
		const end = start + size;
		if (end > buf.length) throw new RangeError(`Truncated Wasm section id=${id}`);
		if (id === 0) {
			const custom = { offset: start };
			const name = readUtf8Name(buf, custom, end);
			// Captura target_features antes do strip --all, que remove todas as seções customizadas.
			if (name === 'target_features') {
				const count = readUleb128(buf, custom, end);
				for (let i = 0; i < count; i++) {
					if (custom.offset >= end) throw new RangeError('Truncated target_features entry');
					const prefix = String.fromCharCode(buf[custom.offset++]);
					features.push(`${prefix}${readUtf8Name(buf, custom, end)}`);
				}
			}
		}
		state.offset = end;
	}
	return features;
}

function defaultRunTwiggy(args) {
	return spawnSync('twiggy', args, {
		encoding: 'utf8',
		timeout: 180_000,
		maxBuffer: 2 * 1024 * 1024,
	});
}

export function profileWasmFiles(beforePath, afterPath, {
	quality = DEFAULT_BROTLI_QUALITY,
	runTwiggy = defaultRunTwiggy,
} = {}) {
	const beforeBytes = readFileSync(beforePath);
	const afterBytes = readFileSync(afterPath);
	const original = measureWasmBytes(beforeBytes, beforePath, quality);
	const stripped = measureWasmBytes(afterBytes, afterPath, quality);
	const features = parseTargetFeatures(beforeBytes);

	const lines = [
		`## ${basename(beforePath)}: tamanho em bytes`,
		'',
		`Brotli q=${quality}, local; não representa transferência nem tempo de execução.`,
		...(features.length > 0 ? ['', `Features pré-strip (\`target_features\`): \`${features.join(', ')}\``] : []),
		'',
		'| Etapa | Bruto | Brotli |',
		'| --- | ---: | ---: |',
		`| Antes do strip | ${original.raw} | ${original.brotli} |`,
		`| Depois do strip | ${stripped.raw} | ${stripped.brotli} |`,
		`| Delta (depois − antes) | ${stripped.raw - original.raw} | ${stripped.brotli - original.brotli} |`,
	];

	// O Twiggy analisa o original: o strip remove nomes úteis ao diagnóstico de tamanhos.
	for (const [label, args] of [
		['Itens maiores', ['top', '-n', '20']],
		['Dominadores', ['dominators', '-r', '15']],
		['Monomorfizações', ['monos', '-m', '15', '-n', '5']],
	]) {
		const report = runTwiggy([...args, beforePath]);
		if (report.error || report.status !== 0) {
			throw new Error(`twiggy ${args[0]}: ${report.error?.message ?? (report.stderr?.trim() || report.signal || report.status)}`);
		}
		lines.push('', `### ${label}`, '', '```text', report.stdout.trimEnd(), '```');
	}

	return lines.join('\n');
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isCli) {
	const [before, after] = process.argv.slice(2);
	if (!before || !after || process.argv.length !== 4) {
		console.error('Uso: node profile-wasm.mjs antes.wasm depois.wasm');
		process.exit(2);
	}
	console.log(profileWasmFiles(before, after));
}
