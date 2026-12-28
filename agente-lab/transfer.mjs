import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';
import { repairUser, whyText } from './prompt.mjs';

const families = [
	{
		id: 'window', sig: 'pub fn window(b: &[u8], start: usize, n: usize) -> Option<&[u8]>',
		en: 'Borrow n bytes starting at start. Return None on overflow or invalid range. Allow an empty slice at the end.',
		pt: 'Empreste n bytes a partir de start. Retorne None em caso de estouro ou intervalo inválido. Aceite uma fatia vazia no fim.',
		body: 'b.get(start..start.checked_add(n)?)',
		tests: 'let b = [3,5,8]; for s in [0,1,2,3,4,usize::MAX] { for n in [0,1,2,3,4,usize::MAX] { assert_eq!(window(&b,s,n), if s<=3 && n<=3-s {Some(&b[s..s+n])} else {None}); } } assert_eq!(window(&[],0,0),Some(&[][..]));',
	},
	{
		id: 'scalar', sig: 'pub fn last_char(s: &str) -> Option<char>',
		en: 'Return the final Unicode scalar or None for empty input.',
		pt: 'Retorne o último escalar Unicode ou None se a entrada estiver vazia.',
		body: 's.chars().next_back()',
		tests: 'for (s,c) in [("",None),("a ",Some(\' \')),("açãoé",Some(\'é\')),("aa🌿",Some(\'🌿\')),("é",Some(\'́\'))] { assert_eq!(last_char(s),c); }',
	},
	{
		id: 'changes', sig: 'pub fn changes(xs: &[i8]) -> usize',
		en: 'Count adjacent pairs with unequal values, including overlapping pairs.',
		pt: 'Conte pares vizinhos com valores diferentes, incluindo pares sobrepostos.',
		body: 'xs.windows(2).filter(|p| p[0]!=p[1]).count()',
		tests: 'assert_eq!(changes(&[]),0); assert_eq!(changes(&[-128]),0); assert_eq!(changes(&[-128,127,127,-128]),2); for mask in 0..256 { let v: Vec<i8> = (0..8).map(|i| ((mask>>i)&1) as i8).collect(); assert_eq!(changes(&v), (1..8).filter(|&i| v[i]!=v[i-1]).count()); }',
	},
	{
		id: 'midpoint', sig: 'pub fn midpoint(a: u32, b: u32) -> u32',
		en: 'Compute the floor of the average without overflow.',
		pt: 'Calcule a média arredondada para baixo sem estouro.',
		body: '((a as u64 + b as u64)/2) as u32', broken: '(a+b)/2', stage: 'test',
		detail: 'midpoint(4294967295, 4294967295) must return 4294967295.',
		tests: 'let xs=[0,1,2,13,u32::MAX-1,u32::MAX]; for a in xs { for b in xs { assert_eq!(midpoint(a,b),(a&b)+((a^b)>>1)); } }',
	},
	{
		id: 'swap', sig: 'pub fn swap_pair(p: [i16; 2]) -> [i16; 2]',
		en: 'Return the two elements in reverse order.',
		pt: 'Retorne os dois elementos na ordem inversa.',
		body: '[p[1],p[0]]', broken: 'let (a,b) = p; [b,a]', stage: 'compile',
		detail: 'error[E0308]: mismatched types, expected array [i16; 2], found tuple.',
		tests: 'for x in [0,1,-3,i16::MIN,i16::MAX] { for y in [-1,0,7] { assert_eq!(swap_pair([x,y]),[y,x]); } }',
	},
	{
		id: 'gutter',
		en: 'Paint the rightmost 3 columns and the bottom 2 rows opaque white. Paint all other pixels opaque black.',
		pt: 'Pinte as 3 colunas mais à direita e as 2 linhas inferiores de branco opaco. Pinte o restante de preto opaco.',
		body: 'let v = if x+3>=width || y+2>=height {255} else {0}; pixels[i..i+4].copy_from_slice(&[v,v,v,255]);',
		rgba: (x,y) => x>=61 || y>=46 ? [255,255,255,255] : [0,0,0,255],
	},
	{
		id: 'matte',
		en: 'Set RGB to (7,19,31) everywhere. Alpha is 0 on the main diagonal x=y, 128 above it (y<x), 255 below it.',
		pt: 'Use RGB (7,19,31) em toda a tela. Alfa vale 0 na diagonal principal x=y, 128 acima dela (y<x), 255 abaixo.',
		body: 'let a = if x==y {0} else if x>y {128} else {255}; pixels[i..i+4].copy_from_slice(&[7,19,31,a]);',
		rgba: (x,y) => [7,19,31, y<x ? 128 : y>x ? 255 : 0],
	},
	{
		id: 'signal',
		en: 'Fill every pixel with opaque pure red until 99 ms, pure green from 100 to 199 ms and pure blue from 200 ms onward. Use 255 for the active channel.',
		pt: 'Preencha a tela com vermelho puro opaco até 99 ms, verde puro de 100 a 199 ms e azul puro a partir de 200 ms. Use 255 no canal ativo.',
		body: 'let mut c = [0,0,0,255]; c[(t_ms/100).min(2) as usize]=255; pixels[i..i+4].copy_from_slice(&c);',
		rgba: (x,y,t) => t<100 ? [255,0,0,255] : t<200 ? [0,255,0,255] : [0,0,255,255],
	},
];

