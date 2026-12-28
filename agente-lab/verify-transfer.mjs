import { plan } from './transfer.mjs';
import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';

export async function verify(judge) {
	if (new URLSearchParams(location.search).get('checkTransfer')==='mapping') {
		return (await import('./data/render-mapping.mjs')).verify(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='profiles') {
		const { verifyProfiles } = await import('./curve-contracts.mjs');
		return verifyProfiles(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='intent') {
		const { verifyCorpus } = await import('./data/intent-corpus.mjs');
		return verifyCorpus(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='curves') {
		const { verifyCurves } = await import('./curves.mjs');
		return verifyCurves(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='contrasts') {
		const { verifyContrasts } = await import('./data/contrast.mjs');
		return verifyContrasts(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='visual') {
		const { visualPairs, studies } = await import('./data/equations.mjs');
		const { compositions } = await import('./visual.mjs');
		const { assertSeparate } = await import('./review.mjs');
		assertSeparate(compositions(),studies);
		const {rows,snapshots} = await visualPairs(judge);
		for (const task of compositions().filter(t=>t.id.endsWith('-pt'))) {
			const ref=await judge(task,task.solution);
			const frozen=await judge(task,task.solution.replace('t_ms as f32','0.0'));
			if (ref.stage!=='pass' || frozen.stage!=='wrong') throw new Error(task.id+' '+JSON.stringify(ref.visual));
			snapshots.push(ref.frames);
		}
		const canvas=document.createElement('canvas');
		canvas.width=320; canvas.height=48*snapshots.length;
		const ctx=canvas.getContext('2d');
		snapshots.forEach((frames,y)=>frames.forEach((px,x)=>
			ctx.putImageData(new ImageData(new Uint8ClampedArray(px),64,48),64*x,48*y)));
		window.R.sheet=canvas.toDataURL();
		return rows;
	}
	if (new URLSearchParams(location.search).get('checkTransfer') === 'curriculum') {
		const { curriculum } = await import('./data/transfer-curriculum.mjs');
		return curriculum(judge);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='mix') {
		const { curriculum } = await import('./data/transfer-curriculum.mjs');
		const { examples, dev } = await import('./data/review-curriculum.mjs');
		const { review, assertSeparate } = await import('./review.mjs');
		assertSeparate(review(),[...examples,...dev]);
		assertSeparate(dev,examples);
		await curriculum(judge,dev);
		return curriculum(judge,examples);
	}
	const checked = [];
	async function expect(task,code,stage) {
		const result = await judge(task,code);
		if (result.stage !== stage) throw new Error(task.id+' '+stage+' '+JSON.stringify(result).slice(0,500));
		checked.push([task.id,stage]);
	}
	if (new URLSearchParams(location.search).get('checkTransfer')==='review') {
		const { review, lateControl } = await import('./review.mjs');
		for (const task of [...review().filter(t=>t.id.endsWith('-en')),lateControl()]) {
			await expect(task,task.solution,'pass');
			if (!task.mutant) continue;
			await expect(task,task.mutant,task.rgba?'wrong':'test');
			if (task.rgba && task.id!=='punch-en') {
				await expect({...task,times:[0,16,33,99,100,199,200]},task.mutant,'pass');
			}
		}
		return checked;
	}
	for (const task of plan().filter(t => t.id.endsWith('-en'))) {
		await expect(task,task.solution,'pass');
		if (task.broken) await expect(task,task.broken,task.stage);
		if (task.id === 'signal-en') {
			for (const body of [
				'pixels[i..i+4].copy_from_slice(&[0,0,255,255]);',
				'let c = if t_ms==200 {255} else {0}; pixels[i..i+4].copy_from_slice(&[0,0,c,255]);',
			]) await expect(task,TILE_HEAD+body+'\n'+TILE_TAIL,'wrong');
		}
	}
	return checked;
}
