// Colour names in a request, with their numbers. The model copies numbers it is given and guesses
// the ones it is not: asked for "red and white" stripes, v9 and v11 paint the white green or cyan
// (results/v11-mac). So before a request reaches the model, each colour named without numbers gets
// them, in the form the training requests use: "white" becomes "white (255, 255, 255)".
// Pure text, no model: the page can do the same to what a visitor types.

// A mesma tabela que escreve os pedidos de treino (data/variants.mjs; um teste confere que são iguais).
// Fica aqui, sem importar o gerador, porque este módulo também roda dentro da página de medição.
const COLOURS = [['black', [0, 0, 0]], ['white', [255, 255, 255]], ['red', [255, 0, 0]], ['green', [0, 255, 0]], ['blue', [0, 0, 255]], ['yellow', [255, 255, 0]], ['cyan', [0, 255, 255]], ['magenta', [255, 0, 255]],
	['orange', [255, 128, 0]], ['gray', [128, 128, 128]], ['dark gray', [40, 40, 40]], ['purple', [128, 0, 255]], ['pink', [255, 128, 192]], ['teal', [0, 128, 128]], ['navy', [0, 0, 96]], ['brown', [120, 72, 24]], ['light blue', [0, 200, 255]], ['lime', [160, 255, 0]]];
// "grey" entra como a grafia britânica de "gray".
const TABLE = new Map([...COLOURS, ...COLOURS.filter(([name]) => name.includes('gray')).map(([name, rgb]) => [name.replace('gray', 'grey'), rgb])]);
const NAMES = [...TABLE.keys()].sort((a, b) => b.length - a.length);
const NAME = new RegExp(`(?<![A-Za-z-])(${NAMES.join('|')})(?![A-Za-z-])`, 'gi');
// Já tem os números: "navy (0, 0, 96)" ou "pure green (red 0, green 255, blue 0)".
const NUMBERED = /^\s*\(\s*(?:\d+\s*,|red\s+\d)/i;
// Vermelho, verde e azul também são os nomes dos canais: "red, green and blue are all 128",
// "blue is 0", "red 255". Aí o nome não é uma cor a pintar.
const CHANNEL = /^(?:\s+\d|(?:\s*,\s*(?:red|green|blue))*(?:\s*,?\s+and\s+(?:red|green|blue))?\s+(?:all\s+)?(?:is|are|stay|stays|equal|equals|grows|growing|channel|channels)\b)/i;
// Um degradê ou um tom não é uma cor única: "a gray gradient", "one shade of gray".
const NOT_ONE_COLOUR_AFTER = /^\s+(?:gradient|level|levels)\b/i;
const NOT_ONE_COLOUR_BEFORE = /\bshades?\s+of\s+$/i;

/** The request with `(r, g, b)` after the first mention of every colour named without numbers. */
export function nameColours(request) {
	const seen = new Set();
	return request.replace(NAME, (word, _name, at) => {
		const rest = request.slice(at + word.length);
		const key = word.toLowerCase().replace('grey', 'gray');
		if (/^(red|green|blue)$/.test(key) && CHANNEL.test(rest)) return word;
		if (NOT_ONE_COLOUR_AFTER.test(rest) || NOT_ONE_COLOUR_BEFORE.test(request.slice(0, at))) return word;
		// Só a primeira menção leva os números, como nos pedidos de treino ("with a red stripe at the top").
		const first = !seen.has(key);
		seen.add(key);
		if (!first || NUMBERED.test(rest)) return word;
		return `${word} (${TABLE.get(key).join(', ')})`;
	});
}
