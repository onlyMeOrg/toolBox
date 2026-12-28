import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';

export const instants=[0,125,250,375,500,625,750,875,1000];
const tau=Math.PI*2;
const families=[
	{
		family:'aurora',generator:'nested-wave',semantic:'palette-at-fixed-geometry',refs:['hue','ramp','wave'],
		equation:'d = v − 5 sin(0.17u + p + sin(0.31u)), light = exp(−|d|/3)',
		control:'rgb',values:[[246,128,61],[61,128,246]],
		pt:['Dê calor à faixa de aurora sem mexer nas ondas.','Esfrie a faixa de aurora sem alterar o movimento.'],
		en:['Warm the aurora ribbon without moving its waves.','Make the aurora cooler and preserve the motion.'],
		effects:{
			pt:['O âmbar troca a dominante de cor. O campo de luz é o mesmo.','O azul esfria o fio sem mudar o percurso das cristas.'],
			en:['Amber shifts the dominant color while keeping the same light field.','Blue cools the strand without moving its crests.'],
		},
		field:(u,v,p)=>Math.exp(-Math.abs(v-5*Math.sin(.17*u+p+Math.sin(.31*u)))/3),
		rust:'(-(v-5.0*(0.17*u+p+(0.31*u).sin()).sin()).abs()/3.0).exp()',
	},
	{
		family:'sail',generator:'lateral-quadratic',semantic:'reverse-opening',refs:['bow','pivot'],
		equation:'x = a(v² − 180) + 2 sin(p), light = exp(−|u − x|/2)',
		control:'a',values:[.04,-.04],rgb:[174,241,202],
		pt:['Abra o arco da vela para a direita. Preserve o balanço.','Inverta a concavidade para abrir a vela à esquerda. Mantenha a oscilação.'],
		en:['Open the curved sail to the right. Keep its sway.','Make the sail open to the left without changing the oscillation.'],
		effects:{
			pt:['O coeficiente positivo leva as pontas à direita do vértice.','O sinal negativo reflete a curvatura. As pontas ficam à esquerda do vértice.'],
			en:['Positive curvature puts the ends to the right of the vertex.','The negative sign reverses the arc. Its ends sit left of the vertex.'],
		},
		field:(u,v,p,a)=>Math.exp(-Math.abs(u-a*(v*v-180)-2*Math.sin(p))/2),
		rust:'(-(u-k*(v*v-180.0)-2.0*p.sin()).abs()/2.0).exp()',
	},
	{
		family:'pearl',generator:'moving-soft-disk',semantic:'travel-at-fixed-rate',refs:['field','wave'],
		equation:'center = (A sin(p),0), light = clamp(5 − distance(point,center),0,1)',
		control:'A',values:[6,21],rgb:[254,163,169],
		pt:['Faça a pérola balançar pouco sem mudar o ciclo.','Dê mais espaço ao vaivém da pérola. Preserve o período.'],
		en:['Keep the swing of the pearl small at the same period.','Let the pearl sweep farther without changing its period.'],
		effects:{
			pt:['Menor amplitude encurta o percurso. O raio não muda.','A amplitude maior afasta os extremos. A volta leva o mesmo tempo.'],
			en:['Smaller amplitude shortens travel and preserves radius.','Larger amplitude spreads the endpoints. Return time stays fixed.'],
		},
		field:(u,v,p,a)=>Math.max(0,Math.min(1,5-Math.hypot(u-a*Math.sin(p),v))),
		rust:'(5.0-(u-k*p.sin()).hypot(v)).clamp(0.0,1.0)',
	},
	{
		family:'breath',generator:'pulsed-ring',semantic:'rate-at-fixed-travel',refs:['pulse','field'],
		equation:'r = 13 + 5 sin(np), light = exp(−|length(point) − r|)',
		control:'n',values:[1,2],rgb:[160,148,253],
		pt:['Faça o anel pulsar uma vez por segundo, preservando a expansão.','Acelere as pulsações do anel preservando os raios extremos.'],
		en:['Let the ring breathe once per second without narrowing its expansion.','Make the ring pulse faster with the same radius range.'],
		effects:{
			pt:['Menos ciclos por segundo alongam cada respiração.','Mais ciclos por segundo aproximam os picos no tempo. A excursão fica igual.'],
			en:['Fewer cycles per second stretch each breath.','More cycles per second bring peaks closer in time with unchanged excursion.'],
		},
		field:(u,v,p,n)=>Math.exp(-Math.abs(Math.hypot(u,v)-13-5*Math.sin(n*p))),
		rust:'(-(u.hypot(v)-13.0-5.0*(k*p).sin()).abs()).exp()',
	},
];

