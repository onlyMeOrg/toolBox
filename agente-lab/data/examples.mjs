// Turns the seeds and the mutation pairs into training examples, in the exact words of the loop:
//   node data/examples.mjs  →  data/out/examples.jsonl
// One object per line: { id, kind: "write" | "repair", stage, autofix, prompt, answer }. `prompt` is the
// text the model is given (ChatML, ending inside the opened code block, with the tile's head already
// written); `answer` is what it should continue with. Only seeds that produced pairs are known to be
// proven, so run gen.mjs first.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { TILE_HEAD } from '../tasks.mjs';
import { TILE_NOTE, chatml, repairUser, whyText } from '../prompt.mjs';
import { SEEDS } from './seeds.mjs';

const END = '```<|im_end|>';
const split = (kind, code) => (kind === 'tile' ? [TILE_HEAD, code.slice(TILE_HEAD.length)] : ['', code]);
const ask = (seed) => seed.ask + (seed.kind === 'tile' ? TILE_NOTE : '');
const byId = new Map(SEEDS.map((s) => [s.id, s]));
const out = [];
// Only seeds the compiler proved (gen.mjs lists the ones that failed).
const failing = new Set(JSON.parse(readFileSync(new URL('./out/pairs.summary.json', import.meta.url), 'utf8')).seedsFailing);
for (const seed of SEEDS) {
	if (failing.has(seed.id)) continue;
	const [head, rest] = split(seed.kind, seed.code);
	out.push({ id: `${seed.id}:write`, seed: seed.id, kind: 'write', prompt: chatml(ask(seed), head), answer: rest + END });
}
const pairs = readFileSync(new URL('./out/pairs.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
for (const pair of pairs) {
	const seed = byId.get(pair.seed);
	const [head, rest] = split(seed.kind, pair.fixed);
	out.push({ id: pair.id, seed: pair.seed, kind: 'repair', stage: pair.stage, autofix: pair.autofix, prompt: chatml(repairUser(ask(seed), pair.broken, whyText(pair.stage, pair.why)), head), answer: rest + END });
}
// Variants of the recipe notebook (variants-gen.mjs), when they were generated: write examples whose
// answer starts with the idea as a comment. `seed` is the template, so the trainer can tell them apart.
let made = 0;
// The composed pictures (compose.mjs → out/compose.jsonl) come the same way, as the template `compose`.
for (const file of ['./out/variants.jsonl', './out/compose.jsonl']) if (existsSync(new URL(file, import.meta.url))) for (const line of readFileSync(new URL(file, import.meta.url), 'utf8').trim().split('\n')) {
	const v = JSON.parse(line);
	out.push({ id: v.id, seed: `v_${v.template}`, kind: 'write', variant: true, prompt: chatml(v.ask + TILE_NOTE, TILE_HEAD), answer: v.code.slice(TILE_HEAD.length) + END });
	made++;
}
writeFileSync(new URL('./out/examples.jsonl', import.meta.url), out.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`${out.length} examples (${SEEDS.length - failing.size} write, ${pairs.length} repair, ${made} variants of recipes)`);
