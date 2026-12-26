import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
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

function occupyPortIfFree(t, port) {
	return new Promise((resolve, reject) => {
		const blocker = createServer();
		const onError = (err) => {
			if (err.code === 'EADDRINUSE') return resolve();
			reject(err);
		};
		blocker.once('error', onError);
		blocker.listen(port, '127.0.0.1', () => {
			blocker.off('error', onError);
			t.after(() => new Promise((done) => blocker.close(done)));
			resolve();
		});
	});
}

test('headless runners bind ephemeral port 0 even when ports 8766-8768 are occupied', async (t) => {
	for (const port of [8766, 8767, 8768]) await occupyPortIfFree(t, port);

	const dir = mkdtempSync(join(tmpdir(), 'toolbox-runners-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	mkdirSync(join(dir, 'data'), { recursive: true });
	const source = (name) => new URL(`../${name}`, import.meta.url);
	const local = (name) => join(dir, name);

	for (const name of ['serve.mjs', 'run.mjs', 'verify.mjs', 'provenance.mjs', 'recipes.mjs', 'tasks.mjs', 'data/gen.mjs', 'data/variants-gen.mjs', 'data/selfrepair.mjs']) {
		copyFileSync(source(name), local(name));
	}
	writeFileSync(local('data/seeds.mjs'), 'export const SEEDS = [];\n');
	for (const html of ['lab.html', 'verify.html', 'data/gen.html', 'data/variants.html', 'data/selfrepair.html']) {
		writeFileSync(local(html), '<!doctype html><title>stub</title>');
	}
	writeFileSync(local('fixture.gguf'), Buffer.alloc(32, 7));
	writeFileSync(local('browser.mjs'), `import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
const blocked = new Set([8766, 8767, 8768]);
const page = {
	on() {},
	context: () => new EventEmitter(),
	async goto(url) {
		const port = Number(new URL(url).port);
		assert.ok(port > 0 && !blocked.has(port), \`expected ephemeral port outside 8766-8768, got \${url}\`);
		const res = await fetch(url);
		assert.equal(res.status, 200);
		assert.equal(res.headers.get('cross-origin-embedder-policy'), 'require-corp');
		await res.text();
		globalThis.window = {
			R: {
				done: true,
				seedPolicy: 'legacy-global-counter-v1',
				loadMs: 1,
				toolchain: 'mock',
				tasks: [{ id: 'fib', kind: 'fn', set: 1, pass: true, modelCalls: 1, autofixes: 0, steps: [{ what: 'write', genMs: 10, tokens: 5, promptSha256: '${'a'.repeat(64)}' }] }],
				rows: [{ id: 'v_disc:0', template: 'disc', ok: true, stage: 'compile' }],
				seeds: [],
				dropped: [],
				judged: [{ stage: 'pass', genMs: 10 }],
			},
		};
	},
	waitForFunction: async (fn) => assert.ok(fn()),
	evaluate: async (fn) => fn(),
};
export const loadPlaywright = () => ({
	chromium: {
		launch: async () => ({ newPage: async () => page, close() {}, version: () => 'mock' }),
	},
});
`);

	const cases = [
		['verify.mjs'],
		['run.mjs', '--model', 'fixture.gguf', '--out', 'out/run.json'],
		['data/gen.mjs', '--out', 'out/pairs.jsonl'],
		['data/variants-gen.mjs', '--out', 'out/variants.jsonl'],
		['data/selfrepair.mjs', '--model', 'fixture.gguf', '--out', 'out/selfrepair.jsonl'],
	];
	for (const args of cases) {
		const result = spawnSync(process.execPath, args, {
			cwd: dir,
			encoding: 'utf8',
			env: { PATH: process.env.PATH, AGENTE_MODELS: dir },
		});
		assert.equal(result.status, 0, `${args[0]} failed:\n${result.stderr}\n${result.stdout}`);
	}
});