export const pairs=families.flatMap((f,i)=>{
	const {field,...spec}=f;
	const group=f.values.map((value,j)=>{
		const rgb=f.rgb??value;
		function render(ms) {
			const frame=new Uint8Array(12288);
			for (let pixel=0;pixel<3072;pixel++) {
				const l=field(pixel%64-31.5,Math.floor(pixel/64)-23.5,tau*(ms%1000)/1000,value);
				frame.set([...rgb.map(channel=>Math.round(l*channel)),255],4*pixel);
			}
			return frame;
		}
		return {...spec,id:f.family+'-'+j,index:j,pt:f.pt[j],en:f.en[j],value,rgb,render,kind:'tile',
			times:instants,growthBytes:65536,atlas:true,split:'candidate',order:i};
	});
	for (const row of group) Object.defineProperty(row,'other',{value:group[1-row.index]});
	return group;
});

export function emitStudy(row) {
	if (!pairs.includes(row)) throw Error('unregistered study');
	const expr=row.control==='rgb'?'':'let k:f32='+row.value.toFixed(3)+';';
	return `#[forbid(unsafe_code)]
fn shade(x:usize,y:usize,ms:u32)->[u8;4] {
    let (u,v)=(x as f32-31.5,y as f32-23.5);
    let p=std::f32::consts::TAU*(ms%1000) as f32/1000.0;
    ${expr}
    let l=${row.rust};
    let tint=|c:f32| (c*l).round() as u8;
    [${row.rgb.map(c=>'tint('+c+'.0)').join(',')},255]
}
`+TILE_HEAD+'            pixels[i..i+4].copy_from_slice(&shade(x,y,t_ms));\n'+TILE_TAIL;
}

export function scoreStudy(row,frames) {
	if (frames?.length!==instants.length || frames.some(f=>f.length!==12288)) return {pass:false};
	const errors=frames.map((frame,i)=>{
		const target=row.render(instants[i]);
		let count=0;
		for (let j=0;j<frame.length;j+=4) {
			if (frame[j+3]!==255 || [0,1,2].some(c=>Math.abs(frame[j+c]-target[j+c])>1)) count++;
		}
		return count;
	});
	return {errors,pass:errors.every(n=>n===0)};
}

export function separate(rows,reserve) {
	const seen=new Map();
	for (const row of [...rows,...reserve]) {
		const owner=row.split+'/'+row.family;
		for (const field of ['family','generator','semantic','pt','en','rust']) {
			if (field==='rust' && !row.rust) continue;
			const normalized=row[field].toLowerCase().replace(/\s+/g,'');
			const key=field+':'+normalized;
			if (seen.has(key) && seen.get(key)!==owner) throw Error('overlap '+key);
			seen.set(key,owner);
		}
	}
}

const distractors={rgb:[155,155,155],a:0,A:13,n:0};
const symptoms={
	aurora:[['A faixa está azul.','The ribbon is blue.'],['A faixa está âmbar.','The ribbon is amber.']],
	sail:[['As pontas ficam à esquerda.','Both tips are on the left.'],['As pontas ficam à direita.','Both tips are on the right.']],
	pearl:[['A pérola quase alcança as bordas.','The pearl nearly reaches the edges.'],['A pérola mal sai do centro.','The pearl barely leaves the center.']],
	breath:[['O anel pulsa duas vezes.','The ring pulses twice.'],['O anel pulsa uma vez.','The ring pulses once.']],
};

