import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PILOT_BOOK, RGB_BOOK, PALETTE_BOOK, STRUCTURE_BOOK, PILOT_MAX_BYTES, isPilotBook, pick } from './recipes.mjs';
import { chatml, recipesText, TILE_NOTE } from './prompt.mjs';
import { TASKS, TILE_HEAD, TILE_TAIL } from './tasks.mjs';
import { TASKS2 } from './tasks2.mjs';
import { plan } from './pilot-plan.mjs';

const settings = { calls: 1, seed: 1, temp: 0.3, set: 'all', kind: 'tile', few: false, cpu: true,
	retry: 0, retries: 0, shard: '0/1', tasks: plan.length };
const sha = text => createHash('sha256').update(text).digest('hex');
const identity = rows => sha(JSON.stringify(rows));
const metric = n => Number.isFinite(n) && n >= 0 ? n : null;

function check(ok, field) {
	if (!ok) throw new Error('Piloto incompatível ou incompleto em ' + field);
}

function validate({ summary, tasks, provenance: p }, enabled) {
	for (const [key, value] of Object.entries(settings)) check(summary[key] === value, key);
	check(summary.recipes === Number(enabled) && (enabled ? isPilotBook(summary.recipeBook) : summary.recipeBook === undefined), 'receitas');
	check(tasks.length === plan.length && summary.pass === tasks.filter(t => t.pass).length, 'totais');
	check(p.version === 1 && p.seedPolicy === 'legacy-global-counter-v1', 'política de sementes');
	check(/^[a-f0-9]{40}$/.test(p.checkoutHead), 'commit');
	check(['main', 'compat'].includes(p.runtime?.variant), 'variante Wasm');
	check(Number.isSafeInteger(p.runtime.threads) && p.runtime.threads > 0, 'threads');
	for (const [i, [id, recipe]] of plan.entries()) {
		const task = tasks[i], step = task.steps[0];
		const reference = [...TASKS, ...TASKS2].find(t => t.id === id);
		check(task.id === id && task.kind === 'tile' && task.set === (reference.set ?? 1), id);
		check(typeof task.pass === 'boolean' && task.modelCalls === 1 && step.what === 'write'
			&& task.steps.slice(1).every(s => s.what === 'autofix'), id + ' / tentativas');
		check(step.effectiveSeed === 1002 + i && step.temperature === settings.temp, id + ' / amostragem');
		const chosen = enabled ? pick(reference.ask, 'tile', 1, summary.recipeBook) : [];
		const suffix = summary.recipeBook === PILOT_BOOK ? '' :
			summary.recipeBook === PALETTE_BOOK && recipe === 'rw_offset' ? '_rgb_palette' : '_rgb';
		const expected = enabled && recipe ? [recipe + suffix] : [];
		check(JSON.stringify(chosen.map(r => r.id)) === JSON.stringify(expected)
			&& JSON.stringify(enabled ? task.recipes : task.recipes ?? []) === JSON.stringify(expected), id + ' / receita');
		const prompt = chatml(recipesText(chosen, TILE_TAIL) + reference.ask + TILE_NOTE, TILE_HEAD);
		check(step.promptSha256 === sha(prompt), id + ' / prompt');
		check(Buffer.byteLength(prompt) <= PILOT_MAX_BYTES && (step.promptTokens == null ||
			(Number.isSafeInteger(step.promptTokens) && step.promptTokens > 0 && step.promptTokens + 600 <= 4096)), id + ' / contexto');
	}
	check(p.catalogSha256 === identity(tasks.map(t => [t.id, t.kind, t.set])), 'catálogo');
	check(p.promptsSha256 === identity(tasks.map(t => [t.id, t.steps[0].promptSha256])), 'prompts');
}

export function comparePilot(a, b) {
	const paired = [PALETTE_BOOK, STRUCTURE_BOOK].includes(b.summary.recipeBook);
	if (paired) check(a.summary.recipeBook === RGB_BOOK, 'referência v2');
	validate(a, paired);
	validate(b, true);
	const read = (run, path) => path.split('.').reduce((obj, key) => obj?.[key], run.provenance);
	const known = value => (typeof value === 'string' && value.trim() !== '' && value !== 'unknown') || Number.isFinite(value);
	const verified = {}, unverified = [];
	for (const key of ['checkoutHead', 'modelSha256', 'catalogSha256', 'taskSources.tasksSha256', 'taskSources.tasks2Sha256',
		'runtime.variant', 'runtime.wasmSha256', 'runtime.indexSha256', 'runtime.threads', 'compiler.tag',
		'compiler.manifestSha256', 'compiler.workerSha256', 'host.platform', 'host.arch', 'host.browserVersion',
		'runtime.backend', 'host.hardware']) {
		const x = read(a, key), y = read(b, key);
		if (['runtime.backend', 'host.hardware'].includes(key) && (!known(x) || !known(y))) {
			unverified.push(key);
			continue;
		}
		check(known(x) && x === y, key);
		if (key.endsWith('Sha256')) check(/^[a-f0-9]{64}$/.test(x), key);
		verified[key] = x;
	}
	const pairs = plan.map(([id], i) => {
		const tasks = [a.tasks[i], b.tasks[i]];
		const values = key => tasks.map(t => metric(t.steps[0][key]));
		return { id, receita: tasks[1].recipes[0] ?? null, semente: tasks[0].steps[0].effectiveSeed, passou: tasks.map(t => t.pass),
			tokensPrompt: values('promptTokens'), tokensGerados: values('tokens'), ms: values('genMs') };
	});
	const changed = pass => pairs.filter(r => r.passou[0] !== pass && r.passou[1] === pass).map(r => r.id);
	return {
		variavel: [paired ? RGB_BOOK : 'sem receitas', b.summary.recipeBook], configuracao: settings, verificados: verified, naoVerificados: unverified,
		promptsSha256: [a.provenance.promptsSha256, b.provenance.promptsSha256],
		controles: pairs.filter((r, i) => a.tasks[i].steps[0].promptSha256 === b.tasks[i].steps[0].promptSha256).map(r => r.id), ganhos: changed(true), perdas: changed(false), pares: pairs,
	};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	try {
		const files = process.argv.slice(2);
		if (files.length !== 2) throw new Error('Uso: node recipe-pilot.mjs A.json B.json');
		const [a, b] = files.map(file => JSON.parse(readFileSync(file, 'utf8')));
		console.log(JSON.stringify(comparePilot(a, b), null, 2));
	} catch (error) {
		console.error(error.message);
		process.exitCode = 2;
	}
}
