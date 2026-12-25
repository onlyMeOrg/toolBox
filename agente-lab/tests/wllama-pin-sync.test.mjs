import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LAB_DIR = new URL('../', import.meta.url).pathname;
const WORKFLOW_PATH = resolve(LAB_DIR, '../.github/workflows/agente-wllama.yml');

test('wllama versions and npm integrity stay in sync across package.json, lockfile and agente-wllama.yml', () => {
	const pkg = JSON.parse(readFileSync(resolve(LAB_DIR, 'package.json'), 'utf8'));
	const lock = JSON.parse(readFileSync(resolve(LAB_DIR, 'package-lock.json'), 'utf8'));
	const workflow = readFileSync(WORKFLOW_PATH, 'utf8');

	const mainVersion = pkg.dependencies['@wllama/wllama'];
	const compatVersion = pkg.dependencies['@wllama/wllama-compat'];
	assert.ok(mainVersion, '@wllama/wllama must be pinned in package.json');
	// O pacote compat exige exatamente a mesma versão do motor principal.
	assert.equal(compatVersion, mainVersion, '@wllama/wllama-compat must match @wllama/wllama version');

	const lockMain = lock.packages['node_modules/@wllama/wllama'];
	const lockCompat = lock.packages['node_modules/@wllama/wllama-compat'];
	assert.equal(lockMain?.version, mainVersion);
	assert.equal(lockCompat?.version, mainVersion);
	assert.match(lockMain?.integrity ?? '', /^sha512-/);
	assert.match(lockCompat?.integrity ?? '', /^sha512-/);

	const wfVersion = /^\s*WLLAMA_VERSION:\s*(\S+)/m.exec(workflow)?.[1];
	const wfCommit = /^\s*WLLAMA_COMMIT:\s*([0-9a-f]{40})/m.exec(workflow)?.[1];
	const wfIntegrity = /^\s*NPM_INTEGRITY:\s*(\S+)/m.exec(workflow)?.[1];

	assert.equal(wfVersion, mainVersion, 'agente-wllama.yml WLLAMA_VERSION must match agente-lab/package.json');
	assert.ok(wfCommit, 'agente-wllama.yml must pin a full 40-char WLLAMA_COMMIT');
	assert.equal(
		wfIntegrity,
		lockMain.integrity,
		'agente-wllama.yml NPM_INTEGRITY must match @wllama/wllama integrity in package-lock.json'
	);
});
