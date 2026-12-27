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
