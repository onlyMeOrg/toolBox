import { assess, compositions, framesAt, times } from '../visual.mjs';
import { studies, visualPairs } from './equations.mjs';
import { TILE_HEAD } from '../tasks.mjs';
import { TILE_NOTE, chatml, repairUser } from '../prompt.mjs';

// Versão de desenvolvimento. A máscara vem da referência e só se aplica à Lanterna.
export function evaluateContrast(task, frames) {
	const legacy = assess(task, frames);
	if (!legacy.pass || !['lantern-pt','lantern-en'].includes(task.id)) return legacy;
	let background=0, bright=0;
	const ratios=frames.map((px,n)=>{
		let total=0, leaks=0;
		for (let i=0;i<3072;i++) {
			if (task.field(i%64, Math.floor(i/64), times[n]*Math.PI/500)!==0) continue;
			total++;
			if (Math.max(px[4*i],px[4*i+1],px[4*i+2])>64) leaks++;
		}
		background+=total;
		bright+=leaks;
		return total ? leaks/total : 1;
	});
	return {...legacy,background,bright,pass:ratios.every(r=>r<=0.01)};
}

// Baseline cego à solução, ao identificador e à imagem. Só lê a tentativa e o pedido.
export function copyParameter(prompt) {
	const [brief,attempt]=prompt.split('This attempt is wrong:\n```rust\n');
	const code=attempt.split('```')[0];
	const literal=brief.match(/\bk=(\d+(?:\.\d+)?)/);
	return literal ? code.replace(/let k:f32=[\d.]+;/,'let k:f32='+Number(literal[1]).toFixed(2)+';') : code;
}

const changes = {
	ribbon:['Aproxime as cristas.','Space the crests farther apart.'],
	petals:['Acrescente pétalas.','Reduce the petal count.'],
	diamond:['Alargue o brilho.','Narrow the glow.'],
	beats:['Aproxime os nós.','Move the nodes farther apart.'],
};

export function repairCases() {
	return studies.filter((_,i)=>i%2===0).flatMap((low,i)=>{
		const high=studies[2*i+1];
		return [1,-1,0].map((change,j)=>{
			const target=change===1 ? high : low;
			const broken=change ? (change===1 ? low : high).solution :
				target.solution.replace('let l=', 'let l=1.0-(').replace(';\n            let colors',');\n            let colors');
			const request=changes[target.family][j] ?? 'Restaure a polaridade da luz sem mudar a forma ou a escala.';
			const detail=['Variação insuficiente.','Variation too strong.','Luz e sombra estão invertidas.'][j];
			const prompt=chatml(repairUser(request+TILE_NOTE,broken,detail),TILE_HEAD);
			return {id:target.family+'-'+['up','down','invert'][j],target,change,broken,prompt};
		});
	});
}

export async function verifyContrasts(judge) {
	const {rows}=await visualPairs(judge);
	const results=[];
	for (const r of rows.filter(r=>r.stage==='wrong')) {
		const target=studies.find(t=>r.id===t.id+'-repair');
		const fixed=await judge(target,copyParameter(r.prompt));
		if (fixed.stage!=='pass') throw Error(r.id+' '+fixed.stage);
		results.push([r.id,fixed.stage]);
	}
	for (const r of repairCases()) {
		const copied=await judge(r.target,copyParameter(r.prompt));
		if (copied.stage!=='wrong') throw Error(r.id+' '+copied.stage);
		// visualPairs já julgou as oito referências corretas no mesmo navegador.
		results.push([r.id,copied.stage]);
	}
	const task=compositions().find(t=>t.id==='lantern-pt');
	const lifted=framesAt((...args)=>.4+.6*task.field(...args));
	const measured=evaluateContrast(task,lifted);
	if (!assess(task,lifted).pass || measured.pass || measured.bright!==11555) throw Error('Lanterna');
	return [...results,['lantern',measured]];
}
