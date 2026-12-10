// Collects real mistakes of a model on the training variants, for repair examples (selfrepair.html).
//   node data/selfrepair.mjs --model agente-v8-q5_0.gguf [--n 600] [--seed 1] [--temp 0.3] [--out data/out/selfrepair.jsonl]
// Needs `npm run site` and the variants (variants-gen.mjs). The measuring tasks are never asked: only the
// variants of out/variants.jsonl and out/compose.jsonl are, and never the ones kept out (index % 7 == 6).
// One JSON object per line, for each failed answer: { id, template, ask, broken, stage, why }, where
// stage and why are what the loop (lab.html) would say in a repair request. The summary goes next to it.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadPlaywright } from '../browser.mjs';
import { startServer } from '../serve.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const model = opt('model');
const models = (process.env.AGENTE_MODELS ?? new URL('../models', import.meta.url).pathname).replace(/\/$/, '');
if (!model || !existsSync(`${models}/${model}`)) { console.error(`model not found: ${models}/${model ?? '<--model file.gguf>'}`); process.exit(2); }
const query = new URLSearchParams({ model, n: opt('n', '600'), seed: opt('seed', '1'), temp: opt('temp', '0.3') });
const out = opt('out', 'data/out/selfrepair.jsonl');

const server = await startServer(+opt('port', '8768'));
const browser = await loadPlaywright().chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => { if (/^\d+\/\d+ /.test(m.text()) || m.text().includes('skipped')) console.log(m.text().slice(0, 240)); });
await page.goto(`${server.origin}/lab/data/selfrepair.html?${query}`);
await page.waitForFunction(() => window.R?.done, null, { timeout: 12 * 3600_000 });
const R = await page.evaluate(() => window.R);
await browser.close();
server.close();

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, R.rows.map((r) => JSON.stringify(r)).join('\n') + (R.rows.length ? '\n' : ''));
const by = (rows, key) => Object.fromEntries(Object.entries(Object.groupBy(rows, key)).map(([k, v]) => [k, v.length]));
const gens = R.judged.filter((j) => j.genMs);
const summary = {
	model, n: +query.get('n'), seed: +query.get('seed'), temp: +query.get('temp'), toolchain: R.toolchain,
	asked: gens.length, failed: R.rows.length, byStage: by(R.judged, (j) => j.stage),
	failedByTemplate: by(R.rows, (r) => r.template), passedAfterAutofix: R.judged.filter((j) => j.stage === 'pass' && j.autofixes).length,
	secondsPerRequest: +(gens.reduce((n, j) => n + j.genMs, 0) / 1000 / Math.max(1, gens.length)).toFixed(1),
};
writeFileSync(out.replace(/\.jsonl$/, '.summary.json'), JSON.stringify(summary, null, '\t') + '\n');
console.log(JSON.stringify(summary, null, 1));
