import { SEEDS } from './seeds.mjs';
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { TILE_NOTE } from '../prompt.mjs';

function replay(id,from,to) {
	const seed = SEEDS.find(s=>s.id===id);
	return {...seed,safe:true,replay:true,solution:seed.code,broken:seed.code.replace(from,to),stage:'compile'};
}

function tile(id,ask,rgba,body,mutate,stage='wrong') {
	const solution = TILE_HEAD+body+'\n'+TILE_TAIL;
	return {id,ask:ask+TILE_NOTE,kind:'tile',times:[0,1,31,32,63,64,127,128,191,192,255,256,1000],
		growthBytes:65536,rgba,solution,broken:mutate(solution),stage};
}

export const examples = [
	replay('min_max','Some((low, high))','(low, high)'),
	replay('count_evens','let mut count','let count'),
	{
		id:'discount', kind:'fn', safe:true, stage:'test',
		ask:'Escreva pub fn discount(price: u16, coupon: u16) -> u16. Subtraia o cupom sem deixar o preço negativo.',
		solution:'pub fn discount(price: u16, coupon: u16) -> u16 { price.saturating_sub(coupon) }\n',
		broken:'pub fn discount(price: u16, coupon: u16) -> u16 { price.wrapping_sub(coupon) }\n',
		tests:'for p in [0u16,1,83,65535] { for c in [0u16,2,83,65535] {assert_eq!(discount(p,c),if p>c {p-c} else {0});} }',
		feedback:'discount(1, 2) should be 0.',
	},
	{
		id:'letters', kind:'fn', safe:true, stage:'compile',
		ask:'Escreva pub fn uppercase(s: &str) -> String que converte para maiúsculas Unicode.',
		solution:'pub fn uppercase(s: &str) -> String { s.to_uppercase() }\n',
		broken:'pub fn uppercase(s: &str) -> String { s }\n',
		tests:'assert_eq!(uppercase("áßb"),"ÁSSB");assert_eq!(uppercase(""),"");assert_eq!(uppercase("🐟1"),"🐟1");',
	},
	tile('checker','Paint opaque green and black alternating squares of side 8, starting green at the origin.',
		(x,y)=>[0,(x%16<8)===(y%16<8)?255:0,0,255],
		'let g = if (x/8+y/8)%2==0 {255} else {0};\n            pixels[i..i+4].copy_from_slice(&[0,g,0,255]);',
		s=>s.replace('y/8','y/4')),
	tile('stride','Escreva em RGBA o índice linear do pixel módulo 256 no vermelho, 12 no verde, 32 no azul, alfa 255.',
		(x,y)=>[(64*y+x)%256,12,32,255],
		'let r = ((y*width+x)%256) as u8;\n            pixels[i..i+4].copy_from_slice(&[r,12,32,255]);',
		s=>s.replace('y*width','y*height')),
	tile('cutout','Set RGB to (12,34,56) everywhere. Set alpha to 60 inside the vertical strip 10 <= x < 15 and 240 elsewhere.',
		x=>[12,34,56,[10,11,12,13,14].includes(x)?60:240],
		'let a = if x>=10 && x<15 {60} else {240};\n            pixels[i..i+4].copy_from_slice(&[12,34,56,a]);',
		s=>s.replace('let a =','let a: usize ='),'compile'),
	tile('pulse','Alterne a cada 64 ms entre amarelo opaco e magenta opaco na tela inteira, começando com amarelo.',
		(x,y,t)=>t%128<64?[255,255,0,255]:[255,0,255,255],
		'let c = if (t_ms/64)%2==0 {[255,255,0,255]} else {[255,0,255,255]};\n            pixels[i..i+4].copy_from_slice(&c);',
		s=>s.replace('t_ms/64','t_ms/65')),
];

// Controles de desenvolvimento independentes do treino e da avaliação.
export const dev = [
	tile('axis','Encode the row in blue.',(x,y)=>[0,0,y,255],
		'pixels[i..i+4].copy_from_slice(&[0,0,y as u8,255]);',s=>s.replace('0,0,y','0,0,x')),
	{ id:'negate',kind:'fn',safe:true,stage:'test',ask:'Invert the boolean.',
		solution:'pub fn negate(x:bool)->bool{!x}',broken:'pub fn negate(x:bool)->bool{x}',
		tests:'assert!(!negate(true));assert!(negate(false));' },
];
