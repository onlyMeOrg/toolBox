import { plan } from './transfer.mjs';
import { TILE_HEAD, TILE_TAIL } from './tasks.mjs';

export async function verify(judge) {
	if (new URLSearchParams(location.search).get('checkTransfer') === 'curriculum') {
		const { curriculum } = await import('./data/transfer-curriculum.mjs');
		return curriculum(judge);
	}
	const checked = [];
	async function expect(task,code,stage) {
		const result = await judge(task,code);
		if (result.stage !== stage) throw new Error(task.id+' '+stage+' '+JSON.stringify(result).slice(0,500));
		checked.push([task.id,stage]);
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
