// A static server for the lab, with the headers the compiler needs (cross-origin isolation).
//   /agente/  the site's files (fetch-site.mjs)      /wllama/  the inference engine (npm, or AGENTE_WLLAMA)
//   /model/   GGUF files (AGENTE_MODELS, default ./models)      /lab/  this folder
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, normalize, resolve } from 'node:path';

const here = new URL('./', import.meta.url).pathname;
const ROOTS = {
	'/agente/': `${here}site/agente/`,
	// AGENTE_WLLAMA=<dir with index.js and wasm/wllama.wasm> tries another build of the engine (a toolBox release).
	'/wllama/': `${(process.env.AGENTE_WLLAMA ?? `${here}node_modules/@wllama/wllama/esm`).replace(/\/$/, '')}/`,
	'/model/': `${(process.env.AGENTE_MODELS ?? `${here}models`).replace(/\/$/, '')}/`,
	'/lab/': here,
};
// O pacote compat precisa ter a mesma versão do motor. Um override de motor
// mantém o fallback original, a menos que o chamador também forneça o Wasm compat.
const compatWasm = process.env.AGENTE_WLLAMA_COMPAT ? resolve(process.env.AGENTE_WLLAMA_COMPAT)
	: process.env.AGENTE_WLLAMA ? null : `${here}node_modules/@wllama/wllama-compat/wasm/wllama.wasm`;
const COMPAT_URL = '/wllama/compat.wasm';
const ISOLATION_HEADERS = {
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Embedder-Policy': 'require-corp',
	'Cross-Origin-Resource-Policy': 'same-origin',
};
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.json': 'application/json' };

export function createRequestHandler({ roots = ROOTS, compatWasm: compatPath = compatWasm } = {}) {
	const mergedRoots = { ...ROOTS, ...roots };
	return (req, res) => {
		let path;
		try {
			path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
		} catch {
			return res.writeHead(400).end();
		}
		if (path === '/wllama/config.json') {
			res.writeHead(200, { ...ISOLATION_HEADERS, 'Content-Type': 'application/json' });
			return res.end(JSON.stringify({ compatWasm: compatPath ? COMPAT_URL : null }));
		}
		if (path === COMPAT_URL && !compatPath) return res.writeHead(404).end();
		const root = Object.keys(mergedRoots).find((r) => path.startsWith(r));
		const file = path === COMPAT_URL ? compatPath : root && normalize(mergedRoots[root] + path.slice(root.length));
		if (!file || (path !== COMPAT_URL && !file.startsWith(mergedRoots[root])) || !existsSync(file) || statSync(file).isDirectory()) return res.writeHead(404).end();
		res.writeHead(200, {
			'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
			'Content-Length': statSync(file).size,
			...ISOLATION_HEADERS,
		});
		createReadStream(file).pipe(res);
	};
}

export function startServer(port = 8766, options = {}) {
	const server = createServer(createRequestHandler(options));
	return new Promise((ok) => server.listen(port, '127.0.0.1', () => {
		const { port: boundPort } = server.address();
		ok({
			origin: `http://127.0.0.1:${boundPort}`,
			port: boundPort,
			close: () => {
				server.close();
				// Fecha conexões HTTP/1.1 keep-alive ociosas para encerrar o processo sem atraso.
				server.closeIdleConnections?.();
			},
		});
	}));
}

if (import.meta.url === `file://${process.argv[1]}`) console.log((await startServer()).origin);
