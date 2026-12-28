import { curveTasks, emit, planPrompt, digest } from './curves.mjs';
import { classify } from './curve-contracts.mjs';

// O prefixo do #42 já inclui o primeiro colchete. Só restringir o domínio dos oito inteiros.
export const grammar = `root ::= bend "," bend "," ripple "," bob "," [1-5] "," byte "," byte "," byte "]"
bend ::= "0" | "-"? ([1-9] | "1" [0-8])
ripple ::= "0" | "-"? [1-8]
bob ::= "0" | "-"? ([1-9] | "10")
byte ::= "0" | [1-9] [0-9]? | "1" [0-9] [0-9] | "2" [0-4] [0-9] | "25" [0-5]
`;
const example='Example of the format for an unrelated still green sine wave: [0,0,-6,0,4,137,245,137].\nNow respond to this request:\n';

async function probe(engine) {
	const outputs=[];
	for (const literal of ['X9','Y3']) {
		const res=await engine.createCompletion({prompt:'The letter A is followed by',seed:6001,
			temperature:.3,max_tokens:8,grammar:'root ::= "'+literal+'"\n'});
		if (res.choices[0].text!==literal) throw Error('grammar literal mismatch');
		outputs.push(res.choices[0].text);
	}
	return outputs;
}

export async function runGrammar(engine,judge) {
	const probes=await probe(engine);
	const tasks=[];
	for (const [i,task] of curveTasks().entries()) {
		const seed=6002+i;
		const request={...task,intent:true,tint:task.id.startsWith('bridge-')?1:-1,
			profile:task.id.startsWith('bridge-')?'smooth':null};
		for (const demo of (i===1 || i===2 ? [true,false] : [false,true])) {
			const prompt=planPrompt((demo?example:'')+task.ask);
			const start=performance.now();
			const res=await engine.createCompletion({prompt,grammar,max_tokens:600,temperature:.3,seed,
				stop:['\n```','\nfn main','\n#[cfg(test)]','<|im_end|>']});
			const genMs=Math.round(performance.now()-start);
			const output='['+res.choices[0].text;
			const checks=classify(output);
			if (!checks.bounded) throw Error('grammar bounds mismatch: '+task.id);
			const v=await judge(request,emit(output));
			const step={what:'write',effectiveSeed:seed,temperature:.3,genMs,promptSha256:await digest(prompt),
				outputSha256:await digest(output),promptTokens:res.usage?.prompt_tokens,tokens:res.usage?.completion_tokens};
			tasks.push({id:task.id+(demo?'-demo':'-grammar'),set:'grammar-v1',kind:'tile',steps:[step],
				modelCalls:1,autofixes:0,output,checks,direct:v.stage,last:v.stage,pass:v.stage==='pass',visual:v.visual});
		}
	}
	return {tasks,grammarCheck:{probes,grammarSha256:await digest(grammar)}};
}
