# v8 Q5_0 com receitas Rust/Wasm

**Empate em 2/6.** Sem receitas (A) e com `rust-wasm-v1` (B), só os dois controles passaram.
Nos quatro alvos, B acrescentou 652 tokens de entrada (+25,7% sobre a rodada inteira) e
manteve 0/4. Foram zero ganhos e zero perdas de acerto. O critério para testar novas sementes não foi atingido.
Recomendo manter o piloto opcional no laboratório e investigar os erros de tipo antes de ampliá-lo.

## Seis pares, uma semente

Cada seta mostra A → B. Um valor único indica empate. “Reprovado” significa que o código
compilou e o verificador do tile recusou a saída. Os tempos são de geração em ms.
A primeira rodada executou A antes de B. A repetição inverteu a ordem das execuções
e manteve a das tarefas.

| Tarefa | Semente efetiva | Resultado | Tokens de entrada | Tokens de saída | ms na ordem AB | ms na ordem BA |
|---|---:|---|---:|---:|---:|---:|
| `solid` | 1002 | acerto | 398 | 69 | 3611 → 4133 | 7824 → 5576 |
| `border` | 1003 | reprovado → erro de compilação | 396 → 573 | 130 → 118 | 4126 → 6575 | 8659 → 8919 |
| `disc_corner` | 1004 | reprovado → erro de compilação | 423 → 600 | 134 → 156 | 4364 → 5408 | 9025 → 8117 |
| `ring` | 1005 | acerto | 432 | 180 | 5183 → 5946 | 11033 → 9557 |
| `batched_linear_update` | 1006 | erro de compilação → reprovado | 438 → 587 | 161 → 157 | 5056 → 7761 | 10781 → 11865 |
| `dynamic_growth_safety` | 1007 | reprovado | 451 → 600 | 143 → 144 | 4968 → 6154 | 9954 → 9990 |

Em `border` e `disc_corner`, B tentou desestruturar um array como tupla (Rust E0308).
Em `batched_linear_update`, o mesmo erro só ocorreu em A. B compilou e errou a imagem.
Em `dynamic_growth_safety`, o verificador rejeitou ambas as saídas. A escrita no buffer
não comprova que o host renovou a vista da memória após o crescimento.

## Custo e repetição

| Execução | Entrada | Saída | Carga (ms) | Geração (ms) | CLI completa (ms) |
|---|---:|---:|---:|---:|---:|
| 1 · A | 2538 | 817 | 1208 | 27308 | 30243 |
| 2 · B | 3190 | 824 | 1160 | 35977 | 38959 |
| 3 · B | 3190 | 824 | 1290 | 54024 | 57689 |
| 4 · A | 2538 | 817 | 1863 | 57276 | 62347 |

O tempo total da CLI inclui a leitura incremental do GGUF, inicialização, compilação e avaliação.
O tempo variou inclusive nos controles com prompts e respostas idênticos. Não dá para
atribuir a diferença de latência às receitas. A repetição confirmou as mesmas respostas
e contagens por condição. Continuam sendo seis pares. O maior prompt informado pelo motor
teve 600 tokens. Com a reserva de 600 para a resposta, são 1.200 de 4.096.

## Reprodução e proveniência

[Roteiro e parâmetros](../PILOTO-RECEITAS.md) no [commit medido](https://github.com/onlyMeOrg/toolBox/commit/58228279016c15b9f372755a525e700c3735ec13).
Semente nominal 1, `legacy-global-counter-v1`, temperatura 0,3, uma chamada por tarefa,
sem reparos ou novas tentativas por tarefa. `verify --seeds` passou em 121/121. As duas ordens passaram
em `recipe-pilot.mjs`. Chromium 159.0.8154.6 mudo, macOS arm64, Node 26.5.0, quatro
threads e `--cpu` solicitado. Backend efetivo e hardware específico não confirmados.
O laboratório usou wllama 4.1.0, variante principal observada via HTTP. A página usa
3.13.0 e não foi medida. Compilador `toolchain-2026-10-19-f529863`.

SHA-256 dos artefatos e das sequências ordenadas, iguais nas duas ordens de execução.

| Item | SHA-256 |
|---|---|
| GGUF v8 Q5_0 | `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35` |
| Wasm principal | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |
| Motor JS | `39fe66c525981b00933f01f2d974cca051fd408cac27cf00720f8daf0421ac39` |
| Worker | `d239f786ee7cb8153aaab2eedd6be1b05be15dac8e1e2f2244b95ad5ea41a7b3` |
| Manifesto | `da4d9109b6eab3a990bcd4ace97741429c383036d2222f4d61f0df2f213a8845` |
| Catálogo | `fd572b72d87ed1c5785b608fa26ede3123b5cedeb0615c767b8f0748cec006e5` |
| Prompts A | `f329f33eba3387398c0f671f9687b00d5d1130341c0f5ca8c4771346e3d42c0e` |
| Prompts B | `10599b6bf20d33baee4c9f84a9a1daee63bffa837020c00b384c67f1d3f9de0d` |
