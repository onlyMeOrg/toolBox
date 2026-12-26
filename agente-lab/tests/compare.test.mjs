import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { TASKS } from '../tasks.mjs';
import { TASKS2 } from '../tasks2.mjs';

const compare = (...args) => spawnSync(process.execPath, ['compare.mjs', ...args],
	{ cwd: new URL('../', import.meta.url), encoding: 'utf8' });

function fixtures(t) {
	const dir = mkdtempSync(join(tmpdir(), 'compare-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const write = (name, data) => writeFileSync(join(dir, name + '.json'),
		typeof data === 'string' ? data : JSON.stringify(data));
	const run = () => ({
		summary: { seed: 1, set: '1', kind: 'tile', calls: 1, temp: 0.3, shard: '0/1', few: false, recipes: 0, retry: 0 },
		tasks: TASKS.filter(t => t.kind === 'tile').map(({ id }) => ({ id, pass: false })),
	});
	write('a-s1', run());
	write('b-s1', run());
	return { run, write, check: (seeds = '1') => compare(join(dir, 'a'), join(dir, 'b'), '--seeds', seeds) };
}

function rejected(result, reason) {
	assert.equal(result.status, 2, result.stderr);
	assert.match(result.stderr, reason);
	assert.equal(result.stdout, '');
}

test('historical v9 and v11 count measured pairs only', () => {
	const result = compare('results/v9/q5_0', 'results/v11-mac/q5_0');
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /tiles, set 2, two ideas: 1 → 1 of 18 /);
	assert.doesNotMatch(result.stdout, /radial_glow|batched_linear_update|dynamic_growth_safety/);
	assert.match(result.stdout, /all: 75 → 79 of 168/);
	assert.match(result.stdout, /paired: 25 gains, 21 losses, 54 both passed, 68 both failed/);
});

test('reject malformed records before printing a comparison', t => {
	const { run, write, check } = fixtures(t);
	write('b-s1', '{"tasks":[');
	rejected(check(), /b-s1.json.*JSON/);
	for (const [edit, reason] of [
		[r => r.tasks.pop(), /incomplete/],
		[r => r.tasks.push(r.tasks[0]), /duplicate/],
		[r => r.tasks[0].id = 'unknown-id', /unknown/],
		[r => r.tasks[0].pass = 'false', /pass/],
		[r => r.summary.seed = 2, /seed/],
		[r => r.summary.tasks = 1, /tasks/],
		[r => r.summary.pass = 1, /pass/],
	]) {
		const data = run();
		edit(data);
		write('b-s1', data);
		rejected(check(), reason);
	}
});

test('reject mismatched configuration, repeated seeds and identical partial runs', t => {
	const { run, write, check } = fixtures(t);
	rejected(check('1,1'), /seed/);
	for (const [key, value] of Object.entries({
		set: 'all', kind: 'all', calls: 3, temp: 0, retry: 2, shard: '0/2', few: true, recipes: 2,
	})) {
		const data = run();
		data.summary[key] = value;
		write('b-s1', data);
		rejected(check(), new RegExp(key));
	}
	const partial = run();
	partial.tasks.pop();
	for (const name of ['a-s1', 'b-s1']) write(name, partial);
	rejected(check(), /incomplete/);
});

test('match by ID across seeds and compare known values even if the first is missing', t => {
	const { run, write, check } = fixtures(t);
	const first = run();
	delete first.summary.retry;
	write('a-s1', first);
	const next = run();
	next.summary.seed = 2;
	next.tasks[0].pass = true;
	write('a-s2', next);
	next.tasks[1].pass = true;
	next.tasks.reverse();
	write('b-s2', next);
	const result = check('1,2');
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stderr, /a-s1.json.*retry/);
	assert.match(result.stdout, /paired: 1 gains, 0 losses, 1 both passed/);
	next.summary.retry = 2;
	write('b-s2', next);
	rejected(check('1,2'), /retry/);
});

test('accept the complete current catalog and historical set 1 without set metadata', t => {
	const { run, write, check } = fixtures(t);
	const data = run();
	data.summary.set = data.summary.kind = 'all';
	data.tasks = [...TASKS, ...TASKS2].map(({ id }) => ({ id, pass: true }));
	for (const name of ['a-s1', 'b-s1']) write(name, data);
	const result = check();
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes('of ' + data.tasks.length + '\n'));
	const historical = compare('results/ruido/v1', 'results/ruido/v2');
	assert.equal(historical.status, 0, historical.stderr);
	assert.match(historical.stderr, /set/);
	assert.match(historical.stdout, /of 123\b/);
});

test('reject invalid settings even when both runs agree', t => {
	const { run, write, check } = fixtures(t);
	for (const [key, value] of Object.entries({ calls: 0, temp: null, retry: -1, shard: '0/2', few: 'false' })) {
		const data = run();
		data.summary[key] = value;
		for (const name of ['a-s1', 'b-s1']) write(name, data);
		rejected(check(), new RegExp(key));
	}
	rejected(compare('a', 'b', '--seeds'), /seeds/);
});

test('recipe count alone cannot identify the notebook across models or seeds', t => {
	const { run, write, check } = fixtures(t);
	const data = run();
	Object.assign(data.summary, { set: 'all', kind: 'all', recipes: 1 });
	data.tasks = [...TASKS, ...TASKS2].map(({ id }) => ({ id, pass: false }));
	write('a-s1', data);
	data.tasks[0].pass = true;
	write('b-s1', data);
	assert.match(check().stdout, /all: 0 → 1 of 59/);
	data.summary.recipeBook = 'rust-wasm-v1';
	write('b-s1', data);
	rejected(check(), /recipeBook/);
	write('a-s1', data);
	assert.equal(check().status, 0);
	data.summary.seed = 2;
	delete data.summary.recipeBook;
	for (const name of ['a-s2', 'b-s2']) write(name, data);
	rejected(check('1,2'), /recipeBook/);
});

test('invalid, absent and inactive recipe settings remain distinct', t => {
	const { run, write, check } = fixtures(t);
	const data = run();
	data.summary.recipes = 1;
	for (const recipeBook of ['unknown', 'typo', '', null, false, 1]) {
		data.summary.recipeBook = recipeBook;
		for (const name of ['a-s1', 'b-s1']) write(name, data);
		rejected(check(), /recipeBook/);
	}
	data.summary.recipeBook = 'rust-wasm-v1';
	data.summary.recipes = 0;
	write('a-s1', data);
	rejected(check(), /recipeBook/);
	delete data.summary.recipes;
	write('a-s1', data);
	rejected(check(), /recipeBook/);
	delete data.summary.recipeBook;
	write('a-s1', data);
	data.summary.recipes = 1;
	write('b-s1', data);
	rejected(check(), /recipes/);
});

test('the general comparator accepts v2 with itself and rejects v1 vs v2', t => {
	const { run, write, check } = fixtures(t);
	const data = run();
	Object.assign(data.summary, { recipes: 1, recipeBook: 'rust-wasm-v2' });
	for (const name of ['a-s1', 'b-s1']) write(name, data);
	assert.equal(check().status, 0);
	data.summary.recipeBook = 'rust-wasm-v1';
	write('b-s1', data);
	rejected(check(), /incompatible recipeBook/);
});
