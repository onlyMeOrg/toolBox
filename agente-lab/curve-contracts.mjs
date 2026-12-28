import { curveTasks, emit, measure } from './curves.mjs';

export function classify(text) {
	let value;
	try { value=JSON.parse(text); }
	catch { return {json:false,slots:false,bounded:false}; }
	const slots=Array.isArray(value) && value.length===8;
	try { emit(text); return {json:true,slots,bounded:true}; }
	catch { return {json:true,slots,bounded:false}; }
}

// Centro de luz por coluna. Pares simétricos em torno de x=31,5 cancelam a inclinação.
function center(frame,x) {
	let total=0, moment=0;
	for (let y=0;y<48;y++) {
		const i=4*(64*y+x);
		const weight=Math.max(frame[i],frame[i+1],frame[i+2]);
		total+=weight;
		moment+=weight*y;
	}
	return moment/total;
}

export function assessIntent(task,frames) {
	const legacy=measure(task,frames);
	const current=task.tint===task.sign ? legacy : measure(task,frames,task.tint);
	const result={...current,legacy:legacy.pass};
	if (!task.profile || !Number.isFinite(current.minBend)) return result;
	const distance=n=>frames.reduce((sum,f)=>{
		const mean=k=>(center(f,31-k)+center(f,32+k))/2;
		return sum+task.sign*(mean(n)-mean(0));
	},0)/frames.length;
	const d8=distance(8), d16=distance(16);
	const ratio=d8>0 ? d16/d8 : null;
	const smooth=d16>.3 && d8>=0 && d16>2.35*d8;
	const fold=ratio!==null && ratio>=1.8 && ratio<=2.2;
	const matches=task.profile==='smooth'?smooth:task.profile==='fold' && fold;
	return {...result,d8,d16,ratio,matches,pass:current.pass && matches};
}

export async function verifyProfiles(judge) {
	const bridge=curveTasks()[0];
	const warm=[255,170,40], cold=[40,170,255];
	const build=(a,b,rgb=warm)=>emit(JSON.stringify([a,b,0,5,3,...rgb]));
	const parabola=build(9,0);
	const cases=[
		['quadratic',parabola,1,1,'smooth',true,true],
		['corner',build(0,9),1,1,'smooth',true,false],
		['steep',build(0,18),1,1,'smooth',true,false],
		['intentional',build(0,9),1,1,'fold',true,true],
		['unspecified',build(0,9),1,1,null,true,true],
		['cosine',parabola.replace('9.0*u*u','5.0*(1.0-(std::f32::consts::PI*u).cos())'),1,1,'smooth',true,true],
		['rounded',parabola.replace('9.0*u*u','12.0*(u.hypot(0.25)-0.25)'),1,1,'smooth',true,true],
		['quartic',parabola.replace('9.0*u*u','9.0*u*u*u*u'),1,1,'smooth',true,true],
		['cold-bridge',build(9,0,cold),1,-1,'smooth',false,true],
		['warm-valley',build(-9,0),-1,1,null,false,true],
		['wrong-temperature',parabola,1,-1,'smooth',true,false],
		['wrong-direction',build(-9,0),1,1,'smooth',false,false],
	];
	const results=[];
	for (const [id,code,sign,tint,profile,legacy,pass] of cases) {
		const v=await judge({...bridge,id,sign,tint,profile,intent:true},code);
		if (v.visual?.legacy!==legacy || v.stage!==(pass?'pass':'wrong')) {
			throw Error(id+' '+v.stage+' '+JSON.stringify(v.visual ?? v.diags?.[0]?.message));
		}
		results.push({id,...v.visual});
	}
	return results;
}
