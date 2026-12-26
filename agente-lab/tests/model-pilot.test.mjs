import assert from 'node:assert/strict';
import test from 'node:test';
import { chatml } from '../prompt.mjs';
import { TASKS, TILE_HEAD } from '../tasks.mjs';
import { pilotPlan, pilotPrompt, complete } from '../model-pilot.mjs';

const config = mode => new URLSearchParams({ modelPilot: mode, kind: 'tile', calls: '1', seed: '1', temp: '0.3', cpu: '1' });

test('smoke changes only the 19-byte assistant prefix before Rust', () => {
	const base = chatml('draw', TILE_HEAD);
	assert.equal(pilotPrompt('smoke-raw', base), base);
	const off = pilotPrompt('smoke-off', base);
	assert.equal(Buffer.byteLength(off) - Buffer.byteLength(base), 19);
	assert.equal(off, base.replace('assistant\n', 'assistant\n<think>\n\n</think>\n\n'));
	assert.throws(() => pilotPrompt('smoke-off', 'no header'));
	for (const mode of ['smoke-raw', 'smoke-off']) {
		assert.deepEqual(pilotPlan(config(mode), TASKS).map(t => t.id), ['solid-en']);
	}
});

test('bilingual runs share pixel checks and refuse filters, examples or repairs', () => {
	const tasks = pilotPlan(config('paired-raw'), TASKS);
	assert.deepEqual(tasks.map(t => t.id), ['halves-en', 'halves-pt', 'border-pt', 'border-en', 'circle-en', 'circle-pt']);
	for (let i = 0; i < tasks.length; i += 2) {
		assert.equal(tasks[i].check, tasks[i + 1].check);
		assert.notEqual(tasks[i].ask, tasks[i + 1].ask);
	}
	for (const key of ['only', 'few', 'recipes', 'shard', 'retry', 'recipeBook', 'calls', 'modelPilot']) {
		const q = config('paired-raw');
		q.set(key, '2');
		assert.throws(() => pilotPlan(q, TASKS));
	}
});

test('time to first nonempty chunk and finish metadata survive streamed completion', async () => {
	const fake = { tokenize: async () => [1, 2], async createCompletion(options) {
		assert.equal(options.stream, true);
		for (const text of ['', 'ab', 'cd']) options.onData({ choices: [{ text }] });
		options.onData({ choices: [{ text: '', finish_reason: 'stop' }], usage: { completion_tokens: 4, prompt_tokens: 2 } });
	} };
	const r = await complete(fake, {prompt: 'test', max_tokens: 600});
	assert.equal(r.choices[0].text, 'abcd');
	assert.equal(r.usage.completion_tokens, 4);
	assert.ok(r.metrics.firstTextMs >= 0);
	assert.equal(r.metrics.finish, 'stop');
	assert.equal(r.metrics.inputTokens, 2);
	await assert.rejects(complete(fake, {prompt: 'test', max_tokens: 4096}));
});

test('full RGBA audit counts wrong pixels once, including alpha and unsampled interior', async () => {
	const { wrongPixels } = await import('../model-pilot.mjs');
	const frame = new Uint8Array(64 * 48 * 4);
	for (let i = 0; i < frame.length; i += 4) frame.set([0, 255, 0, 255], i);
	assert.equal(wrongPixels('solid-en', frame), 0);
	frame.set([0, 0, 1, 0], 36);
	assert.equal(wrongPixels('solid-en', frame), 1);
	assert.throws(() => wrongPixels('unknown', frame));
});
