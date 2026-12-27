# Laboratório de equações visuais

## Ensaio independente

O objetivo é traduzir intenção em imagem. O programa deve produzir uma forma
legível, com movimento e cor coerentes com a equação. A compilação é apenas
uma etapa. Resultados de funções e reparos ficam no [ensaio de retenção](review.md).

Congelei duas composições fora dos exemplos do incremento gráfico. A primeira
combina propagação radial e deslocamento senoidal do centro. A segunda
recorta bandas em movimento pela silhueta de uma flor polar. São combinações
novas neste currículo. As primitivas aparecem em outras tarefas e no v8.
O pedido fornece a equação e a intenção, e deixa o matiz livre. A medição
avalia implementação e composição guiadas. Não mede invenção da equação
a partir de uma frase sem pistas.

- Parear cada base do #39 com uma continuação de 16 passos exclusivamente
  gráficos, taxa 0,00002 e o mesmo restante do protocolo. Sem escolha pelo
  placar do ensaio anterior. Avaliar somente o último passo, duas línguas,
  semente nominal 5 e uma tentativa por pedido. Quatro pedidos por modelo.
- Separar compilação direta, compilação após ajuda automática, execução e
  intenção. Para intenção, conferir os cinco quadros em 0, 250, 500, 750 e
  1000 ms. Alfa 255 e maior canal RGB normalizado como aproximação de luz.
  Exigir correlação espacial mínima 0,85 por quadro, correlação das diferenças
  temporais 0,75, amplitude de luz mínima 0,5 e erro médio de fechamento
  do ciclo até 0,03. O limite de fechamento usa apenas luz.
- Testar referências, troca de paleta, eixo trocado, animação congelada,
  quadro ausente e alfa inválido. Um filtro numérico não julga beleza.
  Inspecionar as referências renderizadas e separar as saídas do modelo.
  Para uma exploração artística posterior, comparar também leituras sem
  fórmula explícita e fazer uma escolha humana às cegas entre variações.

## Resultado

**Os 16 programas gerados falharam na compilação.** Nenhum atingiu a
avaliação de luz e movimento. Os campos visuais vazios no [CSV](equations.csv)
indicam ausência de imagem. Não há base para um julgamento estético das saídas.
As referências abaixo são autorais e foram renderizadas pelo Wasm.

[Galeria interativa](gallery.html) · [Proveniência e hashes](equations-evidence.json)
· [Equações e mutações](../data/equations.mjs) · [Composições](../visual.mjs)

Para abrir a galeria localmente, mantenha `gallery.html` e `equations.png`
na mesma pasta. O painel grande recalcula a equação em JavaScript. As quatro
miniaturas usam quadros reais e não mudam de paleta quando o painel muda.

![Referências Wasm, cinco instantes por linha](equations.png)

Da esquerda para a direita, as colunas representam 0, 250, 500, 750 e 1000 ms.
Em cada par, apenas k muda e a paleta é mantida para tornar o efeito legível.

| Linhas | Estudo | Parâmetro | Leitura visual |
|---|---|---|---|
| 1–2 | Faixas | frequência 0,10 → 0,32 | As cristas se aproximam sem aumentar os seis pixels de amplitude. |
| 3–4 | Roseta | 3 → 7 pétalas | A fase gira a figura. A borda fina de sete pétalas perde continuidade em 64 × 48. |
| 5–6 | Losango | decaimento 1 → 8 | A linha estreita vira um halo, com menos contraste no interior. |
| 7–8 | Interferência | inclinação 0,05 → 0,26 | A segunda onda deixa de acompanhar a primeira e produz ilhas diagonais de luz. |
| 9–10 | Maré e Lanterna | composições reservadas | O centro dos anéis oscila. As faixas sobem dentro da silhueta fixa da flor. |

