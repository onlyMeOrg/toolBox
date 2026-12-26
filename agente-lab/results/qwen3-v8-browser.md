# Qwen3-0.6B e agente v8 no Chromium

**Manter o v8.** Em seis pedidos sem receitas, o v8 acertou quatro quadros e o
Qwen3 nenhum. O Qwen3 começou a responder antes e gerou cerca de metade dos tokens.
O resultado vale para o prefill Rust do laboratório, uma semente e estes três desenhos.
Mudaram o modelo, o ajuste para a tarefa e a quantização ao mesmo tempo.

## Primeiro teste do Qwen3

O pedido `solid` em inglês especificava verde puro. A semente efetiva foi 1002.
Comparei o ChatML atual com o [prefixo oficial sem raciocínio](https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/tokenizer_config.json)
que insere `<think>\n\n</think>\n\n` após o cabeçalho do assistente e antes da
cerca Rust. Foram 19 bytes e quatro tokens a mais. O tokenizer do GGUF e o motor
concordaram nas contagens de entrada.

| Prefixo | Entrada | Saída | Carga (ms) | Primeiro texto (ms) | Geração (ms) | Pixels errados |
|---|---:|---:|---:|---:|---:|---:|
| Atual | 398 | 69 | 1361 | 2099 | 3213 | 3072 |
| Sem raciocínio | 402 | 60 | 1239 | 1854 | 2781 | 3072 |

Os dois programas compilaram de primeira, rodaram e preencheram o quadro de branco.
A resposta terminou com `stop` e sem marcas de raciocínio, ChatML ou cercas residuais.
Isso confirma a execução do fluxo. Um caso não discrimina a qualidade dos prefixos.

## Comparação pareada, sem os dois testes acima

Como o formato atual funcionou, mantive os prompts idênticos byte a byte nos dois
modelos. Só o enunciado varia entre inglês e português. Sistema, instrução final e
início do código continuam em inglês. A ordem abaixo foi fixa em ambos os modelos.
A semente é igual entre modelos na mesma linha e diferente entre idiomas.

Cada par mostra **v8 / Qwen3**. O verificador padrão e a conferência independente
dos 3.072 pixels RGBA do último quadro concordaram sobre os acertos. Traço indica
que não houve quadro por erro de compilação.

| Pedido | Semente | Entrada comum | Saída | Primeiro texto (ms) | Até o resultado (ms) | Pixels errados |
|---|---:|---:|---:|---:|---:|---:|
| `halves-en` | 1002 | 413 | 104 / 69 | 2926 / 2136 | 4782 / 3864 | 0 / 3072 |
| `halves-pt` | 1003 | 427 | 158 / 78 | 2691 / 1905 | 4771 / 3368 | 0 / — |
| `border-pt` | 1004 | 408 | 141 / 57 | 2472 / 1648 | 4382 / 2718 | 3072 / 3072 |
| `border-en` | 1005 | 396 | 130 / 71 | 2497 / 1662 | 4266 / 2994 | 0 / 2852 |
| `circle-en` | 1006 | 405 | 173 / 89 | 2552 / 1671 | 4999 / 3326 | 0 / 3072 |
| `circle-pt` | 1007 | 419 | 167 / 79 | 2729 / 1770 | 5060 / 3231 | 2755 / — |

| Medida | v8 Q5_0 | Qwen3 Q4_K_M |
|---|---:|---:|
| Compilaram antes / depois das correções automáticas | 6 / 6 | 4 / 4 |
| Acertos EN, PT-BR | 3/3, 1/3 | 0/3, 0/3 |
| Tokens de entrada / saída | 2468 / 873 | 2468 / 443 |
| Carga local do motor e compilador (ms) | 1175 | 1452 |
| Mediana até o primeiro texto (ms) | 2621,5 | 1720,5 |
| Geração total (ms) | 27142 | 18432 |
| CLI completa (ms) | 30173 | 22072 |
| Maior RSS amostrado de um renderizador (KiB) | 1247968 | 1548160 |

O v8 inverteu preto e branco na borda em português e deixou azul o fundo do
círculo em português. O Qwen3 gerou cores uniformes nos quatro quadros executáveis.
Nos outros dois, usou a macro inexistente `init!`. Uma correção automática por caso
não resolveu a compilação. Todos os retornos registraram `stop` sem resíduos de
formatação. O piloto usa streaming para observar o primeiro trecho de texto, que
pode conter vários tokens. Este tempo aproxima o TTFT e exclui a tokenização
prévia de conferência. O tempo até o resultado inclui essa conferência e o julgamento.

O v8 rodou primeiro na comparação. A CLI inclui hash, inicialização e fechamento.
Uma sonda externa consultou `SystemInfo.getProcessInfo` do Chromium de teste a cada
500 ms e leu `ps -o rss=` apenas para seus renderizadores (58 e 41 amostras).
É uma aproximação do pico por processo, sujeita a memória compartilhada e intervalos
entre amostras. Não mede RAM total, uso em celular ou download em rede.

## Reprodução

Use o [commit medido](https://github.com/onlyMeOrg/toolBox/commit/80b8ff43f02b149d0dbce79acddcc1c461b64811)
em `agente-lab/` com os dois arquivos locais em `models/`, compilador e Chromium
já disponíveis. Os comandos abaixo omitem a sonda externa de RSS.

```bash
out=$(mktemp -d)
q=Qwen3-0.6B-Q4_K_M.gguf
v=agente-v8-q5_0.gguf
args=(--cpu --kind tile --calls 1 --seed 1 --temp 0.3)
node run.mjs --model "$q" --model-pilot smoke-raw "${args[@]}" --out "$out/raw.json"
node run.mjs --model "$q" --model-pilot smoke-off "${args[@]}" --out "$out/off.json"
```

Confira parada, resíduos, compilação e pixels antes da rodada pareada.

```bash
node run.mjs --model "$v" --model-pilot paired-raw "${args[@]}" --out "$out/v8.json"
node run.mjs --model "$q" --model-pilot paired-raw "${args[@]}" --out "$out/q3.json"
```

Chromium 159.0.8154.6 mudo, macOS arm64, wllama 4.1.0, Wasm principal,
quatro threads, CPU solicitada. Backend efetivo e hardware específico não confirmados.
Compilador `toolchain-2026-10-19-f529863`. O sandbox e a extração são os de
`lab.html`. Limites de 600 tokens de saída e 4.096 de contexto. Conferi nos JSONs
os hashes do motor, compilador, tarefas e de cada prompt, a ordem e as sementes.
A página com wllama 3.13.0 ficou fora do ensaio.

| Artefato | SHA-256 |
|---|---|
| [Qwen3 comunitário](https://huggingface.co/lmstudio-community/Qwen3-0.6B-GGUF/blob/3334d820ab76652cf6e242d7c6302b10f0951f23/Qwen3-0.6B-Q4_K_M.gguf), 484.219.808 bytes | `cd47557a67d7e8f2891d98b5e1dbf2988544569fdf4f1bdb30e92b71aa61b548` |
| [v8 ajustado](https://github.com/onlyMeOrg/toolBox/releases/tag/agente-v8), 490.475.392 bytes | `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35` |
| Wasm | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |
| Motor JS | `39fe66c525981b00933f01f2d974cca051fd408cac27cf00720f8daf0421ac39` |
| Sequência de prompts comum | `4b8e572501e20343efb8ea1d37d6d768531e2f2abd94aab047bfdc5077fd5094` |
