import { pairs, instants, emitStudy, scoreStudy, diagnose } from './visual-pairs.mjs';

const labels=['Aurora · quente','Aurora · fria','Vela · abre à direita','Vela · abre à esquerda',
	'Pérola · excursão curta','Pérola · excursão longa','Anel · ritmo lento','Anel · ritmo rápido'];

function sheet(images) {
	const canvas=document.createElement('canvas'),tile=document.createElement('canvas');
	tile.width=64; tile.height=48;
	canvas.width=1192; canvas.height=938;
	const ctx=canvas.getContext('2d');
	ctx.imageSmoothingEnabled=false;
	ctx.fillStyle='#111820'; ctx.fillRect(0,0,canvas.width,canvas.height);
	ctx.fillStyle='#f2f5ff'; ctx.font='bold 26px sans-serif';
	ctx.fillText('O que muda quando uma variável muda?',22,42);
	ctx.fillStyle='#b4d5e6'; ctx.font='15px monospace';
	const columns=[0,1,2,3,4,6,8];
	columns.forEach((i,x)=>ctx.fillText(instants[i]+' ms',265+x*135,78));
	images.forEach((frames,i)=>{
		const y=94+102*i;
		ctx.fillStyle=i%2?'#bdcbdc':'#ffffff'; ctx.font='17px sans-serif';
		ctx.fillText(labels[i],22,y+54);
		columns.forEach((k,x)=>{
			tile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frames[k]),64,48),0,0);
			ctx.drawImage(tile,243+135*x,y,128,96);
		});
	});
	return canvas.toDataURL();
}

export async function verify(judge) {
	const images=[];
	for (const study of pairs) {
		const v=await judge(study,emitStudy(study));
		if (v.stage!=='rendered') throw Error(study.id+' '+v.stage+' '+(v.diags?.[0]?.message??v.out));
		images.push(v.frames);
	}
	const checks=pairs.map((study,i)=>{
		const frames=images[i], other=images[i^1];
		const good=scoreStudy(study,frames), swapped=scoreStudy(study,other);
		const loop=frames[0].every((v,j)=>frames.at(-1)[j]===v);
		if (!good.pass || swapped.pass || !loop || scoreStudy(study,frames.map(()=>frames[0])).pass) {
			throw Error(study.id+' '+JSON.stringify({good,swapped,loop}));
		}
		const pair=i%2===0 ? diagnose(study.family,frames,other) : undefined;
		if (pair && !pair.pass) throw Error(study.id+' '+JSON.stringify(pair));
		return {id:study.id,pair,errors:good.errors,opposite:swapped.errors,loop};
	});
	window.R.sheet=sheet(images);
	return checks;
}
