import assert from 'node:assert/strict';
import test from 'node:test';
import { pick, RGB_BOOK } from '../recipes.mjs';

const selector = 'technical-en-pt-v1';
const offset = 'rw_offset_rgb', buffer = 'rw_rgba_rgb';
const cases = [
	[null, 'Draw a plain white border.', 'Desenhe uma borda branca simples.'],
	[offset, 'Draw a disc centred on the upper left corner.', 'Desenhe um disco centrado no canto superior esquerdo.'],
	[offset, 'Draw a circle centered at (0, 0).', 'Desenhe um círculo com centro em (0,0).'],
	[buffer, 'Reuse the RGBA buffer.', 'Reutilize o buffer RGBA.'],
	[null, 'Fill the canvas green.', 'Preencha a tela de verde.'],
	[offset, 'Subtract a horizontal offset without underflow.', 'Subtraia um deslocamento horizontal sem underflow.'],
	[buffer, 'Write pixels without allocating in the loop.', 'Escreva pixels sem alocar no laço.'],
	[buffer, 'Keep the existing pixel buffer.', 'Mantenha o buffer de pixels existente.'],
	[null, 'Mark a point at (0, 0).', 'Marque um ponto em (0, 0).'],
	[null, 'Write RGBA values in a legend.', 'Escreva os valores RGBA na legenda.'],
	[null, 'Draw a circle and a border.', 'Desenhe um círculo e uma borda.'],
	[null, 'Draw a square in the corner.', 'Desenhe um quadrado no canto.'],
	[null, 'Allocate a new RGBA buffer.', 'Aloque um novo buffer RGBA.'],
	[null, 'Do not reuse the RGBA buffer.', 'Não reutilize o buffer RGBA.'],
	[null, 'Mark the centre of a circle at (30,20).', 'Marque o centro de um círculo em (30,20).'],
];

test('record v2 asymmetry before testing the independent selector', () => {
	const observed = cases.slice(0, 5).map(([, ...pair]) => pair.map(q => pick(q, 'tile', 1, RGB_BOOK)[0]?.id ?? null));
	assert.deepEqual(observed, [[offset, null], [offset, null], [null, null], [buffer, buffer], [null, null]]);
});

test('technical-en-pt-v1 selects by operation in both languages without model calls', async () => {
	const { selectTechnical } = await import('../recipes.mjs');
	assert.equal(typeof selectTechnical, 'function');
	for (const [expected, ...pair] of cases) for (const ask of pair) {
		assert.equal(selectTechnical(ask, 'tile', selector), expected, ask);
		assert.equal(selectTechnical(ask.toUpperCase().normalize('NFD'), 'tile', selector), expected, ask);
		assert.equal(selectTechnical(ask, 'fn', selector), null);
	}
	assert.throws(() => selectTechnical('Reuse the RGBA buffer.', 'tile', 'unknown'));
	assert.throws(() => pick('Reuse the RGBA buffer.', 'tile', 1, selector));
});

// Casos revelados depois do desenvolvimento. Registrar as limitações de v1
// separadamente do contrato desejado, sem promover nenhuma decisão a pick.
test('technical-en-pt-v1 diagnostic records five known mistakes on disclosed contrasts', async () => {
	const { selectTechnical } = await import('../recipes.mjs');
	const contrasts = [
		['origin-en', null, 'Draw a circle centered at (32,24). Mark (0,0) with a dot.'],
		['origin-pt', null, 'Desenhe um círculo com centro em (32,24). Marque um ponto em (0,0).'],
		['deny-en', null, 'Reuse of the RGBA buffer is forbidden.'],
		['deny-pt', null, 'É proibido reutilizar o buffer de pixels.'],
		['reuse-pt', buffer, 'Reaproveite o buffer RGBA.'],
	];
	const actual = contrasts.map(([, , text]) => selectTechnical(text, 'tile', selector));
	assert.deepEqual(actual, [offset,offset,buffer,buffer,null]);
	assert.ok(contrasts.every(([, expected], i) => actual[i] !== expected));
});
