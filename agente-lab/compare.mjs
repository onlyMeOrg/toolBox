// node compare.mjs results/v9/q5_0 results/v11-mac/q5_0 [--seeds 1,2,3]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { PILOT_BOOK } from './recipes.mjs';
import { TASKS } from './tasks.mjs';
import { TASKS2 } from './tasks2.mjs';

const catalog = [...TASKS, ...TASKS2];
const knownIds = new Set(catalog.map(t => t.id));
// Os JSONs antigos não versionavam o catálogo. Fixar os IDs evita que novas tarefas
// contem como falhas antigas ou que duas medições igualmente truncadas sejam aceitas.
const historicalIds = new Set(`fib palindrome rle primes wordcount gcd lcm reverse_words anagram
	factorial fizzbuzz max_subarray binary_search to_binary from_roman caesar dedup merge_sorted
	capitalize balanced collatz leap_year median transpose hex_to_rgb second_largest rotate_left remove_vowels
	parse_kv running_sum count_char sum_digits gradient checker solid stripes halves border diagonal
	circle clock disc_corner ring two_discs hgrad2 box dstripes mover bouncer fall swing wedge parabola
	blend sine_bands dashed`.split(/\s+/));

const count = value => Number.isSafeInteger(value) && value >= 0;
const flag = value => typeof value === 'boolean';
const settings = {
	set: value => ['1', '2', 'all'].includes(value),
	kind: value => ['fn', 'tile', 'all'].includes(value),
	calls: value => count(value) && value > 0,
	temp: value => Number.isFinite(value) && value >= 0,
	few: flag, recipes: count, retry: count, cpu: flag,
	shard: value => value === '0/1',
};

function fail(message) {
	console.error(message);
	process.exit(2);
}

function load(file, seed, config) {
	let data;
	try {
		data = JSON.parse(readFileSync(file, 'utf8'));
	} catch (error) {
		fail(`${file}: ${error instanceof SyntaxError ? 'invalid JSON' : error.message}`);
	}
	const invalid = reason => fail(`${file}: ${reason}`);
	const { summary = {}, tasks } = data ?? {};
	if (!summary || typeof summary !== 'object' || Array.isArray(summary)) invalid('invalid summary');
	if (!Array.isArray(tasks) || !tasks.length) invalid('expected non-empty tasks');
	if ('seed' in summary && summary.seed !== seed) invalid(`expected summary.seed ${seed}`);
	const named = Object.hasOwn(summary, 'recipeBook');
	if (named && (summary.recipeBook !== PILOT_BOOK || summary.recipes !== 1)) {
		invalid('invalid recipeBook or incompatible recipes count');
	}
	const missing = ['seed', ...Object.keys(settings)].filter(key => !(key in summary));
	if (missing.length) console.error(`${file}: missing summary fields (unchecked): ${missing.join(', ')}`);
	for (const [key, valid] of Object.entries(settings)) {
		if (!(key in summary)) continue;
		const value = summary[key];
		if (!valid(value)) invalid(`invalid ${key} for complete comparison: ${value}`);
		if (key in config && value !== config[key]) invalid(`incompatible ${key}: ${value}, expected ${config[key]}`);
		config[key] = value;
	}

	// O histórico só identifica o caderno original quando registra o uso de receitas.
	if (!Object.hasOwn(summary, 'recipes')) config.missingRecipes = true;
	if (config.recipes > 0) {
		if (config.missingRecipes) invalid('missing recipes count for notebook comparison');
		const book = named ? summary.recipeBook : 'original';
		if (config.recipeBook && book !== config.recipeBook) {
			invalid(`incompatible recipeBook: ${book}, expected ${config.recipeBook}`);
		}
		config.recipeBook = book;
	}

	const results = new Map();
	for (const task of tasks) {
		if (!knownIds.has(task?.id)) invalid(`unknown task: ${task?.id}`);
		if (results.has(task.id)) invalid(`duplicate task: ${task.id}`);
		if (typeof task.pass !== 'boolean') invalid(`expected boolean pass for ${task.id}`);
		results.set(task.id, task.pass);
	}
	if ('tasks' in summary && summary.tasks !== results.size) invalid('inconsistent summary.tasks');
	if ('pass' in summary && summary.pass !== tasks.filter(t => t.pass).length) invalid('inconsistent summary.pass');
	return results;
}

