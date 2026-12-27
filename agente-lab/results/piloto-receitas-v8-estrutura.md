# Exemplos estruturais no v8 Q5_0

**Manter a v2 como referência do laboratório.** A variante perdeu `border` e
não ganhou nenhuma tarefa. O fundo de `disc_corner` ficou branco como pedido,
mas a geometria continuou errada. A rodada parou na primeira semente.

## Seleção sem inferência

Os [15 pares EN/PT-BR](../tests/selector.test.mjs) incluem seis operações que
justificam uma receita por idioma e nove negativos. A v2 acertou 8/15 em inglês
(seis ativações indevidas, uma omissão) e 8/15 em português (três ativações
indevidas, quatro omissões). O seletor isolado `technical-en-pt-v1` acertou
15/15 nos dois idiomas, também em maiúsculas com acentos decompostos.

A v2 sugeria deslocamento para uma borda simples em inglês e omitia o círculo
centrado em (0,0) sem a palavra “corner”. A regra experimental exige indícios
de recorte, subtração ou reuso de memória. Normalizar acentos facilita a busca.
Os termos de cada idioma são explícitos. São testes de desenvolvimento, sem
tradução automática, avaliação independente ou inferência em português.

### Limites do seletor experimental

Na avaliação independente comunicada na revisão, v1 acertou 7 de 12
pedidos. A lista original completa não acompanha este PR. Os cinco
[contrastes diagnósticos](../tests/selector.test.mjs) registram os tipos
de erro observados, com frases explícitas para reprodução. Um marcador
em (0,0) não determina o centro de outro objeto, uma proibição pode vir
depois da operação e “reaproveite” também pede reuso.

Esses exemplos agora pertencem ao desenvolvimento. O teste registra
as divergências de v1 e não certifica correção. Uma versão futura precisa
de outra avaliação independente. Mantive a seleção de v2 no piloto,
a variante estrutural sob opção explícita e o padrão sem receitas.
A [avaliação posterior das bases](base-parity.md) atualiza a revisão histórica abaixo.

## Conteúdo com seleção fixa

C e E usaram os mesmos IDs escolhidos pela v2, inclusive em `border`. O seletor
acima ficou desligado. E substituiu a paleta e o XOR por exemplos de posição
local e escrita de coordenadas e tempo. Mudaram também a redação e o tamanho.
C reproduziu os seis programas e as amostras da [rodada anterior](piloto-receitas-v8-paleta.md).

| Tarefa | Semente | C → E | Entrada C/E | Saída C/E | Geração (ms) C/E |
|---|---:|---|---:|---:|---:|
| `solid` | 1002 | acerto → acerto | 398/398 | 69/69 | 3652/4086 |
| `border` | 1003 | acerto → erro | 568/534 | 123/135 | 5787/6257 |
| `disc_corner` | 1004 | erro → erro | 595/561 | 135/146 | 4613/5090 |
| `ring` | 1005 | acerto → acerto | 432/432 | 180/180 | 5160/5517 |
| `batched_linear_update` | 1006 | erro → erro | 578/563 | 111/171 | 5795/7293 |
| `dynamic_growth_safety` | 1007 | erro → erro | 591/576 | 51/102 | 3736/4843 |
| **Total** | | **3/6 → 2/6** | **3162/3064** | **669/803** | **28743/33086** |

Na primeira compilação passaram 6/6 em C e 5/6 em E. Em `border`, a correção
automática ajustou a comparação entre `usize` e `u32`. O teste de borda ficou
verdadeiro para todo pixel. Ao final os doze programas compilaram, sem chamada
extra ao modelo. Cada erro da tabela indica imagem rejeitada.

O sandbox amostrou o último quadro em (0,0), (12,12), (40,30) e (63,47).
Todos esses pixels tinham alfa 255. O verificador original decidiu o resultado.

- Os controles `solid` e `ring` preservaram prompts, código e quatro amostras.
- Em `border`, o interior em (12,12) passou de preto a branco.
- Em `disc_corner`, (40,30) mudou de RGB (73,25,68) para branco. O centro
  gerado mudou de (12,12) para (60,30). O canto (0,0) deveria estar vermelho.
- Em `batched_linear_update`, (0,0) passou de RGB (31,173,173) para azul,
  embora o fundo pedido fosse preto. E ignorou o retângulo verde.
- Em `dynamic_growth_safety`, E trocou o preto por verde à esquerda e violeta
  na última coluna. As metades solicitadas continuaram incorretas. Isso não
  diagnostica o comportamento do host ao crescer a memória.

## Proveniência

