import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';
import { TILE_NOTE, chatml } from './prompt.mjs';

const times=[0,137,250,419,500,750,1000];
const briefs=[
	{
		id:'bridge', sign:1,
		pt:'Sobre um fundo escuro, estenda um único fio de luz quente de um lado ao outro. O meio sobe como uma ponte de arco suave. O fio inteiro sobe e desce junto, em ciclo contínuo de um segundo. Alfa opaco.',
		en:'Stretch one warm thread of light from edge to edge on a dark background. Its middle rises like a gently arched bridge. The whole thread moves up and down together in a seamless one-second loop. Opaque alpha.',
	},
	{
		id:'hammock', sign:-1,
		en:'Hang one cool luminous thread like a hammock with its middle lower than both ends. Span the full width over darkness. Float the whole thread up and down together in a seamless one-second loop. Opaque alpha.',
		pt:'Pendure um único fio de luz fria como uma rede, com o meio abaixo das duas pontas. Atravesse toda a largura sobre um fundo escuro. Faça o fio inteiro flutuar para cima e para baixo em ciclo contínuo de um segundo. Alfa opaco.',
	},
];

export function curveTasks() {
	return ['pt','en','en','pt'].map((lang,i)=>{
		const b=briefs[i%2];
		return {id:b.id+'-'+lang,ask:b[lang],sign:b.sign,kind:'tile',times,growthBytes:65536,curve:true};
	});
}

const bounds=[[-18,18],[-18,18],[-8,8],[-10,10],[1,5],[0,255],[0,255],[0,255]];
export function emit(text) {
	const plan=JSON.parse(text);
	if (!Array.isArray(plan) || plan.length!==bounds.length || plan.some((v,i)=>
		!Number.isInteger(v) || v<bounds[i][0] || v>bounds[i][1])) throw Error('invalid plan');
	const [a,b,c,d,w,r,g,blue]=plan;
	// A ABI do lab chama init uma vez com 64×48 e copia os pixels após cada frame.
	const core=`#[forbid(unsafe_code)]
fn shade(x: usize, y: usize, t_ms: u32) -> [u8;4] {
    let u = (x as f32 - 31.5)/31.5;
    let p = std::f32::consts::TAU * (t_ms%1000) as f32 / 1000.0;
    let mid = 23.5 + ${a}.0*u*u + ${b}.0*u.abs() + ${c}.0*(std::f32::consts::PI*u).sin() + ${d}.0*p.sin();
    let light = (1.0 - (y as f32 - mid).abs() / ${w}.0).max(0.0);
    let tint = |v:f32| (v*light).round() as u8;
    [tint(${r}.0),tint(${g}.0),tint(${blue}.0),255]
}
`;
	return core+TILE_HEAD+'            pixels[i..i+4].copy_from_slice(&shade(x,y,t_ms));\n'+TILE_TAIL;
}

// Propriedades da imagem, sem consultar a fórmula, a resposta ou o plano.
export function measure(task, frames, tintSign=task.sign) {
	if (frames?.length!==times.length || frames.some(f=>f.length!==12288)) return {pass:false};
	const centers=[];
	let minBend=Infinity, minTint=Infinity, minDark=1;
	for (const frame of frames) {
		const line=[];
		let dark=0, tint=0, light=0;
		for (let x=0;x<64;x++) {
			const ys=[];
			for (let y=0;y<48;y++) {
				const i=4*(y*64+x), r=frame[i], b=frame[i+2], lum=Math.max(r,frame[i+1],b);
				if (frame[i+3]!==255) return {pass:false,reason:'alpha'};
				if (lum<=64) dark++;
				if (lum>=100) { ys.push(y); tint+=tintSign*(r-b); light++; }
			}
			if (!ys.length || ys.length>9 || ys.at(-1)-ys[0]+1!==ys.length) return {pass:false,reason:'thread'};
			const mid=(ys[0]+ys.at(-1))/2;
			if (x && Math.abs(line[x-1]-mid)>2) return {pass:false,reason:'gap'};
			line.push(mid);
		}
		minDark=Math.min(minDark,dark/3072);
		minTint=Math.min(minTint,tint/light);
		const center=(line[31]+line[32])/2;
		minBend=Math.min(minBend,task.sign*(line[0]-center),task.sign*(line.at(-1)-center));
		centers.push(line);
	}
	const offsets=centers.map(line=>line.map((v,i)=>v-centers[0][i]));
	const shift=offsets.map(row=>row.reduce((a,b)=>a+b)/64);
	const range=Math.max(...shift)-Math.min(...shift);
	const rigid=offsets.every(row=>Math.max(...row)-Math.min(...row)<=2);
	const loop=frames[0].every((v,i)=>Math.abs(v-frames.at(-1)[i])<=2);
	// Uma ida e volta percorre duas vezes a excursão. Tolerar a discretização dos pixels.
	const travel=shift.slice(1).reduce((sum,v,i)=>sum+Math.abs(v-shift[i]),0);
	const pass=travel<=2*range+2 && minBend>=4 && minTint>=24 && minDark>=.75 && range>=5 && rigid && loop;
	return {pass,minBend,minTint,minDark,range,travel,rigid,loop};
}

