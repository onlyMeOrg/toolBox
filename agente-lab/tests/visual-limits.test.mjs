import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, compositions, framesAt } from '../visual.mjs';

// Diagnóstico sobre a régua histórica, sem mudar o resultado do #41.
const tide = compositions().find(task => task.id === 'tide-pt');
const faster = (x, y, phase) => tide.field(x, y, 5 * phase);

function at(field, ms) {
	return framesAt((x, y) => field(x, y, ms * Math.PI / 500))[0];
}

function swapChannels(frame) {
	const out = frame.slice();
	for (let i = 0; i < out.length; i += 4) {
		out[i] = frame[i + 1];
		out[i + 1] = frame[i];
	}
	return out;
}

function differentPixels(a, b, tolerance = 0) {
	let count = 0;
	for (let i = 0; i < a.length; i += 4) {
		if ([0, 1, 2].some(c => Math.abs(a[i+c] - b[i+c]) > tolerance)) count++;
	}
	return count;
}

test('a specified phase needs measurements between quarter periods', () => {
	const reference = framesAt(tide.field);
	const alias = framesAt(faster);
	assert.deepEqual(alias, reference);
	assert.ok(assess(tide, alias).pass);
	for (const ms of [137, 419]) {
		const expected = at(tide.field, ms);
		const candidate = at(faster, ms);
		assert.ok(differentPixels(expected, candidate) > 2500);
		assert.equal(differentPixels(expected, at(tide.field, ms + 1000)), 0);
	}
});

test('seamless RGB permits a consistent palette and detects a hue jump at the seam', () => {
	const reference = framesAt(tide.field);
	const recolored = reference.map(swapChannels);
	const jump = reference.slice();
	jump[jump.length - 1] = recolored.at(-1);
	for (const frames of [reference, recolored, jump]) {
		const legacy = assess(tide, frames);
		assert.ok(legacy.pass);
		assert.equal(legacy.loop, 0);
	}
	assert.equal(differentPixels(reference[0], reference.at(-1)), 0);
	assert.equal(differentPixels(recolored[0], recolored.at(-1)), 0);
	assert.equal(differentPixels(jump[0], jump.at(-1)), 2963);
	assert.equal(differentPixels(jump[0], jump.at(-1), 2), 2883);
});
