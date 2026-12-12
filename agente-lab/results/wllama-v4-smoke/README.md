# Smoke comparativo do wllama v4

[medido] Uma rodada por versão no mesmo Chromium headless 158.0.8127.0 (Linux, AMD EPYC 9V74, quatro threads, janela 4.096, GPU desabilitada), com perfis novos e o mesmo agente (v8 Q5_0, SHA-256 `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35`). Os dois passaram pelo mesmo compilador publicado: `toolchain-2026-10-19-f529863`, com a mesma ordem (`fib,count_char,gradient,circle`, quatro das 41 tarefas do conjunto 1), semente 1, temperatura 0,3 e uma chamada por tarefa. A ordem das execuções foi v3, v4 e v4 compat.

| Motor | Acertos | Tokens/s na geração | Tempo da navegação ao último teste |
| --- | ---: | ---: | ---: |
| 3.13.0 | 1/4 (25%) | 4,18 | 104,86 s |
| 4.0.0 | 1/4 (25%) | 18,94 | 31,28 s |

Só `circle` passou nas duas. Tokens/s divide os tokens gerados pela soma dos tempos de geração. O tempo total inclui carregar modelo e compilador, inferência e testes. A ordem fixa e uma única passagem não medem variância; este recorte não prova ganho geral de velocidade ou acurácia. [Resultados por tarefa](linux-chromium-158.json).

Em outro contexto Chromium, ocultar `WebAssembly.Suspending` antes da inicialização fez o v4 buscar o **Wasm compat local**, com HTTP 200 e sem buscar o Wasm principal ou CDN. `fib` chegou ao fim e passou. Isso testa a seleção do fallback e a integração, não é uma medição do Safari nem de aparelho físico.

## Repetir no laboratório

Em cada versão, instale com `npm ci`, prepare os mesmos arquivos do compilador em `site/agente/` e use o mesmo diretório de modelos. Em Chromium sem GPU, execute no diretório `agente-lab`:

```sh
npm run measure -- --model agente-v8-q5_0.gguf --only fib,count_char,gradient,circle --set 1 --seed 1 --temp 0.3 --calls 1 --out results/wllama-smoke.json
```

Para forçar CPU em outro navegador com GPU, esta revisão aceita `--cpu`. O arquivo de benchmark foi capturado na mesma página do runner com Playwright e cronômetro externo para o tempo de navegação até `window.R.done`.

[fonte] O [guia de migração v4](https://github.com/ngxson/wllama/blob/4.0.0/guides/intro-v4.md) mostra LoRA e outros recursos, e o [pacote compat](https://github.com/ngxson/wllama/blob/4.0.0/compat/README.md) exige a versão correspondente à biblioteca JS. Este PR não ativa adaptadores LoRA nem altera pesos, dados de treinamento ou produção.
