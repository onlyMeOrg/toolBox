# Smoke comparativo do wllama 4.1.0

[medido] Uma rodada por versão no mesmo Chromium headless `159.0.8154.6` (macOS `darwin-arm64`, Apple M5, quatro threads, janela 4.096, `--cpu`), com perfis novos e o mesmo agente (`agente-v8-q5_0.gguf`, SHA-256 `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35`). Os dois passaram pelo mesmo compilador publicado (`toolchain-2026-10-19-f529863`), na mesma ordem (`fib,count_char,gradient,circle`, quatro tarefas do conjunto 1), semente 1, temperatura 0,3 e uma chamada por tarefa.

| Motor | `wllama.wasm` (raw / Brotli q5) | Acertos | `loadMs` | Tokens/s na geração | Tempo total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 4.0.0 | 10.838.652 B / 2.460.013 B | 1/4 (25%) | 1.335 ms | 40,00 | 14,05 s |
| 4.1.0 | 10.126.184 B (`-6,57%`) / 2.393.314 B (`-2,71%`) | 1/4 (25%) | 1.086 ms (`-18,7%`) | 35,78 | 15,11 s |

Só `circle` passou nas duas versões, com exatamente os mesmos **465 tokens** gerados no recorte. O carregamento (`loadMs`) caiu **18,7%** (`1.335 → 1.086 ms`), compatível com a leitura via `fopencookie` sem Emscripten FS da release `4.1.0`; a taxa de tokens/s em CPU ficou abaixo em uma única passagem (`40,00 → 35,78 tok/s`). Uma única passagem em ordem fixa não mede variância nem isola ganho geral de acurácia ou throughput. [Resultados completos](darwin-arm64-chromium-159.json).

Em um terceiro contexto Chromium, ocultar `WebAssembly.Suspending` antes da inicialização fez o `4.1.0` buscar exclusivamente o **Wasm compat local** (`/wllama/compat.wasm`, HTTP 200, `16.841.276 B` raw / `3.586.440 B` Brotli q5), sem buscar `/wllama/wasm/wllama.wasm` nem qualquer URL externa/CDN (`externalRequests: []`). `fib` chegou ao fim e passou (`1/1`, 93 tokens, `41,82 tok/s`, `loadMs: 1.300 ms`). Isso valida a seleção local do fallback, não substitui medição em Safari físico.

## Repetir no laboratório

Em `agente-lab`, após `npm ci` e `npm run site`, com `agente-v8-q5_0.gguf` em `models/`:

```sh
npm run measure -- --model agente-v8-q5_0.gguf --only fib,count_char,gradient,circle --set 1 --seed 1 --temp 0.3 --calls 1 --cpu --out results/wllama-41-smoke.json
```
