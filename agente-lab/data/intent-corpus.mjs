import { chatml, TILE_NOTE, repairUser } from '../prompt.mjs';
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { times, compositions } from '../visual.mjs';
import { studies } from './equations.mjs';

// Fontes próprias em quarentena. Cada família mantém idiomas, reparos e variações juntos.
const families=[
	{
		id:'spiral',split:'candidate',
		pt:'Faça braços de luz em espiral girarem, vistos de cima.',
		en:'Make spiral arms of light spin as seen from above.',
		variants:[['dois braços','two arms'],['cinco braços','five arms']],
		params:[2,5],
		expr:'(k*v.atan2(u)+0.46*u.hypot(v)-p).cos()',
		wave:(u,v,p,k)=>Math.cos(k*Math.atan2(v,u)+.46*Math.hypot(u,v)-p),
	},
	{
		id:'fold',split:'candidate',
		pt:'Dobre faixas luminosas em parábolas que sobem.',
		en:'Fold bright bands into rising parabolas.',
		variants:[['curvatura suave','shallow bend'],['curvatura forte','deep bend']],
		params:[.006,.024],
		expr:'(0.55*(v-k*u*u)+p).cos()',
		wave:(u,v,p,k)=>Math.cos(.55*(v-k*u*u)+p),
	},
	{
		id:'weave',split:'dev',
		pt:'Faça um tecido luminoso de diagonais que deslizam em sentidos opostos.',
		en:'Weave a glowing fabric of diagonals sliding in opposite directions.',
		variants:[['malha ampla','wide mesh'],['malha fina','fine mesh']],
		params:[.17,.48],
		expr:'(k*(u+v)+p).sin()*(k*(u-v)-p).sin()',
		wave:(u,v,p,k)=>Math.sin(k*(u+v)+p)*Math.sin(k*(u-v)-p),
	},
	{
		id:'orbit-window',split:'reserved',
		pt:'Mostre ondas concêntricas por uma janela redonda que orbita o centro.',
		en:'Show concentric ripples through a circular window orbiting the centre.',
		variants:[['janela pequena','small window'],['janela larga','large window']],
		params:[6,13],
		expr:'if (u-9.0*p.cos()).hypot(v-8.0*p.sin())<k {(0.6*u.hypot(v)+p).cos()} else {-1.0}',
		wave:(u,v,p,k)=>Math.hypot(u-9*Math.cos(p),v-8*Math.sin(p))<k ? Math.cos(.6*Math.hypot(u,v)+p) : -1,
	},
];

export function intentCorpus() {
	return families.flatMap((f,n)=>f.params.map((k,j)=>{
		const color=[[245,153,48],[61,215,252],[202,112,255],[137,232,148]][(n+j)%4];
		const palette=[[0,0,0],color.map(v=>v/2),color];
		const solution=TILE_HEAD+`            let (u,v)=(x as f32-31.5,y as f32-23.5);
            let p=std::f32::consts::TAU*(t_ms%1000) as f32/1000.0;
            let k:f32=${k.toFixed(3)};
            let light=0.5+0.5*(${f.expr});
            let rgb=[${color.join(',')}];
            for c in 0..3 { pixels[i+c]=(light*rgb[c] as f32).round() as u8; }
            pixels[i+3]=255;
`+TILE_TAIL;
		return {
			id:f.id+'-'+j,family:f.id,split:f.split,kind:'tile',palette,solution,times,growthBytes:65536,
			field:(x,y,p)=>.5+.5*f.wave(x-31.5,y-23.5,p,k),
			broken:j ? solution.replace('0.5+0.5','0.5-0.5') : solution.replace('(t_ms%1000)','(0_u32%1000)'),
			pt:f.pt+' Use '+f.variants[j][0]+' e um ciclo de um segundo.',
			en:f.en+' Use '+f.variants[j][1]+' and a one-second cycle.',
			feedback:j ? {pt:'Troque luz e sombra sem mudar o ritmo.',en:'Swap light and shadow without changing the rhythm.'} :
				{pt:'O primeiro quadro se repete. Restaure o movimento.',en:'The first frame repeats. Restore motion.'},
		};
	}));
}

export function separated(rows, previous) {
	const groups=new Map(), programs=new Map();
	for (const {family,split,solution,broken} of [...previous.map(r=>({...r,split:'history'})),...rows]) {
		if (family && groups.has(family) && groups.get(family)!==split) throw Error('family overlap');
		groups.set(family,split);
		for (const source of [solution,broken].filter(Boolean)) {
			const key=source.replace(/\/\/[^\n]*|\s+/g,'');
			if (programs.has(key) && programs.get(key)!==split) throw Error('solution overlap');
			programs.set(key,split);
		}
	}
	return true;
}

// Só para estimar o custo. Não alimenta o treinador nem altera data/out.
export function candidateExamples() {
	const rows=intentCorpus();
	separated(rows,[...studies,...compositions()]);
	return rows.filter(t=>t.split==='candidate').flatMap(t=>['pt','en'].flatMap(lang=>
		['write','repair'].map(kind=>{
			const ask=t[lang]+TILE_NOTE;
			const user=kind==='write'?ask:repairUser(ask,t.broken,t.feedback[lang]);
			return {id:t.id+'-'+lang+'-'+kind,kind,stage:kind==='repair'?'wrong':undefined,
				prompt:chatml(user,TILE_HEAD),answer:t.solution.slice(TILE_HEAD.length)+'```<|im_end|>'};
		})));
}

export async function verifyCorpus(judge) {
	const rows=intentCorpus();
	separated(rows,[...studies,...compositions()]);
	const results=[];
	for (const t of rows) {
		const good=await judge(t,t.solution), bad=await judge(t,t.broken);
		if (good.stage!=='pass' || bad.stage!=='wrong') throw Error(t.id+' '+good.stage+' '+bad.stage+' '+(good.diags?.[0]?.message??''));
		results.push([t.id,t.split,good.stage,bad.stage]);
	}
	return results;
}
