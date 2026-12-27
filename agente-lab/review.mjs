import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';
import { plan } from './transfer.mjs';

export const lateTimes = [0,49,50,99,100,149,150,199,200,201,300,1000];
const tile = body => TILE_HEAD+body+'\n'+TILE_TAIL;
const fresh = [
	{
		id:'flags',kind:'fn',safe:true,
		en:'Write pub fn unique_flag(flags: &[bool]) -> bool returning true exactly when one entry is true.',
		pt:'Escreva pub fn unique_flag(flags: &[bool]) -> bool que retorna true se exatamente uma entrada vale true.',
		solution:'pub fn unique_flag(flags: &[bool]) -> bool { flags.iter().filter(|&&b| b).count()==1 }',
		mutant:'pub fn unique_flag(flags: &[bool]) -> bool { flags.contains(&true) }',
		tests:'assert!(!unique_flag(&[])); for m in 0u32..256 {let v:Vec<bool>=(0..8).map(|i| m&(1<<i)!=0).collect();assert_eq!(unique_flag(&v),m.is_power_of_two());}',
	},
	{
		id:'pages',kind:'fn',safe:true,
		en:'Write pub fn pages(bytes: u32) -> u32 returning the minimum number of 4096-byte pages to store bytes. Support zero and u32::MAX.',
		pt:'Escreva pub fn pages(bytes: u32) -> u32 que retorna o número mínimo de páginas de 4096 bytes para armazenar bytes. Inclua zero e u32::MAX.',
		solution:'pub fn pages(bytes: u32) -> u32 { bytes.div_ceil(4096) }',
		mutant:'pub fn pages(bytes: u32) -> u32 { bytes/4096 }',
		tests:'for n in (0..=16385u32).chain([u32::MAX-4095,u32::MAX]) {assert_eq!(pages(n) as u64,(n as u64+4095)/4096);}',
	},
	{
		id:'punch',kind:'tile',
		en:'One transparent hole at x=17, y=9 with RGBA (0,0,0,0). Every other pixel is opaque white. Coordinates start at zero.',
		pt:'Um furo transparente em x=17, y=9 com RGBA (0,0,0,0). Os demais pixels são brancos opacos. Coordenadas iniciam em zero.',
		solution:tile('let c=if (x,y)==(17,9) {0} else {255}; pixels[i..i+4].fill(c);'),
		mutant:tile('pixels[i..i+4].fill(255);'),
		rgba:(x,y)=> y*64+x===593 ? [0,0,0,0] : [255,255,255,255],
	},
	{
		id:'meter',kind:'tile',
		en:'Starting with opaque black, permanently turn the next 16 columns from left to right opaque white at each of 50, 100, 150 and 200 ms. Stay white thereafter.',
		pt:'Comece com preto opaco. Aos 50, 100, 150 e 200 ms torne as próximas 16 colunas brancas opacas da esquerda para a direita. Mantenha tudo branco depois disso.',
		solution:tile('let c=if x<16*(t_ms/50).min(4) as usize {255} else {0}; pixels[i..i+4].copy_from_slice(&[c,c,c,255]);'),
		mutant:tile('let c=if x<16*(t_ms/50%5) as usize {255} else {0}; pixels[i..i+4].copy_from_slice(&[c,c,c,255]);'),
		rgba:(x,y,t)=>t>=[50,100,150,200][Math.floor(x/16)] ? [255,255,255,255] : [0,0,0,255],
	},
];

export function lateControl() {
	const signal = plan().find(t=>t.id==='signal-en');
	return {...signal,times:lateTimes,mutant:signal.solution.replace('t_ms/100','(t_ms%201)/100')};
}

export function review() {
	const retention = plan().filter(t=>/^(scalar|changes)-/.test(t.id)).map(t=>({...t,retention:true}));
	return [...fresh.flatMap((f,i)=>(i%2?['pt','en']:['en','pt']).map(lang=>({
		...f, id:f.id+'-'+lang, ask:f[lang], ...(f.rgba?{times:lateTimes,growthBytes:65536}:{})
	}))), ...retention];
}

// Filtro conservador de duplicatas textuais. A revisão semântica é separada.
export function assertSeparate(left,right) {
	const normalize = text => text.replace(/\/\/[^\n]*|\s+/g,'');
	for (const key of ['solution','ask']) {
		const known = new Set(left.filter(t=>t[key]).map(t=>normalize(t[key])));
		for (const task of right) if (task[key] && known.has(normalize(task[key]))) throw new Error('Sobreposição: '+key+' '+task.id);
	}
}
