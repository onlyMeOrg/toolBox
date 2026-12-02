// Training pictures put together from pieces, where variants.mjs has one fixed template per idea:
// a background, then one or two shapes from back to front, each with a place (fixed or moving), a
// fill and an opacity, all drawn at random. Almost no request repeats another one's program, so the
// only way to write the answer is to read the request. Proven like the variants (variants.html).
// Never drawn here, so that the measuring set 2 keeps asking for combinations not seen in training:
// two discs, a disc that moves, a disc that is not opaque, a bar that goes back and forth, a dashed bar.
//   compositions(n) → [{ id, template: 'compose', ask, idea, body, code, ref, times, tol, slack }]
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { L, WRAP, f, hash, levelSay, lv, mulberry, tools } from './variants.mjs';

const arr = (c) => `[${c.join(', ')}]`;
const maskArr = (m) => `[${m[1].map((on) => (on ? 'level' : 0)).join(', ')}]`;
const fr = Math.fround;

// What a region is painted with: { say, pre (lines before the colour), expr, at(x, y, t, w, h), timed }.
function fill(R, kinds) {
	const k = R.of(kinds);
	if (k === 'solid') { const c = R.colour(); return { kind: k, say: R.nm(c), pre: [], expr: arr(c[1]), at: () => c[1] }; }
	if (k === 'grad') { const m = R.mask(), v = R.chance(0.5), [p, size, dir] = v ? ['y', 'height', 'vertical'] : ['x', 'width', 'horizontal'];
		return { kind: k, say: `a ${dir} gradient, level = ${p} * 255 / (${size} - 1), where ${levelSay(m, 'the level')}`, pre: [`let level = ${p} * 255 / (${size} - 1);`], expr: maskArr(m), at: (x, y, t, w, h) => lv(m, Math.floor((v ? y : x) * 255 / ((v ? h : w) - 1))) }; }
	if (k === 'stripes') { const [a, b] = R.two(), n = R.int(2, 8), v = R.chance(0.5), [p, kind, dim] = v ? ['x', 'vertical', 'wide'] : ['y', 'horizontal', 'tall'];
		return { kind: k, say: `${kind} stripes ${n} pixels ${dim}, ${R.nm(a)} where ${p} / ${n} is even and ${R.nm(b)} where it is odd`, pre: [], expr: `if (${p} / ${n}) % 2 == 0 { ${arr(a[1])} } else { ${arr(b[1])} }`, at: (x, y) => (Math.floor((v ? x : y) / n) % 2 === 0 ? a[1] : b[1]) }; }
	const m = R.mask(), d = R.of([1, 2, 3, 4, 5, 8]), what = d === 1 ? 't_ms modulo 256' : `(t_ms / ${d}) modulo 256`;
	return { kind: 'tick', timed: true, say: `one level that changes with time: ${levelSay(m, what)}`, pre: [`let level = (t_ms as usize${d === 1 ? '' : ` / ${d}`}) % 256;`], expr: maskArr(m), at: (x, y, t) => lv(m, Math.floor(t / d) % 256) };
}

// One coordinate of a centre: { say, pre, float, move, at(t, w, h) }. `n` is the name (cx or cy).
function coord(R, n, move) {
	const [p, size, lo, hi, ends] = n === 'cx' ? ['x', 'width', 10, 54, 'the left edge to the right edge'] : ['y', 'height', 8, 36, 'the top to the bottom'];
	if (move === 'slide') { const ms = R.of([10, 15, 20, 25, 30, 40]); return { move, say: `${p} = (t_ms / ${ms}) % ${size}`, pre: [`let ${n} = ((t_ms as usize / ${ms}) % ${size}) as i64;`], at: (t, w, h) => Math.floor(t / ms) % (n === 'cx' ? w : h) }; }
	if (move === 'bounce') { const ms = R.of([5, 8, 10, 12, 20]);
		return { move, say: `${p} going from ${ends} and back, one pixel every ${ms} milliseconds (with span = ${size} - 1 and p = (t_ms / ${ms}) % (2 * span), it is p while p <= span and 2 * span - p after that)`,
			pre: [`let span = ${size} - 1;`, `let p = (t_ms as usize / ${ms}) % (2 * span);`, `let ${n} = (if p <= span { p } else { 2 * span - p }) as i64;`], at: (t, w, h) => { const s = (n === 'cx' ? w : h) - 1, q = Math.floor(t / ms) % (2 * s); return q <= s ? q : 2 * s - q; } }; }
	if (move === 'fall') { const y0 = R.int(2, 8), g = R.of([10, 15, 20, 30, 40]);
		return { move, float: true, say: `y = ${y0} + ${g} * s * s, where s is the time in seconds (t_ms / 1000, as f32): it falls`, pre: ['let s = t_ms as f32 / 1000.0;', `let cy = ${f(y0)} + ${f(g)} * s * s;`], at: (t) => { const s = fr(t / 1000); return fr(y0 + fr(fr(g * s) * s)); } }; }
	if (move === 'swing') { const base = R.int(24, 40) - (n === 'cy' ? 8 : 0), amp = R.of([6, 8, 10, 12, 15]), per = R.of([200, 300, 400, 500, 800]);
		return { move, float: true, say: `${p} = ${base} + ${amp} * cos(t_ms / ${per}), computed in f32: it swings`, pre: [`let ${n} = ${f(base)} + ${f(amp)} * (t_ms as f32 / ${f(per)}).cos();`], at: (t) => fr(base + fr(amp * fr(Math.cos(fr(t / per))))) }; }
	if (R.chance(0.3)) return { say: `${p} = ${size} / 2`, mid: size, at: (t, w, h) => (n === 'cx' ? w : h) >> 1 };
	const v = R.int(lo, hi); return { say: `${p} = ${v}`, fixed: v, at: () => v };
}
const still = (c, n, float) => (c.pre ? c.pre : [c.mid ? `let ${n} = (${c.mid} / 2) as ${float ? 'f32' : 'i64'};` : `let ${n}${float ? '' : ': i64'} = ${float ? f(c.fixed) : c.fixed};`]);

