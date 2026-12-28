// Somente no diretório temporário do teste. Não há navegador, compilador ou execução da resposta.
import { createHash, webcrypto } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { writeFileSync } from 'node:fs';

const context = new EventEmitter();
const calls = [];
let judged = 0;
const mode = process.env.SCENARIO;
const failFirst = mode === 'repair' || mode === 'retry';
class FakeWorker {
	postMessage({ type, id }) {
		const emit = data => this.onmessage({ data });
		if (type === 'load') return emit({ type: 'ready' });
		if (mode === 'curves') return emit({type:'error',id,text:'compile fixture'});
		emit({ type: 'done', stage: 'compile', id, runs: true, code: 0 });
		emit({ type: 'done', stage: 'run', id, code: failFirst && judged++ === 0 ? 1 : 0 });
	}
}

const engine = {
	loadModel: async () => {},
	getNumThreads: () => mode === 'missing' ? undefined : 3,
	isMultithread: () => mode !== 'missing',
	createCompletion: async ({ seed, temperature, prompt }) => {
		calls.push({ seed, temperature, hash: createHash('sha256').update(prompt).digest('hex') });
		const text = mode === 'retry' && calls.length === 2 ? 'stub-1' : 'stub-' + calls.length;
		return { choices: [{ text }] };
	},
};

const page = {
	on() {},
	context: () => context,
	async goto(url) {
		const location = new URL(url);
		const respond = (path, body, status = 200) => context.emit('response', {
			url: () => location.origin + path, status: () => status,
			body: async () => {
				if (path.startsWith('/model/')) process.exit(3);
				if (body === null) throw new Error('unavailable');
				return Buffer.from(body);
			},
		});
		if (mode !== 'missing') respond('/model/fixture.gguf', 'must not read');
		if (mode === 'changed') writeFileSync('fixture.gguf', 'changed');
		if (mode !== 'missing') {
			respond('/wllama/index.js', 'index');
			respond('/agente/build-worker.js', 'worker');
			respond('/agente/toolchain/mock/manifest.json', JSON.stringify({ files: {
				rustc: { sha256: 'a'.repeat(64) }, wild: { sha256: 'invalid' },
			} }));
			respond('/wllama/wasm/wllama.wasm', 'main', mode === 'compat' ? 404 : 200);
			if (mode === 'compat' || mode === 'both') respond('/wllama/compat.wasm', 'compat');
		} else respond('/wllama/wasm/wllama.wasm', null);
		globalThis.crypto ??= webcrypto;
		Object.assign(globalThis, {
			location, window: {}, document: { getElementById: () => ({ textContent: '' }) },
			Worker: FakeWorker, engine,
			fetch: async () => ({ json: async () => ({ tag: 'mock' }), blob: async () => new Blob() }),
		});
		await import('./lab.mjs');
		writeFileSync('calls.json', JSON.stringify(calls));
	},
	waitForFunction: async fn => { if (!fn()) throw new Error('lab did not finish'); },
	evaluate: async fn => fn(),
};

export const loadPlaywright = () => ({ chromium: {
	launch: async ({ args }) => {
		if (!args.includes('--mute-audio')) throw new Error('expected muted Chromium');
		return { newPage: async () => page, close() {}, version: () => 'mock' };
	},
} });
