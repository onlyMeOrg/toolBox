// Dados próprios do piloto. O verificador executa os dois lados antes de emitir o par.
import { TILE_HEAD, TILE_TAIL } from '../tasks.mjs';
import { TILE_NOTE, chatml, repairUser, whyText } from '../prompt.mjs';

function fn(id,ask,sig,body,broken,tests,feedback) {
	const code = s => sig+' {\n    '+s+'\n}\n';
	return { id, ask:sig+'. '+ask, kind:'fn', safe:true, tests, solution:code(body), broken:code(broken),
		feedback, stage:feedback?'test':'compile' };
}
function tile(id,stage,ask,body,broken,rgba) {
	const code = s => TILE_HEAD+'            '+s+'\n'+TILE_TAIL;
	return { id, ask:ask+TILE_NOTE, kind:'tile', rgba, times:[0,24,25,50,75,255,256,1575,1600], growthBytes:65536,
		solution:code(body), broken:code(broken), stage };
}

const samples = [
	fn('debt','Return the magnitude of a negative balance, otherwise zero.',
		'pub fn debt(balance: i16) -> u16','if balance < 0 { balance.unsigned_abs() } else { 0 }',
		'if balance < 0 { balance } else { 0 }',
		'for b in i16::MIN..=i16::MAX {assert_eq!(debt(b), (-(b as i32)).max(0) as u16);}'),
	fn('prefix','Remova um único prefixo "log:" se presente. Preserve o restante sem alocar.',
		'pub fn untag(s: &str) -> &str','s.strip_prefix("log:").unwrap_or(s)','s.trim_start_matches("log:")',
		'for (s,t) in [("",""),("log:",""),("log:log:x","log:x"),("abc","abc"),("log:á","á")] {assert_eq!(untag(s),t);}',
		'untag("log:log:x") should return "log:x".'),
	fn('vacancy','Find the first free seat (false), or None if full. Indices start at zero.',
		'pub fn seat(used: &[bool]) -> Option<usize>','used.iter().position(|&x| !x)','used.len()',
		'assert_eq!(seat(&[]),None); for m in 0..256 {let v:Vec<bool>=(0..8).map(|i|m&(1<<i)!=0).collect();assert_eq!(seat(&v),(0..8).find(|&i| !v[i]));}'),
	fn('clock','Avance um relógio de 24 horas em um minuto. Entrada válida. Retorne (hora,minuto).',
		'pub fn next_minute(h: u8, m: u8) -> (u8,u8)','if m==59 { ((h+1)%24,0) } else { (h,m+1) }','(h,(m+1)%60)',
		'for t in 0..1440 {let u=(t+1)%1440;assert_eq!(next_minute((t/60) as u8,(t%60) as u8),((u/60) as u8,(u%60) as u8));}',
		'next_minute(23,59) should return (0,0).'),
	tile('ruler','compile','Draw opaque orange (255,128,0) at x multiples of ten in the first six rows, opaque black elsewhere.',
		'let c = if x%10==0 && y<6 {[255,128,0,255]} else {[0,0,0,255]}; pixels[i..i+4].copy_from_slice(&c);',
		'pixels[i]=missing_red;', (x,y)=>x%10===0 && y<6 ? [255,128,0,255] : [0,0,0,255]),
	tile('bands','wrong','Pinte faixas horizontais de 4 pixels. Alterne ciano opaco e preto transparente começando com ciano.',
		'let v = if y/4%2==0 {255} else {0}; pixels[i..i+4].copy_from_slice(&[0,v,v,v]);',
		'let v = if x/4%2==0 {255} else {0}; pixels[i..i+4].copy_from_slice(&[0,v,v,v]);',
		(x,y)=>y%8<4 ? [0,255,255,255] : [0,0,0,0]),
	tile('ramp','compile','Write x into red, y into blue, green zero. Alpha equals elapsed milliseconds capped at 255.',
		'pixels[i..i+4].copy_from_slice(&[x as u8,0,y as u8,t_ms.min(255) as u8]);',
		'pixels[i+3]=missing_alpha;', (x,y,t)=>[x,0,y,Math.min(255,t)]),
	tile('runner','wrong','Desenhe uma coluna magenta opaca em fundo preto opaco. Comece em x=0 e avance uma coluna a cada 25 ms, voltando ao início após a última.',
		'let v = if x==(t_ms/25) as usize%width {255} else {0}; pixels[i..i+4].copy_from_slice(&[v,0,v,255]);',
		'let v = if x==0 {255} else {0}; pixels[i..i+4].copy_from_slice(&[v,0,v,255]);',
		(x,y,t)=>x===Math.floor(t/25)%64 ? [255,0,255,255] : [0,0,0,255]),
];

export async function curriculum(judge,tasks=samples) {
	const rows = [];
	for (const task of tasks) {
		const { id, ask, solution, broken, stage } = task;
		const good = await judge(task,solution);
		const bad = await judge(task,broken);
		if (good.stage!=='pass' || bad.stage!==stage) throw new Error(id+' '+good.stage+' '+bad.stage);
		let feedback = task.feedback;
		if (stage==='compile') {
			const error = bad.diags.find(d=>d.level==='error' && d.code);
			if (!error) throw new Error(id);
			feedback = 'error['+error.code+']: '+error.message;
		}
		const head = task.kind==='tile' ? TILE_HEAD : '';
		const answer = solution.slice(head.length)+'```<|im_end|>';
		rows.push({id:id+'-write',kind:'write',prompt:chatml(ask,head),answer});
		rows.push({id:id+'-repair',kind:'repair',stage,prompt:chatml(repairUser(ask,broken,whyText(stage,feedback)),head),answer});
	}
	return rows;
}