// A shape with its place, fill and opacity.
function layer(R) {
	const shape = R.of(['disc', 'ring', 'box', 'box', 'col', 'row']), needX = shape !== 'row', needY = shape !== 'col';
	let mx = null, my = null;
	if (R.chance(0.45)) { if (needX && (!needY || R.chance(0.55))) mx = R.of(['slide', 'bounce', 'swing']); else my = R.of(['slide', 'bounce', 'fall', 'swing']); }
	const X = needX ? coord(R, 'cx', mx) : null, Y = needY ? coord(R, 'cy', my) : null, float = !!(X?.float || Y?.float), num = (v) => (float ? f(v) : `${v}`);
	const pre = [...(X ? still(X, 'cx', float) : []), ...(Y ? still(Y, 'cy', float) : [])];
	if (X) pre.push(`let dx = x as ${float ? 'f32' : 'i64'} - cx;`);
	if (Y) pre.push(`let dy = y as ${float ? 'f32' : 'i64'} - cy;`);
	const where = `its centre at ${[X?.say, Y?.say].filter(Boolean).join(' and ')}`;
	let say, cond, inside, name = shape;
	if (shape === 'disc') { const r = R.int(3, 12); say = `a filled disc of radius ${r} with ${where}`; cond = `dx * dx + dy * dy <= ${num(r * r)}`; inside = (dx, dy) => dx * dx + dy * dy <= r * r; }
	else if (shape === 'ring') { const r1 = R.int(3, 9), r2 = r1 + R.int(2, 5); say = `a ring from radius ${r1} to radius ${r2} with ${where}`; pre.push('let d2 = dx * dx + dy * dy;'); cond = `d2 >= ${num(r1 * r1)} && d2 <= ${num(r2 * r2)}`; inside = (dx, dy) => { const d = dx * dx + dy * dy; return d >= r1 * r1 && d <= r2 * r2; }; }
	else if (shape === 'box') { const hw = R.int(2, 12), hh = R.int(2, 9); name = 'rectangle'; say = `a rectangle ${2 * hw + 1} pixels wide and ${2 * hh + 1} tall with ${where} (so it reaches ${hw} pixels to each side of the centre and ${hh} above and below)`; cond = `dx.abs() <= ${num(hw)} && dy.abs() <= ${num(hh)}`; inside = (dx, dy) => Math.abs(dx) <= hw && Math.abs(dy) <= hh; }
	else if (shape === 'col') { const hw = R.int(0, 4); name = 'vertical bar'; say = `a vertical bar ${2 * hw + 1} ${hw ? 'pixels' : 'pixel'} wide, from top to bottom, with ${where}`; cond = hw ? `dx.abs() <= ${num(hw)}` : `dx == ${num(0)}`; inside = (dx) => Math.abs(dx) <= hw; }
	else { const hh = R.int(0, 4); name = 'horizontal bar'; say = `a horizontal bar ${2 * hh + 1} ${hh ? 'pixels' : 'pixel'} tall, from side to side, with ${where}`; cond = hh ? `dy.abs() <= ${num(hh)}` : `dy == ${num(0)}`; inside = (dx, dy) => Math.abs(dy) <= hh; }
	if (float && (shape === 'col' || shape === 'row') && cond.includes('==')) cond = cond.replace(/d([xy]) == 0\.0/, 'd$1.abs() < 0.5'), inside = shape === 'col' ? (dx) => Math.abs(dx) < 0.5 : (dx, dy) => Math.abs(dy) < 0.5;
	const F = fill(R, ['solid', 'solid', 'solid', 'grad', 'stripes', 'tick']);
	const dash = F.kind === 'solid' && shape !== 'col' && shape !== 'row' && R.chance(0.15) ? R.int(2, 5) : 0, dp = dash && R.chance(0.5) ? 'y' : 'x';
	const o = dash ? 0 : R.of([0, 0, 0, 0, 0, 1, 2, 3, 4]), alpha = [0, 64, 128, 191, 0][o], pct = [0, 25, 50, 75, 0][o];
	const fillSay = dash ? `drawn in ${F.say} only where ${dp} / ${dash} is even (elsewhere what is behind it shows)` : F.kind === 'solid' ? `in ${F.say}` : `filled with ${F.say}`;
	const oSay = o === 0 ? '' : o === 4 ? ', at half opacity: each channel is the average of its colour and what is behind it, (top + behind) / 2' : `, at ${pct}% opacity (alpha ${alpha} of 255): each channel is (top * ${alpha} + behind * ${255 - alpha}) / 255`;
	const inner = o === 0 ? [...F.pre, `c = ${F.expr};`] : [...F.pre, `let top: [usize; 3] = ${F.expr};`, 'for k in 0..3 {', o === 4 ? '    c[k] = (top[k] + c[k]) / 2;' : `    c[k] = (top[k] * ${alpha} + c[k] * ${255 - alpha}) / 255;`, '}'];
	const code = L(`// the ${name}`, ...pre, `if ${dash ? `${cond.includes('&&') ? `(${cond})` : cond} && (${dp} / ${dash}) % 2 == 0` : cond} {`, ...inner.map((l) => `    ${l}`), '}');
	const paint = (c, x, y, t, w, h) => {
		const dx = X ? x - X.at(t, w, h) : 0, dy = Y ? y - Y.at(t, w, h) : 0;
		if (!inside(dx, dy) || (dash && Math.floor((dp === 'x' ? x : y) / dash) % 2)) return c;
		const top = F.at(x, y, t, w, h);
		return o === 0 ? top : top.map((q, k) => Math.floor(o === 4 ? (q + c[k]) / 2 : (q * alpha + c[k] * (255 - alpha)) / 255));
	};
	return { shape, moving: mx || my, opaque: o === 0, dash, float, timed: !!(mx || my || F.timed), say: `${say}, ${fillSay}${oSay}`, code, paint };
}
const blocked = (ls) => ls.filter((l) => l.shape === 'disc').length > 1 || ls.some((l) => (l.shape === 'disc' && (l.moving || !l.opaque)) || ((l.shape === 'col' || l.shape === 'row') && l.moving === 'bounce'));

