// Relatório de tamanho. Mede os mesmos bytes que entram e saem do strip; não altera nenhum artefato.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const [before, after] = process.argv.slice(2);
if (!before || !after || process.argv.length !== 4) {
  console.error('Uso: node profile-wasm.mjs antes.wasm depois.wasm');
  process.exit(2);
}

const wasmHeader = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const quality = 5;
function measure(path) {
  const bytes = readFileSync(path);
  if (!bytes.subarray(0, wasmHeader.length).equals(wasmHeader)) {
    throw new Error(`Esperado um módulo Wasm v1: ${path}`);
  }
  return {
    raw: bytes.length,
    brotli: brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: quality },
    }).length,
  };
}

const original = measure(before);
const stripped = measure(after);
console.log(`## ${basename(before)}: tamanho em bytes`);
console.log(`\nBrotli q=${quality}, local; não representa transferência nem tempo de execução.\n`);
console.log('| Etapa | Bruto | Brotli |\n| --- | ---: | ---: |');
console.log(`| Antes do strip | ${original.raw} | ${original.brotli} |`);
console.log(`| Depois do strip | ${stripped.raw} | ${stripped.brotli} |`);
console.log(`| Delta (depois − antes) | ${stripped.raw - original.raw} | ${stripped.brotli - original.brotli} |`);

// O Twiggy analisa o original: o strip remove nomes úteis ao diagnóstico de tamanhos.
for (const [label, args] of [
  ['Itens maiores', ['top', '-n', '20']],
  ['Dominadores', ['dominators', '-r', '15']],
  ['Monomorfizações', ['monos', '-m', '15', '-n', '5']],
]) {
  const report = spawnSync('twiggy', [...args, before], {
    encoding: 'utf8', timeout: 180_000, maxBuffer: 2 * 1024 * 1024,
  });
  if (report.error || report.status !== 0) {
    throw new Error(`twiggy ${args[0]}: ${report.error?.message ?? (report.stderr?.trim() || report.signal || report.status)}`);
  }
  console.log(`\n### ${label}\n\n\`\`\`text\n${report.stdout.trimEnd()}\n\`\`\``);
}
