// The recipe notebook: what the agent must know besides the language. Each recipe is one idea from
// geometry, colour, motion or simple physics, said in one sentence and shown in one small program
// that the real compiler builds and whose result is checked (verify.html).
// A recipe is a thing to adapt: none of them draws a picture of the measuring sets (verify.html runs
// every recipe against every check of tasks.mjs and tasks2.mjs and fails if one passes).
// Use: pick(ask, kind, k) chooses the k recipes whose words are closest to a request; prompt.mjs
// writes them before the request. Later they may also become training data.
import { TILE_HEAD, TILE_TAIL, at, is } from './tasks.mjs';

const K = [0, 0, 0], W = [255, 255, 255];
const all = (points) => (px, w) => points.every(([x, y, c, tol]) => is(at(px, w, x, y), ...c, tol));
const rgb = (r, g, b) => `            pixels[i] = ${r};\n            pixels[i + 1] = ${g};\n            pixels[i + 2] = ${b};\n            pixels[i + 3] = 255;\n`;
const gray = rgb('level', 'level', 'level');
const tile = (id, concept, note, words, ask, points, body, times) => ({ id, kind: 'tile', concept, note, words, ask, body, code: TILE_HEAD + body + TILE_TAIL, check: typeof points === 'function' ? points : all(points), ...(times ? { times } : {}) });
const fn = (id, concept, note, words, ask, tests, code) => ({ id, kind: 'fn', concept, note, words, ask, tests, code });
const noise = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0; n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0; return n >>> 24; };

// rust-wasm v1.7, references/memory-ffi-jspi.md §§1–2, ab3cb41e.
// Só as palavras de intenção ativam estes exemplos. O texto do exemplo não entra na busca.
export const PILOT_BOOK = 'rust-wasm-v1';
export const RGB_BOOK = 'rust-wasm-v2';
export const PALETTE_BOOK = 'rust-wasm-v2-palette';
export const STRUCTURE_BOOK = 'rust-wasm-v2-structure';
export const isPilotBook = book => book === PILOT_BOOK || book === RGB_BOOK || book === PALETTE_BOOK || book === STRUCTURE_BOOK;
export const PILOT_MAX_BYTES = 3000;
export function pilotError(query, prompt) {
	if (query.getAll('recipeBook').length !== 1 || !isPilotBook(query.get('recipeBook')) ||
		query.get('calls') !== '1' || query.get('recipes') !== '1' || query.has('few')) {
		return `Use --recipe-book conforme PILOTO-RECEITAS.md com --recipes 1 --calls 1 e sem --few.`;
	}
	const palette = query.has('palettePilot'), structure = query.has('structurePilot');
	const book = query.get('recipeBook');
	if (palette || structure || book === PALETTE_BOOK || book === STRUCTURE_BOOK) {
		const variant = structure ? STRUCTURE_BOOK : PALETTE_BOOK;
		if (palette === structure || ![RGB_BOOK, variant].includes(book) ||
			query.has('only') || query.has('shard') || !query.has('cpu') || query.get('set') !== 'all' ||
			query.get('kind') !== 'tile' || query.get('seed') !== '1' || query.get('temp') !== '0.3' ||
			(query.get('retry') ?? '0') !== '0') return 'Confira as opções do piloto em PILOTO-RECEITAS.md.';
	}
	if (prompt !== undefined && new TextEncoder().encode(prompt).length > PILOT_MAX_BYTES) {
		return `O prompt do piloto excede ${PILOT_MAX_BYTES} bytes UTF-8.`;
	}
}

const pilot = [
  tile('rw_offset', 'bounded local coordinates', 'Subtract the origin with checked_sub. Ignore positions outside the small local range.',
    'border corner offset bounds',
    'Stamp a repeating three-step teal stitch starting at column nine on plum.',
    [[8, 0, [73, 25, 68], 0], [9, 0, [15, 141, 129], 0], [10, 1, [15, 141, 129], 0], [11, 2, [15, 141, 129], 0], [12, 0, [73, 25, 68], 0]],
    `            let stitch = x.checked_sub(9).is_some_and(|u| u < 3 && u == y % 3);
            let ink = if stitch { [15, 141, 129, 255] } else { [73, 25, 68, 255] };
            pixels[i..i + 4].copy_from_slice(&ink);
`),
  tile('rw_rgba', 'reuse a four-byte slot', 'Within the supplied loop, i starts a complete pixel. Copy four bytes in place without allocating or resizing.',
    'rgba buffer allocating allocation',
    'Make a violet texture with green intensity nine times the low four bits of x XOR y.',
    [[0, 0, [31, 0, 173], 0], [5, 2, [31, 63, 173], 0], [32, 15, [31, 135, 173], 0], [63, 47, [31, 0, 173], 0]],
    `            let tint = ((x ^ y) & 15) as u8 * 9;
            pixels[i..i + 4].copy_from_slice(&[31, tint, 173, 255]);
`),
].map(r => ({ ...r, book: PILOT_BOOK }));

