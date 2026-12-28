# A resposta muda quando muda a equação?

**Em seis pares de desenvolvimento por condição, nenhum dos dois modelos
ajustados acertou um par completo.** Ambos devolveram A em todas as 30
chamadas. A ficha curta não mudou nenhuma resposta. Antes de treinar,
vale separar dificuldade com a interface de escolha e compreensão visual.

[Dados, tempos e hashes](mapping.json) · [Plano e fichas](../data/mapping.mjs) ·
[Verificação de pixels](../data/render-mapping.mjs) · [Testes](../tests/mapping.test.mjs)

## O atalho do Atlas

Uma regra feita depois de conhecer as quatro famílias leu só a primeira
linha do pedido e as alternativas. Escolheu extremos por palavras do pedido,
comparou canais para quente/frio e tratou a pulsação única separadamente.
Acertou os 16 parâmetros do [Atlas](atlas.md). Isso mostra uma limitação da
tarefa. O controle não avaliou a explicação e não informa que estratégia um
modelo usaria. No Atlas a posição correta A/B/C ocorria 4/3/1 vezes em PT e
1/3/4 em EN. O material original ficou intacto.

## O que mudou no diagnóstico

Mantivemos pedido, opções, ordem, idioma e semente dentro de cada par.
Apenas o mapeamento na equação mudou. Exigimos os dois membros corretos.
Cada posição é correta uma vez por idioma em cada mapeamento. Os seis
blocos representam três famílias com duas versões linguísticas.

| Intenção | Mapeamento direto → alternativo | Escolha correta | Verificação nos pixels |
|---|---|---|---|
| Vela aberta à direita | a(v² − 180) → −a(v² − 180), mesmo balanço | +0,04 → −0,04 | pontas 20,23 px à direita do centro, oscilação de 4 px |
| Pérola com menor balanço | A sen(p) → (27 − A) sen(p) | 6 → 21 | percurso de 12 px contra 42 px, um ciclo e mesmo raio |
| Reparar a trama, aproximando as faixas | diferença de fase proporcional a b → 8 − b | 6 → 2 | seis faixas e deriva de um pixel a cada 125 ms |

A trama é uma composição nova deste diagnóstico. A multiplicação de duas
grades de cossenos cria um batimento. A média horizontal remove a portadora,
permitindo medir a frequência vertical. A referência JS usa quadrados de
cossenos de meio ângulo. O Rust usa o produto direto. As fichas curtas
derivam dos conceitos de [arco e onda](../data/visual-library.mjs), sem
valores, cores ou exemplos resolvidos. Seleção manual por família, sem
testar a capacidade de recuperar uma ficha automaticamente.

O sandbox compilou todas as alternativas antecipadamente, sem interpolar
texto do modelo. Foram 18 programas × 9 instantes de 0 a 1.000 ms,
64 × 48, RGBA copiado por chamada, crescimento de memória antes do último
quadro. Nenhum pixel fora da tolerância de um nível RGB, alfa 255 e
fechamento exato. Seis escolhas satisfizeram o pedido, as outras doze
falharam. Os testes também rejeitam ignorar a inversão e congelar o tempo.
Essas medições validam as escolhas oferecidas. O modelo só produziu letras.

## Medição local