const instruction='Return only one JSON array of eight integers [quadratic,corner,ripple,bob,width,red,green,blue]. Start with a horizontal thread at mid-height. Quadratic and corner bend the ends down for positive values, up for negative values (each -18..18 pixels, smooth and angular respectively). Ripple adds a sine across the width (-8..8). Bob controls vertical amplitude (-10..10 pixels, one cycle per second). Width is glow radius 1..5. RGB channels 0..255. No explanation.';
export const planPrompt=ask=>'<|im_start|>system\n'+instruction+'<|im_end|>\n<|im_start|>user\n'+ask+'<|im_end|>\n<|im_start|>assistant\n```json\n[';
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),
	v=>v.toString(16).padStart(2,'0')).join('');

export async function runPairs(engine,judge) {
	const rows=[];
	for (const [i,t] of curveTasks().entries()) {
		for (const arm of (i===1 || i===2 ? ['plan','rust'] : ['rust','plan'])) {
			const plan=arm==='plan';
			const prompt=plan ? planPrompt(t.ask) : chatml(t.ask+TILE_NOTE,TILE_HEAD);
			const start=performance.now(), seed=6002+i;
			const res=await engine.createCompletion({prompt,max_tokens:600,temperature:.3,seed,
				stop:['\n```','\nfn main','\n#[cfg(test)]','<|im_end|>']});
			const genMs=Math.round(performance.now()-start);
			const text=(plan?'[':TILE_HEAD)+res.choices[0].text;
			const step={what:'write',effectiveSeed:seed,temperature:.3,promptSha256:await digest(prompt),
				outputSha256:await digest(text),genMs,tokens:res.usage?.completion_tokens,promptTokens:res.usage?.prompt_tokens};
			let code;
			if (plan) {
				try { code=emit(text); } catch { code=null; }
			} else code=text.replace(/\n(?:\/\/[^\n]*\n)*\s*$/, '\n').trimEnd()+'\n';
			const v=code===null ? {stage:'invalid'} : await judge(t,code);
			rows.push({id:t.id+'-'+arm,kind:'tile',set:'curves-v1',steps:[step],modelCalls:1,autofixes:0,
				pass:v.stage==='pass',direct:v.stage,last:v.stage,visual:v.visual,
				error:v.diags?.find(d=>d.level==='error')?.code,output:text});
		}
	}
	return rows;
}

export async function verifyCurves(judge) {
	const checks=[];
	for (const task of curveTasks().slice(0,2)) {
		const color=task.sign===1?[255,170,40]:[40,159,255];
		for (const [name,bend,amplitude,expected] of [['reference',9,5,'pass'],['reverse',-9,5,'wrong'],['still',9,0,'wrong']]) {
			const code=emit(JSON.stringify([task.sign*bend,0,0,amplitude,3,...color]));
			const result=await judge(task,code);
			if (result.stage!==expected) throw Error(task.id+' '+name+' '+result.stage+' '+JSON.stringify(result.visual ?? result.diags?.[0]?.message));
			checks.push([task.id,name,result.stage,result.visual]);
		}
	}
	return checks;
}
