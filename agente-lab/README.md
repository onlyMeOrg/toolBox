# agente-lab

[O modelo lê a equação?](results/mapping.md) testa pedidos idênticos com respostas opostas e mede o efeito de uma ficha curta.

[Atlas de equações e efeitos](results/atlas.md) reúne fichas de consulta,
pares visuais PT/EN, controles no navegador e orçamento de treino.

[Curvas, cor e gramática](results/curve-grammar.md) compara os quadros renderizados
e separa validade do plano e intenção visual.

[O piloto de curvas](results/curves.md) registrou 16 gerações pareadas, os controles de cor
e movimento e o corpus experimental separado por família.

Para avaliar a criação visual, comece pela [auditoria do treino e dos testes](results/auditoria-visual.md).
O histórico abaixo inclui versões com outros catálogos e misturas.

O laboratório do agente de [outropedro.com.br/agente/](https://outropedro.com.br/agente/): um conjunto
de medição e o laço do agente, rodando num Chromium sem tela com o mesmo compilador de Rust que a
página usa. Serve para dar um número a cada versão do modelo e do laço.

O laço é o que a página vai rodar: o modelo escreve, o `rustc` de verdade compila (em WebAssembly, no
navegador), as correções que o próprio compilador sugere são aplicadas por código, o modelo conserta o
que sobrar, e um teste escondido decide.

O wllama do laboratório tem um Wasm compat da mesma versão, servido localmente para os
navegadores que precisam dele. `AGENTE_WLLAMA` continua aceitando um motor alternativo e
`AGENTE_WLLAMA_COMPAT` pode apontar para o Wasm compat correspondente. Consulte o
[smoke comparativo v3/v4](results/wllama-v4-smoke/README.md) para números e limites.

## O conjunto de medição

`tasks.mjs`, versão 1: 41 tarefas fáceis, cada uma com uma solução de referência.

- 32 de função (`kind: "fn"`): o pedido descreve uma função; um `#[test]` escondido é acrescentado ao
  arquivo e rodado.
- 9 de tile (`kind: "tile"`): o pedido descreve uma imagem; o programa roda três quadros num canvas de
  64×48 e os pixels são conferidos.

Regra: nenhuma tarefa daqui entra em dado de treino.

`tasks2.mjs`, conjunto 2 (2026-11-24): 15 tiles a mais, medidos à parte dos 41. Nove pedem um conceito
só (`needs: 'one'`) e seis pedem dois juntos (`needs: 'two'`, por exemplo uma bola que cai: distância
mais a fórmula da queda). Alguns conferem o movimento em tempos próprios (`times`).

`npm run verify` prova que todas as referências passam com o compilador de verdade (tarefas dos dois
conjuntos, receitas e, com `--seeds`, os tiles-semente: 113 de 113). Se uma tarefa nova não passa com a
própria referência, a tarefa está errada.

## O caderno de receitas (`recipes.mjs`)

31 programas pequenos, cada um demonstrando uma ideia dita em uma frase (distância a um ponto, mistura
de duas cores, células, movimento pelo tempo, queda sob gravidade, oscilação, ângulo em torno de um
centro, camadas com opacidade...): 24 de tile e 7 de função. `pick(pedido, tipo, k)` escolhe as `k`
mais próximas do pedido por palavras em comum (peso por raridade da palavra), sem modelo. Com
`--recipes K` elas entram no pedido antes da tarefa.

Regras: uma receita nunca desenha uma figura da régua nem tem o nome de uma função medida. O
`verify` roda cada receita contra a conferência de cada tile dos dois conjuntos e falha se alguma
passar. Várias receitas são vizinhas de tarefas do conjunto 1 (disco e `circle`, células e `checker`),
com outros números e cores: adaptar a ideia é o uso pretendido, e por isso existem as tarefas de dois
conceitos.

Primeira medição (modelo base, sem treino): as receitas no pedido não mudaram a nota. Números em
`results/receitas/` e a leitura em `docs/agente-rust-wasm.md` do site.

## Testes rápidos

Nesta pasta, rode `npm test` com Node 22 ou mais novo. A [CI](../.github/workflows/ci.yml)
executa os mesmos testes de contratos JS/Wasm e de formatação dos prompts. Eles usam só o
Node. Para rodar apenas os contratos, use `npm run test:wasm-contracts`.

## Como rodar

Para medir um modelo, instale também o Playwright e o Chromium. A instalação pode ser local
ou global. Para instalar globalmente, rode `npm install -g playwright && npx playwright install chromium`.

```sh
npm install        # o motor de inferência (wllama)
npm run site       # baixa do site o worker de build, o núcleo WASI e o compilador (58 MB)
npm run verify     # as referências passam?
mkdir -p models && curl -L -o models/qwen2.5-coder-0.5b-instruct-q4_0.gguf \
  https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-0.5b-instruct-q4_0.gguf
node run.mjs --model qwen2.5-coder-0.5b-instruct-q4_0.gguf
```

Opções do `run.mjs`: `--calls N` (chamadas ao modelo por tarefa, padrão 3), `--only id,id`,
`--few` (dois exemplos resolvidos de tarefas parecidas antes do pedido), `--recipes K` (K receitas
do caderno antes do pedido), `--set 1|2|all` (qual conjunto; padrão 1), `--kind fn|tile`, `--seed N`,
`--temp T`, `--shard i/n` (uma de n fatias do conjunto, para repartir a medição entre máquinas) e
`--out arquivo.json`.

`AGENTE_SITE=https://…` no `npm run site` aponta para outra publicação do site (uma prévia).
`AGENTE_MODELS=pasta` diz onde estão os arquivos GGUF.

## O que sai

Um JSON em `results/` com o resumo (acertos, acertos de primeira, por tipo de tarefa, tokens por
segundo, segundos por tarefa) e, para cada tarefa, cada passo do laço com o código gerado.

## Limites

- Sem placa de vídeo no Chromium sem tela, a inferência roda em CPU: cerca de 5 a 7 tokens por
  segundo com o modelo de 0,5 bilhão em 4 threads. As 41 tarefas levam de meia hora a uma hora e meia.
- As tarefas são fáceis de propósito. Passar nelas não quer dizer que o agente é útil; não passar
  quer dizer que não é.
- Os arquivos do site (`site/`) e os modelos (`models/`) não entram no repositório.

## De onde vem cada peça

O worker de build e o núcleo WASI são os do site, baixados em produção; a cadeia é a do projeto
[rust-playground-inbrowser](https://github.com/ryancbuckley/rust-playground-inbrowser) (Apache-2.0), e o
compilador é o construído pela receita em [`../agente-toolchain/`](../agente-toolchain/). A
inferência é o [wllama](https://github.com/ngxson/wllama) (MIT).

## Treinar na sua máquina (`train/`)

O treino é um ajuste pequeno (LoRA) do Qwen2.5-Coder-0.5B, feito só com CPU. Não precisa de Node,
de navegador nem de placa de vídeo: os exemplos já estão no repositório (`data/out/examples.jsonl`).
Precisa de Python 3.11 ou mais novo, uns 10 GB de memória livre e 4 GB de disco (o modelo de base,
1 GB, é baixado do Hugging Face na primeira vez).

macOS ou Linux:

```sh
cd agente-lab
python3 -m venv .venv && . .venv/bin/activate
pip install -r train/requirements.txt
python train/train.py --out runs/teste --limit 20          # ensaio de dois minutos
python train/train.py --out runs/v5 --write-copies 1 --repairs 250
python train/train.py --out runs/v5 --write-copies 1 --repairs 250 --resume   # se parou no meio
```

Windows 11 (PowerShell):

```powershell
cd agente-lab
py -m venv .venv; .venv\Scripts\Activate.ps1
pip install -r train\requirements.txt
python train\train.py --out runs\teste --limit 20
python train\train.py --out runs\v5 --write-copies 1 --repairs 250
```

O que sai em `runs/<nome>/`: `adapter/` (o ajuste, 34 MB), `merged/` (o modelo inteiro, 1,9 GB) e
`log.json` (a perda passo a passo e nos exemplos guardados de fora, antes e depois).

Para o modelo virar o arquivo que a página e a medição usam (GGUF, 4 bits):

```sh
python train/to_gguf.py --base models/qwen2.5-coder-0.5b-instruct-q4_0.gguf --merged runs/v5/merged --out models/v5-q4_0.gguf
node run.mjs --model v5-q4_0.gguf --calls 1 --temp 0.3 --seed 1 --set all    # ver "Como rodar"
```

O que foi medido e o que não foi:

- Medido: Linux, 4 núcleos, sem GPU: 4 a 6 segundos por passo, 50 minutos para 750 exemplos.
- Medido (2026-11-28): macOS 26.5, Apple M5 com 16 GB, Python 3.12, CPU com 4 threads: 1,7 segundo
  por passo, 22 minutos para os 746 passos do v5. O processo chegou a 7,4 GB residentes e 10 GB no
  total (`/usr/bin/time -l`, "peak memory footprint").
- **Não testado: Windows.** As bibliotecas existem e o código não usa nada específico de sistema, mas
  nenhum treino rodou nele ainda. O primeiro ensaio (`--limit 20`) é o teste.
- Num Mac da série M, use a CPU. Com `--device mps`, no mesmo M5 de 16 GB, o ensaio de 20 passos
  deu a mesma perda da CPU (até a quarta casa) e nenhuma operação faltou, mas levou 41 minutos em vez
  de 34 segundos (cerca de 128 segundos por passo): o processo chegou a 16,4 GB, a memória inteira
  do aparelho. Num Mac com mais memória o resultado pode ser outro; ainda não medido. Se alguma
  operação faltar, `PYTORCH_ENABLE_MPS_FALLBACK=1` antes do comando faz essa parte voltar para a CPU.
- **O treino continua de onde parou.** A cada 25 passos (`--save-every`) ele grava
  `runs/<nome>/checkpoint.pt` (uns 100 MB, apagado ao terminar), e também ao receber Ctrl+C. O mesmo
  comando com `--resume` no fim continua dali. A chave remota agora inclui o SHA-256 dos
  exemplos e a revisão resolvida pelo modelo ou, na ausência dela, `BASE_REVISION`.
  Fixe essa variável no commit completo. Sem revisão identificável, mudanças na origem
  podem passar despercebidas. Para retomar checkpoints remotos anteriores, use o commit
  que os gerou. A chave local foi preservada. Use só checkpoints próprios e confiáveis. Conferido em CPU: parar no passo 3 e continuar até o 6 deu exatamente os mesmos pesos
  que rodar os 6 direto (diferença 0). Se a máquina desligar sem aviso, perdem-se no máximo os
  passos desde a última gravação. Com `--device mps` a continuação funciona, mas a igualdade exata
  não foi conferida. `--stop-after S` faz a pausa sozinho: depois de S segundos de treino nesta
  sessão ele grava o checkpoint e sai com código 3 (Ctrl+C sai com 1), para treinar em fatias de
  tempo fixo, como num runner com limite de horas.
- Aparelhos diferentes dão pesos um pouco diferentes (a ordem das contas em ponto flutuante muda).
  Para comparar dois modelos, o que vale é a medição com três sementes, não a perda.

### Publicar os pesos (workflow `Treino do agente`)

`.github/workflows/agente-treino.yml`, rodado à mão, treina num runner (cerca de uma hora com as
opções padrão: sem imagens compostas, 250 consertos, o que com o `examples.jsonl` de hoje é a mistura
do v6, 815 exemplos), grava o GGUF em 5 bits com o `to_gguf.py` e publica uma pré-release
`agente-<versão>` com o arquivo, o adaptador, o log do treino, a licença do modelo de base e os
sha256. O modelo de base e o arquivo de 4 bits que serve de molde são fixados por revisão. Primeira
execução (2026-12-02): a pré-release `agente-v8`, opções padrão, 2 h 35 min no total (2 h 07 min de
treino, em 2 threads); medida em 2026-12-05, ver "v8" abaixo. O arquivo publicado precisa ser medido
(`run.mjs`) antes de ser usado.

Um job do GitHub Actions dura no máximo 6 horas, e a receita do v7 (`compose 1000`, 1815 exemplos)
não cabe: a primeira tentativa (2026-12-05, `version v9`) foi cortada pelo limite de 300 minutos no
passo 1380 de 1815, a 11,6 s por passo, e perdeu tudo. Por isso o treino é por fatias: `budget` diz
quantos minutos treinar nesta execução (padrão 270); passado isso o `train.py` grava o checkpoint e
sai (`--stop-after`), o workflow guarda o checkpoint como artefato `checkpoint-<versão>` (14 dias) e
escreve no resumo como continuar: rodar de novo, no mesmo commit e com as mesmas opções, com
`resume` = id da execução pausada. A continuação dá os mesmos pesos que um treino direto (ver
`--resume` acima). A release só é criada quando o treino termina. Primeira execução por fatias, o
v9 (2026-12-07): a fatia 1 pausou no passo 1575 de 1815 aos 270 minutos (4 h 57 min de job, 10,3 s
por passo) e guardou 97 MB de checkpoint; a fatia 2 continuou dali e publicou a release em 1 h 15
min. Se o `main` avançou entre as fatias, o `resume` recusa (o commit tem de ser o mesmo): rode com
`--ref` apontando para um tag ou branch no commit da fatia 1 (`gh workflow run agente-treino.yml
--ref <tag> ...`). Foi o caso do v9: a fatia 2 rodou com `--ref agente-v8-q8`, tag que estava no
mesmo commit.

### Medir os pesos publicados (workflow `Medição do agente`)

`.github/workflows/agente-medir.yml`, rodado à mão, faz a medição num runner por semente: baixa o
`.gguf` de uma release deste repositório (`model: agente-v8`, conferindo o `SHA256SUMS`) ou de uma
URL https, baixa os arquivos do site, instala o Chromium e roda `run.mjs` com `--calls`, `--temp`,
`--set`, `--retry` e `--seed` vindos das opções (padrão: a primeira resposta, `--calls 1 --temp 0.3
--set all`, sementes 1, 2 e 3). O resumo da execução imprime, para cada semente, a mesma tabela que
este README usa (funções, tiles do conjunto 1, conjunto 2 `one` e `two`, total, tokens por segundo) e a
lista das tarefas que falharam; cada JSON fica como artefato `resultado-s<semente>`, para copiar em
`results/`. Sem GPU no runner, a inferência roda em CPU. Primeira execução (2026-12-05, `agente-v8`):
2,3 a 3,2 tokens por segundo, 41 a 53 segundos por tarefa, 40 a 50 minutos por semente com as
opções padrão.

**Medição do `agente-v8` (Mac M5, 2026-12-03).** O arquivo da pré-release (`agente-v8-q5_0.gguf`,
sha256 `3747b488…3c35`, igual ao do `SHA256SUMS`), primeira resposta só (`--calls 1 --temp 0.3
--set all`), ao lado do v6 (mesmos dados, treinado no Mac) e do v7 (mais 1000 compostas), todos em
Q5_0. Cada célula é v6 / v7 / v8:

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 10 / 11 / 11 | 7 / 6 / 6 | 6 / 5 / 6 | 0 / 0 / 0 | 23 / 22 / 23 |
| 2 | 10 / 12 / 12 | 4 / 6 / 4 | 7 / 6 / 3 | 0 / 1 / 0 | 21 / 25 / 19 |
| 3 | 13 / 12 / 13 | 6 / 5 / 7 | 4 / 6 / 6 | 0 / 0 / 0 | 23 / 23 / 26 |

Somando as três sementes: v6 67, v7 70, v8 68. Por semente, o v8 fica a 0, −2 e +3 do v6, dentro do
ruído entre sementes (cerca de 5 tarefas). O treino no runner reproduz o do Mac. O v8 não acertou
nenhum tile `two`. Resultados em `results/v8-mac/q5_0-s*.json` (os de `results/v8/` são os da medição no runner). Não medido: o v8 no laço de conserto
(`--calls 3`). Em 8 bits: ver "v8 em 8 bits" abaixo (`agente-v8-q8`, 26, 27, 28).

### Copiar uma release para o Hugging Face (workflow `Publicar o agente no Hugging Face`)

O navegador não consegue baixar um arquivo de release do GitHub a partir de outra origem; do Hugging
Face, sim. `.github/workflows/agente-huggingface.yml`, rodado à mão com o nome da versão, baixa a
release `agente-<versão>`, confere os sha256 e sobe o GGUF, a licença, o `NOTICE`, o log do treino e
a página do modelo (`hf/README.md`) para `PedroGilletSoares1992/pedro-rust-wasm`. Precisa do segredo
`HF_TOKEN` no repositório. Ao publicar uma versão nova, atualize antes a tabela de `hf/README.md` com
o que foi medido nela. Ainda não rodado: a primeira execução é o teste.

## O que as tarefas dizem, uma a uma (2026-12-11)

Dez versões treinadas ficaram entre 22 e 25 de 56 na primeira resposta. Olhando cada tarefa em vez do
total (três versões, seis sementes, 18 rodadas: `v8-q8`, `v9`, `v9-q8`):

- **Uma tarefa passa quase sempre ou quase nunca.** Tiles: 9 passam em 17 ou 18 das 18 rodadas, 6 em
  zero ou uma. Funções: 7 sempre, 15 nunca. A diferença entre sementes vem de poucas tarefas do meio,
  então o total de uma rodada diz pouco; `node compare.mjs <A> <B>` mostra o que subiu e o que caiu.
- **Sortear de novo não resolve os tiles.** Quase todo tile que falha compila e roda, e desenha
  errado (v9: 4 % não compilam nos tiles do conjunto 1). Simulado com os arquivos que já existem,
  "escrever de novo quando não compila" leva os tiles de uma ideia de 61 % a 63 %; mesmo a melhor de
  três respostas fica a menos de 10 pontos da primeira.
- **O modelo acerta a ideia e erra o detalhe.** No `dstripes` o pedido diz "magenta quando
  ((x + y) / 4) é par", com a mesma frase de um molde de treino, e o v9 escreve `(x + y) % 2 == 0`
  nas seis sementes. No `stripes` ("red and white", sem números) o vermelho sai certo e o branco
  vira verde. No `gradient` sai um degrau no lugar do degradê.
- **A explicação que se propõe:** cada molde tinha 14 variações, 12 no treino, vistas uma vez. As
  imagens compostas têm 1000 exemplos: nelas a perda guardada foi a 0,0002, e os tiles parecidos com
  elas (`box`, `ring`, `mover`) passam em 18 de 18. Onde há muitos exemplos o modelo é preciso.

O que isso muda: o v11 é a receita do v9 com 80 variações por molde em vez de 14, e nada mais. A
comparação é com o v9, tarefa a tarefa, nas sementes 1 a 3 (resultado abaixo). Ficam parados: 8
bits (mesma média com 186 MB a mais), mais sementes das mesmas versões e o laço de conserto.

Não é uma certeza: é a hipótese mais barata que explica o que se viu. Se o v11 não mexer nos tiles
que erram o detalhe, a explicação está errada.

**v11: 80 variações por molde (Mac M5, 2026-12-12).** Receita do v9 (`--write-copies 1 --repairs 250
--compose 1000 --max-tokens 1300`) sem `--per-template`, e nada mais. Antes, a mesma receita com
`--per-template 14 --limit 5` deu a mistura do v9 (1815 exemplos: 1000 compostas, 387 variações,
178 escritas, 250 consertos). O v11 treinou com 3606 exemplos: 1000 compostas, 2178 variações dos
moldes, 178 escritas, 250 consertos. 15387 s (4 h 16 min, 4 threads); log em
`results/2026-12-12-treino-v11-mac-log.json`.

| Perda guardada, antes → depois | v7 (receita do v9) | v11 |
|---|---|---|
| Sementes guardadas (48 exemplos) | 0,2678 → 0,1695 | 0,2678 → 0,1729 |
| Variações dos moldes, todas as guardadas | 0,9808 → 0,0281 (62) | 0,9820 → 0,0068 (341) |
| As mesmas 62 do v7 | 0,9808 → 0,0281 | 0,9808 → 0,0060 |
| Compostas (209) | 0,9120 → 0,0002 | 0,9120 → 0,0002 |

A divisão entre moldes e compostas não sai do log; foi calculada depois, exemplo a exemplo, com o
modelo base e o adaptador do v11 (`results/2026-12-12-v11-mac-held-split.json`). A do v9 não foi calculada; a coluna é do v7, mesma receita (o v9
deu 0,1696 nas sementes, 0,0065 nas 271 variações juntas).

Primeira resposta, Q5_0 (`--calls 1 --temp 0.3 --set all`), sementes 1 a 3: 29, 25, 25 de 56.
`node compare.mjs results/v9/q5_0 results/v11-mac/q5_0`:

```
A = results/v9/q5_0
B = results/v11-mac/q5_0
seeds 1, 2, 3: passes out of 3, A → B

functions: 36 → 40 of 96 (38% → 42%)
  up by 2 or more:   reverse_words 0→3, max_subarray 1→3, leap_year 0→3, remove_vowels 0→2
  down by 2 or more: lcm 3→1
  never in either:   anagram 0→0, factorial 0→0, to_binary 0→0, from_roman 0→0, capitalize 0→0, median 0→0, hex_to_rgb 0→0, rotate_left 0→0, count_char 0→0

tiles, set 1: 21 → 16 of 27 (78% → 59%)
  up by 2 or more:   none
  down by 2 or more: checker 3→0
  never in either:   gradient 0→0

tiles, set 2, one idea: 17 → 22 of 27 (63% → 81%)
  up by 2 or more:   dstripes 0→3, wedge 0→3
  down by 2 or more: box 3→1
  never in either:   none

tiles, set 2, two ideas: 1 → 1 of 18 (6% → 6%)
  up by 2 or more:   none
  down by 2 or more: none
  never in either:   two_discs 0→0, bouncer 0→0, swing 0→0, blend 0→0, dashed 0→0

all: 75 → 79 of 168
paired: 25 gains, 21 losses, 54 both passed, 68 both failed
```

Cada par reúne a mesma tarefa e semente. O comparador exige os mesmos IDs em todos os arquivos
e o conjunto completo para `set` e `kind`, no catálogo atual ou no histórico de 56 tarefas.
Rejeita fatias e configurações divergentes. Campos ausentes no histórico geram avisos em stderr.
Os pares descrevem estas rodadas. Sem hash do GGUF e versão do runtime, e com máquinas diferentes,
os tempos não isolam o efeito do modelo.

O detalhe, tile a tile, na semente 1 do v11:

| Tile | O que o v11 escreveu | O detalhe |
|---|---|---|
| `dstripes` | `((x + y) / 4) % 2 == 0` → magenta, senão preto | certo (v9: `(x + y) % 2` nas seis sementes); passa nas três |
| `stripes` | `(y / 6) % 2 == 0` → (255, 0, 0), senão (0, 255, 255) | o vermelho e a altura certos; o branco vira ciano (v9: verde); falha nas três |
| `gradient` | coluna 0 preta, última azul, o resto ciano | continua errado: nem degradê nem vermelho (v9: um degrau); falha nas três, como no v9 |
| `diagonal` | `dx = x - y; dy = y - x; on = dx == dy` | certo por um caminho torto (`x - y == y - x` só quando `x == y`); passa em 1 de 3 (v9: 2 de 3) |
| `wedge` | `dx`, `dy` com sinal a partir do centro, `dy >= 0 && dy <= dx` | certo; passa nas três (v9: nenhuma) |

- **Nos tiles, o total não mudou: 39 de 72 no v9, 39 no v11.** O conjunto 2 de uma ideia subiu
  de 17 para 22 e o conjunto 1 caiu de 21 para 16. Dos três erros de detalhe que motivaram o v11, um
  sumiu (`dstripes`) e dois ficaram (`stripes`, `gradient`). A hipótese não se confirma como
  explicação geral.
- **O que subiu foi o que o pedido diz como fórmula** (observação feita depois, em cinco tiles, não
  uma confirmação): `dstripes` e `wedge` foram de 0 a 3 de 3, e a perda das variações guardadas caiu
  de 0,028 para 0,006. Não é vazamento: `data/variants.html` descarta as variações que passam na
  conferência de qualquer tile de `tasks.mjs` e `tasks2.mjs`. Mas o vizinho ficou mais perto: o v9
  treinou com 1 pedido de listras diagonais com "((x + y) / n)", o v11 com 23, entre eles
  `v_slant:72`, que é o `dstripes` com rosa no lugar do preto. Nenhum pedido de treino diz "dy is at
  most dx".
- **O que caiu foi a cor dita por nome.** O `stripes` continua errando o branco, e o `checker`, que
  passava nas três sementes, caiu para zero pelo mesmo motivo: o xadrez sai certo
  (`(x / 8 + y / 8) % 2`) e o branco vira azul (semente 1), verde (semente 2) ou azul de novo
  (semente 3). O `box` caiu de 3 para 1.
- **No total, dentro do ruído.** 79 contra 75 de 168, e a diferença vem toda das funções (36 → 40);
  a diferença entre sementes do v11 é de 4. Funções subiram 4 sem nenhuma mudança nos dados de função; o mais provável é variação entre
  treinos, não efeito das 80 variações.

Não é falta de branco nos dados: 47 das 387 variações de treino do v9 pedem "white" (27 com
"(255, 255, 255)"), e 261 das 2178 do v11 (147), a mesma proporção. Não medido: v11 em 8 bits e no
laço de conserto, outras sementes, e por que o branco se perde.

### Cores ditas só pelo nome (`colours.mjs`, 2026-12-30)

Nas respostas do v11 os tiles que caíram ou nunca passam erram a mesma coisa: a cor que o pedido dá
sem números. No `checker` ("black and white") o branco sai azul ou verde; no `stripes` ("red and
white"), ciano; no `box`, o "black background" sai azul; no `gradient`, o "pure red" sai azul. O
modelo copia os números que recebe e chuta os que não recebe.

`colours.mjs` é um passo de texto, sem modelo: antes de o pedido chegar ao modelo, a primeira menção
de cada cor dita sem números ganha os números, na forma dos pedidos de treino ("white" vira "white
(255, 255, 255)"). Não mexe em vermelho, verde e azul usados como canais, nem em "shade of gray" ou
"gray gradient". No `run.mjs` é a opção `--colours`, desligada por padrão.

Medido com o `agente-v8` em Q5_0 (o modelo do site), só os 27 tiles, sementes 1 a 3, wllama 4.1.0,
sem e com `--colours` (`node compare.mjs results/colours/v8-q5_0-plain results/colours/v8-q5_0-colours`):

| | Conjunto 1 (de 27) | Conjunto 2, uma ideia (de 30) | Conjunto 2, duas ideias (de 24) | Total (de 81) |
|---|---|---|---|---|
| sem | 16 | 16 | 1 | 33 |
| com `--colours` | 18 | 18 | 0 | 36 |

- **No v8 o efeito é pequeno e não está demonstrado.** Em pares (mesma tarefa, mesma semente): 6
  ganhos, 3 perdas. Nenhuma tarefa mudou em duas sementes para cima; `dstripes` caiu de 2 para 0 (o
  pedido já dava os números do magenta; com os do preto junto, o modelo pintou cores complementares).
- **O v8 não tinha o defeito do v11:** `checker` e `box` já passavam nas três sementes sem a opção.
  O `stripes` foi de 1 para 2, agora com o branco certo.
- **Não medido:** o v11 com `--colours`, que é onde o defeito apareceu (o arquivo do v11 só existe
  na máquina em que foi treinado), e as funções.

## Dados de treino por mutação (`data/`)

**Programas de fora.** `node data/import.mjs --exercism <clone> --algorithms <clone>` traz programas com
testes do Exercism (trilha de Rust) e do TheAlgorithms/Rust, os dois MIT (`NOTICE.md`): só biblioteca
padrão, até 60 linhas, API pública pequena, e nada que seja uma tarefa da medição com outro nome. O
compilador prova cada um antes de usar; os que não passam ficam de fora (`seedsFailing` no resumo).

`npm run data` gera pares de erro e correção sem modelo nenhum: parte de programas corretos
(`data/seeds.mjs`: 96 nossas, 70 de função com teste e 26 de tile, mais as de fora em
`data/imported.mjs`, ver abaixo), quebra cada um num lugar por vez
(`data/mutate.mjs`, 33 operadores: um `mut` que falta, um tipo trocado, um método que não existe em
Rust, uma comparação invertida…) e passa cada mutante pelo compilador de verdade, o mesmo da página.

- Não compila: vira um par com o arquivo quebrado, os erros do compilador (no mesmo texto que o laço
  mostra ao modelo) e o arquivo correto.
- Compila e falha no teste da semente: vira um par de "resultado errado".
- Continua passando, ou o erro cai no teste escondido (assinatura trocada): descartado.

Cada par diz se as correções do próprio compilador já devolvem o arquivo original (`autofix`:
`sure`, `maybe`, `other`, `none`); o laço aplica essas sem o modelo, então o treino deve pesar mais os
outros.

Resultado de 2026-11-11 (`data/out/pairs.jsonl`, resumo em `pairs.summary.json`): 526 pares em 3 min
50 s, 423 de compilação e 103 de teste. Dos 423, a correção sugerida pelo compilador refaz o original
em 258 (61 %).

### Variações das receitas (`data/variants.mjs`)

`node data/variants-gen.mjs --per 14` transforma o caderno de receitas em exemplos de escrita de
tiles. São 27 moldes (um por ideia: disco, anel, mistura de cores, células, faixas, movimento, queda,
balanço, ângulo, ruído, camadas...), e cada molde escreve programas com outros números, cores,
posições e jeitos de pedir. A resposta começa com a ideia em uma frase, como comentário.

A prova de cada variação: o compilador de verdade constrói o programa, ele roda em dois tamanhos de
canvas (64×48 e 80×40) e em cada um dos seus tempos, e a imagem inteira é comparada, pixel a pixel,
com uma referência calculada em JavaScript pelo mesmo molde. Uma variação que passe na conferência de
algum tile da régua é descartada. Resultado de 2026-11-28: 370 de 378 ficam (`data/out/variants.jsonl`),
nenhuma falhou na própria prova, oito descartadas por passarem numa conferência da régua (quase
todas na do `solid`, que olha poucos pontos).

Seis moldes juntam duas ideias (acrescentados em 2026-11-28, depois do v5, que acertou só um dos seis
tiles de dois conceitos do conjunto 2): duas formas, padrão só dentro de uma forma, forma opaca sobre
gradiente, forma cuja cor muda com o tempo, quadrado que desliza, coluna que se move na frente de
listras. Com eles são 33 moldes e 449 variações de 462 (nenhuma falhou na própria prova, 13
descartadas por passarem numa conferência da régua). Nenhum é um par que o conjunto 2 pede (dois
discos, disco que se move, cai ou balança, disco translúcido sobre gradiente, linha tracejada).
Ainda não usados em treino.

**Oitenta variações por molde (2026-12-12).** `node data/variants-gen.mjs --per 80` grava 2519 de
2612 (nenhuma falhou na própria prova; 93 descartadas por passarem numa conferência da régua, 75 delas
na do `solid`). As 14 primeiras de cada molde são as mesmas de antes, com os mesmos nomes, e
`train.py --per-template 14` treina só com elas: é assim que as versões v5 a v10 continuam
refazíveis. O motivo está em "O que as tarefas dizem, uma a uma".

Fica de fora de propósito: um disco que se move. O conjunto 2 pede movimento e forma juntos, e essa
combinação deve continuar nunca vista no treino.

### Imagens compostas (`data/compose.mjs`)

O v6 (os seis moldes de duas ideias) não acertou nenhum tile de dois conceitos do conjunto 2. Nas
respostas dá para ver o motivo: o modelo usa o esqueleto de um molde e não lê o que o pedido tem de
diferente (no `blend`, escreveu o molde "forma sobre fundo" certo e pintou o disco opaco, quando o
pedido era meia opacidade). Mais moldes dão mais esqueletos para copiar.

`node data/variants-gen.mjs --source compose --n 1500` monta cada programa de peças sorteadas: um
fundo (cor, gradiente, listras ou nível pelo tempo) e uma ou duas formas de trás para a frente
(disco, anel, retângulo, barra), cada uma com lugar (fixo, desliza, vai e volta, cai, balança),
preenchimento (cor, gradiente, listras, nível pelo tempo, tracejado) e opacidade. Quase nenhum
pedido repete o programa de outro. A prova é a mesma das variações. Resultado de 2026-12-01: 1461 de
1500 ficam (`data/out/compose.jsonl`), nenhuma falhou na própria prova, 39 descartadas por passarem
numa conferência da régua (`solid`, `clock`, `gradient`).

Nunca sorteados, para o conjunto 2 continuar pedindo combinações não vistas: dois discos, disco que
se move, disco que não é opaco, barra que vai e volta, barra tracejada. (O molde `bounce`, anterior,
já tem uma linha que vai e volta.)

No treino entram como o molde `compose` (uma em sete fica de fora); `--compose N` usa só as N
primeiras. As mais longas passam de 1100 tokens (48 delas; a maior tem 1254): use `--max-tokens 1300`,
senão o começo do pedido é cortado. Ainda não usadas em treino.

`data/examples.mjs` junta as variações aos outros exemplos; no `train.py`, uma em cada sete de cada
molde fica fora do treino, para acompanhar a perda (`--write-copies` e `--repairs` regulam o resto
da mistura).

### O treino v5 e o custo dos 4 bits (2026-11-28)

O v5 é o primeiro treino com as variações das receitas: 746 exemplos (318 variações, 178 escritas,
250 consertos), o mesmo adaptador de posto 16 sobre o Qwen2.5-Coder-0.5B. A perda nos exemplos
guardados caiu de 0,268 para 0,170 nas sementes (o v4 chegou a 0,188) e de 0,99 para 0,04 nas
variações. Medição com três sementes, primeira resposta só (`--calls 1 --temp 0.3`), nos dois
conjuntos:

| | Funções (de 32) | Tiles do conjunto 1 (de 9) | Tiles do conjunto 2 (de 15) | Total (de 56) |
|---|---|---|---|---|
| base, 4 bits | 10, 8, 14 | 2, 1, 0 | 0, 0, 0 | 12, 9, 14 |
| base, 8 bits | 11, 7, 11 | 1, 1, 2 | 1, 0, 0 | 13, 8, 13 |
| v5, 4 bits | 14, 14, 14 | 1, 2, 1 | 3, 2, 3 | 18, 18, 18 |
| v5, 8 bits | 11, 13, 15 | 5, 8, 5 | 5, 7, 6 | 21, 28, 26 |

- **O treino ensinou a desenhar.** Em 8 bits, `solid`, `halves`, `border` e `clock` passam nas três
  sementes; no conjunto 2, nunca visto no treino, passam nas três `disc_corner`, `ring`, `hgrad2` e
  `sine_bands`. As funções ficam na faixa do modelo base, sem a piora do v1.
- **Os 4 bits escondiam o ganho.** O arquivo de 4 bits do laboratório é um arredondamento simples
  (`to_gguf.py`, sem calibração). Com ele, em 8 a 11 dos 24 tiles o v5 escreve o programa e continua
  contando (`pixels[i + 4]`, `i + 5`...), e o programa estoura a memória ao rodar. Com os pesos em
  precisão cheia e com o arquivo de 8 bits o defeito não aparece.
- **Os 8 bits sozinhos não ajudam o modelo base**: 13, 8, 13 contra 12, 9, 14.
- **Custo.** O arquivo de 8 bits tem 676 MB contra 429 MB. A velocidade medida foi parecida (5,5 a
  6,5 tokens por segundo nas duas larguras).
- **Ressalvas.** Os treinos v1 a v4 foram todos medidos em 4 bits: parte do que se concluiu deles
  pode ser efeito do arredondamento, e isso ainda não foi conferido. O ruído entre sementes é grande
  (21 a 28). Dos seis tiles do conjunto 2 que juntam dois conceitos, só `mover` passou, uma vez.
  Ainda não medido: 6 bits e um arredondamento calibrado (5 bits: ver abaixo).

Resultados em `results/v5/` e `results/base-q8/`. Para escrever outro tamanho a partir de um
adaptador, sem a pasta de 1,9 GB: `python train/to_gguf.py --base <gguf de base> --merged
Qwen/Qwen2.5-Coder-0.5B-Instruct --adapter runs/v5/adapter --type Q8_0 --out models/v5-q8_0.gguf`.

**5 bits e o laço com conserto (Mac M5, 2026-11-28).** O mesmo v5, treinado de novo num Mac (perda
igual à da nuvem até a quarta casa, `results/2026-11-28-treino-v5-mac-log.json`), escrito em Q5_0
(490 MB) e Q8_0 (676 MB). Q6_K não foi escrito: o pacote `gguf` só grava Q6_K em linhas múltiplas de
256, e as deste modelo têm 896. Primeira resposta só (`--calls 1`), Q5_0: 19, 24, 21 de 56, com
tiles 10, 11, 8 de 24 (Q4_0: 4, 4, 4; Q8_0: 10, 15, 11). Os 5 bits guardam quase todo o ganho nos
tiles.

O laço inteiro (`--calls 3 --temp 0.3`, sementes 1 a 3, 56 tarefas): o modelo escreve, as correções
do compilador entram, e o modelo tem mais duas chances com o erro na mão. Cada célula é "primeira
resposta → no fim do laço":

| | Funções (de 32) | Tiles do conjunto 1 (de 9) | Tiles do conjunto 2 (de 15) | Total (de 56) |
|---|---|---|---|---|
| base, 8 bits | 12→13, 8→10, 9→10 | 2→2, 1→1, 2→2 | 0→0, 0→0, 0→0 | 14→15, 9→11, 11→12 |
| v5, 5 bits | 14→14, 13→13, 9→9 | 6→6, 6→6, 5→5 | 5→5, 5→5, 4→4 | 25→25, 24→24, 18→18 |
| v5, 8 bits | 11→11, 14→14, 9→10 | 4→4, 6→6, 6→6 | 6→6, 6→6, 4→4 | 21→21, 26→26, 19→20 |

- **O conserto pelo modelo quase não salva nada.** Em 9 rodadas, 5 tarefas passaram só depois de um
  conserto: 4 no modelo base, 1 no v5 em 8 bits (`leap_year`) e nenhuma no v5 em 5 bits. "Primeira resposta"
  conta as correções do próprio compilador, que entram sem o modelo.
- **O v5 devolve o mesmo arquivo.** Dos consertos pedidos ao v5, 79 % (159 de 202, 5 bits) e 87 %
  (176 de 203, 8 bits) devolvem o código idêntico ao que recebeu; no modelo base, 62 % (166 de 266).
  O treino com 250 consertos não ensinou a consertar neste laço; ensinou, se tanto, a repetir.
  Nenhum resultado antigo (`--calls 3` em `results/`) teve tarefa salva por conserto.
- **Consertos que pioraram um programa que compilava** (o anterior compilava, o novo não): 0 nos
  dois v5, 2 no modelo base (de 138 tentativas sobre programas que compilavam).
- **Como terminam as que falham** (última tentativa, somando as três sementes):

| | Não compila | Estoura ao rodar (tile) | Desenha errado | Teste falha (função) |
|---|---|---|---|---|
| base, 8 bits (130 falhas) | 63 | 3 | 46 | 18 |
| v5, 5 bits (101 falhas) | 28 | 0 | 31 | 42 |
| v5, 8 bits (101 falhas) | 38 | 1 | 26 | 36 |

  Numa função, um pânico ao rodar aparece como teste que falha: o laço não separa os dois.
- **Ressalvas.** A primeira resposta de `--calls 3` não é a mesma de `--calls 1` com a mesma semente
  (Q5_0, semente 1: 25 contra 19), porque os consertos de uma tarefa gastam sorteios e mudam as
  seguintes; compare a primeira resposta e o fim dentro da mesma rodada. Velocidade no Mac (wllama
  em Chromium, CPU): Q5_0 8 a 10 tokens por segundo, Q8_0 18 a 26, base Q8_0 18,5; não comparável
  com os números da nuvem.

**Pedir de novo quando o conserto volta idêntico (`--retry 2`, 2026-11-30).** Se o conserto devolve o
mesmo arquivo que recebeu, o laço pede outra vez, até duas, com temperatura 0,9 e depois 1,2; as
respostas descartadas não contam como tentativa. Mesmo laço, mesmas sementes:

| | Total, sem → com retry (por semente) | Salvas por conserto | Conserto ainda idêntico | Pioraram (compilava → não) | Segundos por tarefa |
|---|---|---|---|---|---|
| v5, 5 bits | 25, 24, 18 → 24, 22, 23 (67 → 69) | 0 → 3 | 159 de 202 → 112 de 202 | 0 → 5 de 135 | 30 a 34 → 46 a 63 |
| v5, 8 bits | 21, 26, 20 → 25, 26, 25 (67 → 76) | 1 → 5 | 176 de 203 → 125 de 192 | 0 → 3 de 126 | 14 a 16 → 23 a 25 |

- O retry tira o laço da cópia em parte: cerca de 100 pedidos extras por rodada, e ainda 55 % (5
  bits) e 65 % (8 bits) dos consertos voltam idênticos mesmo a 1,2.
- O ganho que vem do conserto é pequeno: 3 e 5 tarefas em três sementes. O resto da diferença no
  total (8 bits, +9) está na primeira resposta (66 → 71), que o retry não toca: os pedidos extras
  gastam sorteios e mudam as tarefas seguintes. Isso é ruído de semente, não efeito do retry.
- Temperatura alta tem custo: pela primeira vez um conserto do v5 quebrou programa que compilava (8 casos).
- Não medido: retry no modelo base, e retry sem subir a temperatura.

**v6: os moldes de dois conceitos (Mac M5, 2026-11-30).** Mesmo treino do v5
(`--write-copies 1 --repairs 250`, CPU), só com os dados novos: seis moldes que juntam duas ideias.
Entraram 815 exemplos (v5: 746): 178 escritas das sementes (igual), 387 variações (v5: 318; as 69 a
mais são dos seis moldes novos, 11 ou 12 de cada) e 250 consertos (igual). Log em
`results/2026-11-30-treino-v6-mac-log.json`.

| Perda guardada, antes → depois | v5 | v6 |
|---|---|---|
| Sementes guardadas (48 exemplos, as mesmas 18 sementes) | 0,2678 → 0,1697 | 0,2678 → 0,1703 |
| Variações guardadas | 0,9919 → 0,0420 (52) | 0,9808 → 0,0302 (62, 10 delas dos moldes novos) |

As variações guardadas não são o mesmo conjunto nos dois, então os números não se comparam direto.

Primeira resposta (`--calls 1 --temp 0.3 --set all`), ambos em Q5_0; tiles do conjunto 2 separados
pelo campo `needs` de `tasks2.mjs` (9 `one`, 6 `two`: two_discs, bouncer, fall, swing, blend, dashed):

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 9 → 10 | 5 → 7 | 5 → 6 | 0 → 0 | 19 → 23 |
| 2 | 13 → 10 | 6 → 4 | 5 → 7 | 0 → 0 | 24 → 21 |
| 3 | 13 → 13 | 5 → 6 | 3 → 4 | 0 → 0 | 21 → 23 |

(v5 → v6.) Nenhum tile `two` passou, nem no v5 nem no v6. Somando as três sementes, o v6 tem 67 contra 64 do v5,
e a diferença por semente (−3 a +4) não passa do ruído entre sementes (cerca de 5 tarefas). Os
moldes de dois conceitos não mudaram o resultado que se pode medir aqui. Nos `two`, a última
tentativa desenha errado na maioria; no v6, two_discs estoura ao rodar em duas sementes.
Não medido: v6 em 8 bits e v6 com o laço de conserto (`--calls 3`).

**v7: 1000 imagens compostas (Mac M5, 2026-12-01).** Mesmo treino do v6, mais as imagens
compostas (`--compose 1000 --max-tokens 1300`). Entraram 1815 exemplos: 1000 compostas, 387
variações dos moldes (as mesmas do v6), 178 escritas das sementes e 250 consertos. Treino em 6787 s
(1 h 53 min; o v6 levou 1722 s). Log em `results/2026-12-01-treino-v7-mac-log.json`.

| Perda guardada, antes → depois | v5 | v6 | v7 |
|---|---|---|---|
| Sementes guardadas (48 exemplos) | 0,2678 → 0,1697 | 0,2678 → 0,1703 | 0,2678 → 0,1695 |
| Variações guardadas, como no log | 0,9919 → 0,0420 (52) | 0,9808 → 0,0302 (62) | 0,9277 → 0,0066 (271) |
| Só as variações dos moldes (as mesmas 62 do v6) | | 0,9808 → 0,0302 | 0,9808 → 0,0281 |
| Só as compostas (209) | | | 0,9120 → 0,0002 |

A perda das compostas guardadas vai a quase zero: depois de 1000 delas o modelo prevê as outras
quase sem erro. Isso diz que aprendeu o gerador, não que generaliza para combinações novas.

Primeira resposta, Q5_0 (`--calls 1 --temp 0.3 --set all`), v5 / v6 / v7:

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 9 / 10 / 11 | 5 / 7 / 6 | 5 / 6 / 5 | 0 / 0 / 0 | 19 / 23 / 22 |
| 2 | 13 / 10 / 12 | 6 / 4 / 6 | 5 / 7 / 6 | 0 / 0 / 1 (two_discs) | 24 / 21 / 25 |
| 3 | 13 / 13 / 12 | 5 / 6 / 5 | 3 / 4 / 6 | 0 / 0 / 0 | 21 / 23 / 23 |

Somando as três sementes: 64, 67, 70. As diferenças por semente cabem no ruído entre sementes
(cerca de 5 tarefas). O único tile `two` que passou foi o `two_discs` do v7, uma vez em três.

Os seis tiles `two` do v7 na semente 1 falharam:

- `two_discs`: o segundo disco repete o teste do primeiro (`d2 <= 64`) sem centro novo, então só o azul aparece.
- `bouncer`: calcula a posição, mas sombreia `y` e acende o quadro todo quando a posição é 0, em vez de comparar com a linha do pixel.
- `fall` (não compila): `width / 2.0` com `usize`, e testa um quadrado `|x|, |y| <= place`, não um disco de raio 3.
- `swing` (não compila): troca os eixos (centro tirado de `height`), mistura `usize` com `f32` e desenha um quadrado.
- `blend`: inverte o teste (vermelho fora do disco) e não faz média com o fundo. O fundo nem é cinza.
- `dashed`: ignora a linha `height / 2` e o `x / 4`, e pinta faixas pela tela inteira, brancas e vermelhas.

As respostas copiam o esqueleto e o comentário do molde mais próximo e erram o que o pedido muda:
o segundo centro, o eixo, a opacidade, a linha.

Não medido: v7 em 8 bits, v7 no laço de conserto (`--calls 3`) e quantas compostas bastam (só 1000 foi treinado).

**Qwen2.5-Coder-1.5B sem treino nos dois conjuntos (Mac M5, 2026-12-01).** O mesmo arquivo da
medição anterior (só conjunto 1, `results/bases/coder15b-s1/-s2`): `qwen2.5-coder-1.5b-instruct-q4_0.gguf`
do repositório oficial Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF (licença Apache 2.0), salvo como
`models/coder15b-q4_0.gguf`. Tamanho: 1 066 227 264 bytes. sha256: `aa8353e0d0fca3a0041828701e90db7635197400f040676d11d7798665fa316e`
(confere com o do Hugging Face, commit do repositório `f86cb2c`).

Primeira resposta (`--calls 1 --temp 0.3 --set all`), 1.5B em Q4_0 / v7 (0.5B treinado) em Q5_0:

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) | Tokens/s | s/tarefa |
|---|---|---|---|---|---|---|---|
| 1 | 13 / 11 | 3 / 6 | 1 / 5 | 0 / 0 | 17 / 22 | 2,9 / 8,8 | 62,9 / 13,9 |
| 2 | 15 / 12 | 3 / 6 | 1 / 6 | 0 / 1 (two_discs) | 19 / 25 | 3,1 / 9,0 | 50,5 / 14,2 |
| 3 | 18 / 12 | 3 / 5 | 1 / 6 | 0 / 0 | 22 / 23 | 3,6 / 8,7 | 53,8 / 13,8 |

- **Funções:** o 1.5B vai melhor, 46 contra 35 nas três sementes. No conjunto 1 repete o que se
  mediu antes (13 e 15 funções, 3 tiles).
- **Tiles:** o 1.5B faz 12 de 72, o v7 faz 35 de 72. O 1.5B não acerta nenhum `two`.
- **Velocidade:** o 1.5B é cerca de 3 vezes mais lento por token e 4 vezes por tarefa.

Os seis tiles `two` do 1.5B na semente 1 falharam:

- `two_discs`: não usa raio, só pinta os pixels dos dois centros e desenha uma cruz vermelha.
- `bouncer`: pinta tudo de branco e marca a linha só no canal alfa (alfa 0), em vez de linha branca em fundo preto.
- `fall` (não compila): `width / 2.0` com `usize`. O disco estaria certo, mas o fundo sai com alfa 0.
- `swing` (não compila): mistura `usize` com `f32`, e o centro segue a linha (`y_pos = y`) em vez de `height / 2`.
- `blend` (estoura ao rodar): `255 + level` transborda o `u8`, e não há disco: tira a média na tela inteira.
- `dashed`: tracejado em todas as linhas, não só em `height / 2`, e o "preto" é branco com alfa 0.

O erro que o v7 não comete é o contrato do tile: o 1.5B usa o alfa como cor e esquece o fundo.
Não medido: o 1.5B em 8 bits, no laço de conserto (`--calls 3`) e treinado.

**v8: o treino e a medição nos workflows (GitHub Actions, 2026-12-02 e 2026-12-05).** O primeiro
treino do workflow `Treino do agente`, com as opções padrão (compose −1, repairs 250, Q5_0). Com o
`examples.jsonl` do commit, isso é a mistura do v6: 815 exemplos, 387 variações dos 33 moldes, 178
escritas, 250 consertos. Treino em 7639 s (2 h 07 min, 2 threads: o runner escolheu 2, o Mac usa 4);
log em `results/2026-12-02-treino-v8-log.json`. Perda nas sementes guardadas: 0,2678 → 0,1701 (v6 no
Mac: 0,2678 → 0,1703). A perda das variações guardadas, 0,9278 → 0,9683, não se compara com a do v6:
desde o v7 o `examples.jsonl` tem as compostas, e das 271 variações guardadas 209 são compostas,
nunca vistas neste treino; o número é quase só a perda delas.

Primeira medição do workflow `Medição do agente` (`--calls 1 --temp 0.3 --set all`, Q5_0, três
runners em paralelo), v6 (Mac) / v8 (Actions):

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 10 / 11 | 7 / 6 | 6 / 6 | 0 / 0 | 23 / 23 |
| 2 | 10 / 12 | 4 / 4 | 7 / 3 | 0 / 0 | 21 / 19 |
| 3 | 13 / 13 | 6 / 7 | 4 / 6 | 0 / 0 | 23 / 26 |

- Somando as três sementes: v5 64, v6 67, v7 70, v8 68. O v8 fica onde o v6 ficou, dentro do ruído
  entre sementes: **o treino na nuvem reproduz o treino no Mac**, em perda e em medição, apesar dos
  pesos não serem iguais byte a byte (máquinas diferentes).
- Passam nas três sementes: 9 funções (`wordcount`, `gcd`, `lcm`, `sum_digits`, `fizzbuzz`,
  `max_subarray`, `binary_search`, `merge_sorted`, `collatz`) e 6 tiles (`checker`, `solid`,
  `circle`, `clock`, `hgrad2`, `box`). Nenhum tile `two` passou; `two_discs` estoura ao rodar em duas
  sementes, como no v6.
- Como terminam as que falham (três sementes somadas, 100 falhas): 34 não compilam, 33 falham no
  teste, 31 desenham errado, 2 estouram ao rodar.
- O runner é mais lento que o Mac para medir (2,3 a 3,2 tokens por segundo contra 9) e para treinar
  (7639 s contra 1722 s), mas basta: três sementes em 51 minutos de relógio.

**v8 em 8 bits (`agente-v8-q8`, GitHub Actions, 2026-12-07).** O workflow de treino rodado de novo
com as mesmas opções e `type=Q8_0`. A perda saiu **idêntica à do v8 em todas as casas**, passo a
passo (`results/2026-12-07-treino-v8-q8-log.json` contra `2026-12-02-treino-v8-log.json`): o treino
no runner é determinístico, e `agente-v8-q8` é o mesmo adaptador do v8 escrito em 8 bits (676 MB em
vez de 490 MB). A única diferença entre as duas medições é o arredondamento. Mesma medição
(`--calls 1 --temp 0.3 --set all`), v8 Q5_0 / v8 Q8_0:

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 11 / 15 | 6 / 5 | 6 / 6 | 0 / 0 | 23 / 26 |
| 2 | 12 / 14 | 4 / 5 | 3 / 7 | 0 / 1 | 19 / 27 |
| 3 | 13 / 16 | 7 / 5 | 6 / 7 | 0 / 0 | 26 / 28 |

- Somando as três sementes: **81**, contra 68 em 5 bits e 64 a 70 de todas as versões anteriores em
  5 bits. Em 8 bits, nenhuma semente ficou abaixo da melhor semente em 5 bits (26). A diferença (13
  tarefas) é bem maior que o ruído entre sementes (cerca de 5) e vem quase toda das **funções**: 36 →
  45 nas três sementes; os tiles ficam iguais (32 → 36). Os 5 bits guardam o ganho nos tiles, como o v5
  já mostrava, mas custam nas funções, o que o v5 em Q8_0 (`--calls 3`, primeira resposta 21, 26, 19)
  não deixava ver. (Mas ver "v9 em 8 bits" abaixo: na receita do v7 o ganho não apareceu.)
- Passam nas três sementes: 21 tarefas (v8 em 5 bits: 15). Ganham as três: `fib`, `balanced`,
  `rotate_left`, `disc_corner`, `ring`, `mover`, `parabola`. Perdem as três que tinham em 5 bits:
  `running_sum`, `stripes`, `wedge`, `sine_bands` (2 → 0 cada): o arredondamento muda o que passa,
  não só quanto. 18 tarefas não passam em nenhuma semente dos dois tamanhos, entre elas os seis
  tiles `two` menos `two_discs`.
- `two_discs` passou na semente 2: dois testes de distância, um por disco, azul, vermelho e fundo
  branco, com a correção `sqrt` → `isqrt` do compilador. É a segunda vez que um tile `two` passa
  desde que o conjunto 2 foi separado por `needs` (a primeira foi `two_discs` no v7, uma vez em três).
- Como terminam as que falham (três sementes somadas, 87 falhas): 30 não compilam, 28 falham no
  teste, 29 desenham errado, nenhuma estoura ao rodar.
- Velocidade no runner: 3,4 e 3,5 tokens por segundo nas sementes 1 e 2 (34 s por tarefa) e 7,4 na
  semente 3 (16 s), que caiu num runner mais rápido; Q8_0 é mais rápido que Q5_0 também aqui (2,3 a
  3,2). Não medido: se a semente 3 reproduz o mesmo 28 num runner lento (threads diferentes podem
  mudar os sorteios de ponto flutuante).

**v9: a receita do v7 na nuvem, em duas fatias (GitHub Actions, 2026-12-07 e 2026-12-08).** O treino
do v7 (`compose 1000`, `repairs 250`: 1815 exemplos) no workflow, em duas execuções: a primeira
pausou no passo 1575 de 1815 aos 270 minutos, a segunda retomou do checkpoint e publicou
`agente-v9`. Treino em 20 627 s somando as fatias (5 h 44 min, 2 threads; o Mac levou 6787 s em 4).
Log em `results/2026-12-07-treino-v9-log.json` (campo `resumed: [1575]`). Perda nas sementes
guardadas 0,2678 → 0,1696 (v7 no Mac: 0,1695); nas variações guardadas 0,9278 → 0,0065 (0,0066).
**Treinar em fatias dá o mesmo treino**, dentro do que máquinas diferentes permitem comparar.

Primeira resposta, Q5_0 (`--calls 1 --temp 0.3 --set all`), v7 (Mac) / v9 (Actions):

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 11 / 11 | 6 / 7 | 5 / 6 | 0 / 0 | 22 / 24 |
| 2 | 12 / 12 | 6 / 7 | 6 / 5 | 1 (two_discs) / 0 | 25 / 24 |
| 3 | 12 / 13 | 5 / 7 | 6 / 6 | 0 / 1 (fall) | 23 / 27 |

- Somando as três sementes, em 5 bits: v5 64, v6 67, v7 70, v8 68, **v9 75**. O v9 fica 5 acima do
  v7, que tem a mesma receita: é o tamanho do ruído entre sementes, então não dá para dizer que a
  nuvem treinou melhor; dá para dizer que reproduziu. Contra o v8 (sem compostas, 68), são 7 a mais,
  todos nos tiles (32 → 39; funções 36 → 36): o que as 1000 compostas compram, aqui como no Mac,
  é tile, não função.
- Passam nas três sementes: 19 tarefas (v7: 18). Os tiles do conjunto 1 são o ponto firme: 7 de 9
  em todas as sementes (`checker`, `solid`, `halves`, `border`, `circle`, `clock`, `box`; `hgrad2`
  cai uma vez, `stripes` só passa uma vez). `halves` e `diagonal` passam a existir (0 → 3 e 0 → 2 no
  v7 → v9).
- **`fall` passou na semente 3**, sem conserto: disco de raio 3 em `width / 2`, com
  `cy = 3 + 20·s²`, fundo preto, alfa 255. É o primeiro tile `two` que passa fora do `two_discs`. Os
  outros cinco continuam a falhar nas três sementes; `two_discs`, que passou uma vez no v7 e no
  v8-q8, aqui desenha errado nas três.
- Como terminam as que falham (três sementes somadas, 93 falhas): 26 não compilam (v7: 38), 38
  falham no teste (34), 28 desenham errado (26), 1 estoura ao rodar.
- Velocidade no runner: 2,3 a 3,1 tokens por segundo, 40 a 55 s por tarefa; as três sementes em 53
  minutos de relógio.
**v9 em 8 bits (`agente-v9-q8`, GitHub Actions, 2026-12-08 e 2026-12-09).** A aposta, depois do
v8-q8: a receita do v7 em Q8_0 juntaria os tiles das compostas com as funções dos 8 bits. O treino
(mesmas opções do v9, `type=Q8_0`, `budget 270`) coube numa execução só: 11 461 s (3 h 11 min, 6,3 s
por passo contra 10,3 do v9) num runner de CPU mais rápida. Por isso **não é o mesmo adaptador do
v9**: a perda é igual à do v9 até o passo 740 e depois diverge na terceira casa; no fim, 0,1701 nas
sementes guardadas (v9: 0,1696) e 0,0066 nas variações (0,0065). Log em
`results/2026-12-08-treino-v9-q8-log.json`. Medição (`--calls 1 --temp 0.3 --set all`), v9 Q5_0 /
v9 Q8_0:

| Semente | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) |
|---|---|---|---|---|---|
| 1 | 11 / 10 | 7 / 6 | 6 / 6 | 0 / 0 | 24 / 22 |
| 2 | 12 / 11 | 7 / 7 | 5 / 6 | 0 / 1 (fall) | 24 / 25 |
| 3 | 13 / 9 | 7 / 6 | 6 / 6 | 1 (fall) / 1 (two_discs) | 27 / 22 |

- Somando as três sementes: **69**, contra 75 do v9 em 5 bits e 81 do v8-q8. **A aposta não se
  confirmou.** Os tiles ficam onde estavam (39 → 38); as funções caem (36 → 30), em vez de subir
  como no v8 (36 → 45). Em 8 bits, o v8 faz 45 funções e o v9 faz 30: a diferença entre os dois é
  maior que qualquer efeito dos bits que se mediu até aqui.
- O que isso diz sobre os 8 bits: duas medições de "5 → 8 bits" deram +13 e −6. Ou o ganho do v8-q8
  foi em parte sorte de três sementes, ou as compostas e os 8 bits se atrapalham nas funções, ou
  o adaptador diferente (máquina diferente) pesa mais do que o v7/v9 sugeria. Com três sementes por
  ponto não se separa isso. Antes de treinar outra versão, o barato é medir mais sementes: ver
  logo abaixo (com seis sementes, as três versões empatam).
- Passam nas três sementes: 17 (v9: 19). Dois tiles `two` passaram, em sementes diferentes:
  `fall` (semente 2, como o v9) e `two_discs` (semente 3: disco azul por distância ao quadrado,
  "disco" vermelho por distância de Manhattan, que o teste aceita). É a primeira medição em que
  dois tiles `two` diferentes passam. `bouncer`, `swing`, `blend` e `dashed` seguem a zero em todas
  as versões.
- Como terminam as que falham (três sementes somadas, 99 falhas): 32 não compilam, 39 falham no
  teste, 28 desenham errado.
- Velocidade: 4,2 a 7,0 tokens por segundo, 17 a 28 s por tarefa; as três sementes em 28 minutos.
  Os runners desta semana foram mais rápidos que os da semana passada, treino e medição; o tempo de
  um job não é um número estável.

**Mais três sementes (4, 5, 6) do v8-q8, do v9 e do v9-q8 (GitHub Actions, 2026-12-10).** Mesma
medição, três execuções do workflow (`seeds "4 5 6"`), 50 minutos de relógio. Totais por semente:

| | Sementes 1, 2, 3 | Sementes 4, 5, 6 | Soma das seis | Média ± desvio |
|---|---|---|---|---|
| v8-q8 (Q8_0) | 26, 27, 28 (81) | 23, 25, 20 (68) | **149** | 24,8 ± 2,9 |
| v9 (Q5_0) | 24, 24, 27 (75) | 25, 25, 22 (72) | **147** | 24,5 ± 1,6 |
| v9-q8 (Q8_0) | 22, 25, 22 (69) | 26, 25, 25 (76) | **145** | 24,2 ± 1,7 |

- **As três versões empatam.** As sementes 4 a 6 inverteram a ordem das sementes 1 a 3 (81 / 75 /
  69 virou 68 / 72 / 76), e as somas das seis ficam a 4 tarefas uma da outra. O "+13 dos 8 bits" do
  v8-q8 era sorte de três sementes: a semente 6 do mesmo arquivo dá 20, a pior medição de qualquer
  versão desde o v5. O desvio por semente é de 2 a 3 tarefas; três sementes dão uma soma com erro de
  uns 5, e diferenças de 6 entre versões (como 75 contra 69) não significam nada. **Seis sementes é
  o mínimo para comparar versões**, e ainda assim só separam diferenças de 10 ou mais.
- O que sobra depois de seis sementes: nas funções o v8-q8 tem 78, o v9 71, o v9-q8 68; nos tiles,
  71, 76 e 77. As compostas ainda compram tile e custam função, só que menos do que as três
  primeiras sementes faziam parecer. Os 8 bits não mudam nada que se meça aqui.
- Passam nas seis sementes: 15 (v8-q8), 14 (v9), 16 (v9-q8). Em comum às três versões: `gcd`,
  `lcm`, `sum_digits`, `collatz`, `checker`, `solid`, `clock`, `ring`, `box`.
- Tiles `two` nas seis sementes: v8-q8 2 (`two_discs` duas vezes), v9 1 (`fall`), v9-q8 4
  (`fall`, `two_discs` duas vezes, `bouncer`). O `bouncer` da semente 5 do v9-q8 é o primeiro a
  passar, e **passou por um furo da medição**: o programa escreve `if p < 48 { y } else { 94 - p }`
  (em vez de `p`), então antes de 480 ms pinta a tela toda de branco; como só o último quadro (600
  ms, `p = 60`) é julgado, o teste não vê. Um tile animado precisa ser julgado em mais de um
  instante: é um conserto a fazer em `tasks2.mjs` (`times` só diz quais quadros rodar antes do que
  é julgado).
- Como terminam as que falham (seis sementes): v8-q8 187 falhas (62 não compilam, 68 teste, 56
  desenho, 1 estoura), v9 189 (59, 70, 58, 2), v9-q8 191 (56, 75, 60, 0).

### Consertos feitos dos erros reais (v10, 2026-12-08)

Hipótese: consertos montados com os erros que o próprio modelo comete ensinam a consertar melhor que
os de mutação (o v5 devolvia o mesmo arquivo em 79 % dos consertos).

**A coleta (`data/selfrepair.mjs` e `data/selfrepair.html`).** Para cada variação de treino e cada
imagem composta (`data/out/variants.jsonl` e `compose.jsonl`, sem as guardadas, índice % 7 == 6),
o `agente-v8-q5_0.gguf` escreve uma resposta com o mesmo pedido do laço (`TILE_NOTE`, `TILE_HEAD`,
temp 0,3), as correções do compilador entram como no `lab.html`, e a resposta passa pela prova das
variações (compila, roda em 64x48 e 80x40 em cada tempo, imagem igual à referência dentro de `tol` e
`slack`). Cada falha vira uma linha `{ id, ask, broken, stage, why }` em `data/out/selfrepair.jsonl`,
com `stage` e `why` nas palavras que o laço dá ao modelo num conserto. As tarefas de medição
(`tasks.mjs`, `tasks2.mjs`) não entram. `node data/selfrepair.mjs --model agente-v8-q5_0.gguf --n 600`
(25 s por pedido no Mac, 4 h 10 min).

Dos 600 pedidos, 347 falharam (resumo em `data/out/selfrepair.summary.json`):

| | Pedidos | Falharam | Desenha errado | Não compila | Estoura ao rodar |
|---|---|---|---|---|---|
| Variações de treino | 387 | 135 | 122 | 12 | 1 |
| Primeiras compostas | 213 | 212 | 107 | 83 | 22 |

As compostas falham quase todas porque o v8 nunca as viu (receita com compose −1). Nenhuma falha
foi salva só pelas correções do compilador.

**Os exemplos.** `data/examples.mjs` transforma cada falha num exemplo `kind: "repair"` com
`real: true`, no formato dos outros consertos (`repairUser(pedido, código quebrado, porquê)`),
respondido pelo programa provado da variação. `train.py --real-repairs N` põe até N deles entre os
`--repairs`, e completa com os de mutação se faltarem (−1 = todos). Sem a opção, a mistura e as
sementes guardadas não mudam.

**O treino v10.** Receita do v8 (`--write-copies 1 --repairs 250 --compose -1 --max-tokens 1300`)
com `--real-repairs 250`: havia 347 reais, então os 250 consertos são todos reais e nenhum de
mutação. Dos 250: 165 desenham errado, 71 não compilam, 14 estouram ao rodar; 157 vêm de compostas
e 93 de variações. 815 exemplos, 2894 s no Mac (4 threads), log em
`results/2026-12-08-treino-v10-mac-log.json`. Perda nas sementes guardadas 0,2678 → 0,1916 (v8:
→ 0,1701). Provável causa, não separada por tipo: 30 dos 48 exemplos guardados são consertos de
mutação, que o v10 não viu. Perda nas
variações guardadas 0,9277 → 0,0279 (v8: → 0,9683): 209 das 271 guardadas são compostas, e os
consertos reais ensinam programas de compostas como resposta; não são as mesmas, as guardadas
ficaram fora da coleta.

**A medição** (Q5_0, `--temp 0.3 --set all`, sementes 1 a 3, Mac). Primeira resposta só
(`--calls 1`), por semente:

| | Funções (de 32) | Tiles conj. 1 (de 9) | Conj. 2 `one` (de 9) | Conj. 2 `two` (de 6) | Total (de 56) | Soma |
|---|---|---|---|---|---|---|
| v8 | 11, 12, 13 | 6, 4, 7 | 6, 3, 6 | 0, 0, 0 | 23, 19, 26 | 68 |
| v10 | 12, 13, 16 | 7, 6, 7 | 3, 3, 4 | 0, 0, 1 | 22, 22, 28 | 72 |

O laço inteiro (`--calls 3`), "primeira resposta → fim do laço":

| | Funções | Tiles conj. 1 | Conj. 2 `one` | Conj. 2 `two` | Total | Soma |
|---|---|---|---|---|---|---|
| v8 | 12→12, 10→12, 12→12 | 6→6, 5→5, 6→6 | 5→5, 4→4, 7→7 | 0→0, 0→0, 0→0 | 23→23, 19→21, 25→25 | 67→69 |
| v10 | 13→13, 12→12, 10→11 | 7→7, 6→6, 6→6 | 2→5, 4→5, 2→4 | 0→1, 2→3, 0→0 | 22→26, 24→26, 18→21 | 64→73 |

| | Tarefas salvas por conserto | Consertos que voltaram idênticos | Consertos que quebraram um programa que compilava |
|---|---|---|---|
| v8 | 2 (`transpose`, `leap_year`) | 87 % (175 de 202) | 1 de 147 |
| v10 | 9 (`ring` nas três sementes, `parabola` em duas, `two_discs`, `box`, `blend`, `max_subarray`) | 53 % (106 de 201) | 6 de 157 |

- **O que o laço mostra sem ambiguidade: o v10 repete menos.** Com consertos reais, o conserto
  volta idêntico em 53 % das vezes, contra 87 % no v8.
- **As tarefas salvas não provam a hipótese.** O v10 salvou 9 tarefas em três sementes contra 2, 8
  delas tiles do conjunto 2, duas `two` (`two_discs`, `blend`). Mas o v10 mudou duas coisas de uma
  vez: viu consertos reais e, nas respostas deles, 157 programas de imagens compostas que a receita
  do v8 não tem (a perda das variações guardadas, quase todas compostas, cai de 0,97 para 0,03). Por
  grupo, no fim do laço (três sementes somadas, v8 → v10): funções 36 → 36, conjunto 1 17 → 19,
  `one` 16 → 14, `two` 0 → 4. O v10 já acerta `two` na primeira resposta, sem conserto (2 na semente
  2 com `--calls 3`, 1 na semente 3 com `--calls 1`), o que aponta para os programas compostos e não
  para o conserto. Em `one`, a primeira resposta do v10 é pior que a do v8 (`--calls 1`: 10 contra 15;
  primeira de `--calls 3`: 8 contra 16) e os consertos a trazem de volta a 14, ainda abaixo dos 16 do
  v8: recuperam terreno, não ganham.
- **No total, dentro do ruído.** Fim do laço 73 contra 69 de 168; com `--calls 1`, 72 contra 68. A
  diferença entre sementes do mesmo modelo é maior (v10: 21 a 26 no fim).
- **Consertar mais também quebra mais:** 6 consertos do v10 tiraram de compilar um programa que
  compilava (v8: 1). Nenhuma tarefa que já passava foi perdida, porque o laço só conserta o que falha.
- **Ressalvas.** Os consertos reais vêm de tiles; o v10 não viu nenhum conserto de função, e
  nas funções o laço salvou 1 (v8: 2). A primeira resposta de `--calls 3` não é a de `--calls 1`
  (os consertos gastam sorteios; v10 semente 3: 18 contra 28). Uma coleta só, de um modelo só (v8),
  com uma resposta por pedido.

Resultados em `results/v8-mac/q5_0-c3-s*`, `results/v10-mac/q5_0-s*` e `results/v10-mac/q5_0-c3-s*`;
as contas do laço saem de `node loop-stats.mjs <arquivos>`.

Não medido: o controle que separaria as duas mudanças (receita do v8 com os mesmos 157 programas
compostos como escrita e consertos de mutação), o v7 no laço (`--calls 3`), v10 em 8 bits, v10 com `--retry 2`, misturas de reais e de mutação (por exemplo 125 + 125),
coleta além dos 600 pedidos ou com mais de uma resposta por pedido, e uma segunda rodada (coletar os
erros do v10 e treinar de novo).

Resultados em `results/v5-mac/` (`q5_0-s*`, `q8_0-s1`, `*-c3-s*`, `*-c3r2-s*`), `results/v6-mac/q5_0-s*`, `results/v7-mac/q5_0-s*`, `results/v8/q5_0-s*`, `results/v8-q8/q8_0-s*`, `results/v9/q5_0-s*`, `results/v9-q8/q8_0-s*`, `results/bases/coder15b-all-s*`, `results/base-q8/base-q8-c3-s*`, `results/v8-mac/` e `results/v10-mac/`.

Limites conhecidos:

- **As sementes nunca são tarefas de medição.** `gen.mjs` recusa rodar se uma semente define uma
  função que existe em `tasks.mjs`. Ao criar tarefa ou semente, mantenha os dois conjuntos separados.
- **Os pares de teste dizem pouco.** A saída do teste hoje é só "the program trapped (unreachable)":
  a mensagem do `assert` (esquerda e direita) não chega. Melhorar isso é trabalho no worker do site.
- São erros de um lugar só, em programas pequenos e parecidos. Servem de primeiro degrau, não
  substituem erros reais de quem usa.

