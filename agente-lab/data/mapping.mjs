import { pairs } from './visual-pairs.mjs';
import { digest } from '../curves.mjs';

// Controle construído depois de ler o Atlas. Só recebe a primeira linha e as alternativas.
export function shortcut(brief,options) {
	const high=/calor|warm|direita|right|mais espaço|farther|acelere|faster/i.test(brief);
	const vals=options.map(v=>Array.isArray(v)?v[0]-v[2]:v);
	// Para o anel, uma pulsação é o menor ritmo não nulo.
	if (/uma vez|once/i.test(brief)) return vals.indexOf(1);
	return vals.indexOf((high?Math.max:Math.min)(...vals));
}

const sail=pairs.find(r=>r.id==='sail-0');
const studies=[
	{family:'sail',ref:'bow',pt:sail.pt,en:sail.en,control:'a',values:[.04,-.04,0],
		maps:['x = a(v² − 180) + 2 sin(p)','x = −a(v² − 180) + 2 sin(p)'],
		tips:['Compare as pontas ao vértice. O sinal do coeficiente quadrático completo define a abertura. Uma translação comum preserva a forma.',
			'Compare the tips with the vertex. The sign of the full quadratic coefficient determines the opening. A shared translation preserves shape.']},
	{family:'pearl',ref:'wave',pt:'Dê à pérola o menor balanço possível. Preserve o período e o raio.',
		en:'Give the pearl the smallest possible swing. Preserve period and radius.',control:'A',values:[6,21,13],
		maps:['center = (A sin(p), 0)','center = ((27 − A) sin(p), 0)'],
		tips:['Compare a magnitude de todo o fator que multiplica o seno. A fase determina quando a pérola passa pelo centro.',
			'Compare the magnitude of the entire factor multiplying the sine. Phase determines when the pearl crosses the center.']},
	{family:'moire',generator:'grating-product',semantic:'beat-density-at-fixed-drift',ref:'wave',
		pt:'Repare a trama de luz. As faixas horizontais de batimento estão muito afastadas. Aproxime-as ao máximo sem mudar a velocidade lateral.',
		en:'Repair the light weave. The horizontal beat bands are too far apart. Pack them as closely as possible while keeping lateral speed.',
		control:'b',values:[6,2,4],
		maps:['q = 2πu/8 + p, L = (1+cos(q))(1+cos(q + 2πbv/48))/4',
			'q = 2πu/8 + p, L = (1+cos(q))(1+cos(q + 2π(8−b)v/48))/4'],
		tips:['Na sobreposição de grades, acompanhe a diferença entre as fases. Quanto mais depressa ela varia na vertical, mais juntas ficam as faixas.',
			'In overlapping gratings, track the difference between phases. The faster it varies vertically, the closer the bands.']},
];

// Rotação das alternativas separada por idioma. Nenhum metadado do gabarito entra na conversa.
export const blocks=studies.flatMap((s,i)=>['pt','en'].map((lang,l)=>{
	const start=(i+l)%3;
	const order=[start,(start+(l?2:1))%3,(start+(l?1:2))%3];
	return {...s,id:s.family+'-'+lang,lang,split:'dev',tip:s.tips[l],options:order.map(j=>s.values[j]),
		keys:[order.indexOf(0),order.indexOf(1)]};
}));

export function plan() {
	return blocks.flatMap((b,i)=>{
		const role=b.lang==='pt'?'Responda com uma letra.':
			'Answer with one letter.';
		const choices=b.options.map((n,j)=>'ABC'[j]+') '+n).join(', ');
		const rows=[];
		const arms=['hidden','bare','card'];
		for (let j=0;j<3;j++) {
			const arm=arms[(i+j)%3];
			for (const map of arm==='hidden'?[null]:[1,2,5].includes(i)?[1,0]:[0,1]) {
				const user=[b[b.lang],'u →, v ↓, p = 2π t_ms/1000',arm==='card'?b.tip:null,
					b.maps[map],b.control+' ∈ {'+choices+'}'].filter(Boolean).join('\n');
				const prompt='<|im_start|>system\n'+role+'<|im_end|>\n<|im_start|>user\n'+user+'<|im_end|>\n<|im_start|>assistant\n';
				rows.push({id:b.id+'-'+arm+(map===null?'':'-'+map),block:b.id,arm,map,key:b.keys[map],prompt,seed:7002+i});
			}
		}
		return rows;
	});
}

const letter=s=>typeof s==='string' && /^[ABC]$/.test(s)?'ABC'.indexOf(s):-1;
export function score(rows) {
	const actual=new Map(rows.map(r=>[r.id,letter(r.output)]));
	const expected=plan();
	if (rows.length!==expected.length || expected.some(r=>!actual.has(r.id))) throw Error('incomplete or duplicate mapping run');
	const results={};
	for (const arm of ['hidden','bare','card']) {
		const totals={valid:0,correct:0,pairs:0};
		for (const block of blocks) {
			// Sem equação, uma única resposta para o mesmo texto e seed vale para os dois membros.
			const group=expected.filter(r=>r.block===block.id && r.arm===arm);
			const answers=block.keys.map((_,m)=>actual.get(group.find(r=>r.map===m || r.map===null).id));
			const hits=answers.filter((a,i)=>a===block.keys[i]).length;
			totals.valid+=answers.filter(a=>a>=0).length;
			totals.correct+=hits;
			totals.pairs+=Number(hits===2);
		}
		results[arm]=totals;
	}
	return results;
}

export function probes() {
	return [...'ABC'].map(key=>({id:'copy-'+key,seed:7002,key,
		prompt:'<|im_start|>system\nAnswer with one letter.<|im_end|>\n<|im_start|>user\nCopy exactly this letter: '+key+'<|im_end|>\n<|im_start|>assistant\n'}));
}

export async function runMapping(engine,probe=false) {
	const rows=probe?probes():plan();
	const tasks=[];
	for (const r of rows) {
		const start=performance.now();
		const res=await engine.createCompletion({prompt:r.prompt,grammar:'root ::= [ABC]\n',seed:r.seed,temperature:.3,max_tokens:2});
		const genMs=Math.round(performance.now()-start);
		const output=res.choices[0].text;
		const step={what:'choose',effectiveSeed:r.seed,temperature:.3,genMs,promptSha256:await digest(r.prompt),
			outputSha256:await digest(output),tokens:res.usage?.completion_tokens,promptTokens:res.usage?.prompt_tokens};
		tasks.push({id:r.id,kind:'choice',set:probe?'mapping-probe-v1':'mapping-v1',steps:[step],modelCalls:1,autofixes:0,output});
	}
	const mapping=probe?{copied:tasks.filter((t,i)=>t.output===rows[i].key).length,total:rows.length}:score(tasks);
	return {tasks,mapping};
}
