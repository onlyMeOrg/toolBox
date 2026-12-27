// A equação define onde há luz. A escolha de matiz é livre.
import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';
export const times = [0,250,500,750,1000];

const designs = [
	{
		id:'tide',
		pt:'Crie ondas circulares que viajam enquanto o centro oscila para os lados. Escolha a paleta. Use alfa 255. Faça o maior canal RGB acompanhar L de escuro a claro.',
		en:'Create travelling circular waves with a center swaying sideways. Choose the palette. Alpha 255. Let the largest RGB channel follow L from dark to bright.',
		equation:'p = 2π t_ms / 1000, r = hypot(x - 32 - 7 sin(p), y - 24), L = 0.5 + 0.5 cos(0.55 r - p).',
		field:(x,y,p)=>(1+Math.cos(0.55*Math.hypot(x-32-7*Math.sin(p),y-24)-p))/2,
		rust:'let r = (u-7.0*p.sin()).hypot(v);\n            let l = 0.5 + 0.5*(0.55*r-p).cos();',
	},
	{
		id:'lantern',
		pt:'Revele faixas luminosas em movimento dentro de uma flor de cinco pétalas. Fundo escuro. Escolha a paleta. Alfa 255. O maior canal RGB acompanha L.',
		en:'Show moving luminous bands inside a five-petal flower. Dark background. Choose the palette. Alpha 255. The largest RGB channel follows L.',
		equation:'u=x-32, v=y-24, p=2π t_ms/1000, a=atan2(v,u). L=0.65+0.35 sin(0.6 v+p) if hypot(u,v)<15+6 cos(5 a), else 0.',
		field:(x,y,p)=>Math.hypot(x-32,y-24)<15+6*Math.cos(5*Math.atan2(y-24,x-32))?0.65+0.35*Math.sin(0.6*(y-24)+p):0,
		rust:'let l = if u.hypot(v)<15.0+6.0*(5.0*v.atan2(u)).cos() {0.65+0.35*(0.6*v+p).sin()} else {0.0};',
	},
];

export function compositions() {
	return designs.flatMap((design,i)=>(i?['en','pt']:['pt','en']).map(lang=>{
		const solution = TILE_HEAD+'let u=x as f32-32.0; let v=y as f32-24.0;\n            '+
			'let p=std::f32::consts::TAU*t_ms as f32/1000.0;\n            '+design.rust+'\n            '+
			'let c=(l*255.0) as u8; pixels[i..i+4].copy_from_slice(&[c,(l*l*188.0) as u8,55+c/2,255]);\n'+TILE_TAIL;
		return { id:design.id+'-'+lang, kind:'tile', ask:design[lang]+' '+design.equation, times,
			growthBytes:65536, field:design.field, solution };
	}));
}

export function framesAt(field) {
	return times.map(t=>{
		const px = new Uint8Array(64*48*4);
		for (let j=0;j<3072;j++) px.set([Math.round(255*field(j%64,Math.floor(j/64),t*Math.PI/500)),0,0,255],4*j);
		return px;
	});
}

function correlation(a,b) {
	const avg = v=>v.reduce((x,y)=>x+y,0)/v.length;
	const ma=avg(a), mb=avg(b);
	let aa=0,bb=0,ab=0;
	for (let i=0;i<a.length;i++) {
		const x=a[i]-ma,y=b[i]-mb;
		aa+=x*x; bb+=y*y; ab+=x*y;
	}
	return aa*bb>0 ? ab/Math.sqrt(aa*bb) : 0;
}

export function assess(task,frames) {
	if (frames?.length!==times.length || frames.some(px=>px.length!==12288)) return {pass:false};
	const observed=[], target=[];
	for (const [k,px] of frames.entries()) {
		const a=[], b=[];
		for (let j=0;j<3072;j++) {
			const i=4*j;
			if (px[i+3]!==255) return {pass:false};
			a.push(Math.max(px[i],px[i+1],px[i+2])/255);
			b.push(task.field(j%64,Math.floor(j/64),times[k]*Math.PI/500));
		}
		observed.push(a); target.push(b);
	}
	const delta = rows=>rows.slice(1).flatMap((r,k)=>r.map((v,j)=>v-rows[k][j]));
	const shape = Math.min(...observed.map((r,k)=>correlation(r,target[k])));
	const contrast = Math.min(...observed.map(r=>Math.max(...r)-Math.min(...r)));
	const motion = correlation(delta(observed),delta(target));
	const loop = observed[0].reduce((s,v,i)=>s+Math.abs(v-observed.at(-1)[i]),0)/3072;
	return {shape,motion,contrast,loop,pass:shape>=0.85 && motion>=0.75 && contrast>=0.5 && loop<=0.03};
}