// Mesmas intenções, desenhos e verificações da v1. Só a escrita final usa um array.
const [offset, rgba] = pilot;
function rgbExample(original, ask, body) {
  const write = '            pixels[i..i + 4].copy_from_slice(&[r, g, b, 255]);\n';
  const example = tile(original.id + '_rgb', 'RGB tuples', 'Choose a tuple. Copy four RGBA bytes.',
    original.words, ask, original.check, body + write);
  return { ...example, book: RGB_BOOK };
}
const typedPilot = [
  rgbExample(offset, 'Repeat a teal stitch from column nine on plum.',
    `            let stitch = x.checked_sub(9).is_some_and(|u| u < 3 && u == y % 3);
            let (r, g, b) = if stitch { (15, 141, 129) } else { (73, 25, 68) };
`),
  rgbExample(rgba, 'Tint violet using the low four bits of x XOR y.',
    `            let (r, g, b) = (31, ((x ^ y) & 15) as u8 * 9, 173);
`),
];

// Intervenção só nas cores do exemplo. A seleção continua a usar o índice da v2.
const stitch = typedPilot[0];
const paletteBody = stitch.body.replace('(15, 141, 129)', '(95, 191, 159)').replace('(73, 25, 68)', '(13, 25, 88)');
const paletteOffset = {
  ...tile('rw_offset_rgb_palette', stitch.concept, stitch.note, stitch.words, stitch.ask,
    [[8, 0, [13, 25, 88], 0], [9, 0, [95, 191, 159], 0], [10, 1, [95, 191, 159], 0],
     [11, 2, [95, 191, 159], 0], [12, 0, [13, 25, 88], 0]], paletteBody),
  book: PALETTE_BOOK,
};

// O caderno identifica a versão. A intervenção conserva o ID selecionado pela v2.
const structural = new Map([
  rgbExample({ ...offset, check: all([[5, 1, [0, 1, 5], 0], [39, 3, [7, 3, 39], 0]]) }, 'Encode a clamped local offset.',
    `            let u = x.saturating_sub(width / 2);
            let (r, g, b) = (u as u8, y as u8, x as u8);
`),
  rgbExample({ ...rgba, check: all([[1, 7, [1, 7, 33], 0], [48, 4, [48, 4, 33], 0]]) }, 'Store position and time in place.',
    `            let (r, g, b) = (x as u8, y as u8, t_ms as u8);
`),
].map(r => [r.id, { ...r, book: STRUCTURE_BOOK }]));

