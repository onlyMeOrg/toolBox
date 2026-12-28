import { blocks } from './mapping.mjs';
import { pairs, instants, scoreStudy, diagnose } from './visual-pairs.mjs';
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';

// Fórmulas fechadas. A resposta do modelo nunca entra no Rust.
const specs={
	sail:{coef:['a','-a'],other:a=>-a,
		body:'let x=k*(v*v-180.0)+2.0*p.sin(); (-(u-x).abs()/2.0).exp()'},
	pearl:{coef:['a','27.0-a'],other:a=>27-a,
		body:'(5.0-(u-k*p.sin()).hypot(v)).clamp(0.0,1.0)'},
	moire:{coef:['a','8.0-a'],other:a=>8-a,
		body:'let q=tau*u/8.0+p; (1.0+q.cos())*(1.0+(q+tau*k*v/48.0).cos())/4.0'},
};
function color(family) {
	return family==='moire'?[114,221,246]:pairs.find(r=>r.family===family).rgb;
}
function program(family,map,value) {
	const spec=specs[family];
	return `#[forbid(unsafe_code)]
fn shade(x:usize,y:usize,ms:u32)->[u8;4] {
    let (u,v)=(x as f32-31.5,y as f32-23.5);
    let tau=std::f32::consts::TAU;
    let p=tau*(ms%1000) as f32/1000.0;
    let a:f32=${value.toFixed(3)};
    let k=${spec.coef[map]};
    let l={ ${spec.body} };
    let tint=|c:f32| (c*l).round() as u8;
    [${color(family).map(n=>'tint('+n+'.0)').join(',')},255]
}
`+TILE_HEAD+'            pixels[i..i+4].copy_from_slice(&shade(x,y,t_ms));\n'+TILE_TAIL;
}

export function reference(family,k,ms) {
	const prior=pairs.find(r=>r.family===family && r.value===k);
	if (prior) return prior.render(ms);
	const frame=new Uint8Array(12288),rgb=color(family),tau=2*Math.PI,p=tau*ms/1000;
	for (let i=0;i<3072;i++) {
		const u=i%64-31.5,v=Math.floor(i/64)-23.5;
		let l;
		if (family==='sail') l=Math.exp(-Math.abs(u-2*Math.sin(p))/2); // a=0
		if (family==='pearl') l=Math.max(0,Math.min(1,5-Math.hypot(u-k*Math.sin(p),v)));
		if (family==='moire') {
			const q=tau*u/8+p;
			l=Math.cos(q/2)**2*Math.cos(q/2+Math.PI*k*v/48)**2;
		}
		frame.set([...rgb.map(n=>Math.round(n*l)),255],4*i);
	}
	return frame;
}

// A média de cada linha elimina a portadora. Medir a frequência do batimento
// e verificar um pixel de deslocamento horizontal por intervalo de 125 ms.
function bands(frames) {
	const rows=Array.from({length:48},(_,y)=>{
		let sum=0;
		for (let x=0;x<64;x++) sum+=frames[0][4*(64*y+x)+2];
		return sum/64;
	});
	const spectrum=Array.from({length:23},(_,i)=>Math.abs(rows.reduce((s,r,y)=>
		s+r*Math.cos(2*Math.PI*(i+1)*(y-23.5)/48),0)));
	const count=spectrum.indexOf(Math.max(...spectrum))+1;
	const drift=frames.slice(1).every((f,i)=>f.every((v,j)=>
		Math.abs(v-frames[i][j+(j%256>=252?-252:4)])<=1));
	return {count,drift};
}

export async function verify(judge) {
	const checks=[];
	for (const b of blocks.filter(b=>b.lang==='pt')) {
		const images=[];
		for (const map of [0,1]) {
			for (const value of b.values) {
				const family=b.family,effective=map?specs[family].other(value):value;
				const id=[family,map,value].join('/');
				const task={id,family,value,effective,kind:'tile',atlas:true,times:instants,growthBytes:65536};
				const v=await judge(task,program(family,map,value));
				if (v.stage!=='rendered') throw Error(id+' '+v.stage+' '+(v.diags?.[0]?.message??v.out));
				const frames=v.frames;
				const match=k=>scoreStudy({render:t=>reference(family,k,t)},frames);
				const good=match(effective),pass=match(b.values[0]).pass;
				const loop=frames[0].every((n,j)=>n===frames.at(-1)[j]);
				if (!good.pass || !loop || pass!==(b.options[b.keys[map]]===value)) throw Error('mismatch '+id);
				const check={family,map,value,pass,loop,errors:good.errors.reduce((a,x)=>a+x,0)};
				if (family==='moire') {
					const m=bands(frames);
					if (m.count!==effective || !m.drift) throw Error('mismatch '+id);
					check.bands=m;
				}
				images.push(frames);
				checks.push(check);
			}
			if (b.family!=='moire') {
				const effect=diagnose(b.family,images[map*3+map],images[map*3+1-map]);
				if (!effect.pass) throw Error('mismatch '+b.family);
				checks.at(-3).effect=effect;
			}
		}
	}
	return checks;
}
