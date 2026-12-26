import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { RECIPES, pick } from '../recipes.mjs';
import { chatml, TILE_NOTE, recipesText } from '../prompt.mjs';
import { TASKS, TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { TASKS2 } from '../tasks2.mjs';

const book = 'rust-wasm-v1';
const tasks = [...TASKS, ...TASKS2];
const selected = {
	checker: 'rw_offset', border: 'rw_offset', disc_corner: 'rw_offset',
	batched_linear_update: 'rw_rgba', dynamic_growth_safety: 'rw_rgba',
};
const sha = text => createHash('sha256').update(text).digest('hex');

test('the original notebook keeps its ranking and the pilot only adds relevant examples', () => {
	const original = { border: 'r_outline', disc_corner: 'r_dist', batched_linear_update: 'r_move', dynamic_growth_safety: 'r_move' };
	for (const task of tasks) {
		const standard = pick(task.ask, task.kind, 3);
		assert.ok(standard.every(r => !r.book));
		if (original[task.id]) assert.equal(standard[0].id, original[task.id]);
		const chosen = pick(task.ask, task.kind, 1, book);
		const expected = selected[task.id];
		assert.deepEqual(chosen.map(r => r.id), expected ? [expected] : [], task.id);
		const example = recipesText(chosen, TILE_TAIL);
		if (!expected) assert.equal(example, '');
		else {
			assert.doesNotMatch(example, /unsafe|extern crate|Vec::|vec!|wasm_bindgen|JSPI|OPFS|--target|fn main/);
			assert.ok(Buffer.byteLength(chatml(example + task.ask + TILE_NOTE, TILE_HEAD)) <= 3000);
		}
	}
	assert.deepEqual(pick('RGBA buffer', 'fn', 1, book), []);
	assert.deepEqual(pick('RGBA buffer', 'tile', 0, book), []);
	assert.deepEqual(pick('a blue spiral', 'tile', 1, book), []);
	assert.equal(RECIPES.filter(r => r.book === book).length, 2);
});

const ids = ['solid', 'border', 'disc_corner', 'ring', 'batched_linear_update', 'dynamic_growth_safety'];
const hash = obj => sha(JSON.stringify(obj));
function fixture(enabled, recipeBook = book) {
	const rows = ids.map((id, i) => {
		const task = tasks.find(t => t.id === id);
		const recipes = enabled ? pick(task.ask, 'tile', 1, recipeBook) : [];
		const prompt = chatml(recipesText(recipes, TILE_TAIL) + task.ask + TILE_NOTE, TILE_HEAD);
		const step = { what: 'write', temperature: 0.3, effectiveSeed: 1002 + i,
			promptSha256: sha(prompt), promptTokens: 400 + recipes.length * 100, genMs: 10, tokens: 20 };
		return { id, set: task.set ?? 1, kind: 'tile', pass: enabled ? i === 1 : i === 2,
			modelCalls: 1, ...(enabled && { recipes: recipes.map(r => r.id) }), steps: [step] };
	});
	const digest = sha('fixture');
	return {
		summary: { seed: 1, temp: 0.3, calls: 1, retry: 0, retries: 0, set: 'all', kind: 'tile', few: false,
			shard: '0/1', cpu: true, tasks: 6, pass: 1, recipes: +enabled, ...(enabled && { recipeBook }) },
		provenance: { version: 1, seedPolicy: 'legacy-global-counter-v1', modelSha256: digest, checkoutHead: 'a'.repeat(40),
			catalogSha256: hash(rows.map(t => [t.id, t.kind, t.set])),
			promptsSha256: hash(rows.map(t => [t.id, t.steps[0].promptSha256])),
			taskSources: { tasksSha256: digest, tasks2Sha256: digest },
			runtime: { variant: 'main', wasmSha256: digest, indexSha256: digest, threads: 4, backend: 'unknown' },
			host: { platform: 'fixture', arch: 'fixture', browserVersion: 'fixture', hardware: 'unknown' },
			compiler: { workerSha256: digest, manifestSha256: digest, tag: 'fixture' } },
		tasks: rows,
	};
}

test('report attributes only the intended prompts and includes losses, controls and missing metrics', async () => {
	const { comparePilot } = await import('../recipe-pilot.mjs');
	const a = fixture(false), b = fixture(true);
	delete b.tasks[1].steps[0].tokens;
	const report = comparePilot(a, b);
	assert.deepEqual(report.ganhos, ['border']);
	assert.deepEqual(report.perdas, ['disc_corner']);
	assert.deepEqual(report.controles, ['solid', 'ring']);
	assert.deepEqual(report.pares[1].tokensGerados, [20, null]);
	assert.deepEqual(report.pares[1].tokensPrompt, [400, 500]);
	assert.deepEqual(report.pares[1].ms, [10, 10]);
	assert.ok(report.naoVerificados.includes('runtime.backend'));
});

test('a missing identity is never a match, even on both sides', async () => {
	const { comparePilot } = await import('../recipe-pilot.mjs');
	for (const change of [
		(a, b) => { a.provenance.modelSha256 = b.provenance.modelSha256 = 'unknown'; },
		(a, b) => { delete a.provenance.runtime.wasmSha256; delete b.provenance.runtime.wasmSha256; },
		(a, b) => { a.provenance.runtime.threads = b.provenance.runtime.threads = 0; },
		(a, b) => { a.provenance.runtime.variant = b.provenance.runtime.variant = 'unconfirmed'; },
		(a, b) => b.provenance.runtime.indexSha256 = sha('other'),
		(a, b) => b.tasks.reverse(),
		(a, b) => b.tasks[0].steps[0].effectiveSeed++,
		(a, b) => b.tasks[0].steps[0].promptSha256 = sha('changed control'),
		(a, b) => b.tasks[1].steps[0].promptSha256 = a.tasks[1].steps[0].promptSha256,
		(a, b) => b.tasks[1].steps[0].promptTokens = 3497,
		(a, b) => b.summary.calls++,
		(a, b) => b.summary.recipes = 0,
		(a, b) => delete b.summary.recipeBook,
	]) {
		const a = fixture(false), b = fixture(true);
		change(a, b);
		assert.throws(() => comparePilot(a, b));
	}
});

test('pilot retrieval distinguishes buffer and coordinate requests from unrelated English prompts', () => {
	for (const [ask, expected] of [
		['Update the existing RGBA buffer without allocating.', 'rw_rgba'],
		['Reuse a pixel buffer for each frame.', 'rw_rgba'],
		['Shift the origin by an offset of seven columns.', 'rw_offset'],
		['Keep the marks within bounds.', 'rw_offset'],
		['Draw a memory game with four cards.', null],
		['Use copper and plum for a repeating stitch.', null],
		['Make a violet texture and fade it with time.', null],
	]) {
		assert.deepEqual(pick(ask, 'tile', 1, book).map(r => r.id), expected ? [expected] : [], ask);
	}
	assert.throws(() => pick('Reuse the RGBA buffer.', 'tile', 1, 'typo'), /recipeBook/);
});

test('pilot checks the requested book and the complete UTF-8 prompt before generation', async () => {
	const { pilotError } = await import('../recipes.mjs');
	const valid = new URLSearchParams({ recipeBook: book, calls: '1', recipes: '1' });
	assert.equal(pilotError(valid, 'é'.repeat(1500)), undefined);
	assert.match(pilotError(valid, 'é'.repeat(1501)), /3000/);
	for (const extra of [{ recipeBook: '' }, { recipeBook: 'unknown' }, { recipes: '0' }, { calls: '2' }, { few: '1' }]) {
		const query = new URLSearchParams(valid);
		for (const [key, value] of Object.entries(extra)) query.set(key, value);
		assert.match(pilotError(query), /recipe-book/);
	}
});

const typed = 'rust-wasm-v2';
test('v2 keeps retrieval and four-byte writes separate from RGB tuple selection', () => {
	for (const task of tasks) {
		const before = pick(task.ask, task.kind, 1, book);
		const after = pick(task.ask, task.kind, 1, typed);
		assert.deepEqual(after.map(r => r.id), before.map(r => r.id + '_rgb'), task.id);
		assert.ok(Buffer.byteLength(recipesText(after, TILE_TAIL)) <= Buffer.byteLength(recipesText(before, TILE_TAIL)));
	}
	for (const ask of ['Shift a mark by a bounded offset.', 'Reuse a single RGBA buffer.']) {
		const [example] = pick(ask, 'tile', 1, typed);
		assert.match(example.body, /let \(r, g, b\)/);
		assert.match(example.body, /pixels\[i\.\.i \+ 4\]\.copy_from_slice\(&\[r, g, b, 255\]\)/);
		assert.doesNotMatch(example.body, /vec!|Vec::|unsafe/);
	}
});

test('both books have independent prompt identities and only compare against the bare baseline', async () => {
	const { comparePilot } = await import('../recipe-pilot.mjs');
	const a = fixture(false), b = fixture(true), c = fixture(true, typed);
	assert.equal(a.provenance.promptsSha256, 'f329f33eba3387398c0f671f9687b00d5d1130341c0f5ca8c4771346e3d42c0e');
	assert.equal(b.provenance.promptsSha256, '10599b6bf20d33baee4c9f84a9a1daee63bffa837020c00b384c67f1d3f9de0d');
	assert.deepEqual(comparePilot(a, c).variavel, ['sem receitas', typed]);
	assert.throws(() => comparePilot(b, c));
	c.summary.recipeBook = book;
	assert.throws(() => comparePilot(a, c));
});

const palette = 'rust-wasm-v2-palette';
test('the palette intervention changes only two RGB literals and checks its own pixels', () => {
	const before = fixture(true, typed), after = fixture(true, palette);
	assert.equal(before.provenance.promptsSha256, '10eb29a5ea36c4c6e806cb9c28813f14ecfdd5af19532eae2e33450bc00527c6');
	const changed = [];
	for (const id of ids) {
		const task = tasks.find(t => t.id === id);
		const prompt = name => chatml(recipesText(pick(task.ask, 'tile', 1, name), TILE_TAIL) + task.ask + TILE_NOTE, TILE_HEAD);
		const original = prompt(typed), variant = prompt(palette);
		assert.equal(variant, original.replace('(15, 141, 129)', '(95, 191, 159)').replace('(73, 25, 68)', '(13, 25, 88)'));
		assert.equal(Buffer.byteLength(variant), Buffer.byteLength(original));
		if (variant !== original) changed.push(id);
	}
	assert.deepEqual(changed, ['border', 'disc_corner']);
	assert.notEqual(before.provenance.promptsSha256, after.provenance.promptsSha256);
	const [example] = pick('A bounded offset', 'tile', 1, palette);
	const px = new Uint8Array(64 * 48 * 4);
	for (let i = 0; i < px.length; i += 4) px.set([13, 25, 88, 255], i);
	for (let y = 0; y < 48; y++) px.set([95, 191, 159, 255], (64 * y + 9 + y % 3) * 4);
	assert.ok(example.check(px, 64, 48));
	assert.ok(!pick('A bounded offset', 'tile', 1, typed)[0].check(px, 64, 48));
	px[9 * 4 + 3] = 0;
	assert.ok(!example.check(px, 64, 48));
});

test('palette runs keep all six seeds, separate four controls and reject mixed settings', async () => {
	const { comparePilot } = await import('../recipe-pilot.mjs');
	const { pilotError } = await import('../recipes.mjs');
	const before = fixture(true, typed), after = fixture(true, palette);
	const result = comparePilot(before, after);
	assert.deepEqual(result.variavel, [typed, palette]);
	assert.deepEqual(result.controles, ['solid', 'ring', 'batched_linear_update', 'dynamic_growth_safety']);
	assert.throws(() => comparePilot(fixture(false), after));
	assert.throws(() => comparePilot(fixture(true), after));
	after.tasks[1].steps[0].effectiveSeed++;
	assert.throws(() => comparePilot(before, after), /amostragem/);
	const query = new URLSearchParams({ recipeBook: palette, calls: '1', recipes: '1', palettePilot: '1', set: 'all', kind: 'tile', seed: '1', temp: '0.3', cpu: '1' });
	assert.equal(pilotError(query), undefined);
	for (const [key, value] of Object.entries({ only: 'border', shard: '0/2', set: '1', kind: 'fn', seed: '2', temp: '0', recipeBook: book, retry: '1' })) {
		const invalid = new URLSearchParams(query);
		invalid.set(key, value);
		assert.ok(pilotError(invalid), key);
	}
});

test('the fixed schedule reads independent RGBA samples at the promised coordinates', async () => {
	const { plan, sampleTile } = await import('../pilot-plan.mjs');
	assert.deepEqual(plan.map(([id]) => id), ids);
	const px = new Uint8Array(64 * 48 * 4);
	const expected = [[0, 0], [12, 12], [40, 30], [63, 47]].map(([x, y], i) => {
		const rgba = [x, y, i, 255];
		px.set(rgba, (64 * y + x) * 4);
		return { x, y, rgba };
	});
	const samples = sampleTile(px);
	px.fill(0);
	assert.deepEqual(samples, expected);
});

test('structural pairs preserve the v2 recipe IDs, controls and sampling contract', async () => {
	const { comparePilot } = await import('../recipe-pilot.mjs');
	const { pilotError } = await import('../recipes.mjs');
	const structure = 'rust-wasm-v2-structure';
	const c = fixture(true, typed), e = fixture(true, structure);
	const result = comparePilot(c, e);
	assert.deepEqual(result.variavel, [typed, structure]);
	assert.deepEqual(result.controles, ['solid', 'ring']);
	assert.deepEqual(c.tasks.map(t => t.recipes), e.tasks.map(t => t.recipes));
	assert.throws(() => comparePilot(fixture(false), e));
	assert.throws(() => comparePilot(fixture(true, palette), e));
	e.tasks[1].recipes = e.tasks[4].recipes;
	assert.throws(() => comparePilot(c, e), /receita/);
	for (const id of ids) {
		const ask = tasks.find(t => t.id === id).ask;
		const text = recipesText(pick(ask, 'tile', 1, structure), TILE_TAIL);
		assert.doesNotMatch(text, /xor|\^|teal|plum|violet|\(\d+, \d+, \d+\)/i);
		assert.ok(Buffer.byteLength(text) <= Buffer.byteLength(recipesText(pick(ask, 'tile', 1, typed), TILE_TAIL)));
	}
	const query = new URLSearchParams({ recipeBook: structure, calls: '1', recipes: '1', structurePilot: '1', set: 'all', kind: 'tile', seed: '1', temp: '0.3', cpu: '1' });
	assert.equal(pilotError(query), undefined);
	for (const key of ['only', 'shard', 'palettePilot']) {
		const mixed = new URLSearchParams(query);
		mixed.set(key, '1');
		assert.ok(pilotError(mixed));
	}
	query.delete('structurePilot');
	assert.ok(pilotError(query));
});