export const RECIPES = [
  tile('r_dist', 'inside a circle', 'Compare the squared distance to the centre with the squared radius; no square root is needed. Use signed numbers for the differences.',
    'circle disc round radius centre center distance filled ball dot',
    'Draw a filled green disc of radius 6 centred at (40, 12) on a black background.',
    [[40, 12, [0, 255, 0]], [45, 12, [0, 255, 0]], [40, 17, [0, 255, 0]], [47, 12, K], [0, 0, K]],
    `            let dx = x as i64 - 40;\n            let dy = y as i64 - 12;\n            let inside = dx * dx + dy * dy <= 6 * 6;\n` + rgb('0', 'if inside { 255 } else { 0 }', '0')),
  tile('r_annulus', 'a ring between two radii', 'A ring is what lies between two circles: test the squared distance against both squared radii.',
    'ring annulus hollow circle distance between least most radius centre center',
    'Draw a white ring around (20, 30), from radius 4 to radius 7, on a blue background.',
    [[25, 30, W], [20, 24, W], [20, 30, [0, 0, 255]], [28, 30, [0, 0, 255]], [60, 5, [0, 0, 255]]],
    `            let dx = x as i64 - 20;\n            let dy = y as i64 - 30;\n            let d2 = dx * dx + dy * dy;\n            let ring = d2 >= 4 * 4 && d2 <= 7 * 7;\n` + rgb('if ring { 255 } else { 0 }', 'if ring { 255 } else { 0 }', '255')),
  tile('r_falloff', 'brightness that falls with distance', 'Take the real distance with sqrt in f32, scale it, and clamp with max so it never goes below 0.',
    'glow fade falloff distance brightness soft light spot vignette',
    'Draw a white glow around (10, 10): the gray level is 255 minus 8 times the distance, never below 0.',
    [[10, 10, W, 2], [20, 10, [175, 175, 175], 3], [50, 10, K, 2], [10, 40, [15, 15, 15], 3]],
    `            let dx = x as f32 - 10.0;\n            let dy = y as f32 - 10.0;\n            let level = (255.0 - 8.0 * (dx * dx + dy * dy).sqrt()).max(0.0) as u8;\n` + gray),
  tile('r_lerp', 'mixing two colours', 'With a weight k from 0 to 255, each channel is (a * (255 - k) + b * k) / 255: k = 0 gives colour a, k = 255 gives colour b.',
    'gradient mix mixing blend interpolate lerp linearly colour color from two edge',
    'Fill the canvas with a vertical gradient from red (255, 0, 0) at the top to light blue (0, 200, 255) at the bottom.',
    [[5, 0, [255, 0, 0], 2], [60, 47, [0, 200, 255], 2], [30, 24, [125, 101, 130], 4]],
    `            let a = [255usize, 0, 0];\n            let b = [0usize, 200, 255];\n            let k = y * 255 / (height - 1);\n            for c in 0..3 {\n                pixels[i + c] = ((a[c] * (255 - k) + b[c] * k) / 255) as u8;\n            }\n            pixels[i + 3] = 255;\n`),
  tile('r_uv', 'coordinates from 0 to 1', 'Divide x by (width - 1) and y by (height - 1) in f32: u and v go from 0 to 1 whatever the canvas size, and the picture is built from them.',
    'normalised normalized coordinates fraction proportion size any uv scale',
    'Paint each pixel with red growing from left to right and green growing from top to bottom; blue is 0.',
    [[0, 0, K, 2], [63, 0, [255, 0, 0], 2], [0, 47, [0, 255, 0], 2], [63, 47, [255, 255, 0], 2]],
    `            let u = x as f32 / (width - 1) as f32;\n            let v = y as f32 / (height - 1) as f32;\n` + rgb('(u * 255.0) as u8', '(v * 255.0) as u8', '0')),
  tile('r_cells', 'cells of a grid', 'Integer division gives the cell: x / size is its column and y / size its row. Colour by the cell, for example by whether column + row is even.',
    'cells grid squares board tiles checkerboard chess blocks size',
    'Draw cells of 12 by 12 pixels, red where column + row is even and dark gray (40, 40, 40) elsewhere.',
    [[0, 0, [255, 0, 0]], [11, 11, [255, 0, 0]], [12, 0, [40, 40, 40]], [0, 12, [40, 40, 40]], [12, 12, [255, 0, 0]]],
    `            let even = (x / 12 + y / 12) % 2 == 0;\n` + rgb('if even { 255 } else { 40 }', 'if even { 0 } else { 40 }', 'if even { 0 } else { 40 }')),
  tile('r_period', 'repeating with modulo', 'x % period is the place inside one repetition; compare it with the length of the part that is on.',
    'stripes repeat repeating period modulo bars bands alternating every wide tall',
    'Draw vertical bars that repeat every 10 pixels: 3 pixels of yellow, then 7 of black.',
    [[0, 5, [255, 255, 0]], [2, 5, [255, 255, 0]], [3, 5, K], [9, 5, K], [10, 5, [255, 255, 0]], [22, 40, [255, 255, 0]], [23, 40, K]],
    `            let on = x % 10 < 3;\n` + rgb('if on { 255 } else { 0 }', 'if on { 255 } else { 0 }', '0')),
  tile('r_slant', 'slanted bands', 'Use the difference (or the sum) of x and y as the coordinate; rem_euclid keeps the remainder positive when the difference is negative.',
    'diagonal slanted oblique bands stripes sum difference',
    'Draw slanted bands: a pixel is cyan when (x - y) modulo 10 is less than 5, and white otherwise.',
    [[0, 0, [0, 255, 255]], [4, 0, [0, 255, 255]], [5, 0, W], [0, 1, W], [0, 6, [0, 255, 255]], [10, 0, [0, 255, 255]]],
    `            let on = (x as i64 - y as i64).rem_euclid(10) < 5;\n` + rgb('if on { 0 } else { 255 }', '255', '255')),
  tile('r_rect', 'inside a rectangle', 'A point is inside a rectangle when x is in one range and y is in another; a Rust range (a..b) has contains.',
    'rectangle box square inside range from inclusive area region',
    'Draw a white rectangle, x from 30 to 49 and y from 20 to 39, on a dark blue (0, 0, 64) background.',
    [[30, 20, W], [49, 39, W], [50, 39, [0, 0, 64]], [29, 25, [0, 0, 64]], [40, 19, [0, 0, 64]]],
    `            let inside = (30..50).contains(&x) && (20..40).contains(&y);\n` + rgb('if inside { 255 } else { 0 }', 'if inside { 255 } else { 0 }', 'if inside { 255 } else { 64 }')),
  tile('r_outline', 'an outline', 'An outline is the outer shape minus the inner shape: inside the big one and not inside the smaller one.',
    'outline frame border edge hollow thick thickness around',
    'Draw the outline, 3 pixels thick, of the rectangle that goes from (8, 8) to (55, 39), in orange on black.',
    [[8, 8, [255, 128, 0]], [10, 20, [255, 128, 0]], [30, 9, [255, 128, 0]], [55, 39, [255, 128, 0]], [11, 11, K], [30, 24, K], [56, 39, K]],
    `            let outer = (8..56).contains(&x) && (8..40).contains(&y);\n            let inner = (11..53).contains(&x) && (11..37).contains(&y);\n            let on = outer && !inner;\n` + rgb('if on { 255 } else { 0 }', 'if on { 128 } else { 0 }', '0')),
  tile('r_halfplane', 'which side of a line', 'For a line from (ax, ay) to (bx, by), the sign of (bx - ax) * (y - ay) - (by - ay) * (x - ax) says on which side the pixel is.',
    'side line half triangle wedge above below slope cross angle region',
    'Paint white the pixels below the line that goes from (0, 47) to (63, 0), and black the others.',
    [[63, 47, W], [32, 24, W], [0, 0, K], [30, 24, K]],
    `            let (ax, ay, bx, by) = (0i64, 47i64, 63i64, 0i64);\n            let side = (bx - ax) * (y as i64 - ay) - (by - ay) * (x as i64 - ax);\n            let level = if side > 0 { 255 } else { 0 };\n` + gray),
  tile('r_plot', 'plotting y = f(x)', 'For each column compute the row of the curve, then compare the pixel\'s row with it; the allowed difference is the thickness.',
    'curve plot graph function line row column equals parabola formula',
    'Plot the line y = x / 2 + 5 in yellow on black, 3 pixels thick.',
    [[10, 10, [255, 255, 0]], [10, 11, [255, 255, 0]], [10, 9, [255, 255, 0]], [40, 25, [255, 255, 0]], [10, 12, K], [40, 20, K]],
    `            let curve = x as i64 / 2 + 5;\n            let on = (y as i64 - curve).abs() <= 1;\n` + rgb('if on { 255 } else { 0 }', 'if on { 255 } else { 0 }', '0')),
  tile('r_sine', 'a wave as a level', 'sin gives -1 to 1, and 128 + 127 * sin(angle) turns it into a byte. For a wave with a period in pixels the angle is 2π * position / period.',
    'sine sin wave bands brightness follows smooth period oscillate',
    'Paint red with a level that follows a sine of x with a period of 32 pixels; green and blue are 0.',
    [[0, 5, [128, 0, 0], 3], [8, 5, [255, 0, 0], 3], [24, 5, [1, 0, 0], 3], [40, 30, [255, 0, 0], 3]],
    `            let angle = std::f32::consts::TAU * x as f32 / 32.0;\n` + rgb('(128.0 + 127.0 * angle.sin()) as u8', '0', '0')),
  tile('r_move', 'motion from time', 'Position is speed times time: t_ms / n moves one pixel every n milliseconds, and % width brings it back to the start.',
    'moves moving motion time speed slides travel position column row right left down',
    'On black, a green bar 3 pixels wide moves to the right, one pixel every 20 milliseconds, and starts again at the left.',
    [[40, 0, [0, 255, 0]], [42, 30, [0, 255, 0]], [43, 30, K], [39, 30, K]],
    `            let left = (t_ms as usize / 20) % width;\n            let on = x >= left && x < left + 3;\n` + rgb('0', 'if on { 255 } else { 0 }', '0'), [0, 400, 800]),
  tile('r_pingpong', 'back and forth', 'Take the time modulo twice the span; while it is past the span, come back with 2 * span - p. That is a triangle wave.',
    'bounce bounces back forth ping pong return triangle wave up down',
    'On white, a blue column 1 pixel wide goes from the left edge to the right edge and back, one pixel every 8 milliseconds.',
    [[16, 3, [0, 0, 255]], [15, 3, W], [17, 3, W], [46, 3, W]],
    `            let span = width - 1;\n            let p = (t_ms as usize / 8) % (2 * span);\n            let col = if p <= span { p } else { 2 * span - p };\n` + rgb('if x == col { 0 } else { 255 }', 'if x == col { 0 } else { 255 }', '255'), [0, 400, 880]),
  tile('r_gravity', 'a throw under gravity', 'With s the time in seconds, a body thrown up at speed v under gravity g is at height v * s - g * s * s / 2. On a canvas y grows downwards, so subtract the height.',
    'gravity falls falling fall thrown jump physics seconds acceleration ball drop',
    'On black, a white square of 4 by 4 pixels is thrown up from the bottom at 60 pixels per second under a gravity of 60 pixels per second squared.',
    [[30, 14, W], [33, 17, W], [33, 18, K], [30, 13, K], [30, 44, K]],
    `            let s = t_ms as f32 / 1000.0;\n            let top = (height - 4) as f32 - (60.0 * s - 60.0 * s * s / 2.0);\n            let on = x >= 30 && x < 34 && y as f32 >= top && (y as f32) < top + 4.0;\n            let level = if on { 255 } else { 0 };\n` + gray, [0, 500, 1000]),
  tile('r_spring', 'swinging around a centre', 'An oscillation is centre + amplitude * sin(time / scale): it swings between centre - amplitude and centre + amplitude.',
    'swing swinging oscillate oscillation pendulum spring cos sin amplitude around',
    'On black, a white row swings up and down around the middle: its y is height / 2 + 15 * sin(t_ms / 500).',
    [[0, 39, W], [50, 39, W], [20, 38, K], [20, 24, K]],
    `            let row = (height as f32 / 2.0 + 15.0 * (t_ms as f32 / 500.0).sin()).round() as usize;\n            let level = if y == row { 255 } else { 0 };\n` + gray, [0, 300, 785]),
  tile('r_polar', 'the angle around a centre', 'atan2(dy, dx) gives the angle of a pixel around a centre, from -π to π; dividing it cuts the plane into sectors.',
    'angle sector slice pie wheel polar atan2 direction turn',
    'Draw a wheel of 8 equal sectors around the centre, alternately white and black.',
    [[42, 27, W], [22, 21, W], [35, 34, K], [29, 14, K]],
    `            let dx = x as f32 - (width / 2) as f32;\n            let dy = y as f32 - (height / 2) as f32;\n            let sector = ((dy.atan2(dx) + std::f32::consts::PI) / (std::f32::consts::PI / 4.0)) as usize;\n            let level = if sector % 2 == 0 { 255 } else { 0 };\n` + gray),
  tile('r_hash', 'cheap noise', 'Multiply the coordinates by large odd numbers, mix the bits with a shift and xor, and keep one byte: the same pixel always gets the same value.',
    'noise random static grain hash speckle',
    'Fill the canvas with gray noise that is the same on every frame.',
    (px, w) => [[0, 0], [1, 0], [17, 5], [63, 47], [30, 20]].every(([x, y]) => at(px, w, x, y)[0] === noise(x, y) && at(px, w, x, y)[3] === 255),
    `            let mut n = (x as u32).wrapping_mul(374761393).wrapping_add((y as u32).wrapping_mul(668265263));\n            n = (n ^ (n >> 13)).wrapping_mul(1274126177);\n            let level = (n >> 24) as u8;\n` + gray),
  tile('r_mirror', 'symmetry by folding', 'min(x, width - 1 - x) is the distance to the nearest side: draw with it and the two halves come out mirrored.',
    'symmetry symmetric mirror fold both sides nearest edge',
    'Paint green growing from both side edges towards the middle: the level is 8 times the distance to the nearest side.',
    [[0, 0, K, 0], [63, 0, K, 0], [31, 5, [0, 248, 0], 0], [32, 5, [0, 248, 0], 0], [10, 5, [0, 80, 0], 0], [53, 5, [0, 80, 0], 0]],
    `            let d = x.min(width - 1 - x);\n` + rgb('0', '(d * 8) as u8', '0')),
  tile('r_over', 'a layer with opacity', 'To put a colour over another with opacity alpha (0 to 255), each channel is (top * alpha + bottom * (255 - alpha)) / 255.',
    'opacity transparent layers layer over top blend average half alpha',
    'Background: vertical bars 8 pixels wide, white then black. Over it, a blue square from (20, 12) to (43, 35) at 60% opacity.',
    [[24, 20, [0, 0, 153], 3], [34, 20, [102, 102, 255], 3], [0, 0, W], [8, 0, K]],
    `            let bottom = if (x / 8) % 2 == 0 { 255usize } else { 0 };\n            let top = [0usize, 0, 255];\n            let alpha = if (20..44).contains(&x) && (12..36).contains(&y) { 153 } else { 0 };\n            for c in 0..3 {\n                pixels[i + c] = ((top[c] * alpha + bottom * (255 - alpha)) / 255) as u8;\n            }\n            pixels[i + 3] = 255;\n`),
  tile('r_shapes', 'squares and diamonds from other distances', 'The larger of |dx| and |dy| is the distance that draws a square; their sum is the one that draws a diamond.',
    'square diamond rhombus distance horizontal vertical max plus',
    'Around the centre, draw a gray (128, 128, 128) square of half-side 15 with a white diamond of the same reach inside it, on black.',
    [[32, 24, W], [46, 24, W], [44, 36, [128, 128, 128]], [48, 24, K], [32, 40, K]],
    `            let dx = (x as i64 - (width / 2) as i64).abs();\n            let dy = (y as i64 - (height / 2) as i64).abs();\n            let level = if dx + dy <= 15 { 255 } else if dx.max(dy) <= 15 { 128 } else { 0 };\n` + gray),
  tile('r_order', 'several shapes', 'Test the shapes in order with if / else if: the first one that matches wins, and the background is the last else. Keep the colour in a tuple.',
    'several shapes two three many both another background order front',
    'On dark gray (32, 32, 32): a yellow disc of radius 9 at (24, 24) in front of a cyan rectangle, x from 28 to 51 and y from 10 to 21.',
    [[30, 20, [255, 255, 0]], [24, 24, [255, 255, 0]], [40, 15, [0, 255, 255]], [0, 0, [32, 32, 32]], [52, 15, [32, 32, 32]]],
    `            let dx = x as i64 - 24;\n            let dy = y as i64 - 24;\n            let (r, g, b) = if dx * dx + dy * dy <= 81 {\n                (255, 255, 0)\n            } else if (28..52).contains(&x) && (10..22).contains(&y) {\n                (0, 255, 255)\n            } else {\n                (32, 32, 32)\n            };\n` + rgb('r', 'g', 'b')),
  tile('r_fade', 'keeping a value in range', 'min and max clamp a value: a level that grows with time must stop at 255, or the byte wraps around to 0.',
    'fade clamp limit stays stop never above below range grows time',
    'Fade the whole canvas from black to white: the gray level is t_ms / 2 and stays at 255 after that.',
    [[0, 0, W, 0], [63, 47, W, 0]],
    `            let level = (t_ms / 2).min(255) as u8;\n` + gray, [0, 200, 1000]),

  fn('f_lerp', 'linear interpolation', 'a + (b - a) * t goes from a (t = 0) to b (t = 1); it is the base of every gradient, fade and animation.',
    'lerp interpolate mix between blend',
    'Write `pub fn lerp(a: f32, b: f32, t: f32) -> f32` that returns the value a fraction t of the way from a to b.',
    'assert_eq!(lerp(2.0, 6.0, 0.0), 2.0); assert_eq!(lerp(2.0, 6.0, 1.0), 6.0); assert!((lerp(2.0, 6.0, 0.25) - 3.0).abs() < 1e-5); assert!((lerp(10.0, 0.0, 0.5) - 5.0).abs() < 1e-5);',
    `pub fn lerp(a: f32, b: f32, t: f32) -> f32 {\n    a + (b - a) * t\n}\n`),
  fn('f_smoothstep', 'a smooth edge', 'Bring x to 0..1 between two edges, clamp it, then 3t² - 2t³ makes the change start and end gently.',
    'smoothstep smooth edge ease soft clamp',
    'Write `pub fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32` that is 0 below edge0, 1 above edge1 and a smooth curve between them.',
    'assert_eq!(smoothstep(0.0, 1.0, -1.0), 0.0); assert_eq!(smoothstep(0.0, 1.0, 2.0), 1.0); assert!((smoothstep(0.0, 1.0, 0.5) - 0.5).abs() < 1e-5); assert!((smoothstep(2.0, 4.0, 2.5) - 0.15625).abs() < 1e-5);',
    `pub fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {\n    let t = ((x - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);\n    t * t * (3.0 - 2.0 * t)\n}\n`),
  fn('f_map_range', 'from one range to another', 'First find where the value is inside its range (0 to 1), then place that fraction in the other range.',
    'map range scale convert remap proportion',
    'Write `pub fn map_range(v: f32, in_lo: f32, in_hi: f32, out_lo: f32, out_hi: f32) -> f32` that takes v from the range in_lo..in_hi to the range out_lo..out_hi.',
    'assert!((map_range(5.0, 0.0, 10.0, 0.0, 100.0) - 50.0).abs() < 1e-4); assert!((map_range(0.0, -1.0, 1.0, 0.0, 255.0) - 127.5).abs() < 1e-4); assert!((map_range(3.0, 2.0, 4.0, 10.0, 0.0) - 5.0).abs() < 1e-4);',
    `pub fn map_range(v: f32, in_lo: f32, in_hi: f32, out_lo: f32, out_hi: f32) -> f32 {\n    let t = (v - in_lo) / (in_hi - in_lo);\n    out_lo + (out_hi - out_lo) * t\n}\n`),
  fn('f_inside_circle', 'point in a circle', 'Compare squared distances: dx * dx + dy * dy <= r * r, with no square root and no floats.',
    'circle inside point distance radius hit',
    'Write `pub fn inside_circle(px: i32, py: i32, cx: i32, cy: i32, r: i32) -> bool` that says whether the point (px, py) is inside or on the circle of centre (cx, cy) and radius r.',
    'assert!(inside_circle(3, 4, 0, 0, 5)); assert!(!inside_circle(4, 4, 0, 0, 5)); assert!(inside_circle(10, 10, 10, 10, 0)); assert!(inside_circle(-2, 7, 1, 7, 3)); assert!(!inside_circle(-3, 7, 1, 7, 3));',
    `pub fn inside_circle(px: i32, py: i32, cx: i32, cy: i32, r: i32) -> bool {\n    let dx = px - cx;\n    let dy = py - cy;\n    dx * dx + dy * dy <= r * r\n}\n`),
  fn('f_step', 'one step of a simulation', 'Each step, the acceleration changes the velocity and the new velocity changes the position (semi-implicit Euler); dt is the length of the step in seconds.',
    'simulation step physics velocity gravity euler integrate position acceleration',
    'Write `pub fn step(pos: f32, vel: f32, acc: f32, dt: f32) -> (f32, f32)` that advances a body by dt seconds and returns its new position and velocity: first the velocity changes by acc * dt, then the position by the new velocity * dt.',
    'assert_eq!(step(0.0, 0.0, 10.0, 1.0), (10.0, 10.0)); assert_eq!(step(5.0, 2.0, 0.0, 0.5), (6.0, 2.0)); let (p, v) = step(1.0, 4.0, -2.0, 0.5); assert!((v - 3.0).abs() < 1e-5 && (p - 2.5).abs() < 1e-5);',
    `pub fn step(pos: f32, vel: f32, acc: f32, dt: f32) -> (f32, f32) {\n    let vel = vel + acc * dt;\n    (pos + vel * dt, vel)\n}\n`),
  fn('f_rotate', 'turning a point', 'A rotation by an angle keeps the length: x\' = x * cos - y * sin and y\' = x * sin + y * cos.',
    'rotate rotation turn angle spin point cos sin',
    'Write `pub fn rotate(x: f32, y: f32, angle: f32) -> (f32, f32)` that turns the point (x, y) around the origin by angle radians.',
    'let (x, y) = rotate(1.0, 0.0, std::f32::consts::FRAC_PI_2); assert!(x.abs() < 1e-5 && (y - 1.0).abs() < 1e-5); let (x, y) = rotate(0.0, 2.0, std::f32::consts::PI); assert!(x.abs() < 1e-5 && (y + 2.0).abs() < 1e-5); assert_eq!(rotate(3.0, 4.0, 0.0), (3.0, 4.0));',
    `pub fn rotate(x: f32, y: f32, angle: f32) -> (f32, f32) {\n    let (sin, cos) = angle.sin_cos();\n    (x * cos - y * sin, x * sin + y * cos)\n}\n`),
  fn('f_ping_pong', 'counting up and back down', 'Take t modulo twice the span; past the span, the answer is 2 * span - p. A span of 0 has only one place.',
    'ping pong bounce back forth triangle wave',
    'Write `pub fn ping_pong(t: u32, span: u32) -> u32` that counts 0, 1, ..., span, span - 1, ..., 1, 0, 1, ... as t grows; with span 0 it is always 0.',
    'assert_eq!((0..9).map(|t| ping_pong(t, 3)).collect::<Vec<_>>(), vec![0, 1, 2, 3, 2, 1, 0, 1, 2]); assert_eq!(ping_pong(7, 0), 0); assert_eq!(ping_pong(1000, 63), 8);',
    `pub fn ping_pong(t: u32, span: u32) -> u32 {\n    if span == 0 {\n        return 0;\n    }\n    let p = t % (2 * span);\n    if p <= span { p } else { 2 * span - p }\n}\n`),
  ...pilot,
  ...typedPilot,
  paletteOffset,
  // Os relatórios de verify exibem apenas o ID, sem o nome do caderno.
  ...Array.from(structural.values(), r => ({ ...r, id: r.id + '_structure' })),
];

