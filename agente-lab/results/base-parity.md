# Duas bases de instruções com a receita do v8

**Manteria o Coder por enquanto.** Após o mesmo protocolo de ajuste, ambos
acertaram apenas ano bissexto em inglês e português (2/8). O Qwen3 acertou
direto e compilou os oito casos na interface comum. O Coder dependeu de
duas correções automáticas, com download menor e geração mais rápida
neste Mac. Nenhum produziu um quadro exato. São quatro famílias e uma
semente nominal. A amostra não permite escolher uma base superior em geral.

## Antes do ajuste

O [código medido](https://github.com/onlyMeOrg/toolBox/commit/0ed32b6e4a17e3b841987a8490e190f7a3e96957)
define o [conjunto reservado](../parity.mjs) antes de gerar respostas.
Usei as versões de instruções oficiais sem nosso LoRA, com o mesmo ChatML,
sem exemplos, receitas ou reparos pelo modelo. Uma terceira condição isola
o [prefixo sem raciocínio do Qwen3](https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/tokenizer_config.json).
Ela acrescenta `<think>\n\n</think>\n\n` após o cabeçalho do assistente, 19 bytes e
quatro tokens por tarefa. Só a comparação comum tem prompts idênticos entre bases.

| Indicador | Coder 0.5B comum | Qwen3 0.6B comum | Qwen3 sem raciocínio |
|---|---:|---:|---:|
| Compilou antes / após correções automáticas | 7 / 7 | 7 / 7 | 7 / 7 |
| Funções corretas de 4 | 0 | 2 | 1 |
| Quadros exatos de 4 | 0 | 0 | 0 |
| Tokens de entrada / saída | 2122 / 1079 | 2122 / 1177 | 2154 / 1274 |
| Geração total em ms | 40209 | 52276 | 47153 |
| Mediana por geração em ms | 4687 | 5636 | 5417,5 |
| Carga local A / B em ms | 1004 / 1217 | 1353 / 1500 | 1138 / 1326 |
| CLI completa A / B em ms | 15254 / 32029 | 23227 / 35580 | 25030 / 28077 |
| Maior RSS amostrado de um renderizador em KiB | 1399648 | 1748240 | 1867296 |

Nos desenhos, o número é a quantidade de pixels RGBA divergentes entre 3.072.
“Execução” indica que o programa compilou e falhou no sandbox. Nenhuma correção
automática foi aplicada. As funções foram testadas em todos os anos de 1 a 9999
e em todas as permanências de 0 a 1440 minutos.

| Bloco | Pedido | Semente | Coder | Qwen3 | Qwen3 sem raciocínio |
|---|---|---:|---|---|---|
| A | Ano bissexto EN | 1002 | erro | acerto | erro |
| A | Braille PT | 1003 | 1536 | 1536 | 1536 |
| A | Estacionamento PT | 1004 | erro | erro | erro |
| A | Código de barras EN | 1005 | compilação | 1536 | 3072 |
| B | Ano bissexto PT | 1002 | erro | acerto | acerto |
| B | Braille EN | 1003 | 3072 | execução | 3072 |
| B | Estacionamento EN | 1004 | erro | erro | erro |
| B | Código de barras PT | 1005 | 1536 | compilação | compilação |

O bloco B troca os idiomas mantendo o lugar de cada família. Ordem dos processos
`2a, 3a, 3aoff, 3boff, 3b, 2b`. O processo do Coder abriu a rodada e a encerrou.
Cada processo usa Chromium novo. As durações variaram entre blocos. A coleta
externa via CDP e `ps -o rss=` a cada 500 ms considera apenas renderizadores
do navegador de teste. O pico amostrado por processo não representa a RAM total.
Não houve medição móvel.

## Depois do ajuste

A [segunda rodada](https://github.com/onlyMeOrg/toolBox/commit/b6323c645dcca432b6824812d9a04e97281bcbfa)
usou a mesma CLI, os mesmos oráculos e a mesma ordem da primeira. O auditor
pareou os 24 casos entre fases. Os 16 pares da interface comum e os 8 do
prefixo alternativo compartilham os mesmos quatro problemas, sem aumentar
a quantidade de famílias independentes. O SHA-256 do relatório local
`pairs.json` foi `3d56c469390a7cbefa7ae425db1b9ce475470c3e0088ac6a5c235e6ce9c534b2`.
Esse arquivo inclui tempos que variam a cada execução.

| Indicador | Coder 0.5B comum | Qwen3 0.6B comum | Qwen3 sem raciocínio |
|---|---:|---:|---:|
| Compilou antes / após correções automáticas | 6 / 8 | 8 / 8 | 7 / 7 |
| Acertos antes / após correções automáticas | 0 / 2 | 2 / 2 | 2 / 2 |
| Funções corretas de 4 ao final | 2 | 2 | 2 |
| Quadros exatos de 4 | 0 | 0 | 0 |
| Acertos novos / perdidos / mantidos em relação à base crua | 2 / 0 / 0 | 0 / 0 / 2 | 1 / 0 / 1 |
| Tokens de entrada / saída | 2122 / 947 | 2122 / 841 | 2154 / 794 |
| Geração total em ms | 53295 | 76867 | 76918 |
| Mediana por geração em ms | 6348,5 | 9474,5 | 9566 |
| Carga local A / B em ms | 1802 / 1426 | 1599 / 1988 | 3154 / 1872 |
| CLI completa A / B em ms | 30011 / 31942 | 43328 / 43147 | 49194 / 39306 |
| Maior RSS amostrado de um renderizador em KiB | 1781232 | 1862608 | 1859456 |

| Bloco | Pedido | Semente | Coder | Qwen3 | Qwen3 sem raciocínio |
|---|---|---:|---|---|---|
| A | Ano bissexto EN | 1002 | corrigido | acerto | acerto |
| A | Braille PT | 1003 | 2272 | 3056 | execução |
| A | Estacionamento PT | 1004 | erro | erro | erro |
| A | Código de barras EN | 1005 | 1536 | execução | compilação |
| B | Ano bissexto PT | 1002 | corrigido | acerto | acerto |
| B | Braille EN | 1003 | execução | 1884 | 1488 |
| B | Estacionamento EN | 1004 | erro | erro | erro |
| B | Código de barras PT | 1005 | execução | 3072 | 3072 |

Em ambos os idiomas, o Coder gerou a mesma função para ano bissexto.
A correção automática removeu o ponto e vírgula da expressão final e a
função passou a retornar o booleano. O Qwen3 acertou diretamente. No
estacionamento em português, o Coder cobrou por minuto na primeira hora
e o Qwen3 comum usou divisão inteira que descartou a fração da hora.
Os seis erros finais de cada condição persistiram em termos de acerto,
com mudanças no tipo de falha. Por exemplo, o código de barras em inglês
do Qwen3 comum passou de quadro incorreto a falha de execução.

Com o mesmo Q5_0, o Qwen3 ocupa mais 90.783.648 bytes (+18,5%). Na interface
comum após o ajuste, o tempo total de geração foi 44% maior, apesar de
106 tokens a menos na saída. A ordem espelhada reduz o efeito da ordem
dos processos. Carga do Mac, cache e o intervalo entre fases ainda podem
influenciar as durações. Não atribuo a diferença de tempo ao LoRA.
Antes de trocar a base, ampliaria o conjunto reservado com outras famílias,
mais sementes e medições no dispositivo móvel alvo, acompanhando os acertos
diretos e os que dependem de correções automáticas.

## Auditoria do v8

A [release](https://github.com/onlyMeOrg/toolBox/releases/tag/agente-v8)
aponta para [eb6fa7c](https://github.com/onlyMeOrg/toolBox/tree/eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da).
Conferi [workflow](https://github.com/onlyMeOrg/toolBox/blob/eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da/.github/workflows/agente-treino.yml),
[treinador](https://github.com/onlyMeOrg/toolBox/blob/eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da/agente-lab/train/train.py),
[avisos dos dados MIT](https://github.com/onlyMeOrg/toolBox/blob/eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da/agente-lab/NOTICE.md)
e [log](2026-12-02-treino-v8-log.json) com SHA-256 igual ao publicado.

- O arquivo histórico tem 3.289 linhas. Semente Python e PyTorch 1. As sementes
  ordenadas sem variantes em `[5::11]` ficam de fora (18 famílias, 48 exemplos
  de diagnóstico). Variantes de índice 6 módulo 7 ficam reservadas (271).
  O treino usa uma cópia da escrita, uma variante por linha, zero composições.
  Reparos automáticos entram com probabilidade 1/3 e as demais falhas de teste
  com 1/2. Após embaralhar os reparos, entram os primeiros 250.
- A ordem final tem **815 passos** (387 variantes de 33 moldes, 178 escritas,
  250 reparos). São 815 prompts distintos e 813 IDs distintos. Os identificadores
  `al_subset_sum:write` e `al_huber_loss:write` se repetem. A identidade do
  checkpoint local inclui os hashes do conteúdo, além da ordem.
- Nenhum prompt de treino coincide com os diagnósticos reservados. Três respostas
  de variantes se repetem entre as partes (`v_fill:13`, `v_uv:13`, `v_mirror:6`).
  Os diagnósticos históricos não são um conjunto independente por família.
  Mantive a mistura e separei a avaliação externa acima. Conferi os nomes das
  famílias e procurei os conceitos nas fontes históricas. Há primitivas comuns
  como bits e faixas. A inspeção não exclui toda semelhança nem cobertura no pré-treino.
- Prompt e resposta são tokenizados separadamente sem adicionar tokens especiais.
  Somente a resposta contribui para a perda. A concatenação retém os últimos
  1.300 tokens. O máximo observado foi 1.121. As duas tokenizações produziram
  IDs idênticos em todos os exemplos, 419.424 tokens, 120.914 de resposta.
- LoRA em `q/k/v/o_proj` e `gate/up/down_proj`, posto 16, alfa 32, dropout 0,05.
  AdamW com LR inicial de referência 0,0001, sem decaimento de peso, norma máxima 1,
  aquecimento de 20 passos e queda linear com piso de 5%. Uma época, lote 1,
  duas threads CPU, pesos de origem BF16 carregados em FP32. O mesmo posto resulta
  em 8.798.208 parâmetros treináveis no Coder e 10.092.544 no Qwen3.
- O [laboratório histórico](https://github.com/onlyMeOrg/toolBox/blob/e19a1c6/agente-lab/package.json)
  declarava wllama 3.13.0. Os [JSONs do v8](v8/) registram 23, 19 e 26 em
  56 tarefas, uma chamada, temperatura 0,3, sementes 1 a 3. Faltam hashes de
  runtime e compilador nesses arquivos. Esses escores ficam fora da comparação.

## Proveniência atual

As duas publicações oficiais declaram Apache-2.0. O Coder foi recuperado do cache
na revisão da release. Os dois GGUF foram **reconstruídos desde os safetensors**.
Os moldes locais forneceram arquitetura, nomes, dimensões e tokenizador. Todos
os valores dos tensores vieram dos pesos oficiais. A conversão aplica Q5_0 às
matrizes, Q8_0 à saída e F32 aos vetores. Remove os defaults de amostragem
do molde e declara Q5_0. O v8 copiava o rótulo de tipo do molde Q4_0.
As normas adicionais de atenção Q e K do Qwen3 têm mapeamento próprio.

| Artefato | Bytes | SHA-256 |
|---|---:|---|
| [Coder 0.5B](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct/tree/ea3f2471cf1b1f0db85067f1ef93848e38e88c25) | 988097824 | `f9523886352217ded3aeeef552b381af79d568c6d49a4b9e423288cea56b0a44` |
| [Qwen3 0.6B](https://huggingface.co/Qwen/Qwen3-0.6B/tree/c1899de289a04d12100db370d81485cdf75e47ca) | 1503300328 | `f47f71177f32bcd101b7573ec9171e6a57f4f4d31148d38e382306f42996874b` |
| Coder cru Q5 | 490475392 | `21475d6f27686e21967afe8ef3386c4fa59863acd0bc64b46f6843bea45492b8` |
| Qwen3 cru Q5 | 581259040 | `28f6a6e66fd060450842d760445a5968e7c7cec1cd45cc3e8668dd0ba1fb641d` |

Python 3.12.13 local (3.13 indicado nos requisitos históricos), torch 2.15.0,
transformers 5.22.2, peft 0.21.2, gguf 0.19.0 e NumPy 2.5.4. Apple M5, macOS arm64,
Chromium 159.0.8154.6 mudo. wllama 4.1.0 principal, quatro threads, CPU solicitada,
backend efetivo desconhecido. Compilador `toolchain-2026-10-19-f529863`.
Contexto 4.096, limite de saída 600. Nenhum programa gerado foi executado fora
do sandbox do laboratório.

| Identidade | SHA-256 |
|---|---|
| examples.jsonl da release | `a4eb1047c2ead4b2754287f6b2d2a80727fbd21053dc6d22ebeb083a5809b8f7` |
| Ordem dos IDs em JSON Python | `202390acd022deece781da832efad62a88c2bad5957a432f474d088bccb11584` |
| Linhas ordenadas, JSON Python com sort_keys | `2ed2e0fa3dc9bc4f805f6bbb4f8fc0ef7b5227e7821cd7c47631a641ab3f85ba` |
| Pares de listas de IDs de tokens em JSON Python | `a27b56090c5234244e79f29c560c725392977d00986383a09a9e11c93e7247a9` |
| Wasm | `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5` |
| Motor JS | `39fe66c525981b00933f01f2d974cca051fd408cac27cf00720f8daf0421ac39` |
| Worker | `d239f786ee7cb8153aaab2eedd6be1b05be15dac8e1e2f2244b95ad5ea41a7b3` |
| Manifesto | `da4d9109b6eab3a990bcd4ace97741429c383036d2222f4d61f0df2f213a8845` |
| Prompts comuns A | `56a26826f5313144e20f87accd82d46f7d1672fcf637e6d6f7f686f4e4d6f1e1` |
| Prompts comuns B | `2116367c9d92c663f69801f25fab148d739743082c390d1308b6e380e7868078` |
| Prompts sem raciocínio A | `bfc70e2482b850786a25a29834d2b5998a025e55f242f1912bc48565e9de047c` |
| Prompts sem raciocínio B | `220df7dce1ef9adb2d5506adc76af76fe47826c4f59b3541ac7c7ae51af6b1b6` |

## Treino local

[Treinador medido](https://github.com/onlyMeOrg/toolBox/commit/600262db40f9d60cda13cade03f1c4cee741e1ab).
Os dois ajustes completaram os 815 passos em CPU, um por vez. Cada execução
salvou o primeiro checkpoint de pausa no passo 4 com o agendamento da época
inteira e retomou dali. Conferi o hash da ordem, a quantidade de exemplos
e a composição nos dois logs. O último registro de perda ocorre no passo 800.

| Medida | Coder | Qwen3 |
|---|---:|---:|
| Primeiros 4 passos em s | 13 | 16 |
| Tempo de treino em s, incluindo os 4 passos | 3074 | 4561 |
| Perda suavizada no passo 1 | 0,3027 | 0,4003 |
| Perda suavizada no passo 800 | 0,0716 | 0,0979 |

Nos 41 pontos comuns ao log do v8 e ao Coder, a diferença máxima entre as
perdas arredondadas foi de 0,0001. O GGUF do Coder difere do v8 publicado
(`3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35`).
As diferenças de ambiente, metadados e execução impedem alegar reprodução
bit a bit. A perda de treino sozinha não indica qual modelo escolher.

| Artefato local | Bytes | SHA-256 |
|---|---:|---|
| Adaptador Coder | 35237104 | `eb6cb9d78b3a90aac72e92894e4c5c09e341d3f1389550663a145955e4eea643` |
| Adaptador Qwen3 | 40422168 | `900d62ed40e28d71f5bd061dee3c0b5fcab397d3b58856cd5d432f43ccfbd94b` |
| Log Coder | 3921 | `9bedcfaae19f05827d5246a7e4aecc9e49ac0578b272020a19af9551bfeab15a` |
| Log Qwen3 | 3932 | `2c2f738074fd6e8d12b9478f5a79c94c102c3c8c30d04d8eda1d585917ed916c` |
| Coder ajustado Q5 | 490475392 | `5216c3ddad99077d8db884a8437d29fc7cd7a1445f1bc776094800fb0d47f956` |
| Qwen3 ajustado Q5 | 581259040 | `6ededd0d3de776fe6ebc07df128f701512ca423cb16e2f7998f408286d65c726` |

Para limitar o uso de memória, usei recomputação de ativações sem reentrância,
sem cache KV, e guardei apenas adaptadores e checkpoints. Omiti as passagens de
diagnóstico de perda antes e depois, que não atualizam os pesos. O prompt de treino
é o original nas duas bases, sem o marcador extra do Qwen3. A comparação com
esse marcador é um teste de sensibilidade na inferência. Preservar o orçamento
de tokens e o protocolo não garante reprodução bit a bit entre arquiteturas.

## Repetir no laboratório

Em Bash, a partir de `agente-lab/`, com dependências locais, Chromium e compilador
já disponíveis. Defina `Q2` e `Q3` como diretórios dos snapshots oficiais. Defina
`M2` como o [molde Q4_0](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/tree/ebb2015119c907b064c512bf053e945850b5875f)
(SHA-256 `9739055e046d62a937e5b7879012209ef40ebea8a1569a96028de491f3f091d5`)
e `M3` como o [molde Q4_K_M](https://huggingface.co/lmstudio-community/Qwen3-0.6B-GGUF/blob/3334d820ab76652cf6e242d7c6302b10f0951f23/Qwen3-0.6B-Q4_K_M.gguf)
(SHA-256 `cd47557a67d7e8f2891d98b5e1dbf2988544569fdf4f1bdb30e92b71aa61b548`).
Use diretórios de saída novos. Confira os hashes acima antes da execução.

```bash
set -e
export HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2
mkdir -p models runs
work=$(mktemp -d runs/parity.XXXXXX)
git show eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da:agente-lab/data/out/examples.jsonl > "$work/examples.jsonl"
convert() {
  local phase=$1
  for id in 2 3; do
    if [[ $id == 2 ]]; then base=$Q2; mold=$M2; else base=$Q3; mold=$M3; fi
    extra=()
    if [[ $phase == tuned ]]; then extra=(--adapter "$work/$id/adapter"); fi
    nice -n 15 python3 train/to_gguf.py --base "$mold" --merged "$base" --v8-q5 \
      "${extra[@]}" --out "models/q$id-$phase-q5.gguf"
  done
}
measure() {
  local phase=$1
  mkdir "$work/$phase"
  for k in 2a 3a 3aoff 3boff 3b 2b; do
    mode=common
    if [[ $k == *off ]]; then mode=off; fi
    node run.mjs --model "q${k:0:1}-$phase-q5.gguf" --parity "${k:1:1}-$mode" \
      --calls 1 --cpu --seed 1 --temp 0.3 --out "$work/$phase/$k.json"
  done
  node parity-report.mjs "$work/$phase" > "$work/$phase/audited.json"
}
convert raw
measure raw
```

O auditor confere a ordem, as sementes, os prompts reconstruídos, o runtime e o
compilador dentro da rodada. O comando final cruza os dois diretórios e exige
quatro hashes de modelo distintos, a mesma contagem de tokens de entrada e os
mesmos registros de host, runtime, compilador e fontes. Confira os hashes dos
pesos contra a tabela. Valores desconhecidos continuam sem comprovação.
A sonda de RSS do Mac é externa. A CLI não mede RAM por conta própria.

```bash
for id in 2 3; do
  if [[ $id == 2 ]]; then base=$Q2; else base=$Q3; fi
  nice -n 15 python3 train/train.py --local-base "$base" --examples "$work/examples.jsonl" \
    --out "$work/$id" --threads 2 --write-copies 1 --repairs 250 --compose -1 \
    --max-tokens 1300 --adapter-only --skip-held-loss --recompute --save-every 10
done
convert tuned
measure tuned
node parity-report.mjs "$work/raw" "$work/tuned" > "$work/pairs.json"
```

Para reproduzir a pausa inicial, use `--stop-at 4` com `--save-every 3`.
A saída 1 nesse ponto indica uma pausa intencional se houver o aviso de parada
e o checkpoint completo. Retome no mesmo diretório com `--resume`, sem
`--stop-at`, voltando ao intervalo de 10 passos. Use apenas checkpoints próprios.
