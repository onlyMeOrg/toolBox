import { loadPlaywright } from './browser.mjs';
import { startServer } from './serve.mjs';

import { writeFileSync } from 'node:fs';

const mode = (process.argv[2] ?? '--controls').slice(2);
if (!['mapping','profiles','intent','curves','contrasts','visual','mix','review','curriculum','controls'].includes(mode)) throw new Error('Modo inválido');
const server = await startServer(0);
const browser = await loadPlaywright().chromium.launch({ args:['--mute-audio'] });
try {
	const page = await browser.newPage();
	page.on('pageerror',e=>console.error(e.message));
	await page.goto(server.origin+'/lab/lab.html?checkTransfer='+mode);
	await page.waitForFunction(()=>window.R?.done,null,{ timeout:180000 });
	const result = await page.evaluate(()=>window.R);
	if (result.error || !result.checked?.length) throw new Error(result.error || 'Sem controles.');
	if (result.sheet && process.argv[3]) writeFileSync(process.argv[3],Buffer.from(result.sheet.split(',')[1],'base64'),{flag:'wx'});
	console.log(JSON.stringify(result.checked));
} finally {
	await browser.close();
	server.close();
}
