// Runs the agent's loop over the measuring set in headless Chromium and writes the result.
//   node run.mjs --model qwen2.5-coder-0.5b-instruct-q4_0.gguf [--calls 3] [--only id,id]
//                [--cpu] [--shard 0/4] [--seed 1 --temp 0.3] [--retry 2] [--few] [--set 1|2|all] [--kind fn|tile] [--recipes 2] [--colours] [--out results/name.json]
// The model is a GGUF file in ./models (or AGENTE_MODELS). Needs `npm install` and `npm run site`.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadPlaywright } from './browser.mjs';
import { pilotError } from './recipes.mjs';
import { startServer } from './serve.mjs';
import { fingerprintModel, observeAssets, provenance } from './provenance.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const model = opt('model');
const models = (process.env.AGENTE_MODELS ?? new URL('./models', import.meta.url).pathname).replace(/\/$/, '');
if (!model || !existsSync(`${models}/${model}`)) {
	console.error(`model not found: ${models}/${model ?? '<--model file.gguf>'}\nFor the base model:\n  curl -L -o ${models}/qwen2.5-coder-0.5b-instruct-q4_0.gguf https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-0.5b-instruct-q4_0.gguf`);
	process.exit(2);
}
const query = new URLSearchParams({ model, calls: opt('calls', '3') });
const modes = ['--review','--transfer','--visual','--curves','--grammar','--mapping','--mapping-probe'].filter(flag=>args.includes(flag));
if (modes.length>1) throw new Error('Escolha apenas um conjunto.');
if (modes.length) query.set('transfer', modes[0]==='--transfer'?'1':modes[0].slice(2));
if (args.includes('--parity')) query.set('parity', opt('parity'));
if (opt('only')) query.set('only', opt('only'));
if (opt('shard')) query.set('shard', opt('shard'));
if (opt('seed')) query.set('seed', opt('seed'));
if (opt('temp')) query.set('temp', opt('temp'));
for (const name of ['set', 'kind', 'recipes', 'retry']) if (opt(name)) query.set(name, opt(name));
if (args.includes('--few')) query.set('few', '1');
if (args.includes('--colours')) query.set('colours', '1');
if (args.includes('--cpu')) query.set('cpu', '1');
for (const [i, arg] of args.entries()) {
	if (arg === '--recipe-book') query.append('recipeBook', args[i + 1] ?? '');
	if (arg.startsWith('--recipe-book=')) query.append('recipeBook', arg.slice('--recipe-book='.length));
}
if (args.includes('--palette-pilot')) query.set('palettePilot', '1');
if (query.has('recipeBook') || query.has('palettePilot')) {
	const error = pilotError(query);
	if (error) { console.error(error); process.exit(2); }
}
if (query.has('transfer')) {
	const { checkConfig } = await import('./transfer.mjs');
	checkConfig(query);
	if (!opt('out')) throw new Error('Informe --out.');
}
if (query.has('parity')) {
	const { checkConfig } = await import('./parity.mjs');
	try { checkConfig(query); } catch (error) { console.error(error.message); process.exit(2); }
	if (!opt('out')) { console.error('Informe --out.'); process.exit(2); }
}
const out = opt('out', `results/${model.replace(/\.gguf$/, '')}${opt('shard') ? `-${opt('shard').replace('/', 'of')}` : ''}.json`);

const modelHash = await fingerprintModel(`${models}/${model}`);
const server = await startServer(0);
const browser = await loadPlaywright().chromium.launch({ args: ['--mute-audio'] });
const page = await browser.newPage();
const getAssets = observeAssets(page.context(), server.origin, model);
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => { if (/ \| (pass|compile|test|run|wrong) \| /.test(m.text())) console.log(m.text().slice(0, 200)); });
await page.goto(`${server.origin}/lab/lab.html?${query}`);
await page.waitForFunction(() => window.R?.done, null, { timeout: 6 * 3600_000 });
const R = await page.evaluate(() => window.R);
const metadata = R.error ? null : provenance(R, modelHash(), await getAssets(), browser.version());
await browser.close();
server.close();
if (R.error) { console.error(R.error); process.exit(2); }

const gens = R.tasks.flatMap((t) => t.steps.filter((s) => s.genMs));
const tokens = gens.reduce((n, s) => n + (s.tokens ?? 0), 0);
const seconds = gens.reduce((n, s) => n + s.genMs, 0) / 1000;
const count = (f) => R.tasks.filter(f).length;
const summary = {
	...(query.has('recipeBook') && { recipeBook: query.get('recipeBook') }),
	model, calls: +query.get('calls'), seed: +(query.get('seed') ?? 0), temp: +(query.get('temp') ?? 0), few: query.has('few'), colours: query.has('colours'), set: query.get('set') ?? '1', kind: query.get('kind') ?? 'all', recipes: +(query.get('recipes') ?? 0), retry: +(query.get('retry') ?? 0), shard: query.get('shard') ?? '0/1',
	tasks: R.tasks.length, pass: count((t) => t.pass), cpu: query.has('cpu'), firstTry: count((t) => t.pass && t.modelCalls === 1 && t.autofixes === 0),
	passFn: count((t) => t.pass && t.kind === 'fn'), fn: count((t) => t.kind === 'fn'),
	passTile: count((t) => t.pass && t.kind === 'tile'), tile: count((t) => t.kind === 'tile'),
	passSet2: count((t) => t.pass && t.set === 2), set2: count((t) => t.set === 2),
	retries: R.tasks.reduce((n, t) => n + (t.retries ?? 0), 0),
	tokensPerSecond: +(tokens / seconds).toFixed(1), secondsPerTask: +(seconds / R.tasks.length).toFixed(1), loadMs: Math.round(R.loadMs),
};
if (R.mapping) {
	// A unidade de acerto aqui é o par, não uma tarefa individual.
	for (const key of ['pass','firstTry','fn','passFn','tile','passTile','set2','passSet2']) delete summary[key];
	summary.mapping = R.mapping;
}
if (R.grammarCheck) summary.grammarCheck = R.grammarCheck;
if (query.has('transfer')) summary.transfer = query.get('transfer')==='1'?1:query.get('transfer');
if (query.has('parity')) summary.parity = query.get('parity');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ summary, provenance: metadata, tasks: R.tasks }, null, '\t') + '\n');
console.log(JSON.stringify(summary));
if (!R.mapping) console.log(`passed ${summary.pass} of ${summary.tasks} (fn ${summary.passFn}/${summary.fn}, tile ${summary.passTile}/${summary.tile}); written to ${out}`);
