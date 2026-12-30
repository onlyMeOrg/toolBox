import assert from 'node:assert/strict';
import test from 'node:test';
import { nameColours } from '../colours.mjs';
import { COLOURS } from '../data/variants.mjs';
import { TASKS } from '../tasks.mjs';
import { TASKS2 } from '../tasks2.mjs';

const ask = (id) => [...TASKS, ...TASKS2].find((t) => t.id === id).ask;

test('a colour given by name alone gets its numbers, as the training requests write them', () => {
  assert.equal(nameColours('alternating red and white, with a red stripe at the top'),
    'alternating red (255, 0, 0) and white (255, 255, 255), with a red stripe at the top');
  assert.equal(nameColours('a white circle on a black background.'), 'a white (255, 255, 255) circle on a black (0, 0, 0) background.');
});

test('a colour that already has its numbers is left as it is', () => {
  const text = 'a green (0, 255, 0) rectangle and a navy (0,0,96) one';
  assert.equal(nameColours(text), text);
});

test('the longer name wins: dark gray is not gray, light blue is not blue', () => {
  assert.equal(nameColours('dark gray on light blue'), 'dark gray (40, 40, 40) on light blue (0, 200, 255)');
  assert.equal(nameColours('a grey wall'), 'a grey (128, 128, 128) wall');
});

test('red, green and blue as channels are not colours', () => {
  for (const text of [
    'red, green and blue are all 128 + 127 * sin(y / 4)',
    'Green and blue stay 0 and alpha is 255.',
    'blue is 255 minus 8 times d, and the other channels are 0',
    'green growing from 0 at the left edge to 255 at the right edge and red growing from 0 at the top; blue is 0',
    'red and blue are (t_ms / 2) modulo 256',
    'the red channel',
  ]) assert.equal(nameColours(text), text);
});

test('only the first mention of a colour gets the numbers, as in the training requests', () => {
  assert.equal(nameColours('a pixel is white when x equals y; white is rare, black is not'),
    'a pixel is white (255, 255, 255) when x equals y; white is rare, black (0, 0, 0) is not');
  assert.equal(nameColours('a lime (160, 255, 0) dot; the lime dot moves'), 'a lime (160, 255, 0) dot; the lime dot moves');
});

test('a level of gray, a gradient and channels with their values are not colours to number', () => {
  for (const id of ['solid', 'clock']) assert.equal(nameColours(ask(id)), ask(id));
  assert.match(nameColours(ask('blend')), /a horizontal gray gradient, level = /);
  assert.match(nameColours(ask('blend')), /pure red \(255, 0, 0\) at half opacity/);
  assert.equal(nameColours('three shades of gray'), 'three shades of gray');
});

test('a word that only contains a colour name is not touched', () => {
  const text = 'a bordered, reddish, blueprint-like picture with whitespace';
  assert.equal(nameColours(text), text);
});

test('the measuring requests that name a colour without numbers get them', () => {
  assert.match(nameColours(ask('checker')), /black \(0, 0, 0\) and white \(255, 255, 255\), with a black square/);
  assert.match(nameColours(ask('box')), /green \(0, 255, 0\) rectangle on a black \(0, 0, 0\) background: a pixel is green when/);
  assert.match(nameColours(ask('gradient')), /black \(0, 0, 0\) at the left edge, pure red \(255, 0, 0\) at the right edge\. Green and blue stay 0/);
  assert.equal(nameColours(ask('sine_bands')), ask('sine_bands'));
});

test('naming twice changes nothing more', () => {
  for (const task of [...TASKS, ...TASKS2].filter((t) => t.kind === 'tile')) assert.equal(nameColours(nameColours(task.ask)), nameColours(task.ask));
});

test('the table is the one the training requests are written from', () => {
  for (const [name, rgb] of COLOURS) assert.equal(nameColours(`a ${name} thing`), `a ${name} (${rgb.join(', ')}) thing`);
});
