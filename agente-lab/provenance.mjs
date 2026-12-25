import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';

const unknown = 'unknown';
const digest = data => createHash('sha256').update(data).digest('hex');
const identity = rows => digest(JSON.stringify(rows));

function optional(read) {
	try { return read() ?? unknown; } catch { return unknown; }
}

// O servidor lê o mesmo arquivo depois. Descarta a identidade se ele mudar durante a rodada.
export async function fingerprintModel(file) {
	const stamp = () => {
		const s = statSync(file, { bigint: true });
		return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join('/');
	};
	const before = stamp();
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(file)) hash.update(chunk);
	const sha256 = hash.digest('hex');
	return () => optional(stamp) === before ? sha256 : unknown;
}

const assets = new Map([
	['/wllama/wasm/wllama.wasm', 'main'], ['/wllama/compat.wasm', 'compat'],
	['/wllama/index.js', 'index'], ['/agente/build-worker.js', 'worker'],
	['/lab/tasks.mjs', 'tasks'], ['/lab/tasks2.mjs', 'tasks2'],
]);

function hashAsset(key, bytes) {
	const result = { [key]: digest(bytes) };
	if (key === 'manifest') {
		// O manifesto declara os hashes dos arquivos gzip, antes da descompressão pelo worker.
		const files = optional(() => JSON.parse(bytes.toString('utf8')).files);
		for (const name of ['rustc', 'wild']) {
			const value = files[name]?.sha256;
			result[name] = typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value) ? value : unknown;
		}
	}
	return result;
}

// Observa apenas respostas locais específicas. Nunca pede o corpo do GGUF ao Playwright.
export function observeAssets(context, origin, model) {
	let modelSeen = false;
	const pending = [];
	context.on('response', response => {
		const url = new URL(response.url());
		if (url.origin !== origin || response.status() !== 200) return;
		if (url.pathname.startsWith('/model/')) {
			modelSeen ||= optional(() => decodeURIComponent(url.pathname)) === '/model/' + model;
			return;
		}
		const key = assets.get(url.pathname) ??
			(/^\/agente\/toolchain\/[^/]+\/manifest\.json$/.test(url.pathname) ? 'manifest' : null);
		if (!key) return;
		pending.push(response.body().then(bytes => hashAsset(key, bytes)).catch(() => ({ [key]: unknown })));
	});
	return async () => {
		const hashes = { modelSeen };
		for (const asset of await Promise.all(pending)) {
			for (const [key, value] of Object.entries(asset)) {
				hashes[key] = key in hashes && hashes[key] !== value ? unknown : value;
			}
		}
		return hashes;
	};
}

const lab = new URL('./', import.meta.url);
function packageVersion(name) {
	const path = new URL(`node_modules/@wllama/${name}/package.json`, lab);
	return optional(() => JSON.parse(readFileSync(path, 'utf8')).version);
}

export function provenance(report, modelSha256, hashes, browserVersion) {
	const variants = ['main', 'compat'].filter(key => key in hashes);
	const variant = variants.length === 1 && hashes[variants[0]] !== unknown ? variants[0] : unknown;
	const catalog = report.tasks.map(t => [t.id, t.kind, t.set]);
	const prompts = report.tasks.map(t => [t.id, t.steps[0].promptSha256]);
	return {
		version: 1, seedPolicy: report.seedPolicy, modelSha256: hashes.modelSeen ? modelSha256 : unknown,
		checkoutHead: optional(() => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: lab, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()),
		catalogSha256: identity(catalog), promptsSha256: identity(prompts),
		taskSources: { tasksSha256: hashes.tasks ?? unknown, tasks2Sha256: hashes.tasks2 ?? unknown },
		host: { platform: process.platform, arch: process.arch, hardware: unknown, browserVersion },
		runtime: {
			variant, variantEvidence: 'http-response', wasmSha256: hashes[variant] ?? unknown,
			mainSha256: hashes.main ?? unknown, compatSha256: hashes.compat ?? unknown,
			indexSha256: hashes.index ?? unknown,
			packageVersion: process.env.AGENTE_WLLAMA ? unknown : packageVersion('wllama'),
			compatPackageVersion: process.env.AGENTE_WLLAMA || process.env.AGENTE_WLLAMA_COMPAT ? unknown : packageVersion('wllama-compat'),
			backend: unknown, threads: report.threads ?? unknown, multithread: report.multi ?? unknown,
		},
		compiler: {
			tag: report.toolchainTag ?? unknown, workerSha256: hashes.worker ?? unknown,
			manifestSha256: hashes.manifest ?? unknown,
			declaredRustcGzipSha256: hashes.rustc ?? unknown, declaredWildGzipSha256: hashes.wild ?? unknown,
		},
	};
}