export function examples(format) {
	if (!['named','tuple'].includes(format)) throw Error('unknown format');
	const schema=format==='named'?'{"parameter":string,"value":number|RGB,"effect":string}':'[parameter,value,effect]';
	return pairs.flatMap(r=>['pt','en'].map((lang,l)=>{
		const repair=(r.order+r.index+l)%2===1;
		const role=lang==='pt'?'Escolha um valor permitido e explique o efeito visual em português.':'Choose an allowed value and explain its visual effect in English.';
		const current=repair?'\n'+(lang==='pt'?'Observado':'Observed')+' ('+JSON.stringify(r.other.value)+') '+symptoms[r.family][r.index][l]:'';
		// Distribuição 3/3/2 por modalidade. Não deixar a posição denunciar a resposta.
		const choices=[r.other.value,distractors[r.control]];
		if ((r.index+l)%2===0) choices.reverse();
		choices.splice((2*r.order+r.index+Number(repair))%3,0,r.value);
		const user=[r[lang],repair?(l?'Repair the attempt.':'Conserte a tentativa.'):(l?'Choose a study.':'Escolha um estudo.'),r.equation,'u=x−31.5, v=y−23.5, p=2π t_ms/1000',r.control+' ∈ '+JSON.stringify(choices)].join('\n')+current;
		const target={parameter:r.control,value:r.value,effect:r.effects[lang][r.index]};
		return {id:r.id+'-'+lang,lang,family:r.family,kind:repair?'repair':'write',
			prompt:'<|im_start|>system\n'+role+' JSON '+schema+'<|im_end|>\n<|im_start|>user\n'+user+'<|im_end|>\n<|im_start|>assistant\n',
			answer:JSON.stringify(format==='named'?target:Object.values(target))+'<|im_end|>'};
	}));
}

// Medidas independentes do código e da imagem de referência, específicas destes quatro estudos.
export function diagnose(family,a,b) {
	function stats(px) {
		let total=0,x=0,tint=0,radius=0,middle=0,edge=0,wm=0,we=0;
		for (let i=0;i<3072;i++) {
			const u=i%64-31.5,v=Math.floor(i/64)-23.5;
			const w=Math.max(px[4*i],px[4*i+1],px[4*i+2]);
			total+=w;
			tint+=px[4*i]-px[4*i+2];
			x+=w*u;
			radius+=w*Math.hypot(u,v);
			if (Math.abs(v)<2) { middle+=w*u; wm+=w; }
			if (Math.abs(v)>21) { edge+=w*u; we+=w; }
		}
		return {x:x/total,tint:tint/total,radius:radius/total,bend:edge/we-middle/wm};
	}
	const left=a.map(stats),right=b.map(stats);
	const range=xs=>Math.max(...xs)-Math.min(...xs);
	const span=rows=>range(rows.map(r=>r.x));
	const peaks=xs=>xs.filter((v,i)=>v>xs[i-1] && v>xs[i+1]).length;
	if (family==='aurora') {
		const same=a.every((px,k)=>px.every((v,i)=>v===b[k][i%4===0?i+2:i%4===2?i-2:i]));
		const tint=[left[0].tint,right[0].tint];
		return {pass:same && tint[0]>0 && tint[1]<0,tint,same};
	}
	if (family==='sail') {
		const bend=[left[0].bend,right[0].bend];
		const drift=[span(left),span(right)];
		return {pass:bend[0]>0 && bend[1]<0 && Math.abs(drift[0]-drift[1])<.1 && drift[0]>3,bend,drift};
	}
	if (family==='pearl') {
		const travel=[span(left),span(right)];
		const cycles=[left,right].map(rows=>peaks(rows.map(r=>r.x)));
		return {pass:travel[0]>0 && travel[1]>travel[0] && cycles.every(n=>n===1),travel,cycles};
	}
	if (family!=='breath') throw Error(family);
	const radii=[left,right].map(rows=>rows.map(r=>r.radius));
	const cycles=radii.map(peaks),spans=radii.map(range);
	return {pass:cycles[0]===1 && cycles[1]===2 && Math.abs(spans[0]-spans[1])<.1,cycles,spans};
}