Cada estudo tem pedido em PT e EN. Um idioma pede a escrita, o outro o
reparo, alternando a direção conforme o valor de k. O conjunto associa
fórmula, descrição do efeito e código, mas idioma, tarefa e valor de k
ficam parcialmente associados. Não comparar qualidade por idioma nesse
treino. As quatro duplas usam paletas distintas. Um próximo teste poderia
variar também a paleta dentro do mesmo par.

Verifiquei os oito programas em cinco instantes, com todos os pixels e
canais conferidos contra a equação JS (tolerância de 1,1 unidade por canal
RGB, alfa exato). Trocar k pelo outro valor de cada par falhou no verificador.
Quatro tentativas com tipos misturados foram rejeitadas pelo compilador.
As duas composições de referência passaram e suas versões paradas falharam.
Os testes Node cobrem troca de canais preservando luz, eixos transpostos,
campo constante, fase congelada, alfa e quadro ausente.

Os prompts e respostas do incremento têm os mesmos IDs de tokens nas duas
bases, 16390 no total e 4232 supervisionados. O maior exemplo tem 1293.
Para respeitar o limite de 1300, retirei da tentativa defeituosa somente o
comentário de intenção repetido. Os pixels das referências ficaram idênticos.
O Coder levou 76,22 s de treinamento e o Qwen3 172,65 s. Ambos completaram
os 16 passos. As duas continuações partiram diretamente do #39 e usam os
mesmos tipos de tensor e tamanhos Q5_0 do [ensaio de retenção](review.md).
Não são uma continuação dos braços standard ou low.

| Condição | Compilações diretas / finais | Acertos Maré / Lanterna | Tokens de saída | Geração em s | Pico de renderizador em KiB |
|---|---|---|---:|---:|---:|
| Coder #39 | 0 / 0 | 0 / 0 | 1087 | 55,553 | 1862144 |
| Coder gráfico | 0 / 0 | 0 / 0 | 1351 | 75,897 | 1877472 |
| Qwen3 #39 | 0 / 0 | 0 / 0 | 1328 | 121,266 | 2015984 |
| Qwen3 gráfico | 0 / 0 | 0 / 0 | 1869 | 147,662 | 2061600 |

Foram 1869 tokens de entrada por condição e quatro tentativas em cada linha.
Cada combinação idioma e composição teve uma semente efetiva fixa entre
5002 e 5005. Nenhum ganho ou perda de acertos. O limite de 600 tokens
foi atingido em um pedido antes dos ajustes e em três depois. Vi traduções
literais como `2π` em Rust, importações repetidas de seno, erros de tipos e
expansões repetitivas. O tempo observado inclui variação de carga do Mac.
O pico RSS foi amostrado como no #40. Não há teste físico no Flip7.

**Próximo teste proposto.** Separar composição e implementação. Pedir ao
modelo que escolha campos, transformações, parâmetros e paleta dentro de
um repertório tipado. Usar um emissor Rust pequeno e verificado para as
operações trigonométricas e o buffer. Comparar com escrita livre em novas
composições, inclusive pedidos sem equação explícita. Medir reconhecimento
da intenção, variação paramétrica e preferência visual separadamente.
Nenhum emissor ou alteração de produção faz parte deste PR.

## Repetição

Use os snapshots, adaptadores do #39 e funções Bash em [review.md](review.md)
com diretório de trabalho novo. Os comandos com ambos os GGUFs em disco são
para máquinas com espaço suficiente. Neste Mac, cada conversão nova viveu
em seu próprio diretório temporário, apenas durante a medição daquele modelo.

```bash
node check-transfer.mjs --visual "$work/studies.png" > "$work/visual.json"
for i in 2 3; do fit_local "$i" "$i-art" standard "$work/visual.json"; done
for i in 2 3; do quantize_local "$i-art"; done
measure_local --visual 5 2-tuned 3-tuned 3-art 2-art
node -p "JSON.stringify(require('./results/equations-evidence.json').models)" > "$work/models.json"
node transfer-report.mjs "$work" --visual > "$work/equations.csv"
```
