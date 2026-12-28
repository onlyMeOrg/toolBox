# Um fio de luz em movimento

**O formato falhou antes de chegar ao desenho.** Os dois modelos ajustados
produziram oito planos inválidos em oito tentativas. Em Rust livre, quatro
das oito respostas compilaram e nenhuma descreveu o fio pedido. As duas
referências manuais passaram pelo emissor, compilador e avaliador.
A próxima decisão é testar a comunicação do plano em desenvolvimento.
Adiar outro ajuste e a escolha da base.

[Protocolo congelado antes da primeira chamada](https://github.com/onlyMeOrg/toolBox/commit/109be0f291005fc625fa0014a8ea3a93931cdb2d)
· [Métricas, controles, planos e hashes](curves.json)
· [Auditoria e método proposto](auditoria-visual.md)

## Primeiro, testar a régua

- Nos quatro reparos gráficos `wrong` do [#41](../data/equations.mjs),
  [uma regra sem modelo](../data/contrast.mjs) extraiu `k` do pedido e
  substituiu só a constante no código defeituoso. Acertou **4/4** no
  avaliador exato em Chromium. Todos cresciam (0,10 → 0,32, 3 → 7, 1 → 8
  e 0,05 → 0,26). O resultado mostra que a tarefa admitia esse atalho.
  Não sabemos se os modelos o usaram.
- Nos doze contrastes de desenvolvimento, **0/12** para a mesma regra.
  Em cada família há aumento e redução sem valor de destino no enunciado,
  além de inversão de luz com o parâmetro já correto. As soluções de
  referência passaram. O valor anterior continua visível na tentativa.
  O teste exato separa o mutante da referência. Outros valores também
  podem atender a uma direção aberta, então esses exemplos não devem
  classificar a criatividade de um modelo.
- Na Lanterna, `0,40 + 0,60 L` passou na régua histórica, com correlação
  mínima 0,999995 e contraste 0,596. Todas as 11.555 amostras fora da flor
  subiram para 102/255. A régua experimental permite até 1% da máscara
  externa acima de 64 por quadro. Ela rejeitou esse caso e aceitou o fundo
  escuro colorido com troca global de matiz. Os limites são heurísticos.
  A máscara só vale para a Lanterna, cujo pedido exige escuridão externa.
  Maré preserva liberdade de fundo. [Testes](../tests/contrast.test.mjs).
  A medição da máscara usa campos sintéticos no avaliador real. Os reparos
  passaram pelo compilador e pelo sandbox. Mantivemos intactos os placares
  e o avaliador original do #41.

## Duas interfaces, uma família

[Ponte quente e rede fria](../curves.mjs), cada uma em PT-BR e EN, sem
equações no pedido. A ponte sobe no centro e a rede desce. O fio deve
atravessar o quadro e flutuar junto em um ciclo de um segundo. São quatro
pares por modelo e **uma família**. O ensaio testa viabilidade da interface.
Não mede generalização nem substitui o conjunto cego proposto na auditoria.

- Rust usa o prefixo do laboratório. O plano usa um prefixo JSON e instruções
  próprias, em inglês. Uma linha de oito inteiros limita curvatura quadrática,
  dobra angular, ondulação, amplitude vertical, espessura e RGB. O validador
  rejeita comprimento, tipos e limites inválidos. Sem corrigir, preencher ou
  recortar valores. Só os inteiros validados entram no emissor. A função
  de cor tem `forbid(unsafe_code)`. O invólucro segue a ABI existente de
  inicialização única em 64×48, buffer reaproveitado e cópia pelo host.
  O plano fornece a estrutura de um fio e a periodicidade de antemão.
  Portanto as interfaces diferem em suporte, formato e tokens de contexto.
- Mesmos pedidos e seeds 6002–6005 por par, ordem Rust/plano, plano/Rust,
  plano/Rust, Rust/plano. Uma chamada a 0,3, sem receita ou reparo,
  até 600 tokens em 4.096, CPU solicitada com duas threads. Coder primeiro,
  depois Qwen3. Modelos Q5_0 do [#39](base-parity.md), sem incrementos.
  Mesmos hashes dos prompts, motor wllama 4.1.0 principal, worker e manifesto
  de compilação. Backend efetivo e hardware específico ausentes no registro.
- O avaliador usa quadros copiados em 0, 137, 250, 419, 500, 750 e 1.000 ms,
  com crescimento da memória antes do último. Exige um único segmento
  luminoso por coluna, pouca diferença entre colunas vizinhas, curvatura
  mínima de quatro pixels para o lado pedido, fundo escuro, dominante de
  cor, alfa, deslocamento de pelo menos cinco pixels e fechamento RGBA.
  A distância vertical acumulada limita oscilações extras. As referências
  passaram com excursão de dez pixels. Inversão do arco e imobilidade foram
  rejeitadas nos dois casos. O teste de cinco ciclos falhou como esperado.
  A régua usa vermelho versus azul como aproximação de quente versus frio.
  Não mede beleza nem exclui todo aliasing.

| Base e saída | Planos válidos | Compilaram | Intenção atendida | Entrada / saída em tokens | Geração total |
|---|---:|---:|---:|---:|---:|
| Coder, Rust | — | 2/4 | 0/4 | 1.680 / 632 | 31,287 s |
| Coder, plano | 0/4 | sem tentativa | 0/4 | 752 / 100 | 6,052 s |
| Qwen3, Rust | — | 2/4 | 0/4 | 1.680 / 695 | 49,652 s |
| Qwen3, plano | 0/4 | sem tentativa | 0/4 | 752 / 79 | 7,919 s |

O Coder devolveu três vetores de quatro elementos e um de oito fora dos
limites. O Qwen3 produziu oito elementos por pedido, duas vezes com largura
zero e duas vezes com deslocamento 255. Não há fallback. Em Rust, três
E0308 e um E0433. As quatro imagens executáveis falharam na continuidade
ou espessura do fio por coluna. As cargas foram de 1.171 e 1.550 ms.
Respostas inválidas curtas não demonstram economia para gerar arte válida.
Sem comparação estética, medição de RSS, TTFT ou Flip7 nesta rodada.

## Corpus experimental separado

O [corpus](../data/intent-corpus.mjs) associa pedidos bilíngues, campos
matemáticos, código e diagnóstico de imagem. O laboratório aprovou **8/8**
referências e rejeitou **8/8** mutantes congelados ou com luz invertida.
Cada família tem duas variações. A associação da paleta à variação permite
avaliar imagens, mas confunde o efeito isolado do parâmetro. Contrabalançar
cores antes de usá-las em um ensaio de preferência.

| Divisão | Famílias | Uso |
|---|---|---|
| Candidatos | Espirais e dobras parabólicas | 4 soluções, 2 idiomas, escrita e reparo. Nenhum exemplo foi treinado. |
| Desenvolvimento | Trama de diagonais | Ajustar diagnóstico e verificar direção. |
| Reserva pública | Ondas em janela orbital | Verificar composição. Já tem referências expostas e não serve como teste cego final. |

Asserções mantêm traduções e mutantes na mesma divisão e comparam programas
com os estudos e composições do #41. O cruzamento adicional das quatro
soluções candidatas com os exemplos do v8 e da main auditada não achou
igualdade normalizada nem após substituir sequências numéricas. Há
primitivas compartilhadas, inclusive parábolas. A contagem não prova
independência semântica.

`candidateExamples()` produz só o orçamento das 16 linhas candidatas.
Nos dois tokenizadores locais do #39, 12.402 tokens, 2.740 de resposta,
máximo de 1.008 no total e 174 de resposta. SHA-256 do JSON Python dos
pares de IDs em ordem de emissão, com separadores padrão,
`ce95ecbcd66267b900050d68b7bc03d4ab4d83ffe2fd557920ed40f016543338`.
São exemplos de Rust, sem demonstrações de planos. Não estão em `data/out`
nem prontos para o treinador que exige quatro reparos de compilação.

## Repetição e próxima decisão

Em `agente-lab/` com dependências, compilador e modelos locais já preparados,
execute um comando por vez. O navegador começa mudo.

```sh
node check-transfer.mjs --contrasts
node check-transfer.mjs --curves
node check-transfer.mjs --intent
node run.mjs --model q2-tuned-q5.gguf --curves --cpu --calls 1 --temp 0.3 --seed 6 --out runs/curve2.json
node run.mjs --model q3-tuned-q5.gguf --curves --cpu --calls 1 --temp 0.3 --seed 6 --out runs/curve3.json
```

O relatório preserva os planos, os hashes das saídas, os tempos e as etapas.
Os JSONs brutos ficaram locais. Depois de isolar a seleção da CLI,
reapresentei as 16 saídas ao laboratório em Chromium. Prompts, seeds,
hashes das respostas, estágios e diagnósticos coincidiram sem nova geração.

1. Verificar em desenvolvimento o mesmo pedido com um exemplo de formato
   sem solução da tarefa. Em outro braço, validar geração restrita se houver
   suporte local. Medir separadamente sintaxe, intervalos e intenção.
   Antes de novo treino, exigir pelo menos 3/4 planos válidos por modelo,
   execução das referências e ganho visual em pelo menos um par sem perdas.
   Esse corte é proposto para triagem futura. Ele não escolhe um vencedor.
2. Congelar famílias inéditas e cruzar Coder cru e Qwen3 cru, depois os dois
   ajustados, com mesmo Q5_0, guardando também os deltas dentro de cada base.
   Manter prompts e seeds por caso, alternar ordem dos modelos, separar
   prefixo nativo e comum. Os dois GGUF crus pareados não estavam no cache
   de modelos. Não substituí por Q4 nem reconverti pesos. Usar novas famílias
   cegas se o protocolo mudar com os resultados.
3. Neste Mac as 16 gerações somaram 94,91 s. Repetir o mesmo tamanho nas
   quatro condições daria cerca de 190 s de geração pela média atual, sem
   contar carga e compilação. A amostra inclui planos muito curtos rejeitados.
   Os GGUFs adicionais somariam cerca de 1,07 GB decimais, além do espaço
   para converter. Com 4,3 GiB livres, adiar essa etapa. Os 16 passos do
   braço gráfico anterior levaram 76 e 173 s por base. Não há medição de
   treino deste corpus. Nenhum processo ficou treinando.
