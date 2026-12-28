// Gera dados locais somente depois de verificar os renders do compilador do laboratório.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadPlaywright } from './browser.mjs';
import { startServer } from './serve.mjs';
import { pairs, separate, examples, emitStudy } from './data/visual-pairs.mjs';
import { cards } from './data/visual-library.mjs';
import { intentCorpus } from './data/intent-corpus.mjs';
import { studies } from './data/equations.mjs';
import { compositions } from './visual.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const read=file=>readFileSync(new URL(file,import.meta.url));
const reserve=JSON.parse(read('data/visual-reserve.json'));
separate(pairs,reserve);
const prior=[...intentCorpus(),...studies,...compositions()];
const key=code=>code.replace(/\/\/[^\n]*|\s+/g,'').replace(/[0-9]+/g,'#');
const seen=new Set(prior.map(t=>key(t.solution)));
for (const row of pairs) {
	if (seen.has(key(emitStudy(row))) || !row.refs.every(id=>cards.some(c=>c.id===id))) throw Error(row.id);
}

const server=await startServer(0);
let browser;
try {
	browser=await loadPlaywright().chromium.launch({args:['--mute-audio']});
	const page=await browser.newPage();
	await page.goto(server.origin+'/lab/lab.html?checkTransfer=atlas');
	await page.waitForFunction(()=>window.R?.done,null,{timeout:180000});
	const r=await page.evaluate(()=>window.R);
	if (r.error || r.checked?.length!==pairs.length || !r.sheet) throw Error(r.error??'Sem imagens');
	const files={};
	const out=process.argv[2]??'runs/atlas';
	mkdirSync(out,{recursive:true});
	function save(name,bytes) {
		writeFileSync(out+'/'+name,bytes,{flag:'wx'});
		files[name]=sha(bytes);
	}
	save('atlas.png',Buffer.from(r.sheet.split(',')[1],'base64'));
	for (const format of ['named','tuple']) save(format+'.json',JSON.stringify(examples(format))+'\n');
	const sourceFiles=['visual-library.mjs','visual-pairs.mjs','visual-reserve.json','render-atlas.mjs'];
	const sources=Object.fromEntries(sourceFiles.map(name=>[name,sha(read('data/'+name))]));
	console.log(JSON.stringify({browser:browser.version(),toolchain:r.toolchainTag,worker:sha(read('site/agente/build-worker.js')),
		sources,files,checks:r.checked,programs:pairs.map(t=>[t.id,sha(emitStudy(t))])},null,2));
} finally {
	await browser?.close();
	server.close();
}
