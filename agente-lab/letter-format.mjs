import { probes } from './data/mapping.mjs';

export const suffix='<think>\n\n</think>\n\n';
const strict='root ::= [ABC]\n';
const space='root ::= [ \\t\\r\\n]? [ABC]\n';
const bytes=text=>Array.from(new TextEncoder().encode(text));

export function classify(text,key) {
	const exact=text===key;
	return {exact,optional:exact || [' ','\t','\r','\n'].some(s=>text===s+key)};
}

export function positions(coder=false) {
	return ['ABC','BCA','CAB'].flatMap((order,i)=>(i===1?['en','pt']:['pt','en']).map(lang=>{
		const role=lang==='pt'?'Responda com uma letra.':'Answer with one letter.';
		const ask=lang==='pt'?'Escolha a '+['primeira','segunda','terceira'][i]+' letra':
			'Select the '+['first','second','third'][i]+' letter';
		return {id:'position-'+i+'-'+lang,lang,order,key:order[i],seed:7102+i,
			prompt:'<|im_start|>system\n'+role+'<|im_end|>\n<|im_start|>user\n'+ask+': '+order.split('').join(', ')+'<|im_end|>\n<|im_start|>assistant\n'+(coder?'':suffix)};
	}));
}

export async function runLetters(engine,coder=false) {
	// Na versão fixada, a seed de loadModel teria precedência sobre a de cada chamada.
	if (engine.seed!==undefined) throw Error('unexpected load seed');
	const tokens={},calls=[];
	async function inspect(name,text) {
		const parts=await engine.tokenize(text,{parseSpecial:true,withPieces:true});
		if (!parts.length || !parts.every(t=>Number.isInteger(t.id) &&
			(typeof t.piece==='string' || Array.isArray(t.piece)))) throw Error('missing pieces');
		tokens[name]={text,bytes:bytes(text),ids:parts.map(t=>t.id),pieces:parts.map(t=>t.piece)};
	}
	const rows=probes();
	if (!coder) await inspect('suffix',suffix);
	for (const row of rows) {
		await inspect('raw-'+row.key,row.prompt);
		if (!coder) await inspect('native-'+row.key,row.prompt+suffix);
		for (const sep of ['',' ','\n']) await inspect(sep+row.key,sep+row.key);
	}
	async function ask(row,arm,input,limit,grammar) {
		const {seed,key}=row;
		const opts={prompt:tokens[input].text,seed,temperature:.3,max_tokens:limit};
		if (grammar!==undefined) opts.grammar=grammar;
		const res=await engine.createCompletion(opts);
		const first=res.choices?.[0];
		const text=first?.text??null;
		const call={arm,input,key,seed,temperature:opts.temperature,limit,grammar:grammar??null,
			text,bytes:typeof text==='string'?bytes(text):null,finish:first?.finish_reason??null,
			usage:res.usage??null,...classify(text,key)};
		calls.push(call);
	}
	// Intercalar as condições. A segunda etapa exige cópia exata com o prefixo de cada modelo.
	for (const [i,row] of rows.entries()) {
		const order=i===1?['native','raw']:['raw','native'];
		for (const arm of coder?['raw']:order)
			await ask(row,arm,arm+'-'+row.key,2,strict);
	}
	const gate=calls.filter(c=>c.arm===(coder?'raw':'native'));
	const pass=gate.length===3 && gate.every(c=>c.exact && c.finish==='stop' &&
		c.usage?.prompt_tokens===tokens[c.input].ids.length && c.usage?.completion_tokens>0);
	if (pass) {
		for (const row of positions(coder)) {
			await inspect(row.id,row.prompt);
			await ask(row,'position',row.id,2,strict);
		}
	} else if (!coder) {
		const arms=[['strict3',strict],['optional3',space],['free3',undefined]];
		for (const [i,row] of rows.entries()) {
			for (let j=0;j<3;j++) {
				const [arm,grammar]=arms[(i+j)%3];
				await ask(row,arm,'native-'+row.key,3,grammar);
			}
		}
	}
	return {tokens,calls,next:pass?'positions':coder?'stop':'whitespace'};
}