/** `n` composed pictures, always the same ones for the same `n` and `salt`. */
export function compositions(n = 1500, salt = 1) {
	const out = [], seen = new Set();
	for (let tries = 0; out.length < n && tries < n * 20; tries++) {
		const R = tools(mulberry(hash(`compose:${salt}:${tries}`)));
		const B = fill(R, ['solid', 'solid', 'solid', 'grad', 'stripes', 'tick']), ls = [layer(R)];
		if (R.chance(0.55)) ls.push(layer(R));
		if (blocked(ls)) continue;
		const bg = B.kind === 'solid' ? `has a ${B.say} background` : `has, as background, ${B.say}`;
		const core = ls.length === 1 ? `${bg}. On it: ${ls[0].say}` : `${bg}. On it, from back to front: first ${ls[0].say}; then, in front of everything, ${ls[1].say}`;
		const ask = R.of(WRAP)(core);
		if (seen.has(ask)) continue;
		seen.add(ask);
		const idea = 'Back to front: start with the background colour; then each shape, where it is, replaces that colour or mixes with it.';
		const body = L(`// ${idea}`, ...B.pre, `let mut c: [usize; 3] = ${B.expr};`) + ls.map((l) => l.code).join('') + L('pixels[i] = c[0] as u8;', 'pixels[i + 1] = c[1] as u8;', 'pixels[i + 2] = c[2] as u8;', 'pixels[i + 3] = 255;');
		const timed = B.timed || ls.some((l) => l.timed);
		out.push({ id: `v_compose:${out.length}`, template: 'compose', ask, idea, body, code: TILE_HEAD + body + TILE_TAIL, times: timed ? [0, 300, 700] : [0, 33], tol: 0, slack: ls.some((l) => l.float) ? 40 : 0,
			ref: (x, y, t, w, h) => ls.reduce((c, l) => l.paint(c, x, y, t, w, h), B.at(x, y, t, w, h)) });
	}
	return out;
}
