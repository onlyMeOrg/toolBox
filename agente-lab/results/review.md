# Piloto de retenção e imagens

## Plano fechado antes dos ajustes

O [#40](transfer.md) e o [#39](base-parity.md) são referências. A nova comparação
controlada usa os adaptadores do #39 e os mesmos 16 exemplos nos dois braços.
Oito escritas e oito reparos, sendo quatro falhas de compilação e quatro
funcionais. Quatro pares visuais, dois de funções novas e dois pares repetidos
da etapa anterior para retenção. As duas bases recebem os mesmos prompts e tokens.
Manter o otimizador novo, ordem, semente 1, FP32, LoRA e conversão Q5_0 do #40.
Variar apenas a taxa constante, 0,00002 (standard) ou 0,000005 (low).
Avaliar somente o passo 16. Não inferir efeito isolado de replay, pois ambos
os braços o incluem. O #40 usou outros exemplos. Nenhuma escolha de checkpoint
ou de parâmetros pelo resultado reservado.

O [conjunto](../review.mjs) reserva quatro problemas, dois de funções e dois
visuais. Sinalizador único, paginação, perfuração pontual e medidor cumulativo.
Separar os diagnósticos de retenção do #40 (escalar Unicode e transições).
Duas línguas em ordem alternada, sementes nominais 3 e 4, efetivas 3002–3013 e
4002–4013. Uma chamada a 0,3, CPU, sem receitas. Ordem de modelos invertida na
segunda semente. Critério principal por base é o número de acertos funcionais
em 16 pedidos novos, com retenção em 8 pedidos separada. Desagregar por
família, compilação direta e final e perdas pareadas. Conjunto de desenvolvimento
separado para validar mutações. Se houver outra iteração, reservar novas famílias.

Os controles visuais percorrem 0, 49, 50, 99, 100, 149, 150, 199, 200, 201,
300 e 1000 ms. Cada chamada entrega uma cópia independente do RGBA, após
validar endereço e extensão. Crescimento de memória antes do último quadro.
Dois mutantes passam até 200 ms e falham na janela estendida. Um reinicia o
sinal em 201 ms e outro esvazia o medidor a cada 250 ms. A amostragem finita
não prova o contrato para todo instante. Mantive o atributo de exportação
da ABI e a proibição de unsafe nas funções puras.

## Auditoria das duas etapas anteriores

Recuperei a ordem dos 815 passos do [v8](base-parity.md). No conjunto de 3.289
linhas da release, reapliquei a divisão, o embaralhamento e a amostragem do
treinador. Os hashes da ordem, linhas e IDs de tokens coincidiram com o #39.
Reconstruí cada solução pelo prefixo de assistente mais a continuação antes
da cerca. As 815 respostas correspondem aos códigos das sementes ou variantes
arquivadas. São 558 programas distintos depois de remover espaços e comentários
de linha. A comparação textual não detecta toda equivalência semântica.

| Fonte | Exemplos | Tokens supervisionados |
|---|---:|---:|
| Função escrita | 155 | 21199 |
| Função, reparo de compilação | 174 | 26742 |
| Função, reparo de comportamento | 58 | 8201 |
| Desenho, escrita original | 23 | 2577 |
| Desenho, variantes de 33 moldes | 387 | 60076 |
| Desenho, reparo de compilação | 18 | 2119 |
| Desenho, reparo de imagem errada | 0 | 0 |

Os pedidos começam em inglês (707 “Write”, 108 “Make”). A cobertura histórica
varia. O [gerador de sementes](../data/gen.html) testou funções e compilou os
desenhos. O [gerador de variantes](../data/variants.html) comparou pixels
em duas dimensões. Conferi os artefatos históricos, sem recompilar 815
respostas nem presumir que os 23 desenhos originais tinham oráculo visual.
Há três respostas repetidas entre treino e divisão histórica de variantes,
e dois IDs repetidos na mistura, conforme o #39.

Os 16 exemplos do #40 são oito soluções em duas modalidades, quatro em
cada idioma. São 288 tokens de resposta em funções e 448 em desenhos.
Apenas dois reparos tratavam de pixels incorretos. Não houve coincidência
de solução normalizada com os 815 exemplos. O hash de tokens das duas
etapas confere entre tokenizadores. Prompt mascarado com -100, resposta
incluindo a cerca final e EOS 151645, sem truncamento. Os máximos foram
1121 e 781 tokens, abaixo de 1300. O v8 registrou média móvel da perda,
enquanto a continuação registrou a perda do exemplo corrente. No passo 16,
0,203152 e 0,387188 são perdas do reparo de vaga de Coder e Qwen3. Elas
não estimam a qualidade visual. A mesma ordem e máscara não tornam idêntica
a resposta à atualização em arquiteturas com quantidades diferentes de
parâmetros treináveis.

### Por que o Qwen3 piorou no #40

Na amostra antiga, 3→1 em 32 foi a perda da mesma habilidade em EN nas duas
sementes. Uma versão que retornava `s.chars().last()` e outra que extraía o
valor com `?` deram lugar a `Some(s.chars().last().copied())`. O iterador
já devolve `Option<char>`. O compilador registrou E0599 nas duas execuções.
O Coder ganhou três transições e dois reparos de array (4→9).
O tamanho do modelo, a quantização e a taxa de aprendizado não foram
isolados naquele contraste. O motivo da mudança de geração continua em aberto.

### Os 72 desenhos do #40

Reli os JSONs, programas e logs, sem repetir suas inferências. Reproduzi o
[CSV](transfer.csv) byte a byte. Categorias pelo último estágio observado.

| Pedido | Não compilou | Trap | Imagem incorreta | Exata |
|---|---:|---:|---:|---:|
| Bordas | 2 | 2 | 20 | 0 |
| Máscara alfa | 4 | 1 | 19 | 0 |
| Tempo | 7 | 0 | 17 | 0 |

- Das 13 falhas de compilação, sete E0308 e três E0277 envolviam tipos,
  duas eram delimitadores e uma usava macro ausente.
- Três traps `unreachable` no Qwen3. A inspeção mostrou uma escrita no
  próximo pixel também no fim do buffer e duas subtrações de inteiros sem
  sinal sujeitas a estouro. O log não localiza o trap. Nenhum erro registrou
  export ausente ou endereço inválido. Isso não prova a segurança da ABI.
- Nos 56 quadros incorretos por pedido, uma tela preta opaca ignorou os 266
  pixels de borda. Outra resposta deslocou RGB um canal e escreveu azul
  no alfa. A sequência vermelha constante acertou só os primeiros dois
  instantes. O grupo indica a intenção que falhou e pode ter vários defeitos.

## Resultados do ensaio de retenção

[CSV](review.csv) · [Identidades, logs resumidos e recursos](review-evidence.json).
Cada célula de habilidade representa quatro tentativas. As quatro primeiras
famílias dão o total reservado. Escalar e transições são controles separados.

| Base e condição | Flag | Páginas | Furo | Medidor | Novos /16 | Unicode | Transições | Compilação direta / final em 24 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Coder #39 | 1 | 0 | 0 | 0 | 1 | 4 | 3 | 19 / 20 |
| Coder #40 | 2 | 0 | 0 | 0 | 2 | 4 | 4 | 19 / 19 |
| Coder standard | 0 | 0 | 0 | 0 | 0 | 4 | 2 | 20 / 20 |
| Coder low | 1 | 0 | 0 | 0 | 1 | 4 | 2 | 20 / 20 |
| Qwen3 #39 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 15 / 15 |
| Qwen3 #40 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 13 / 13 |
| Qwen3 standard | 0 | 0 | 0 | 0 | 0 | 3 | 1 | 16 / 16 |
| Qwen3 low | 0 | 1 | 1 | 0 | 2 | 1 | 0 | 18 / 18 |

Todos os acertos foram diretos. De standard para low, o Coder ganhou um
flag e perdeu zero. O Qwen3 ganhou paginação e um furo transparente, mas
perdeu dois Unicode EN e uma transição PT. Nenhuma condição acertou o
medidor. A vantagem pontual de taxa menor nos pedidos novos não se repetiu
na retenção. As sementes e posições são diferentes do #40. Nestas novas
repetições o Qwen3 do #39 e o do #40 acertaram o mesmo único escalar em PT.

| Condição | Saída em tokens | Geração em segundos | Maior RSS de renderizador em KiB |
|---|---:|---:|---:|
| Coder #39 | 1777 | 93,207 | 1899440 |
| Coder #40 | 1650 | 96,708 | 1699600 |
| Coder standard | 1584 | 92,768 | 1853024 |
| Coder low | 1525 | 91,964 | 1910256 |
| Qwen3 #39 | 2536 | 177,300 | 2130976 |
| Qwen3 #40 | 1995 | 150,390 | 2058928 |
| Qwen3 standard | 1899 | 153,204 | 2421264 |
| Qwen3 low | 1972 | 148,037 | 2289168 |

Entrada de 4652 tokens por condição. Mesmo Mac, quantização, navegador,
compilador, versão do wllama e método de RSS do #40. Os GGUFs Q5_0 têm
490475392 e 581259040 bytes. Recriei cada conversão temporária dos novos
braços na segunda semente e exigi o mesmo SHA. A medição no Mac não demonstra
viabilidade no Flip7, nem permite escolher o modelo-base.

O [currículo](../data/review-curriculum.mjs) reforça min_max e count_evens
com as duas soluções do v8 e mutações verificadas. Inclui saturação e
maiúsculas Unicode, tabuleiro, stride, transparência e fase periódica.
A verificação de desenvolvimento usa eixo e negação. As soluções e pedidos
reservados foram comparados com o treino reconstruído, os novos exemplos e
o desenvolvimento. Nenhuma igualdade normalizada. Retenção usa as duas
famílias explicitamente repetidas do conjunto do #40. Cada braço tem 6344
tokens, dos quais 872 supervisionados. A mistura não trouxe ganho visual
consistente. O ensaio separado de [equações](equations.md) trata o objetivo
gráfico diretamente.

## Reprodução

Em Bash no laboratório com ambiente e artefatos locais do [#40](transfer.md).
Defina Q2, Q3, M2, M3, A2 e A3 como no #40. A2 e A3 são os adaptadores do
#39. Use diretórios novos. Execute em série e conserve espaço para a
conversão. No Mac deste ensaio, apenas um GGUF novo foi materializado de
cada vez, em diretório temporário selecionado por AGENTE_MODELS. Os pesos
originais não foram substituídos.

```bash
set -e
export HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2
mkdir -p runs
work=$(mktemp -d runs/review.XXXXXX)
node check-transfer.mjs --review
node check-transfer.mjs --mix > "$work/mix.json"
fit_local() {
  local i=$1 key=$2 arm=$3 dataset=$4
  if [[ $i == 2 ]]; then parent=$A2; else parent=$A3; fi
  nice -n 15 python3 train/continue_lora.py --bases "$Q2" "$Q3" --index "$((i-2))" \
    --adapter "$parent" --data "$dataset" --arm "$arm" --out "$work/$key"
}
quantize_local() {
  local key=$1
  if [[ $key == 2-* ]]; then base=$Q2; mold=$M2; else base=$Q3; mold=$M3; fi
  nice -n 15 python3 train/to_gguf.py --base "$mold" --merged "$base" \
    --adapter "$work/$key/adapter" --v8-q5 --out "models/q$key-q5.gguf"
}
measure_local() {
  local mode=$1 seed=$2
  shift 2
  for key in "$@"; do
    nice -n 15 node run.mjs "$mode" --cpu --calls 1 --temp 0.3 --seed "$seed" \
      --model "q$key-q5.gguf" --out "$work/$key$seed.json"
  done
}
for key in 2-standard 3-standard 3-low 2-low; do
  fit_local "${key:0:1}" "$key" "${key#*-}" "$work/mix.json"
  quantize_local "$key"
done
measure_local --review 3 2-tuned 3-tuned 3-plus 2-plus 2-standard 3-standard 3-low 2-low
measure_local --review 4 2-low 3-low 3-standard 2-standard 2-plus 3-plus 3-tuned 2-tuned
node -p "JSON.stringify(require('./results/review-evidence.json').models)" > "$work/models.json"
node transfer-report.mjs "$work" --review > "$work/review.csv"
```

O exemplo de comandos pressupõe espaço para manter todos os novos GGUFs.
A auditoria rejeita hashes diferentes. Para uma reprodução independente,
registre os hashes locais confirmados em outro manifesto. O relatório de
tempo e RSS no Mac usa a sonda externa descrita no #40.