// ---- choosing recipes for a request: shared words, rarer words count more. No model involved.
const STOP = new Set('write tile program that the and with for from are its when where each all one into than then they this which while whose alpha 255 pixel pixels canvas draw draws drawn paint paints fill fills whole pub usize u32 i32 f32 returns return'.split(' '));
const words = (text) => [...new Set(text.toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? [])].map((w) => w.replace(/(?:es|s)$/, (m) => (w.length > 4 ? '' : m))).filter((w) => !STOP.has(w));
const DOCS = RECIPES.map((r) => ({ r, bag: new Set(words(r.book ? r.words : `${r.concept} ${r.words} ${r.ask}`)) }));
/** The k recipes of this kind closest to the request, best first; fewer when nothing is shared. */
export function pick(ask, kind, k, book) {
	if (book !== undefined && !isPilotBook(book)) throw new Error('recipeBook inválido');
	if (book === STRUCTURE_BOOK) return pick(ask, kind, k, RGB_BOOK).map(r => structural.get(r.id));
	if (book === PALETTE_BOOK) return pick(ask, kind, k, RGB_BOOK).map(r => r === stitch ? paletteOffset : r);
	const docs = DOCS.filter((d) => d.r.kind === kind && d.r.book === book);
	const idf = (w) => Math.log(1 + docs.length / docs.filter((d) => d.bag.has(w)).length);
	const q = words(ask);
	return docs.map((d) => ({ r: d.r, score: q.reduce((s, w) => s + (d.bag.has(w) ? idf(w) : 0), 0) }))
		.filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, k).map((d) => d.r);
}

