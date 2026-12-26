// Ordem fixa do catálogo. O contador de sementes avança até nas tarefas de controle.
export const plan = [
	['solid', null], ['border', 'rw_offset'], ['disc_corner', 'rw_offset'], ['ring', null],
	['batched_linear_update', 'rw_rgba'], ['dynamic_growth_safety', 'rw_rgba'],
];

// Amostras do último quadro, independentes da decisão do verificador.
export function sampleTile(px) {
	return [[0, 0], [12, 12], [40, 30], [63, 47]].map(([x, y]) => {
		const start = 4 * (64 * y + x);
		return { x, y, rgba: Array.from(px.subarray(start, start + 4)) };
	});
}
