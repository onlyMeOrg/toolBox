// Diagnóstico isolado. Carrega só um ajuste do #39 e o motor principal do #45.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPlaywright } from './browser.mjs';
import { fingerprintModel, observeAssets } from './provenance.mjs';
import { startServer } from './serve.mjs';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const {pilot}=read('results/mapping.json');
const coder=process.argv[2]==='--coder';
assert.equal(process.argv.length,coder?3:2);
const model=coder?'q2-tuned-q5.gguf':'q3-tuned-q5.gguf';
const expected=pilot.runs.find(r=>r.model===model);
const root=new URL('node_modules/@wllama/wllama/',import.meta.url);
const version=read(new URL('package.json',root)).version;
assert.equal(version,'4.1.0');
assert.ok(!process.env.AGENTE_WLLAMA && !process.env.AGENTE_WLLAMA_COMPAT);
const hash=await fingerprintModel(join(process.env.AGENTE_MODELS??new URL('models',import.meta.url).pathname,model));
assert.equal(hash(),expected.modelSha256);
const index=await fingerprintModel(new URL('esm/index.js',root));
const wasm=await fingerprintModel(new URL('esm/wasm/wllama.wasm',root));
assert.equal(index(),pilot.runtime.indexSha256);
assert.equal(wasm(),pilot.runtime.mainSha256);

const server=await startServer(0);
let browser;
try {
	browser=await loadPlaywright().chromium.launch({args:['--mute-audio']});
	const page=await browser.newPage();
	const assets=observeAssets(page.context(),server.origin,model);
	// Mesmo isolamento de origem sem carregar compilador, cena ou treino.
	await page.goto(server.origin+'/lab/package.json');
	const load={n_ctx:4096,n_threads:2,n_gpu_layers:0};
	const report=await page.evaluate(async ({load,model,coder})=>{
		const {createEngine}=await import('/lab/engine.mjs');
		const {runLetters}=await import('/lab/letter-format.mjs');
		const engine=await createEngine();
		const response=await fetch('/model/'+model);
		if (!response.ok) throw Error('model unavailable');
		await engine.loadModel([await response.blob()],load);
		if (engine.getNumThreads()!==load.n_threads) throw Error('unexpected threads');
		return runLetters(engine,coder);
	},{load,model,coder});
	const seen=await assets();
	assert.ok(seen.modelSeen && !('compat' in seen));
	assert.equal(seen.main,pilot.runtime.mainSha256);
	assert.equal(seen.index,pilot.runtime.indexSha256);
	assert.equal(hash(),expected.modelSha256);
	const runtime={browser:browser.version(),version,indexSha256:seen.index,wasmSha256:seen.main};
	console.log(JSON.stringify({model,modelSha256:hash(),runtime,load,...report}));
} finally {
	await browser?.close();
	server.close();
}
