// Two measured models side by side, task by task, on the same seeds: a task either passes almost
// always or almost never, so the total of a run says less than which tasks changed.
//   node compare.mjs results/v9/q5_0 results/v11-mac/q5_0 [--seeds 1,2,3]
// A prefix names the files <prefix>-s<seed>.json. Measurements are the same on any machine (same
// file, same seed: same answers), so results from a runner and from a laptop can be compared.
import { existsSync, readFileSync } from 'node:fs';
import { TASKS } from './tasks.mjs';
import { TASKS2 } from './tasks2.mjs';

const args = process.argv.slice(2);
const [a, b] = args.filter((x) => !x.startsWith('--'));
const seeds = (args.includes('--seeds') ? args[args.indexOf('--seeds') + 1] : '1,2,3').split(',');
if (!a || !b) { console.error('usage: node compare.mjs <prefix A> <prefix B> [--seeds 1,2,3]'); process.exit(2); }
const load = (prefix) => seeds.map((s) => { const f = `${prefix}-s${s}.json`; if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(2); } return JSON.parse(readFileSync(f, 'utf8')).tasks; });
const [A, B] = [load(a), load(b)];
const two = new Set(TASKS2.filter((t) => t.needs === 'two').map((t) => t.id));
const group = (t) => (t.kind === 'fn' ? 'functions' : t.set !== 2 ? 'tiles, set 1' : two.has(t.id) ? 'tiles, set 2, two ideas' : 'tiles, set 2, one idea');
const passes = (runs, id) => runs.filter((r) => r.find((x) => x.id === id)?.pass).length;

const n = seeds.length, groups = new Map();
for (const t of [...TASKS, ...TASKS2]) {
	const row = { id: t.id, a: passes(A, t.id), b: passes(B, t.id) };
	if (!groups.has(group(t))) groups.set(group(t), []);
	groups.get(group(t)).push(row);
}
console.log(`A = ${a}\nB = ${b}\nseeds ${seeds.join(', ')}: passes out of ${n}, A → B\n`);
let ta = 0, tb = 0;
for (const [name, rows] of groups) {
	const sa = rows.reduce((s, r) => s + r.a, 0), sb = rows.reduce((s, r) => s + r.b, 0), all = rows.length * n;
	ta += sa; tb += sb;
	console.log(`${name}: ${sa} → ${sb} of ${all} (${Math.round((100 * sa) / all)}% → ${Math.round((100 * sb) / all)}%)`);
	const list = (keep) => rows.filter(keep).map((r) => `${r.id} ${r.a}→${r.b}`).join(', ') || 'none';
	// A change of one pass in three is within what the draw does; two or more is worth reading.
	console.log(`  up by 2 or more:   ${list((r) => r.b - r.a >= 2)}`);
	console.log(`  down by 2 or more: ${list((r) => r.a - r.b >= 2)}`);
	console.log(`  never in either:   ${list((r) => r.a === 0 && r.b === 0)}\n`);
}
const total = (TASKS.length + TASKS2.length) * n;
console.log(`all: ${ta} → ${tb} of ${total}`);