[Roteiro](../PILOTO-RECEITAS.md#comparar-exemplos-estruturais) no
[commit medido](https://github.com/onlyMeOrg/toolBox/commit/55aef0d406af26120191468d568051d7a0722cfa).
C antes de E. A CLI levou 32.137 e 36.260 ms. Até os controles variaram em
tempo. Uma ordem e uma semente não permitem atribuir a latência à receita.
O maior prompt teve 595 tokens, com mais 600 reservados em 4.096.

Chromium 159.0.8154.6 mudo em macOS arm64, wllama 4.1.0, quatro threads,
`--cpu` solicitado, backend efetivo e hardware específico sem confirmação.
O catálogo, o motor JS e o compilador `toolchain-2026-10-19-f529863` coincidiram
com o [piloto original](piloto-receitas-v8.md#reprodução-e-proveniência).

| Item | SHA-256 |
|---|---|
| GGUF | `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35` |
| Wasm principal | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |
| Prompts C | `10eb29a5ea36c4c6e806cb9c28813f14ecfdd5af19532eae2e33450bc00527c6` |
| Prompts E | `9f643f232552f603225ae792627a18dbb8a43e78070f4f3131069f1c265cb9d8` |

## Revisão de modelo-base de 26/12/2026

**Manter o v8.** O [site](https://github.com/onlyMeOrg/OutroPedro/blob/77856b253765847fb0c45da9641feaca2c51ef1a/src/data/site.json)
fixa wllama 3.13.0 e o [v8 Q5_0](https://huggingface.co/PedroGilletSoares1992/pedro-rust-wasm/tree/531e73de6d9ff42b9f0679edcae21a062bda7cf7).
O SHA-256 e os 490.475.392 bytes coincidem com a [release](https://github.com/onlyMeOrg/toolBox/releases/tag/agente-v8).
A publicação, a release e a [base Qwen2.5-Coder-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct)
declaram Apache-2.0. A release inclui licença e avisos. O LoRA usou a revisão
`ea3f2471` e [815 exemplos](https://github.com/onlyMeOrg/toolBox/blob/461e9e7c777798c45b280f42af48eb1b35cb9dd9/agente-lab/README.md#L619-L623) do commit `eb6fa7c`
(387 variações, 178 escritas e 250 reparos), incluindo [fontes MIT](../NOTICE.md).
O [cartão](../hf/README.md) indica inglês. As receitas deste piloto só entram no prompt.

No [histórico de 41 tarefas](https://github.com/onlyMeOrg/OutroPedro/blob/092f376d3401779fe4950099e5833951eaa53eb5/docs/agente-rust-wasm.md#L509-L531),
as bases sem ajuste Q4_0 acertaram 10/9/14 (Coder 0.5B), 16/18 (Coder 1.5B) e
7/4/5 (Qwen3.5-0.8B). Outras tarefas e pesos impedem comparar esses totais com o piloto.

| Candidato sem ajuste local | Download decimal | Papel proposto |
|---|---:|---|
| [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) | [Q8_0 oficial](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) 639 MB ou [Q4_K_M comunitário](https://huggingface.co/lmstudio-community/Qwen3-0.6B-GGUF/blob/3334d820ab76652cf6e242d7c6302b10f0951f23/Qwen3-0.6B-Q4_K_M.gguf) 484 MB | Primeiro teste bilíngue. O suporte multilíngue declarado não comprova Rust em português. |
| [SmolLM2-360M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) | [Q8_0 oficial](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/tree/main) 386 MB | Controle menor, orientado ao inglês e de uso geral. |
| [Qwen2.5-Coder-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/tree/main) | Q4_0 oficial 1.066 MB | Referência para desktop. No histórico fez 3,1 tokens/s contra cerca de 6 do 0.5B. |

Os três declaram Apache-2.0. O Qwen3-0.6B é distinto do Qwen3.5-0.8B.
O SHA-256 publicado para o Q4_K_M comunitário é
`cd47557a67d7e8f2891d98b5e1dbf2988544569fdf4f1bdb30e92b71aa61b548`.
Esse candidato não estava na pasta de modelos. Não houve download nem execução dele.

**Próxima revisão proposta em 02/01/2027.** Antes de comparar, validar em um tile o
[template do Qwen3](https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/tokenizer_config.json).
Com `enable_thinking=false`, o prefixo inclui `<think>\n\n</think>\n\n` (19 bytes)
antes da cerca Rust. A chamada atual usa texto pronto. Conferir parada, extração,
compilação e pixels dentro do sandbox, com contexto 4.096 e saída até 600 tokens.
Depois medir pedidos equivalentes em PT-BR e EN no navegador de desktop e celular,
com e sem cache. Separar download, pico de RAM, tempo até o primeiro token e até o
quadro correto, falhas e timeouts. Tamanho do GGUF não mede RAM.
