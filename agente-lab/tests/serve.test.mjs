import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../serve.mjs';

const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

test('serve.mjs binds ephemeral port 0, sends COI/Wasm headers and rejects traversal/malformed URIs', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'toolbox-serve-'));
	mkdirSync(join(dir, 'wasm'), { recursive: true });
	writeFileSync(join(dir, 'wasm', 'wllama.wasm'), MINIMAL_WASM);
	const compatFile = join(dir, 'compat.wasm');
	writeFileSync(compatFile, MINIMAL_WASM);

	const server = await startServer(0, {
		roots: { '/wllama/': `${dir}/` },
		compatWasm: compatFile,
	});
	try {
		const parsed = new URL(server.origin);
		assert.ok(Number(parsed.port) > 0, `expected ephemeral port > 0, got ${server.origin}`);

		// /wllama/config.json precisa carregar cabeçalhos de isolamento cross-origin.
		const cfgRes = await fetch(`${server.origin}/wllama/config.json`);
		assert.equal(cfgRes.status, 200);
		assert.equal(cfgRes.headers.get('content-type'), 'application/json');
		assert.equal(cfgRes.headers.get('cross-origin-opener-policy'), 'same-origin');
		assert.equal(cfgRes.headers.get('cross-origin-embedder-policy'), 'require-corp');
		assert.equal(cfgRes.headers.get('cross-origin-resource-policy'), 'same-origin');
		assert.deepEqual(await cfgRes.json(), { compatWasm: '/wllama/compat.wasm' });

		// Binário .wasm deve ser entregue com MIME application/wasm e magic bytes \0asm.
		const wasmRes = await fetch(`${server.origin}/wllama/wasm/wllama.wasm`);
		assert.equal(wasmRes.status, 200);
		assert.equal(wasmRes.headers.get('content-type'), 'application/wasm');
		assert.equal(wasmRes.headers.get('cross-origin-embedder-policy'), 'require-corp');
		const wasmHead = new Uint8Array(await wasmRes.arrayBuffer()).subarray(0, 4);
		assert.deepEqual(Array.from(wasmHead), [0x00, 0x61, 0x73, 0x6d]);

		// Binário compat deve existir com MIME application/wasm.
		const compatRes = await fetch(`${server.origin}/wllama/compat.wasm`);
		assert.equal(compatRes.status, 200);
		assert.equal(compatRes.headers.get('content-type'), 'application/wasm');

		// Rota .wasm inexistente retorna 404 vazio, nunca fallback HTML SPA (<!DO).
		const missingRes = await fetch(`${server.origin}/wllama/wasm/missing.wasm`);
		assert.equal(missingRes.status, 404);
		const missingBody = await missingRes.text();
		assert.equal(missingBody, '');
		assert.ok(!missingBody.startsWith('<!DO'));

		// Tentativa de path traversal deve ser rejeitada com 404.
		const traversalRes = await fetch(`${server.origin}/lab/..%2fAGENTS.md`);
		assert.equal(traversalRes.status, 404);

		// Percent-encoding malformado deve responder 400 sem derrubar o servidor.
		const malformedRes = await fetch(`${server.origin}/lab/%E0%A4%A`);
		assert.equal(malformedRes.status, 400);

		// Servidor continua íntegro após requisição malformada.
		const healthRes = await fetch(`${server.origin}/lab/package.json`);
		assert.equal(healthRes.status, 200);
		assert.equal(healthRes.headers.get('content-type'), 'application/json');
	} finally {
		server.close();
		rmSync(dir, { recursive: true, force: true });
	}
});

test('serve.mjs advertises null compatWasm and returns 404 on /wllama/compat.wasm when disabled', async () => {
	const server = await startServer(0, { compatWasm: null });
	try {
		const cfgRes = await fetch(`${server.origin}/wllama/config.json`);
		assert.equal(cfgRes.status, 200);
		assert.deepEqual(await cfgRes.json(), { compatWasm: null });

		const compatRes = await fetch(`${server.origin}/wllama/compat.wasm`);
		assert.equal(compatRes.status, 404);
	} finally {
		server.close();
	}
});
