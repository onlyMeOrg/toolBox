# Transferência de Rust e Wasm

**Manter o Coder atual em produção e deixar o piloto local.** No mesmo conjunto,
o Coder passou de 4 para 9 acertos e o Qwen3 caiu de 3 para 1. Não houve
ganho comum às duas bases. Nenhuma acertou a sequência visual completa de
qualquer uma das três tarefas gráficas. As 192 gerações representam oito
problemas com duas formulações e duas sementes em seis condições.

[CSV por tentativa](transfer.csv) · [Hashes e medições](transfer-evidence.json) ·
[Conjunto congelado antes do treino](https://github.com/onlyMeOrg/toolBox/commit/3a37906c42feec709edf1528c4aad49810d2f620) ·
[Versão do piloto](https://github.com/onlyMeOrg/toolBox/commit/a8df57b75295cf65b4caa9ff4b00c737cbb40ca2)

## Resultados pareados

Cada coluna contém 32 tentativas. Cru significa modelo de instrução oficial
sem nosso LoRA. O #39 é o ajuste local anterior de 815 passos. O sinal +
identifica os 16 passos adicionais. Os prefixos 2 e 3 no CSV identificam
Qwen2.5-Coder 0.5B e Qwen3 0.6B. Cada família tem quatro tentativas por coluna.

| Família | Coder cru | Coder #39 | Coder + | Qwen3 cru | Qwen3 #39 | Qwen3 + |
|---|---:|---:|---:|---:|---:|---:|
| Janela emprestada e limites | 0 | 0 | 0 | 0 | 0 | 0 |
| Escalar Unicode final | 4 | 4 | 4 | 2 | 2 | 0 |
| Transições adjacentes | 1 | 0 | 3 | 2 | 1 | 1 |
| Reparo de média sem estouro | 0 | 0 | 0 | 0 | 0 | 0 |
| Reparo de array e tupla | 0 | 0 | 2 | 1 | 0 | 0 |
| Bordas assimétricas | 0 | 0 | 0 | 0 | 0 | 0 |
| Máscara alfa diagonal | 0 | 0 | 0 | 0 | 0 | 0 |
| Fases temporais | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **5** | **4** | **9** | **5** | **3** | **1** |
| Compilou diretamente | 27 | 25 | 28 | 18 | 18 | 16 |
| Compilou após correções | 27 | 25 | 29 | 21 | 22 | 17 |
| Escrita correta de 24 | 5 | 4 | 7 | 4 | 3 | 1 |
| Reparo correto de 8 | 0 | 0 | 2 | 1 | 0 | 0 |
| Acertos EN / PT | 2 / 3 | 2 / 2 | 5 / 4 | 3 / 2 | 3 / 0 | 1 / 0 |
| Acertos semente 1 / 2 | 2 / 3 | 2 / 2 | 4 / 5 | 3 / 2 | 1 / 2 | 0 / 1 |

Todos os acertos vieram diretamente da resposta do modelo. As correções
automáticas do compilador recuperaram compilações, sem nenhum acerto funcional
extra. Um reparo é uma tarefa com tentativa defeituosa dada ao modelo.

- Coder + ganhou três casos de transição e dois de reparo de array, manteve
  quatro e perdeu zero em relação ao #39. Só o escalar Unicode passou nas
  quatro combinações. Na janela em PT, usou `start + n` sem tratar estouro.
  O compilador pode aceitar Rust seguro que ainda falha no contrato de limites.
- Qwen3 + manteve uma transição em EN e perdeu o escalar em EN nas duas
  sementes. Gerou `s.chars().last().copied()` sobre `Option<char>` (E0599).
  As duas perdas são a repetição de um erro. O resultado não isola sua causa.
- Coder + compilou os 12 desenhos após as correções e errou todos. Em
  `signal-en` com semente efetiva 1017 acertou o primeiro quadro e errou
  todos os 3.072 pixels de cada quadro seguinte. As referências passaram,
  e o navegador rejeitou tanto a animação congelada quanto a que acertava
  apenas o último quadro.

## Custo observado

| Medida | Coder cru | Coder #39 | Coder + | Qwen3 cru | Qwen3 #39 | Qwen3 + |
|---|---:|---:|---:|---:|---:|---:|
| Tokens de saída | 3910 | 2555 | 2260 | 3830 | 2771 | 3282 |
| Geração total em s | 166,4 | 178,1 | 153,8 | 323,4 | 267,9 | 275,4 |
| Mediana por geração em ms | 4224 | 3074 | 2655 | 4741,5 | 4544,5 | 3665,5 |
| Maior RSS de renderizador em KiB | 1533040 | 1374000 | 1826880 | 1762304 | 1841056 | 2192624 |
| GGUF em bytes | 490475392 | 490475392 | 490475392 | 581259040 | 581259040 | 581259040 |

Cada coluna recebeu 7.390 tokens. Mesmo Apple M5 com 16 GiB, Chromium
159.0.8154.6 mudo, wllama 4.1.0 principal, quatro threads, CPU solicitada,
backend efetivo desconhecido. Compilador `toolchain-2026-10-19-f529863`,
contexto 4096 e máximo 600 tokens. O arquivo de evidências inclui carga e
tempo total de CLI por processo. O RSS foi amostrado externamente a cada
500 ms via CDP e `ps` somente nos renderizadores do navegador de teste.
É o maior valor individual observado. A RAM total e o pico real podem ser
maiores. Carga, cache e ordem entre fases variam. A duração por si só não
demonstra aceleração pelo treino.

**Celular ainda sem validação.** Antes de promover qualquer peso, medir em
aparelhos físicos a carga fria, memória, conclusão sem descarte da aba,
latência e execução dos mesmos contratos no motor do site. Um download
de 490,5 MB e um pico amostrado de cerca de 1,74 GiB no renderizador do
Coder + no Mac justificam cautela. Para a próxima iteração, usar outro
conjunto cego e incluir verificações de retenção do comportamento anterior.

## Protocolo fixado antes da primeira geração

Oito famílias × EN e PT × sementes 1 e 2. Uma tentativa a 0,3, ChatML comum,
sem receitas, exemplos ou novas chamadas de reparo. Mesma ordem de tarefas,
idioma inicial alternado entre famílias, sementes efetivas 1002–1017 e
2002–2017. Ordem dos modelos na semente 1, Coder cru, Qwen3 cru, Qwen3
ajustado, Coder ajustado. Ordem inversa na semente 2. O piloto incremental
vem depois, Coder e Qwen3 seguidos da ordem inversa. Todos em Q5_0 do #39.

Critério principal de cada modelo é o número de pedidos corretos após as
correções automáticas comparado ao respectivo ajuste do #39. Mostrar também
ganhos e perdas pareados, compilação direta, acertos sem correção, reparos,
falhas de execução, tempo, tokens, tamanho e RSS. Traduções e sementes são
repetições de um problema. Não somar os dois idiomas como novas habilidades.

Conferi as sementes e variantes do arquivo da release v8, o caderno de
receitas e a régua do #39. Reservo janela emprestada com estouro, escalar
Unicode final e transições adjacentes como candidatos a transferência.
Há primitivas compartilhadas, inclusive fatias e strings. Não se conhece
o pré-treino completo. Trato os outros cinco como diagnósticos conservadores.
Média sem estouro tem vizinhança com mean e lerp, troca de array com reverse
e a receita de tipos. Bordas, máscara alfa e fases temporais têm parentes
em v_frame, v_slant, v_fade, v_tick e receitas de cor e movimento.
Nenhuma das quatro tarefas do #39 faz parte deste ensaio.

Em funções, o compilador aplica `forbid(unsafe_code)`. Os dois reparos partem
de uma tentativa fixa com feedback resumido de compilação ou teste, em vez
de depender da primeira resposta de cada modelo. O template de desenho mantém
a ABI com atributos de exportação. Verifico o endereço no intervalo da memória
e copio cada RGBA após frame, antes da próxima chamada. Confiro os 3.072 pixels
em 0, 99, 100, 199 e 200 ms, com crescimento de uma página antes da última
chamada. O teste não prova validade da alocação Rust nem ausência de unsafe.

Piloto único pré-definido de 16 exemplos originais, oito escritas e oito
reparos, quatro de compilação e quatro funcionais. Mesmo LoRA continuado,
uma época, semente 1, otimizador novo e taxa constante de 0,00002 para uma
atualização curta. Sem seleção de checkpoints pelo resultado. Se houver
iteração, outro conjunto cego será necessário.

## O que mudou no treino

O [currículo](../data/transfer-curriculum.mjs) usa o formato de
`data/examples.mjs` do v8. Mantive ChatML, o início de arquivo para os
desenhos, o fechamento da cerca e a perda apenas na resposta. Em vez de
repetir todos os moldes de variantes, cada uma de oito soluções próprias
aparece uma vez como escrita e outra como reparo, no mesmo idioma. Há
quatro exercícios em cada idioma. Nenhum prompt ou resposta coincide
literalmente com o arquivo histórico de 3.289 linhas.

- Dívida e busca de vaga exercitam conversão de tipos e retorno opcional.
  Prefixo e relógio cobram remoção única e transição de hora.
- Régua e rampa exercitam índice e canais RGBA. Faixas e coluna móvel cobram
  orientação, transparência e passagem do tempo, inclusive a volta a x=0.
- O gerador exige aprovação do original e reprovação da mutação pelo motivo
  esperado. Reaproveita o primeiro diagnóstico do compilador com código.
  Nos erros funcionais, usa contraexemplo curto para funções ou o aviso
  de figura incorreta do laboratório. Nenhum teste reservado entra no prompt.
  As tarefas visuais compartilham primitivas com os diagnósticos.

O [treinador](../train/continue_lora.py) parte dos adaptadores FP32 do
[#39](base-parity.md), sem fundi-los antes de treinar. Posto 16, alfa 32,
dropout 0,05, mesmas sete projeções, AdamW sem decaimento, norma limitada
a 1, lote 1, CPU com duas threads, recomputação e uma época. Nova ordem
determinística com Python e PyTorch em 1. O passo 8 salva uma cópia dos
pesos sem estado do otimizador. Só o passo 16 é avaliado. A taxa constante
menor limita o tamanho da atualização durante este piloto curto. O treinador
exige igualdade de IDs de tokens entre os dois tokenizadores, sem truncar.
Foram 6.062 tokens, dos quais 736 supervisionados. O Coder levou 55,68 s
e o Qwen3 64,46 s no laço de treino. O arquivo de evidências registra
ordem, adaptadores de origem, hashes de dados, tokens, pesos e logs.

## Como repetir

Execute em Bash a partir de `agente-lab/` com as mesmas dependências, bases
`Q2`, `Q3`, moldes `M2`, `M3` e os quatro GGUFs locais conforme
[o protocolo anterior](base-parity.md). Aponte `A2` e `A3` para os dois
diretórios dos adaptadores de saída do #39. Use diretório de trabalho novo.
Os nomes em `models/` seguem o padrão `q2-raw-q5.gguf`. Recriei os crus
temporários com a conversão do #39 e confirmei os hashes antes da medição.

```bash
set -e
export HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2
mkdir -p runs
work=$(mktemp -d runs/transfer.XXXXXX)
node check-transfer.mjs
measure_transfer() {
  local seed=$1
  shift
  for k in "$@"; do
    nice -n 15 node run.mjs --transfer --cpu --calls 1 --temp 0.3 --seed "$seed" \
      --model "q$k-q5.gguf" --out "$work/$k$seed.json"
  done
}
measure_transfer 1 2-raw 3-raw 3-tuned 2-tuned
measure_transfer 2 2-tuned 3-tuned 3-raw 2-raw
node check-transfer.mjs --curriculum > "$work/curriculum.json"
for i in 2 3; do
  if [[ $i == 2 ]]; then parent=$A2; else parent=$A3; fi
  nice -n 15 python3 train/continue_lora.py --bases "$Q2" "$Q3" --index "$((i-2))" \
    --adapter "$parent" --data "$work/curriculum.json" --out "$work/new$i"
done
for i in 2 3; do
  if [[ $i == 2 ]]; then base=$Q2; mold=$M2; else base=$Q3; mold=$M3; fi
  nice -n 15 python3 train/to_gguf.py --base "$mold" --merged "$base" \
    --adapter "$work/new$i/adapter" --v8-q5 --out "models/q$i-plus-q5.gguf"
done
measure_transfer 1 2-plus 3-plus
measure_transfer 2 3-plus 2-plus
node -p "JSON.stringify(require('./results/transfer-evidence.json').models)" > "$work/models.json"
node transfer-report.mjs "$work" > "$work/paired.csv"
```

O último comando exige os hashes desta execução. Para uma nova execução
com pesos diferentes, confira a origem e registre os hashes verificados
separadamente em `models.json`. Não substitua a evidência anterior.
O CSV contém apenas métricas por pedido. Nos desenhos, cada valor de
`wrongPixels` representa um quadro em ordem. O campo vazio corresponde
a funções ou falha anterior à comparação dos pixels.
