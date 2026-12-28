# O agente aprende a criar imagens com equações?

[O piloto de curvas](curves.md) registrou 16 gerações pareadas, os controles de cor
e movimento e o corpus experimental separado por família.

**Ainda não temos evidência disso.** O laboratório é útil para validar Rust,
medir execução no navegador e comparar ajustes. No teste mais próximo do produto,
o pedido já fornecia a equação e nenhuma das 16 tentativas compilou. Em outro,
56 das 72 respostas visuais rodaram e produziram imagens erradas. Resolver apenas
a compilação deixaria boa parte do problema intacta.

**Decisão proposta** — manter o v8 no site e testar, antes de outro treino,
se o modelo consegue planejar formas, movimento e cor quando o laboratório
assume a escrita de Rust. Comparar com geração livre e medir também se a
representação limita o que as pessoas conseguem criar.

## Evidência observada

Revisão da [main após #41](https://github.com/onlyMeOrg/toolBox/tree/517c55fc68156cb12f98d4b3c0d47f176e517819).
Recontagem dos CSVs e dos dados de treino, sem inferência nova. Os denominadores
incluem traduções, sementes e condições repetidas. Cada família conta uma vez
na interpretação de capacidade.

| Experimento | Observação | Limite |
|---|---|---|
| [#39, bases pareadas](base-parity.md) | Com ChatML comum, Coder cru 0/8 → ajustado 2/8 após correção automática. Qwen3 2/8 → 2/8. Nenhuma imagem exata em quatro pedidos por condição. | Quatro problemas. O prefixo sem raciocínio do Qwen3 é um terceiro braço. A comparação antiga do #38 misturava ajuste e quantização. |
| [#40, transferência](transfer.csv) | Em 32 pedidos por condição, Coder cru → #39 → incremento fez 5 → 4 → 9 e Qwen3 5 → 3 → 1. Todos os acertos foram em funções. | O recuo de 3 a 1 veio de um único problema EN, repetido em duas sementes. O modelo aplicou `.copied()` a `Option<char>`. Sem evidência de efeito causal do tamanho. [Diagnóstico](review.md). |
| [#40, três famílias visuais](transfer.md) | 24 pedidos por família. Bordas tiveram 2 erros de compilação, 2 traps e 20 imagens erradas. Alfa teve 4, 1 e 19. Tempo teve 7, 0 e 17. | 13 falhas de compilação, 3 traps, 56 resultados errados. Entre os erros aparecem tipos incompatíveis, canais deslocados e animação congelada. O log não localiza a instrução dos traps. |
| [#41, retenção](review.csv) | `punch` teve 1/32 e `meter` 0/32. O caso Unicode EN não se repetiu como diferença nas novas condições. | Os dois braços de taxa usaram replay. O ensaio não isola o efeito de repetir exemplos. |
| [#41, equações](equations.csv) | Maré e Lanterna, dois idiomas e quatro condições. 0/16 compilaram, inclusive após correções. Dos 16 pedidos, quatro atingiram 600 tokens. | [Relato](equations.md) de `2π` literal, tipos, imports e repetições. Sem imagem para julgar estética. Ainda falta medir invenção sem fórmula. |

### O que recebeu gradiente

Reconstrução da [fonte v8](https://github.com/onlyMeOrg/toolBox/tree/eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da)
com a [receita documentada](base-parity.md#auditoria-do-v8). De 3.289 linhas saíram
815 exposições, 815 prompts, 813 IDs e 558 soluções distintas após remover
espaços e comentários de linha. Uma mesma solução pode ensinar escrita e reparo.
A contagem léxica serve para triagem e pode confundir literais em Rust.

| Grupo do v8 | Exemplos | Tokens de resposta |
|---|---:|---:|
| Função, escrita / compilação / comportamento | 155 / 174 / 58 | 21.199 / 26.742 / 8.201 |
| Desenho original, escrita / compilação / imagem errada | 23 / 18 / 0 | 2.577 / 2.119 / 0 |
| Variações de cor plana e padrões | 69 | 8.855 |
| Variações geométricas | 84 | 14.009 |
| Campos, curvas e gradientes | 72 | 10.677 |
| Variações temporais | 104 | 15.425 |
| Camadas e combinações predefinidas | 58 | 11.110 |

- 428/815 exemplos (52,5%) e 64.772/120.914 tokens supervisionados (53,6%)
  são gráficos. **387/428 exemplos gráficos (90,4%) vêm de 33 moldes**.
  Os cinco últimos grupos são uma classificação editorial exclusiva por molde.
  Existem cenas em camadas mesmo com `v_compose` excluído.
- 298/387 variantes incluem triplas decimais explícitas no pedido. Foram 529
  ocorrências, 18 valores distintos e 45 de `(40, 40, 40)`. O contador ignora
  nomes de cores e canais calculados. A exposição concentrada justifica
  testar interferência com paletas inéditas, sem atribuir cópia ao treino.
- 707 pedidos começam por “Write” e 108 por “Make”. Não encontrei instrução
  PT-BR no v8. No [incremento #40](transfer.md), oito soluções em escrita e
  reparo, quatro por idioma, forneceram só 736 tokens de resposta. A mistura
  de [retenção](review.md) teve 872 e o braço [gráfico](equations.md) 4.232.
  O treino pondera cada passo pela perda média da resposta. Contar tokens
  mede exposição, sem determinar a contribuição de cada exemplo ao gradiente.

### Separação de treino e avaliação

[prepare_splits](../train/train.py) reserva sementes ordenadas em `[5::11]`
e variantes de índice 6 módulo 7. A seleção depende da lista e da ordem.
O [gerador dos reparos reais](../data/selfrepair.html#L22-L23) exclui esses
índices. O treinador acrescenta os reparos depois da divisão, confiando na fonte.

| Dados e condição | Observação reproduzível |
|---|---|
| v8 | Os 48 diagnósticos de sementes não repetem solução de treino. Das 271 variantes reservadas, 62 têm família treinada, 48 repetem estrutura e 3 repetem solução. Nenhum reparo real foi usado. |
| [Reconstrução v10](https://github.com/onlyMeOrg/toolBox/tree/ecad16ecd972faeb56d0e033002a1850965e6ecd) | Entre 250 reparos reais, zero IDs de origem, pedidos gráficos ou soluções iguais aos reservados. 247 dividem família, 37 repetem estrutura, inclusive 11 dos 157 compostos. A classe `v_compose` é ampla. As três soluções duplicadas do v8 continuam na mistura de escritas. |
| main auditada | Com as opções padrão do workflow, 2.606 passos e 40/550 variantes reservadas com solução repetida. O comentário de 815 ficou antigo. A simulação opcional com 250 reparos reais inclui dois alvos iguais aos reservados. Nenhum treino foi executado. |

“Estrutura” substitui sequências de dígitos da solução normalizada por um
marcador, inclusive em identificadores. É uma aproximação. Nos dois casos
concretos da main, `real:v_noise:0` e `v_noise:34` pedem o mesmo ruído verde
estático por hash de x e y. `real:v_noise:8` e `v_noise:20` fazem o mesmo em
azul. Os textos diferem, os programas coincidem. Isso impede usar essa
divisão como evidência de generalização. A duplicação já existe entre variantes,
mesmo sem ativar reparos reais.

Para reproduzir a contagem com histórico Git completo, a partir de `agente-lab/`,
use `python3 -B train/audit_data.py` (Python 3.10+). Para contar tokens do v8,
acrescente `--tokenizer /caminho/local/tokenizer.json` no ambiente de treino já
instalado. O [script](../train/audit_data.py) usa três commits fixos. Em clones
parciais, o Git pode buscar os arquivos de dados ausentes. Os hashes do v8 estão
em [paridade](base-parity.md).

## Auditoria de execução

**Treino.** Semente 1, uma época, lote 1, FP32, LoRA de posto 16, alfa 32,
dropout 0,05 em projeções Q/K/V/O e gate/up/down. AdamW a 0,0001,
aquecimento de 20 passos e queda linear com piso. Mesmo posto resultou em
8.798.208 parâmetros treináveis no Coder e 10.092.544 no Qwen3. O
[log v8](2026-12-02-treino-v8-log.json) mostra perda de sementes de 0,268
para 0,170 e de variantes de 0,928 para 0,968. `held_loss` faz média das
perdas por exemplo. O log do treino usa média móvel. Nenhuma dessas medidas
julga os pixels.

**Fronteira do texto.** Os dois `tokenizer.json` locais do #39 reproduziram o
[hash dos pares](base-parity.md) no v8. Dos 419.424 tokens, 120.914 (28,8%)
recebem rótulo, incluindo a cerca final e o fim de mensagem 151645. O prompt
recebe −100. Juntar o texto antes de tokenizar mudou os IDs em 0/815 exemplos
e em 0/16 de cada um dos três incrementos. A inferência recebe apenas o
prefixo e pode parar na cerca antes do fim de mensagem. Essa conferência
offline não testa a segmentação interna do wllama. O prefixo alternativo
do Qwen3 acrescenta quatro tokens no ensaio do #39.

**Limites.** `train.py` conserva o sufixo silenciosamente. Com 1.300 tokens
o maior exemplo v8 (1.121) cabe. Com o padrão de CLI de 1.100, um perderia
21 tokens. Se a resposta ocupar o limite, até o prefixo inteiro pode sumir.
Os [testes de limite](../train/test_train_pipeline.py) documentam a máscara
e esse corte. Recomendo rejeitar excessos no próximo currículo.
[continue_lora.py](../train/continue_lora.py) já rejeita acima de 1.300,
confere paridade de tokens, 16 IDs e prompts únicos, 8 escritas e 4+4 reparos.
Salva nos passos 8 e 16 e registra perda individual. Os estudos usaram o
último passo. Um checkpoint intermediário só deve ser escolhido em validação
separada. O otimizador recomeça a cada continuação.

**Retomada.** Na [versão auditada](https://github.com/onlyMeOrg/toolBox/blob/517c55fc68156cb12f98d4b3c0d47f176e517819/agente-lab/train/train.py#L147-L161)
a chave remota via apenas o nome da base, opções e ordem de IDs. Mudar
revisão ou resposta mantendo IDs não mudava a chave. O workflow já restringe
a retomada ao mesmo commit. Este PR acrescenta a revisão resolvida ou
declarada e o SHA-256 dos bytes lidos do JSONL. Fixar `BASE_REVISION` em SHA
continua importante se a revisão não for resolvida. Retomar um checkpoint
remoto antigo requer o código anterior. A identidade local continua somando
hashes dos pesos, configurações, tokenizador e exemplos. O teste usa dados
fictícios, sem carregar um checkpoint de terceiros nem reiniciar treino.

**Empacotamento.** [to_gguf.py](../train/to_gguf.py) substitui tensores do
molde, mapeia nomes e confere dimensões. Copia arquitetura, tokenizador e
grande parte dos metadados. O modo `--v8-q5` troca tipo de arquivo e omite
opções de amostragem. Conferi os cabeçalhos dos dois [GGUF locais do #39](base-parity.md#treino-local)
contra os snapshots. Os valores de arquitetura, blocos, dimensão, cabeças
Q/KV e contexto coincidiram com as configurações.

| Base | Arquitetura | Blocos / dimensão / Q / KV | Contexto declarado | Tensores Q5 / Q8 / FP32 | Bytes |
|---|---|---|---:|---|---:|
| Coder | qwen2 | 24 / 896 / 14 / 2 | 32.768 | 169 / 1 / 121 | 490.475.392 |
| Qwen3 | qwen3 | 28 / 1.024 / 16 / 8 | 40.960 | 197 / 1 / 113 | 581.259.040 |

Os dois têm 151.936 posições, EOS 151645 e zero divergências de texto nos
IDs definidos pelo respectivo tokenizador (151.665 e 151.669). O nome do
molde Coder ainda cita AWQ. Ele não identifica os pesos efetivos.
Recomendo travar também hashes do molde, configuração, vocabulário, merges
e template e testar prompts ponta a ponta antes de publicar. Não verifiquei
equivalência de todos os merges nem observei falha de conversão.

## Mapa do repositório

Inventário de 242 arquivos e 34 diretórios na revisão indicada. A inspeção
abrange a árvore e os fluxos principais. Resultados históricos foram amostrados
com recontagem integral dos três CSVs citados. Nenhum binário de terceiros
está versionado como motor ou compilador nessa árvore.

| Área | Papel e controles existentes | Pendência para o objetivo visual |
|---|---|---|
| [Raiz](../../README.md), [AGENTS](../../AGENTS.md), [.agents](../../.agents/skills/rust-wasm/SKILL.md) | Orientação, TDD, contratos de memória, ciclo móvel e perfil. O teste da skill verifica estrutura e referências. | Instruções para manutenção. Não inserir o guia inteiro no contexto do modelo. Catálogo geral agora identificado como 41 + 18. |
| [Licenças](../../NOTICE), [importados](../NOTICE.md), [cartão](../hf/README.md) | Projeto Apache-2.0, Exercism e TheAlgorithms sob MIT, avisos próprios de motor e compilador. Cartão do ajuste Coder em inglês. | Preservar atribuição por fonte e registrar licenças de novos repertórios. Rever o cartão antes de divulgar uma nova base. Não houve auditoria jurídica de releases. |
| [Toolchain](../../agente-toolchain/) e [wllama](../../agente-wllama/) | Receitas de build a partir de commits fixos, licenças, perfil Wasm, comparação com pacote npm. Testes de perfil, licenças e [pins](../tests/wllama-pin-sync.test.mjs). | Confirmar bytes de cada release e custo do carregamento no aparelho. Não reconstruí binários. |
| [Workflows](../../.github/workflows/) | CI em PR/main, medição, treino, compilador, motor e envio ao Hugging Face. CI verifica sintaxe, geradores, testes e 3.980 códigos arquivados. | Medição por URL não exige hash prévio como a de release. Playwright global varia. Separar permissão de publicação do treino e validar em navegador antes de promover. |
| [Dados](../data/), [treino](../train/) | 25 arquivos de dados, sementes, mutações, importação, variantes, composição, reparo real, incrementos e saídas. Geradores e testes Python cobrem regras e mapeamento. | Manifesto por família, idioma, origem e fórmula. Bloquear duplicatas entre divisões antes de gerar reparos. |
| [Prompt](../prompt.mjs), [receitas](../recipes.mjs), [catálogo](../tasks.mjs), [extensão](../tasks2.mjs) | Escrita e reparo com prefixo, seleção opcional, referências, funções e tiles. Testes de cercas, piloto e invariantes. | O erro de imagem genérico não explica direção, máscara ou ritmo. Medir o valor do diagnóstico específico em separado. |
| [CLI](../run.mjs), [laboratório](../lab.html), [servidor](../serve.mjs), [auditor](../wasm-audit.mjs) | Loopback, isolamento de origem, worker de tile com 3 s, memória compartilhada limitada a 4.096 páginas, ponteiro checado e cópia de quadros quando solicitada. Testes de contratos e crescimento. | A ponte admite stubs em imports desconhecidos. Exigir lista explícita no futuro emissor. Fixtures de ABI, OPFS, WebGPU e JSPI não medem dispositivos. |
| [Proveniência](../PROVENIENCIA.md), [comparação](../compare.mjs), [resultados](./) | 141 arquivos de resultados. Hash incremental, respostas HTTP do motor, manifesto do compilador, seeds por chamada e testes de pares. | Preservar desconhecidos. Cache de partes em [fetch-site](../fetch-site.mjs) e hash declarado em manifesto não provam bytes carregados. Não combinar tempos de hosts distintos. |
| [Testes](../tests/), [transferência](../transfer.mjs), [retenção](../review.mjs), [visual](../visual.mjs) | Referências, mutantes, capturas em vários tempos e correlação do maior canal RGB. | Faltam pedidos abertos inéditos, julgamento humano, variação entre sementes e uso móvel continuado. |

**Fronteira com o produto.** O HTML público de [/agente/](https://outropedro.com.br/agente/)
indicava v8 Q5_0, SHA-256 `3747b48827c6d953b7ce6ff113c5573c40b5a55f9e39a98bf6ed09afe36b3c35`,
`toolchain-2026-10-19-f529863` e wllama 3.13.0. Esses identificadores conferem
com a [configuração do OutroPedro](https://github.com/onlyMeOrg/OutroPedro/blob/77856b253765847fb0c45da9641feaca2c51ef1a/src/data/site.json).
O laboratório usa [4.1.0](../package.json) com alternativa compat. O [prefixo do site](https://github.com/onlyMeOrg/OutroPedro/blob/77856b253765847fb0c45da9641feaca2c51ef1a/src/lib/agente/pedro.ts)
tem os mesmos SYS, TILE_NOTE, TILE_HEAD e TILE_TAIL. Canvas 64×48, contexto
4.096 e até 600 tokens. O [worker](https://github.com/onlyMeOrg/OutroPedro/blob/77856b253765847fb0c45da9641feaca2c51ef1a/public/agente/build-worker.js)
usa wasm32-wasip1-threads. O [sandbox do site](https://github.com/onlyMeOrg/OutroPedro/blob/77856b253765847fb0c45da9641feaca2c51ef1a/src/lib/agente/sandbox.ts)
usa iframe de origem opaca e copia RGBA. A conferência não identifica o
commit publicado nem revalida o download dos pesos.

## O que a pesquisa sustenta

- [LoRA, Hu et al.](https://arxiv.org/abs/2106.09685) fundamenta adaptar projeções
  mantendo a base congelada. [LoRA Learns Less and Forgets Less](https://arxiv.org/abs/2405.09673)
  encontrou uma troca entre adaptação e retenção em outras escalas e tarefas.
  Medir ambas aqui. Os resultados externos não explicam o caso Unicode.
- [QLoRA](https://arxiv.org/abs/2305.14314) treina adaptadores através de uma
  base congelada quantizada em 4 bits. Aqui treinamos em FP32 e quantizamos
  para GGUF depois. Separar qualidade de treino e perda da conversão.
- [phi-1](https://arxiv.org/abs/2306.11644) motiva exemplos didáticos e exercícios
  verificados, em pré-treino muito maior. [CodeRL](https://arxiv.org/abs/2207.01780)
  usa sinais de execução e crítica aprendida. Testar primeiro feedback visual
  determinístico, sem presumir ganho de SFT nem introduzir aprendizado por reforço.
- [DreamCoder](https://arxiv.org/abs/2006.08381) explora abstrações reutilizáveis.
  [PICARD](https://aclanthology.org/2021.emnlp-main.779/) restringe decodificação
  incremental em SQL. São razões para testar uma linguagem composicional.
  Um validador após a geração é uma intervenção diferente. Nenhum dos estudos
  demonstra preferência estética para este agente.
- [CheckList](https://aclanthology.org/2020.acl-main.442/) fundamenta combinar
  testes mínimos, invariância e mudança direcional. Aplicação local proposta
  abaixo, sem tratar a mesma pergunta traduzida como habilidade nova.

## Próxima decisão experimental

**P0 · Validar a régua antes de avaliar modelos.** O [teste diagnóstico](../tests/visual-limits.test.mjs)
reproduz duas falhas de sensibilidade do #41. Uma fase cinco vezes mais rápida
na Maré preserva todos os pixels em 0, 250, 500, 750 e 1.000 ms. Em 137 e
419 ms mudam 3.063 e 3.060 pixels (correlações dos campos −0,307 e −0,473).
Trocar vermelho por verde apenas no fim mantém a métrica de fechamento em zero,
mas muda 2.963 pixels, ou 2.883 acima de dois níveis por canal. A troca
consistente da paleta fecha o ciclo. Preservar o placar histórico e usar
Maré apenas em desenvolvimento.

Na próxima versão, amostrar entre quartos de período e além do primeiro ciclo.
Exigir ritmo quando especificado e comparar canais RGBA no fechamento quando
o pedido exigir ciclo contínuo. Preservar variações globais permitidas.
Copiar cada frame antes da próxima chamada. Incluir controles congelados,
alfa trocado, último quadro correto, deslocamento por um pixel e crescimento
de memória. Exigir que todos os controles definidos passem ou falhem como
previsto antes de congelar a métrica.

**P1 · Isolar planejamento de implementação sem treinar.** Proposta de
desenvolvimento, ainda sem emissor implementado.

| Intenção de exemplo | Relação matemática | Mudança esperada e reparo |
|---|---|---|
| “Uma cortina de luz respira” / “A curtain of light breathes” | `y₀ + A sin(kx + φ(t))` | Dobrar A altera a excursão, dobrar k aumenta as cristas. Corrigir amplitude saturada sem mudar a velocidade. |
| “Uma flor abre devagar” / “A flower slowly opens” | `r < R(t) + a cos(nθ)` | Variar n altera pétalas. Se o centro salta, corrigir coordenadas antes de escolher cores. |
| “Halo de vidro” / “Glass halo” | `d = abs(length(p) − R)`, queda suave em d | Alargar a transição sem aumentar o raio. Reparar borda serrilhada preservando silhueta. |
| “Duas fontes se cruzam” / “Two sources cross” | soma de ondas com distâncias independentes e paleta contínua | Mudar fase desloca franjas. Corrigir saturação antes de trocar a paleta. |

Esses exemplos são públicos e pertencem ao desenvolvimento. Reservar outras
composições antes de escrever exercícios. Registrar árvore de operações,
família, proveniência, intenção, idioma, semente e hash de solução. Agrupar
traduções, variantes, mutantes e reparos com o original. Separar treino,
validação de parâmetros e teste cego por família e combinação. Bloquear
soluções iguais e revisar assinaturas estruturais próximas. Para cada
primitiva variar um parâmetro, produzir referência e mutante e exigir um
reparo verificado. Alternar paletas e evitar respostas com o mesmo esqueleto
quando houver outra construção coerente.

1. Primeiro renderizar planos escritos à mão. Usar coordenadas e tempo
   com unidades, escalares finitos, campos, transformações, máscaras,
   paletas e composição tipada. Permitir combinar operações, sem catálogo
   de cenas prontas. Validar domínio, profundidade, custo por pixel e
   tamanho. Emitir Rust por nós permitidos, sem trechos arbitrários. Núcleo
   puro com `forbid(unsafe_code)`, ABI mínima separada, índices verificados
   e buffer reaproveitado. Rodar apenas no sandbox. Rejeitar planos inválidos
   e contabilizá-los. Registrar pedidos que a linguagem não consegue expressar.
2. Congelar quatro famílias inéditas, dois pedidos por família (um guiado,
   outro aberto sem fórmula), PT/EN e duas sementes. Cruzar **Rust livre**
   e **plano + emissor** sobre o mesmo GGUF, 32 pares e 64 gerações.
   Mesma intenção em cada par, instrução de saída distinta e registrada,
   sem receitas, uma chamada, 0,3, 4.096/600, mesmo compilador e runtime.
   Contrabalançar AB/BA e idioma. Registrar seed efetiva e hashes de
   prompts, ordem e artefatos. Não usar apenas a semente nominal.
3. Medir plano válido, compilação inicial e final, execução, contrato de
   memória e intenção por família. Separar relação matemática, movimento e
   liberdade de cor. Mostrar os dois resultados em ordem aleatória, sem
   rótulo, a três avaliadores, permitindo empate. Registrar legibilidade,
   beleza e aderência separadamente. Reportar falhas do total e preferência
   entre pares renderizados. Comparar diversidade de forma, composição e
   trajetória entre sementes, descontando trocas de cor.
4. **Critério proposto antes da coleta** — avançar se houver ao menos quatro
   ganhos líquidos de intenção em 32 pares, saldo positivo em três famílias,
   inclusive ganho em pedidos abertos, zero violação de contrato e nenhuma
   queda de diversidade ou de preferência majoritária nos pares avaliáveis.
   Sem pares suficientes para julgamento, declarar inconclusivo. É uma
   triagem. Validar em famílias cegas novas antes de promover. Se ambos
   falharem na intenção, revisar a representação e os dados. Se apenas Rust
   falhar, priorizar o emissor.

**P2 · Só depois experimentar ajuste.** Repetir a interface escolhida com
Coder e Qwen3 crus e ajustados em condições pareadas, mesmo Q5 e templates
explicitados. Isolar em rodadas distintas feedback visual específico versus
mensagem genérica e mistura com versus sem replay. Igualar ordem, exemplos,
orçamento de tokens, otimizador e taxa entre bases, registrando diferenças
inevitáveis. Fixar o passo de avaliação com antecedência e preservar controles
de Unicode e ABI. Separar avaliação antes e depois da quantização. Se houver
iteração, reservar nova avaliação final. Não aumentar posto, épocas ou porte
até localizar o gargalo.

**Custo de referência no Mac.** No #39, 815 passos levaram 3.074 e 4.561 s
de CPU. No braço gráfico do #41, 16 passos levaram 76 e 173 s. As quatro
condições somaram 400,378 s para 16 gerações. A mesma média daria cerca
de 27 min para 64 saídas, só de geração. Uma linguagem curta pode mudar
esse custo. O maior RSS amostrado de um renderizador foi 2.061.600 KiB
nesse braço. Não representa o processo inteiro. Antes de uma decisão de
produto, medir no Flip7 download frio e cache, tempo até primeiro token e
primeiro quadro, latência por frame, pressão de memória, aquecimento e
retomada após segundo plano. Sem validação física nesta auditoria.
