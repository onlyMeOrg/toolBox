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