[Ensaio a2b471e](https://github.com/onlyMeOrg/toolBox/commit/a2b471e7027f5f273d84f32de4d47f882de79b3d)
com os dois ajustes Q5_0 do [#39](base-parity.md), Coder antes do Qwen3.
ChatML comum, wllama 4.1.0 principal, Chromium, CPU solicitada, duas threads,
contexto 4.096, temperatura 0,3, uma tentativa, sem receitas ou demonstração.
Gramática de uma letra A/B/C com limite de dois tokens. Sementes 7002 a 7007,
uma por bloco, idênticas entre condições e modelos. Rodízio da ordem dos
braços e inversão da ordem dos membros em três dos seis blocos.

| Condição | Chamadas por modelo | Acertos individuais por modelo | Pares por modelo | Tokens entrada/saída | Geração Coder / Qwen3 |
|---|---:|---:|---:|---:|---:|
| Sem equação | 6 | 4/12 | 0/6 | 480/12 | 2,785 / 3,876 s |
| Equação | 12 | 4/12 | 0/6 | 1.222/24 | 6,966 / 9,795 s |
| Equação e ficha | 12 | 4/12 | 0/6 | 1.552/24 | 8,702 / 12,094 s |

Sem equação, os dois pedidos são idênticos. Uma resposta é aplicada às
duas chaves, portanto zero pares é garantido por construção. Nas duas
condições informativas houve 24/24 letras válidas por modelo e 0/2 pares
por família em cada condição. A ficha acrescentou 330 tokens no total.
O ensaio offline com os dois tokenizadores do #39 produziu IDs idênticos,
3.254 tokens de entrada por modelo, máximo 169 por chamada, em acordo com
a contagem do motor. Cargas de 1,178 e 1,548 s. Tempos descritivos em uma
rodada, sem medir memória de pico, celular ou preferência humana.

[Controle posterior b7ec036](https://github.com/onlyMeOrg/toolBox/commit/b7ec03608ea7268d0771e024848bedb58d3c49ea)
em inglês, mesma gramática e semente 7002. Pedimos apenas a cópia de A, B
e C. O Coder respondeu A/B/C e o Qwen3 A/A/A. O caminho do Coder permite as
três saídas. No Qwen3 ainda precisamos separar formato de conversa,
amostragem e comportamento do ajuste. Não há base para inferir que um
modelo entende melhor matemática, descartar o contexto ou atribuir a falha
ao tamanho da rede. As versões cruas equivalentes não estavam nas pastas
locais de modelos. Não houve download, treino ou mudança do produto.

## Como repetir

No laboratório com dependências locais, compilador e AGENTE_MODELS já
configurados, use uma pasta runs vazia para esta rodada.

```sh
mkdir -p runs
node --test tests/mapping.test.mjs
node check-transfer.mjs --mapping > runs/frames.json
for mode in mapping mapping-probe; do
  for model in q2 q3; do
    node run.mjs --model "$model-tuned-q5.gguf" --"$mode" --calls 1 --cpu --seed 7 --temp 0.3 --out "runs/$model-$mode.json"
  done
done
node mapping-report.mjs runs/frames.json runs/q2-mapping.json runs/q3-mapping.json runs/q2-mapping-probe.json runs/q3-mapping-probe.json
```

## Antes do próximo treino

1. Validar cópia de todas as letras e seleção explícita por posição em
   PT/EN, com permutações. Isolar prefixo nativo do Qwen3 e interface comum.
   Exigir controle perfeito em ambos antes de interpretar escolhas. Persistindo
   a resposta constante, inspecionar o caminho de inferência antes de ajustar.
2. Quando houver os dois GGUFs crus Q5_0 equivalentes, comparar cru com cru
   e ajustado com ajustado. Fixar runtime, contexto, sementes, ordem e orçamento.
   Alternar modelos entre rodadas. Separar o efeito da ficha do efeito do treino.
   Medir pares, mudanças corretas e regressões por família. Usar explicações
   em uma tarefa separada, julgando mecanismo e propriedade preservada.
3. As [reservas do Atlas](../data/visual-reserve.json) são públicas.
   [Ecos e prisma](../data/mapping-reserve.json) foram reservados antes da
   implementação em 7a8910d, fora do treino e do piloto. O teste rejeita
   colisões de família, gerador, semântica declarada ou texto normalizado.
   Isso não garante ausência de equivalência matemática em outros dados.
   Para a decisão final, reservar outras famílias inéditas e fechadas por
   revisão independente, incluindo composições livres sem equação fornecida.
4. Somente após autorização específica, testar currículo curto de escrita
   e reparo com retenção, mesmos exemplos, ordem, seed, passos, LoRA e taxa
   nas duas bases. Comparar com os checkpoints anteriores. Exigir ganho líquido
   de intenção em famílias novas nas duas bases sem perda nos controles de
   cor, movimento, Unicode e ABI. Avaliar beleza e diversidade em revisão humana
   pareada e medir memória e latência no Flip7 antes de qualquer adoção.