function completeTasks(results, { set, kind = 'all' }) {
	// Antes de existir o segundo conjunto, a medição completa só continha o primeiro.
	const sets = set === undefined ? ['1', 'all'] : [set];
	for (const selection of sets) {
		const selected = catalog.filter(t => (selection === 'all' || String(t.set ?? 1) === selection)
			&& (kind === 'all' || t.kind === kind));
		for (const expected of [selected, selected.filter(t => historicalIds.has(t.id))]) {
			if (expected.length === results.size && expected.every(t => results.has(t.id))) return expected;
		}
	}
	fail('incomplete or invalid task catalog for set/kind');
}

function parseOptions() {
	try {
		return parseArgs({ allowPositionals: true, options: { seeds: { type: 'string', default: '1,2,3' } } });
	} catch (error) {
		fail(error.message);
	}
}

const { positionals, values } = parseOptions();
const [a, b] = positionals;
if (positionals.length !== 2) fail('usage: node compare.mjs <prefix A> <prefix B> [--seeds 1,2,3]');
const seeds = values.seeds.split(',').map(Number);
if (!seeds.every(count) || seeds.join(',') !== values.seeds || new Set(seeds).size !== seeds.length) {
	fail('expected distinct integer seeds');
}

const config = {};
let reference;
const runs = prefix => seeds.map(seed => {
	const file = `${prefix}-s${seed}.json`;
	const results = load(file, seed, config);
	reference ??= results;
	if (results.size !== reference.size || [...reference.keys()].some(id => !results.has(id))) {
		fail(`${file}: incomplete or different task IDs`);
	}
	return results;
});
const [A, B] = [runs(a), runs(b)];
const tasks = completeTasks(reference, config);
const group = t => (t.kind === 'fn' ? 'functions' : t.set !== 2 ? 'tiles, set 1' : t.needs === 'two' ? 'tiles, set 2, two ideas' : 'tiles, set 2, one idea');
const passes = (runs, id) => runs.filter(r => r.get(id)).length;

const n = seeds.length, groups = new Map();
for (const t of tasks) {
	const row = { id: t.id, a: passes(A, t.id), b: passes(B, t.id) };
	if (!groups.has(group(t))) groups.set(group(t), []);
	groups.get(group(t)).push(row);
}
console.log(`A = ${a}\nB = ${b}\nseeds ${seeds.join(', ')}: passes out of ${n}, A → B\n`);
let ta = 0, tb = 0;
for (const [name, rows] of groups) {
	const sa = rows.reduce((s, r) => s + r.a, 0), sb = rows.reduce((s, r) => s + r.b, 0), all = rows.length * n;
	ta += sa; tb += sb;
	console.log(`${name}: ${sa} → ${sb} of ${all} (${Math.round((100 * sa) / all)}% → ${Math.round((100 * sb) / all)}%)`);
	const list = (keep) => rows.filter(keep).map((r) => `${r.id} ${r.a}→${r.b}`).join(', ') || 'none';
	console.log(`  up by 2 or more:   ${list((r) => r.b - r.a >= 2)}`);
	console.log(`  down by 2 or more: ${list((r) => r.a - r.b >= 2)}`);
	console.log(`  never in either:   ${list((r) => r.a === 0 && r.b === 0)}\n`);
}
const total = tasks.length * n;
console.log(`all: ${ta} → ${tb} of ${total}`);
const both = A.reduce((count, run, i) => count + tasks.filter(t => run.get(t.id) && B[i].get(t.id)).length, 0);
console.log(`paired: ${tb - both} gains, ${ta - both} losses, ${both} both passed, ${total - ta - tb + both} both failed`);
