# Como ensinar relações entre equações e imagens

O [piloto de gramática](https://github.com/onlyMeOrg/toolBox/pull/43) obteve
16 planos válidos e nenhum acerto visual. Em três pedidos o Qwen3 repetiu
a demonstração. A [auditoria](auditoria-visual.md) encontrou 387 variações
de 33 moldes entre 428 exemplos gráficos do v8. A proposta deste ensaio
é ensinar o efeito de uma edição mínima e verificar o que permanece igual.

**A evidência abaixo é do material de ensino.** Não houve inferência,
atualização de pesos, comparação de qualidade de modelos ou escolha de base.
[Manifesto, hashes e orçamento](atlas.json) · [Testes](../tests/atlas.test.mjs)

![Sequências obtidas pelo compilador do Agente. Cada par altera uma única propriedade.](atlas.png)

## O que foi verificado

As oito soluções autorais compilaram e rodaram no sandbox do laboratório.
Em 72 quadros, RGBA copiado a cada chamada, tolerância de um nível por
canal RGB e alfa 255 obrigatório. Zero pixels fora da tolerância contra
o [campo de referência em JavaScript](../data/visual-pairs.mjs).
O host cresceu a memória antes do último quadro. Todas as sequências
fecharam em RGBA. Os oito controles com a escolha oposta e os oito com
tempo congelado foram rejeitados. A figura mostra sete dos nove instantes.

Uma segunda verificação lê os pixels renderizados sem consultar a solução
para medir o efeito pedido. Os resultados são específicos destes estudos.

| Pedido | Mudança medida | Propriedade preservada |
|---|---|---|
| Esfriar a aurora | A diferença normalizada vermelho menos azul passou de +0,753 para −0,753 no quadro inicial. | Vermelho e azul permutados em todos os pixels. Campo escalar idêntico. |
| Inverter a concavidade da vela | Deslocamento das pontas em relação ao centro de +20,23 para −20,23 px no início. | Balanço horizontal de 4 px. |
| Ampliar o movimento da pérola | Percurso entre extremos de 12 para 42 px. | Um ciclo por segundo. |
| Acelerar a respiração do anel | Um para dois ciclos detectados. | Variação radial ponderada pela intensidade de 9,87 px. |

As medidas usam centros ponderados e picos amostrados. Uma mudança do
sinal RGB aqui não implica luminosidade perceptual constante. Os controles
não são uma régua universal de estética, nem cobrem todas as frequências.
Ainda falta julgamento humano cego sobre beleza e diversidade.

## Referências para consultar por intenção

[Dez fichas autorais](../data/visual-library.mjs) em português e inglês.
`lookup('pulse','pt')` devolve uma relação e uma explicação curta.
Uma chave desconhecida devolve texto vazio. As fichas são acessadas por
identificador explícito, sem tradução, busca na rede ou injeção automática.
Nenhuma entrou nos prompts da simulação. A política de seleção do #37
permanece separada.

| Contexto | Ficha e variação | Fonte consultada |
|---|---|---|
| Uma órbita menos circular | `orbit` separa semieixos e posição na trajetória. | [OpenStax, equações paramétricas](https://openstax.org/books/calculus-volume-2/pages/7-1-parametric-equations) |
| Uma silhueta com mais lobos | `polar` distingue quantidade, profundidade e rotação. | [OpenStax, coordenadas polares](https://openstax.org/books/calculus-volume-2/pages/7-3-polar-coordinates) e [WGSL](https://www.w3.org/TR/WGSL/) |
| Ondas mais próximas | `wave` separa amplitude, fase e frequência espacial. | [NIST DLMF, periodicidade](https://dlmf.nist.gov/4.14) |
| Fundir formas ou suavizar a borda | `field` combina distâncias com sinal e varia a faixa de transição. | [Frisken et al., campos de distância](https://www.merl.com/publications/TR2000-15), [Khronos, distance](https://github.com/KhronosGroup/OpenGL-Refpages/blob/main/gl4/distance.xml) e [smoothstep](https://github.com/KhronosGroup/OpenGL-Refpages/blob/main/gl4/smoothstep.xml) |
| Reflexão, rotação e reversão da abertura | `mirror`, `pivot` e `bow` distinguem dobra, centro da transformação e curvatura. | [W3C, transformações](https://www.w3.org/TR/css-transforms-1/) e [OpenStax, parametrização](https://openstax.org/books/calculus-volume-2/pages/7-1-parametric-equations) |
| Trocar cor sem confundir com clarear | `hue` e `ramp` separam matiz, luminosidade, croma e espaço de interpolação. | [W3C, CSS Color 4](https://www.w3.org/TR/css-color-4/) |
| Mudar o ritmo mantendo um ciclo contínuo | `pulse` relaciona voltas, fase e duração. | [Web Animations](https://www.w3.org/TR/web-animations-1/) e [NIST DLMF](https://dlmf.nist.gov/4.14) |

**Proveniência.** As fontes são bibliografia. Não redistribuímos textos,
código, imagens nem conjuntos de dados dessas obras. As formulações,
perguntas, implementações e imagens deste PR são próprias, sob a licença
do projeto. Os documentos W3C indicam licença permissiva de documentos
([termos](https://www.w3.org/copyright/document-license-2023/)).
As páginas Khronos informam Open Publication License 1.0. Os dois capítulos
do OpenStax informam CC BY-NC-SA. O [NIST restringe reprodução](https://dlmf.nist.gov/about/notices).
O artigo da MERL é citado apenas para leitura. As páginas externas podem
mudar e não são insumo de execução.

## Dados candidatos, isolados do treino

A [reserva](../data/visual-reserve.json) foi fixada em
[041696b](https://github.com/onlyMeOrg/toolBox/commit/041696b81bb8baa82f9401d82c72fb78044c25e1)
antes dos exemplos. Uma família de desenvolvimento e duas de avaliação,
com pedidos bilíngues, sem equações, respostas, parâmetros ou imagens
alvo. São combinações reservadas neste ensaio. Os enunciados são públicos,
portanto exigem outra amostra cega se usados para orientar ajustes.

A fatia de ensino inclui quatro famílias, duas escolhas opostas em cada,
oito soluções e 16 pedidos. Cada família contém escrita e reparo em ambos
os idiomas. A explicação deve dizer o que muda e o que se conserva.
Por exemplo, aumentar a amplitude afasta as posições extremas e mantém
a duração do ciclo. A tentativa de reparo contém o valor anterior e um
sintoma visível. Os parâmetros admissíveis incluem uma terceira alternativa.
Escolher sempre a mesma posição acertava até 7/8 escritas no primeiro
rascunho. Agora a distribuição de posições é 3/3/2 em cada modalidade.

A própria equação é dada no exercício. Isso treina a escolha de parâmetros
e a explicação de um efeito. Não demonstra invenção de uma composição
a partir de uma frase. As 16 linhas são candidatas, não exemplos
independentes de 16 habilidades. O conjunto pequeno ainda permite atalhos.

O validador agrupa família, gerador, rótulo semântico, enunciados e corpo
Rust. Compara também programas anteriores do #41 e #42. Na conferência
local adicional contra as 3.289 linhas históricas do v8 e 5.706 da
[main auditada](https://github.com/onlyMeOrg/toolBox/tree/8506908ad3bb72167eaf7dd4816808d678a129a7),
zero soluções iguais após retirar espaços e comentários de linha, inclusive
substituindo dígitos. O invólucro Rust também difere. A triagem textual
não elimina semelhanças conceituais. Oscilação, seno, anel e brilho estão
presentes na base antiga. Manter esses casos como diagnósticos.

## Simulação de treino e ablação de formato

A [simulação offline](../train/atlas_budget.py) reutiliza o ordenamento e
a codificação de `continue_lora.py` e a máscara de `train.py`, sem carregar
pesos, otimizador ou executar gradientes. A entrada do treino anterior
continua exigindo sua própria distribuição de reparos. Não passe estes
arquivos diretamente a ela. O objetivo experimental é diferente.

| Formato de saída | Tokens totais | Tokens de resposta | Maior linha | Maior resposta |
|---|---:|---:|---:|---:|
| JSON com campos nomeados | 2.847 | 502 | 233 | 42 |
| JSON posicional | 2.591 | 390 | 217 | 35 |

Nos dois tokenizadores locais do #39 os IDs coincidiram por formato.
Semente 1, mesma ordem, mesmas decisões e explicações, máscara −100
no pedido, EOS 151645 e nenhum corte nos limites de 1.300/600 tokens.
A versão posicional economizou 256 tokens totais. A contagem de respostas
também muda, portanto o custo não basta para decidir qual ensina melhor.

Para reproduzir com o compilador e dependências em cache, use uma pasta
nova em `agente-lab/`. O navegador é silenciado antes da abertura. O comando
só grava os dados candidatos depois de conferir as referências e mutantes.

```sh
mkdir -p runs
node atlas.mjs runs/atlas > runs/atlas-render.json
python3 -B train/atlas_budget.py --data runs/atlas --tokenizers "$CODER_TOKENIZER" "$QWEN3_TOKENIZER"
node --test tests/atlas.test.mjs
```

As duas variáveis apontam para os respectivos `tokenizer.json` locais,
com hashes no manifesto. As saídas grandes de trabalho ficam em `runs/`.
Os testes leves verificam os hashes dos geradores, das duas listas e da
imagem, sem precisar de navegador ou pesos.

## Antes de aprovar outro ajuste

1. Usar os mesmos pedidos e seeds nos dois modelos de instruções crus,
   depois nos dois ajustados do #39 em Q5_0. Manter runtime, compilador,
   prefixo comum, orçamento, temperatura e uma tentativa. Alternar ordem
   dos braços. Separar o prefixo nativo do Qwen3 em outra condição.
2. Medir formato nomeado versus posicional sem fichas. Depois habilitar
   somente a ficha pertinente, sem mudar o restante. Medir estrutura,
   escolha, renderização, efeito e preservação do que não foi solicitado.
   Rejeitar como ganho a simples repetição da demonstração ou o acerto
   pela posição. Registrar vitórias, perdas e empates por família.
3. Se houver autorização para treinar, usar a mesma lista, semente,
   ordem, passos, LoRA e taxa nas duas bases. Manter braços separados
   por formato e registrar os diferentes totais de rótulos. Não escolher
   checkpoint pela reserva. Conferir retenção em Unicode, funções,
   temporização e ABI. Antes de avançar, exigir ganho líquido de intenção
   nas duas bases em famílias novas e nenhuma regressão nos controles
   de retenção. Medir latência, memória e execução real no Flip7.
4. Não publicar um ajuste com base em quatro famílias. Registrar em
   revisão humana pareada se a imagem atende ao pedido, se é atraente
   e se as alternativas são visualmente distintas.
