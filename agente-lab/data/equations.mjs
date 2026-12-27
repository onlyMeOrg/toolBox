// Parâmetros em pixels, ângulos em radianos. As duas linguagens usam o mesmo campo.
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { TILE_NOTE, chatml, repairUser, whyText } from '../prompt.mjs';
import { times, assess } from '../visual.mjs';

const designs = [
	{
		family:'ribbon', values:[0.10,0.32], palette:[[11,8,42],[19,151,181],[250,246,176]],
		pt:'Ondule faixas horizontais. Aumentar k aproxima as cristas. A amplitude vertical é 6 pixels.',
		en:'Bend horizontal bands. Higher k brings crests closer. Vertical amplitude is 6 pixels.',
		eq:'L = (1 + cos(0.42 (v - 6 sin(k u + p)))) / 2',
		rust:'0.5 + 0.5*(0.42*(v-6.0*(k*u+p).sin())).cos()',
		field:(x,y,p,k)=>(1+Math.cos(0.42*(y-6*Math.sin(k*x+p))))/2,
	},
	{
		family:'petals', values:[3,7], palette:[[18,5,40],[196,36,90],[255,223,132]],
		pt:'Faça uma roseta de luz. k controla quantas pétalas giram. A fase desloca a curva polar.',
		en:'Trace a glowing rosette. k counts rotating petals. Phase shifts the polar curve.',
		eq:'L = exp(-0.42 |hypot(u,v) - 14 - 6 cos(k atan2(v,u) - p)|)',
		rust:'(-0.42*(u.hypot(v)-14.0-6.0*(k*v.atan2(u)-p).cos()).abs()).exp()',
		field:(x,y,p,k)=>Math.exp(-0.42*Math.abs(Math.hypot(x,y)-14-6*Math.cos(k*Math.atan2(y,x)-p))),
	},
	{
		family:'diamond', values:[1,8], palette:[[8,25,45],[34,169,141],[239,248,210]],
		pt:'Pulse o contorno de um losango. k alarga e suaviza a luz em torno da isolinha de distância Manhattan.',
		en:'Pulse a diamond outline. k spreads and softens the glow around the Manhattan distance contour.',
		eq:'d = |u|+|v|-19-4 sin(p), L = exp(-|d|/k)',
		rust:'(-((u.abs()+v.abs())-19.0-4.0*p.sin()).abs()/k).exp()',
		field:(x,y,p,k)=>Math.exp(-Math.abs(Math.abs(x)+Math.abs(y)-19-4*Math.sin(p))/k),
	},
	{
		family:'beats', values:[0.05,0.26], palette:[[23,8,54],[124,61,199],[253,188,141]],
		pt:'Cruze duas ondas para formar franjas de interferência. k inclina a segunda onda e aproxima os nós.',
		en:'Cross two waves to draw interference fringes. k tilts the second wave and tightens the nodes.',
		eq:'L = 0.5 + 0.25 (sin(0.4 u+p) + sin(0.35 u+k v-p))',
		rust:'0.5+0.25*((0.4*u+p).sin()+(0.35*u+k*v-p).sin())',
		field:(x,y,p,k)=>0.5+0.25*(Math.sin(0.4*x+p)+Math.sin(0.35*x+k*y-p)),
	},
];

export const studies=designs.flatMap(d=>d.values.map(k=>{
	const eq='u=x-32, v=y-24, p=2π t_ms/1000, k='+k+'. '+d.eq+'. RGB: '+d.palette.map(c=>c.join(',')).join(' → ')+' (L=0, 0.5, 1). A=255.';
	const code=TILE_HEAD+'// '+d.en+'\n'+[
		'let (u,v)=(x as f32-32.0,y as f32-24.0);',
		'let p=std::f32::consts::TAU*t_ms as f32/1000.0;',
		'let k:f32='+k.toFixed(2)+';',
		'let l='+d.rust+';',
		'let colors:[[u8;3];3]=['+d.palette.map(c=>'['+c+']').join(',')+'];',
		'let j=if l<0.5 {0} else {1};',
		'let a=2.0*l-j as f32;',
		'for c in 0..3 { pixels[i+c]=((1.0-a)*colors[j][c] as f32+a*colors[j+1][c] as f32).round() as u8; }',
		'pixels[i+3]=255;',
	].map(s=>'            '+s+'\n').join('')+TILE_TAIL;
	return {id:d.family+'-'+k,family:d.family,k,kind:'tile',times,growthBytes:65536,solution:code,
		pt:d.pt+' Interpole linearmente. '+eq,en:d.en+' Interpolate linearly. '+eq,
		field:(x,y,p)=>d.field(x-32,y-24,p,k),palette:d.palette};
}));

export function checkStudy(task,frames,exact=true) {
	if (!exact) return assess(task,frames).pass;
	if (frames?.length!==times.length) return false;
	return frames.every((px,n)=>{
		if (px.length!==12288) return false;
		for (let j=0;j<3072;j++) {
			const l=task.field(j%64,Math.floor(j/64),times[n]*Math.PI/500);
			const [a,b,c]=task.palette;
			const t=2*l;
			if (px[4*j+3]!==255) return false;
			for (let ch=0;ch<3;ch++) {
				const v=t<1?a[ch]+(b[ch]-a[ch])*t:b[ch]+(c[ch]-b[ch])*(t-1);
				if (Math.abs(px[4*j+ch]-v)>1.1) return false;
			}
		}
		return true;
	});
}

export async function visualPairs(judge) {
	const rows=[], snapshots=[];
	for (const [i,t] of studies.entries()) {
		const other=studies[i^1];
		const reference=await judge(t,t.solution);
		if (reference.stage!=='pass' || (await judge(t,other.solution)).stage!=='wrong') throw new Error(t.id+" "+reference.stage+" "+(reference.out??"").slice(0,240));
		snapshots.push(reference.frames);
		const compile=i%2===0;
		// O reparo omite o comentário redundante da tentativa, sem cortar a resposta.
		const broken=(compile?t.solution.replace('x as f32','x'):other.solution).replace(/ *\/\/ [^\n]*\n(?= +let \(u,v)/,'');
		const why=compile?await judge(t,broken):{stage:'wrong'};
		if (compile && why.stage!=='compile') throw new Error(t.id+" "+reference.stage+" "+(reference.out??"").slice(0,240));
		const error=why.diags?.find(d=>d.level==='error');
		const answer=t.solution.slice(TILE_HEAD.length)+'```<|im_end|>';
		const write=(compile?t.pt:t.en)+TILE_NOTE;
		const repair=(compile?t.en:t.pt)+TILE_NOTE;
		const detail=error?'error['+error.code+']: '+error.message:'';
		rows.push({id:t.id+'-write',kind:'write',prompt:chatml(write,TILE_HEAD),answer});
		rows.push({id:t.id+'-repair',kind:'repair',stage:why.stage,prompt:chatml(repairUser(repair,broken,whyText(why.stage,detail)),TILE_HEAD),answer});
	}
	return {rows,snapshots};
}
