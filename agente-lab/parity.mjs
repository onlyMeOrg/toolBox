// Conjunto externo à receita v8. As duas línguas compartilham oráculos e sementes.
const families = [
	{
		key: 'leap', kind: 'fn',
		en: 'Write `pub fn leap(year: u32) -> bool` returning whether a year from 1 through 9999 is a Gregorian leap year.',
		pt: 'Escreva `pub fn leap(year: u32) -> bool` indicando se um ano de 1 a 9999 é bissexto no calendário gregoriano.',
		tests: 'for y in 1..=9999 { assert_eq!(leap(y), y % 400 == 0 || (y % 4 == 0 && y % 100 != 0)); }',
	},
	{
		key: 'braille', kind: 'tile',
		en: 'Draw a Braille cell as 2 columns and 3 rows of equal rectangles filling the canvas. Number from 1 to 6 down the left column then down the right. Fill cells 1, 3 and 5 white, the rest black. Alpha 255.',
		pt: 'Desenhe uma célula Braille como 2 colunas e 3 linhas de retângulos iguais ocupando a tela inteira. Numere de 1 a 6 de cima para baixo na coluna esquerda e depois na direita. Pinte 1, 3 e 5 de branco e os demais de preto. Alfa 255.',
		white: (x, y) => (Math.floor(x / 32) * 3 + Math.floor(y / 16)) % 2 === 0,
	},
	{
		key: 'parking', kind: 'fn',
		en: 'Write `pub fn parking(minutes: u32) -> u32` for a parking fee. Stay 0 to 1440 minutes. Zero minutes costs 0. The first started hour costs 3 and each additional started hour costs 2.',
		pt: 'Escreva `pub fn parking(minutes: u32) -> u32` para calcular o preço do estacionamento. Permanência de 0 a 1440 minutos. Zero minutos custa 0. A primeira hora iniciada custa 3 e cada hora adicional iniciada custa 2.',
		tests: 'assert_eq!(parking(0), 0); for m in 1..=1440 { assert_eq!(parking(m), 3 + 2 * ((m - 1) / 60)); }',
	},
	{
		key: 'barcode', kind: 'tile',
		en: 'Draw a barcode of the byte 178 across the canvas. Eight full-height bars of equal width encode one bit each, least significant bit on the left. One is white and zero is black. Alpha 255.',
		pt: 'Desenhe um código de barras do byte 178 na tela inteira. Oito barras de mesma largura e altura total codificam um bit cada, com o bit menos significativo à esquerda. Um é branco e zero é preto. Alfa 255.',
		white: x => Boolean(178 & (1 << Math.floor(x / 8))),
	},
];

export function holdout(block, observe = () => {}) {
	if (!['a', 'b'].includes(block)) throw new Error('Bloco inválido');
	return families.map(({ key, kind, en, pt, tests, white }, index) => {
		const english = (index === 0 || index === 3) === (block === 'a');
		const task = { id: key + (english ? '-en' : '-pt'), ask: english ? en : pt, kind };
		if (kind === 'fn') return { ...task, tests };
		return { ...task, check(px, w, h) {
			if (w !== 64 || h !== 48 || px.length !== w * h * 4) return false;
			let errors = 0;
			for (let i = 0; i < w * h; i++) {
				const c = white(i % w, Math.floor(i / w)) ? 255 : 0;
				const p = i * 4;
				if (px[p] !== c || px[p + 1] !== c || px[p + 2] !== c || px[p + 3] !== 255) errors++;
			}
			observe(errors);
			return errors === 0;
		} };
	});
}

export function checkConfig(query) {
	const required = { calls: '1', seed: '1', temp: '0.3', cpu: '1' };
	if (!/^[ab]-(common|off)$/.test(query.get('parity')) ||
		Object.keys(required).some(k => query.get(k) !== required[k]) ||
		[...query.keys()].some(k => !Object.hasOwn(required, k) && !['parity', 'model'].includes(k))) {
		throw new Error('Opções incompatíveis com o ensaio de bases.');
	}
}

export function format(prompt, mode) {
	if (mode.endsWith('-common')) return prompt;
	const header = '<|im_start|>assistant\n';
	const index = prompt.lastIndexOf(header) + header.length;
	if (index < header.length || !prompt.startsWith('```rust\n', index)) throw new Error('Prefill ausente');
	return prompt.slice(0, index) + '<think>\n\n</think>\n\n' + prompt.slice(index);
}
