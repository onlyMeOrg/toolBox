// What the repair loop did, from result files of run.mjs.
//   node loop-stats.mjs results/v8/q5_0-c3-s1.json ...
// For each file: passes on the first answer and at the end of the loop, split into functions, tiles of
// set 1 and tiles of set 2 by `needs` (one or two ideas); tasks passed only after a repair; repairs
// that gave back the file they were shown (same text, ignoring spaces at line ends); repairs that
// broke a program that compiled (the attempt before compiled, the repaired one does not).
// The steps of a task are write, autofix*, (repair, autofix*)*: a repair's `why` is the verdict of the
// attempt before it and `last` the verdict of the final attempt.
import { readFileSync } from 'node:fs';
import { TASKS2 } from './tasks2.mjs';

const needs = new Map(TASKS2.map((t) => [t.id, t.needs]));
const group = (t) => (t.kind === 'fn' ? 'fn' : t.set === 1 ? 'tile1' : needs.get(t.id) === 'two' ? 'two' : 'one');
const norm = (s) => s.split('\n').map((l) => l.trimEnd()).join('\n').trim();
const COMPILED = new Set(['test', 'run', 'wrong']);
for (const file of process.argv.slice(2)) {
	const { summary, tasks } = JSON.parse(readFileSync(file, 'utf8'));
	const first = { fn: 0, tile1: 0, one: 0, two: 0 }, end = { fn: 0, tile1: 0, one: 0, two: 0 };
	let repairs = 0, same = 0, ofCompiled = 0, worse = 0, saved = [];
	for (const t of tasks) {
		if (t.pass) end[group(t)]++;
		if (t.pass && t.modelCalls === 1) first[group(t)]++;
		if (t.pass && t.modelCalls > 1) saved.push(t.id);
		const verdicts = [...t.steps.filter((s) => s.what === 'repair').map((s) => s.why), t.last];
		let prev = null;
		for (const s of t.steps) {
			if (s.what === 'same') continue;
			if (s.what === 'repair') { repairs++; if (norm(s.code) === norm(prev)) same++; }
			prev = s.code;
		}
		for (const [a, b] of verdicts.slice(0, -1).map((v, n) => [v, verdicts[n + 1]])) if (COMPILED.has(a)) { ofCompiled++; if (b === 'compile') worse++; }
	}
	const sum = (o) => o.fn + o.tile1 + o.one + o.two;
	console.log(JSON.stringify({ file, model: summary.model, calls: summary.calls, seed: summary.seed, first: { ...first, total: sum(first) }, end: { ...end, total: sum(end) },
		saved, repairs, sameFile: same, repairsOfCompiled: ofCompiled, brokeCompiling: worse, tokensPerSecond: summary.tokensPerSecond, secondsPerTask: summary.secondsPerTask }));
}
