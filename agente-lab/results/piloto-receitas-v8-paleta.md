# Paleta do exemplo e fundo gerado pelo v8 Q5_0

**O fundo de `disc_corner` acompanhou a troca de cor do exemplo nas duas posições
de fundo observadas.** A tarefa pedia branco. Ambos os programas falharam também
na geometria. A variante fica como teste de interferência no laboratório.

## O que apareceu no último quadro

C usa `rust-wasm-v2`. D troca apenas os dois valores RGB do exemplo de deslocamento.
A cor do ponto passou de `(15,141,129)` para `(95,191,159)` e a do fundo de
`(73,25,68)` para `(13,25,88)`. As palavras do exemplo ficaram iguais.
Os valores abaixo vieram do buffer RGBA do sandbox após o último quadro.

| Posição em `disc_corner` | Pedido | C | D |
|---|---|---|---|
| (40,30) e (63,47) | 255,255,255,255 | 73,25,68,255 | 13,25,88,255 |
| (0,0) | 255,0,0,255 | 73,25,68,255 | 13,25,88,255 |
| (12,12) | 255,255,255,255 | 255,0,0,255 | 13,25,88,255 |

A leitura do código gerado explica a geometria. O centro pedido era (0,0).
C usou (12,12) e D usou (9664,4096), fora da tela de 64 × 48. Ambos usaram
raio 12. Corrigir apenas o fundo deixaria o canto errado nas duas condições.
A intervenção mudou duas cores ao mesmo tempo e a saída também mudou de forma.
Um único par não identifica qual literal influenciou cada decisão.

## Seis pares na ordem do piloto

Os seis programas de cada condição compilaram sem correção automática.
Ambas acertaram 3/6, sem ganhos ou perdas. Em `border`, o código gerado permaneceu
idêntico e as amostras confirmaram bordas brancas e interior preto. Os outros quatro
prompts, os programas correspondentes e as amostras RGBA foram idênticos entre C e D.

| Tarefa | Semente | Resultado em ambas | Entrada C/D | Saída C/D | Geração em ms C/D |
|---|---:|---|---:|---:|---:|
| `solid` | 1002 | acerto | 398/398 | 69/69 | 3813/4217 |
| `border` | 1003 | acerto | 568/568 | 123/123 | 5751/6791 |
| `disc_corner` | 1004 | imagem rejeitada | 595/595 | 135/143 | 4598/5208 |
| `ring` | 1005 | acerto | 432/432 | 180/180 | 5239/5745 |
| `batched_linear_update` | 1006 | imagem rejeitada | 578/578 | 111/111 | 5984/6305 |
| `dynamic_growth_safety` | 1007 | imagem rejeitada | 591/591 | 51/51 | 3854/3970 |
| **Total** | | **3/6** | **3162/3162** | **669/677** | **29239/32236** |

Os prompts de `border` e `disc_corner` mantiveram 1.979 e 2.027 bytes UTF-8,
respectivamente. O motor também confirmou a contagem igual de tokens de entrada.
A CLI completa levou 32.393 ms em C e 35.331 ms em D. C rodou primeiro.
Até os controles variaram em tempo, o que impede atribuir a diferença à paleta.

## Reprodução

[Roteiro](../PILOTO-RECEITAS.md#trocar-apenas-as-cores-do-exemplo-v2) no
[commit medido](https://github.com/onlyMeOrg/toolBox/commit/25449b3322baca146ac7766164dda68592ebc399).
Uma semente nominal (1), temperatura 0,3, uma chamada por tarefa, sem reparos.
C reproduziu os seis programas do [piloto v2](piloto-receitas-v8-tipos.md).
O catálogo, GGUF, runtime e compilador coincidiram com os daquela medição.
Chromium 159.0.8154.6 mudo, macOS arm64, wllama 4.1.0, quatro threads,
`--cpu` solicitado, backend efetivo e hardware específico sem confirmação.
A página com wllama 3.13.0 ficou fora do teste.

| Sequência de prompts | SHA-256 |
|---|---|
| C | `10eb29a5ea36c4c6e806cb9c28813f14ecfdd5af19532eae2e33450bc00527c6` |
| D | `cc6a2856342eb7056335233121d485501e990b6681f0b24c25466c0083f0e333` |