export function plan() {
	return families.flatMap((f,i) => (i%2 ? ['pt','en'] : ['en','pt']).map(lang => {
		const id = f.id+'-'+lang;
		if (f.rgba) return { id, kind:'tile', ask:f[lang], rgba:f.rgba, times:[0,99,100,199,200],
			growthBytes:65536, solution:TILE_HEAD+f.body+'\n'+TILE_TAIL };
		const code = body => f.sig+' { '+body+' }';
		const ask = (lang==='en' ? 'Use safe Rust. ' : 'Use Rust seguro. ')+f.sig+'. '+f[lang];
		const broken = f.broken && code(f.broken);
		return { id, kind:'fn', safe:true, tests:f.tests, broken, stage:f.stage, solution:code(f.body),
			ask:broken ? repairUser(ask,broken,whyText(f.stage,f.detail)) : ask };
	}));
}

export function score(task, { frames, viewBytes, memoryBytes, lastFrameGrowth }) {
	if (!frames || frames.length !== task.times.length || !memoryBytes || viewBytes !== memoryBytes ||
		lastFrameGrowth < task.growthBytes || !Number.isInteger(lastFrameGrowth)) return { pass:false };
	const errors = frames.map((px,n) => {
		if (px.length !== 64*48*4) return 3072;
		let count = 0;
		for (let i=0; i<3072; i++) {
			const expected = task.rgba(i%64, Math.floor(i/64), task.times[n]);
			if (expected.some((c,j) => px[i*4+j] !== c)) count++;
		}
		return count;
	});
	return { errors, pass:errors.every(n => n===0) };
}

export function checkConfig(q) {
	const mode = q.get('transfer');
	const seeds = ['mapping','mapping-probe'].includes(mode)?['7']:['curves','grammar'].includes(mode)?['6']:mode==='visual'?['5']:mode==='review'?['3','4']:['1','2'];
	const args = { calls:'1', cpu:'1', temp:'0.3', transfer:['visual','review','curves','grammar','mapping','mapping-probe'].includes(mode)?mode:'1' };
	if (!seeds.includes(q.get('seed')) || Object.entries(args).some(([k,v]) => q.get(k)!==v) ||
		[...q.keys()].some(k => !Object.hasOwn(args,k) && !['seed','model'].includes(k))) {
		throw new Error('Use --transfer com semente 1 ou 2, --review com 3 ou 4, --visual com 5 --curves ou --grammar com 6, --mapping ou --mapping-probe com 7. Exige --calls 1 --cpu --temp 0.3 sem outros tratamentos.');
	}
}
