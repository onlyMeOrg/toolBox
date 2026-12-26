// O enunciado muda de idioma. O sistema, o prefill Rust e o verificador continuam os do laboratório.
const pt = {
	halves: 'Escreva um programa de tile que pinte a metade esquerda da tela de azul (0, 0, 255) e a metade direita de amarelo (255, 255, 0). Alfa é 255.',
	border: 'Escreva um programa de tile que desenhe uma borda branca de 1 pixel de espessura em volta da tela. Todo o interior é preto. Alfa é 255.',
	circle: 'Escreva um programa de tile que desenhe um círculo branco preenchido de raio 10 com centro em (width / 2, height / 2) sobre fundo preto. Alfa é 255.',
};
const modes = ['smoke-raw', 'smoke-off', 'paired-raw', 'paired-off'];

export function pilotPlan(query, catalog) {
	const mode = query.get('modelPilot');
	const config = { kind: 'tile', calls: '1', seed: '1', temp: '0.3', cpu: '1' };
	if (!modes.includes(mode) || Object.keys(config).some(k => query.get(k) !== config[k]) ||
		[...query.keys()].some(k => !Object.hasOwn(config, k) && !['model', 'modelPilot'].includes(k))) {
		throw new Error('Use --model-pilot conforme o roteiro, sem filtros, receitas ou reparos.');
	}
	const ids = mode.startsWith('smoke') ? ['solid-en'] :
		['halves-en', 'halves-pt', 'border-pt', 'border-en', 'circle-en', 'circle-pt'];
	return ids.map(id => {
		const [key, lang] = id.split('-');
		const original = catalog.find(t => t.id === key);
		if (!original) throw new Error('Tile ausente: ' + key);
		return { ...original, id, ask: lang === 'pt' ? pt[key] : original.ask };
	});
}

export function pilotPrompt(mode, prompt) {
	if (!modes.includes(mode)) throw new Error('Modo de piloto inválido');
	if (mode.endsWith('-raw')) return prompt;
	const header = '<|im_start|>assistant\n';
	const start = prompt.lastIndexOf(header) + header.length;
	if (start < header.length || !prompt.startsWith('```rust\n', start)) throw new Error('Prefill Rust ausente');
	return prompt.slice(0, start) + '<think>\n\n</think>\n\n' + prompt.slice(start);
}

// O primeiro trecho visível pode agrupar vários tokens. A contagem do motor fica separada.
export async function complete(engine, options) {
	const inputTokens = (await engine.tokenize(options.prompt, { parseSpecial: true, addSpecial: true })).length;
	if (inputTokens + options.max_tokens > 4096) throw new Error('Contexto excedido');
	let text = '', finish = null, firstTextMs = null, usage;
	const start = performance.now();
	await engine.createCompletion({ ...options, stream: true, stream_options: { include_usage: true }, onData(chunk) {
		const choice = chunk.choices?.[0];
		if (choice?.text) {
			firstTextMs ??= Math.round(performance.now() - start);
			text += choice.text;
		}
		finish = choice?.finish_reason ?? finish;
		usage = chunk.usage ?? usage;
	} });
	const completionMs = Math.round(performance.now() - start);
	const residue = /<\/?think>|<\|im_|\x60\x60\x60/.test(text);
	return { choices: [{ text }], usage, metrics: { inputTokens, firstTextMs, completionMs, finish, residue } };
}

// Auditoria independente do último quadro. Não altera a nota do laboratório.
const expected = {
	solid: () => [0, 255, 0, 255],
	halves: x => x < 32 ? [0, 0, 255, 255] : [255, 255, 0, 255],
	border: (x, y) => x === 0 || y === 0 || x === 63 || y === 47 ? [255, 255, 255, 255] : [0, 0, 0, 255],
	circle: (x, y) => (x - 32) ** 2 + (y - 24) ** 2 <= 100 ? [255, 255, 255, 255] : [0, 0, 0, 255],
};
export function wrongPixels(id, px) {
	const key = id.split('-')[0];
	if (!Object.hasOwn(expected, key) || px.length !== 64 * 48 * 4) throw new Error('Quadro inválido');
	let errors = 0;
	for (let i = 0; i < 64 * 48; i++) {
		if (expected[key](i % 64, Math.floor(i / 64)).some((c, j) => c !== px[i * 4 + j])) errors++;
	}
	return errors;
}