// Ensaio lexical isolado. Não participa de pick, do prompt nem do treino.
export function selectTechnical(ask, kind, version) {
	if (version !== 'technical-en-pt-v1') throw new Error('Unknown selector version');
	if (kind !== 'tile') return null;
	const text = ask.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
	const image = /\b(?:rgba|pixels?)\b/.test(text);
	const avoidReuse = /\b(?:not|never|nao|nunca)\s+(?:reus\w*|reutiliz\w*)\b/.test(text);
	const reuse = !avoidReuse && /\b(?:keep|existing|reutiliz\w*|reus\w*|mantenha|existente)\b/.test(text);
	const inPlace = /\b(?:without allocat\w*|sem aloc\w*)\b/.test(text);
	if (image && (inPlace || (reuse && /\bbuffer\b/.test(text)))) return 'rw_rgba_rgb';

	const centered = /\b(?:cent(?:er|re|ered|red)|centro|centrad[oa])\b/.test(text);
	const edge = /\b(?:corner|canto)\b|\(\s*0\s*,\s*0\s*\)/.test(text);
	const subtract = /\b(?:subtract\w*|subtra\w*|underflow)\b/.test(text);
	if ((centered && edge && /\b(?:disc|disk|circle|disco|circulo)\b/.test(text)) ||
		(subtract && /\b(?:offset|deslocamento)\b/.test(text))) return 'rw_offset_rgb';
	return null;
}
