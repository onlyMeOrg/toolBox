# v8 Q5_0 com tuplas RGB e cópia RGBA

**A v2 compilou nas seis tarefas e acertou três.** O único ganho de acerto foi
`border`. Os dois controles mantiveram até o código gerado idêntico nas três condições.
Entre os quatro alvos, a v2 acertou um. Vale manter o caderno opcional no laboratório
e conferir se os exemplos induzem a cópia de detalhes irrelevantes antes de ampliar o teste.

## Resultado pareado

A rodada usou A sem receitas, B com `rust-wasm-v1` e C com `rust-wasm-v2`.
Cada linha usa a mesma semente efetiva nas três condições. “Imagem” indica que
o programa compilou e o verificador rejeitou a saída. E0308 indica que o Rust
recusou a desestruturação de um array como tupla.

| Tarefa | Semente | A | B | C | Entrada A/B/C | Saída A/B/C | Geração em ms A/B/C |
|---|---:|---|---|---|---|---|---|
| `solid` | 1002 | acerto | acerto | acerto | 398/398/398 | 69/69/69 | 3699/4491/4179 |
| `border` | 1003 | imagem | E0308 | acerto | 396/573/568 | 130/118/123 | 4045/7334/6639 |
| `disc_corner` | 1004 | imagem | E0308 | imagem | 423/600/595 | 134/156/135 | 4397/6991/5201 |
| `ring` | 1005 | acerto | acerto | acerto | 432/432/432 | 180/180/180 | 5161/7470/5834 |
| `batched_linear_update` | 1006 | E0308 | imagem | imagem | 438/587/578 | 161/157/111 | 5153/10121/6819 |
| `dynamic_growth_safety` | 1007 | imagem | imagem | imagem | 451/600/591 | 143/144/51 | 5120/8687/4340 |

C ganhou um acerto e não perdeu nenhum em relação a A ou B. Em `disc_corner`,
C deslocou o centro e usou a cor de fundo do exemplo. Em `batched_linear_update`,
repetiu o padrão XOR do exemplo e ignorou o movimento. Em `dynamic_growth_safety`,
desenhou preto inclusive no segundo quadro. Essa falha por si só não identifica um
problema na renovação da vista de memória pelo host.

## Custo das seis tarefas em ordem de execução

| Condição | Compilou | Passou | Tokens de entrada | Tokens de saída | Carga (ms) | Geração (ms) | CLI completa (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 5/6 | 2/6 | 2538 | 817 | 1282 | 27575 | 31057 |
| C | 6/6 | 3/6 | 3162 | 669 | 1355 | 33012 | 36418 |
| B | 4/6 | 2/6 | 3190 | 824 | 1350 | 45094 | 48752 |

C consumiu mais 624 tokens de entrada que A (+24,6%) e 28 a menos que B.
O maior prompt de C usou 595 tokens. Com a reserva de 600 para a resposta,
ocupou 1.195 de 4.096. A CLI inclui a leitura do modelo e a avaliação.
O tempo variou até nos controles. Com uma ordem de execução e uma semente,
não dá para atribuir as diferenças de latência às receitas nem generalizar o ganho.
Também mudaram o texto e o tamanho dos exemplos, o que impede isolar o efeito da tupla.

## Reprodução

[Roteiro A, C, B](../PILOTO-RECEITAS.md#repetir-com-tuplas-rgb-e-arrays-rgba) no
[commit medido](https://github.com/onlyMeOrg/toolBox/commit/ac993ebbd6fdb9745c51f74cdc11906f17d25f70).
Semente 1, `legacy-global-counter-v1`, temperatura 0,3, uma chamada por tarefa,
sem reparos ou novas tentativas. As comparações A/B e A/C passaram em `recipe-pilot.mjs`.
A e B reproduziram os prompts e o código das seis tarefas do [primeiro piloto](piloto-receitas-v8.md#reprodução-e-proveniência).
Os hashes do motor JS, worker, manifesto e catálogo também coincidiram com os publicados ali.

Chromium 159.0.8154.6 mudo, macOS arm64, Node 26.5.0, wllama 4.1.0, quatro threads,
`--cpu` solicitado e compilador `toolchain-2026-10-19-f529863`. Backend efetivo e hardware
específico não confirmados. A página com wllama 3.13.0 ficou fora da medição.

| Item | SHA-256 |
|---|---|
| GGUF v8 Q5_0 | `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35` |
| Wasm principal | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |
| Prompts A | `f329f33eba3387398c0f671f9687b00d5d1130341c0f5ca8c4771346e3d42c0e` |
| Prompts B | `10599b6bf20d33baee4c9f84a9a1daee63bffa837020c00b384c67f1d3f9de0d` |
| Prompts C | `10eb29a5ea36c4c6e806cb9c28813f14ecfdd5af19532eae2e33450bc00527c6` |
