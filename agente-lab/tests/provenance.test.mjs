import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const digest = data => createHash('sha256').update(data).digest('hex');
const model = Buffer.alloc(150_000, 7);
function measure(t, scenario, ...args) {
	const dir = mkdtempSync(join(tmpdir(), 'measure-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const local = name => join(dir, name);
	const source = name => new URL('../' + name, import.meta.url);
	for (const name of ['run.mjs', 'provenance.mjs', 'tasks.mjs', 'tasks2.mjs', 'recipes.mjs', 'prompt.mjs', 'colours.mjs', 'transfer.mjs', 'curves.mjs']) {
		copyFileSync(source(name), local(name));
	}
	const script = readFileSync(source('lab.html'), 'utf8').split('<script type="module">')[1].split('</script>')[0];
	writeFileSync(local('lab.mjs'), script);
	writeFileSync(local('fixture.gguf'), model);
	copyFileSync(source('tests/fixtures/measurement-browser.mjs'), local('browser.mjs'));
	writeFileSync(local('serve.mjs'),
		"export const startServer = (port) => { if (port !== 0) throw new Error(`expected ephemeral port 0, got ${port}`); return { origin: 'http://localhost', close() {} }; };");
	writeFileSync(local('engine.mjs'), 'export const createEngine = () => globalThis.engine;');
	const result = spawnSync(process.execPath, ['run.mjs', '--model', 'fixture.gguf', '--out', 'out.json',
		'--seed', scenario==='curves'?'6':'1', '--temp', '0.3', ...args], {
		cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, AGENTE_MODELS: dir, SCENARIO: scenario },
	});
	assert.equal(result.status, 0, result.stderr);
	const read = name => JSON.parse(readFileSync(local(name), 'utf8'));
	const report = read('out.json');
	assert.equal(report.summary.seed, scenario==='curves'?6:1);
	const steps = report.tasks.flatMap(task => task.steps.filter(s => s.what !== 'autofix'));
	assert.deepEqual(steps.map(s => ({ seed: s.effectiveSeed, temperature: s.temperature, hash: s.promptSha256 })), read('calls.json'));
	return report;
}

const pair = ['--only', 'fib,palindrome', '--calls', '2'];
test('run.mjs preserves the global counter for writes, repairs, discarded calls and shards', t => {
	const normal = measure(t, 'main', ...pair);
	assert.equal(normal.provenance.seedPolicy, 'legacy-global-counter-v1');
	assert.deepEqual(normal.tasks.map(r => r.steps[0].effectiveSeed), [1002, 1003]);
	const repair = measure(t, 'repair', ...pair);
	assert.deepEqual(repair.tasks[0].steps.map(s => s.effectiveSeed), [1002, 1003]);
	assert.equal(repair.tasks[1].steps[0].effectiveSeed, 1004);
	const retry = measure(t, 'retry', ...pair, '--retry', '1');
	assert.deepEqual(retry.tasks[0].steps.map(s => [s.what, s.effectiveSeed, s.temperature]),
		[['write', 1002, 0.3], ['same', 1003, 0.5], ['repair', 1004, 0.9]]);
	assert.equal(retry.tasks[0].modelCalls, 2);
	assert.equal(retry.tasks[1].steps[0].effectiveSeed, 1005);
	const single = measure(t, 'repair', '--only', 'fib,palindrome', '--calls', '1');
	assert.equal(single.tasks[1].steps[0].effectiveSeed, 1003);
	const shard = measure(t, 'main', '--shard', '1/41');
	assert.deepEqual(shard.tasks.map(r => r.id), ['palindrome']);
	assert.equal(shard.tasks[0].steps[0].effectiveSeed, 1002);
	assert.notEqual(normal.provenance.catalogSha256, shard.provenance.catalogSha256);
	assert.equal(normal.provenance.catalogSha256, repair.provenance.catalogSha256);
	assert.equal(normal.provenance.promptsSha256, repair.provenance.promptsSha256);
	assert.notEqual(normal.provenance.promptsSha256, measure(t, 'main', ...pair, '--few').provenance.promptsSha256);
});

test('fingerprint the model, observed runtime and compiler inputs without guessing fallback', t => {
	const { provenance: p } = measure(t, 'main', ...pair);
	assert.equal(p.modelSha256, digest(model));
	assert.equal(p.runtime.wasmSha256, digest('main'));
	assert.equal(p.runtime.indexSha256, digest('index'));
	assert.equal(p.runtime.variant, 'main');
	assert.equal(p.runtime.threads, 3);
	assert.equal(p.compiler.workerSha256, digest('worker'));
	assert.equal(p.compiler.manifestSha256, digest(JSON.stringify({ files: {
		rustc: { sha256: 'a'.repeat(64) }, wild: { sha256: 'invalid' },
	} })));
	assert.equal(p.compiler.declaredRustcGzipSha256, 'a'.repeat(64));
	assert.equal(p.compiler.declaredWildGzipSha256, 'unknown');
	assert.equal(p.runtime.packageVersion, 'unknown');
	assert.equal(measure(t, 'changed', ...pair).provenance.modelSha256, 'unknown');
	const compat = measure(t, 'compat', ...pair).provenance;
	assert.equal(compat.runtime.variant, 'compat');
	assert.equal(compat.runtime.wasmSha256, digest('compat'));
	for (const scenario of ['both', 'missing']) {
		const { runtime, modelSha256, compiler } = measure(t, scenario, ...pair, '--cpu').provenance;
		assert.equal(runtime.variant, 'unknown');
		assert.equal(runtime.wasmSha256, 'unknown');
		assert.equal(runtime.backend, 'unknown');
		if (scenario === 'missing') {
			assert.equal(runtime.threads, 'unknown');
			assert.equal(compiler.manifestSha256, 'unknown');
			assert.equal(modelSha256, 'unknown');
		} else {
			assert.equal(runtime.mainSha256, digest('main'));
			assert.equal(runtime.compatSha256, digest('compat'));
		}
	}
});

test('run.mjs isolates the curve pilot and records exactly one attempt per arm', t => {
	const report = measure(t, 'curves', '--curves','--cpu','--calls','1');
	assert.equal(report.summary.transfer,'curves');
	assert.equal(report.provenance.seedPolicy,'curves-paired-v1');
	assert.deepEqual(report.tasks.map(r=>r.steps[0].effectiveSeed),[6002,6002,6003,6003,6004,6004,6005,6005]);
	assert.equal(report.tasks.filter(t=>t.last==='invalid').length,4);
	assert.equal(report.tasks.filter(t=>t.last==='compile').length,4);
});
