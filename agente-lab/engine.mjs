import { Wllama } from '/wllama/index.js';

export async function createEngine() {
	const response = await fetch('/wllama/config.json');
	if (!response.ok) throw new Error('wllama configuration: HTTP ' + response.status);
	const { compatWasm } = await response.json();
	const engine = new Wllama({ default: '/wllama/wasm/wllama.wasm' });
	if (compatWasm) engine.setCompat({ wasm: compatWasm });
	return engine;
}
