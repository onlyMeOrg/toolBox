# Copiar uma letra e selecionar uma posição

O Qwen3 ajustado passou de 1/3 para 3/3 na cópia em inglês com o prefixo
nativo sem raciocínio. Na escolha por posição, tanto ele quanto o Coder
acertaram apenas o par cuja resposta era A. **Suspender a comparação de
equações por letras** até validar a escolha por posição em ambos os idiomas.
O [resultado do #45](mapping.md) permanece como medido.

## O que mudou na cópia

Reutilizamos os [três pedidos do #45](../data/mapping.mjs). Em cada par do
Qwen3, acrescentamos apenas `<think>\n\n</think>\n\n` imediatamente após
`<|im_start|>assistant\n`. São 19 bytes e quatro tokens adicionais
`[151667,271,151668,271]`. Para A e C, o ChatML comum veio primeiro. Para B,
a ordem foi inversa. O controle Coder usou somente o ChatML comum.

| Ajuste Q5_0 do #39 | Respostas para A, B, C | Acertos | Entrada por pedido |
|---|---|---:|---:|
| Qwen3-0.6B comum | A, A, A | 1/3 | 24 tokens |
| Qwen3-0.6B com prefixo | A, B, C | 3/3 | 28 tokens |
| Qwen2.5-Coder-0.5B comum | A, B, C | 3/3 | 24 tokens |

Antes de gerar, consultamos `tokenize` com `parseSpecial` e `withPieces`
ativos. Nos dois modelos, A/B/C isolados têm IDs 32/33/34. Com espaço
inicial têm IDs 362/425/356. Uma quebra inicial usa 198 seguido do ID
isolado. Todos os textos retornados tinham um byte, 65, 66 ou 67. Em cada
chamada o motor informou dois tokens de saída e término `stop`. Não há
remoção de espaços. Como a cópia nativa passou, o braço de três tokens
com e sem espaço opcional e saída livre ficou sem execução.

## Escolha direta por posição

Exigimos três cópias exatas com término e uso de tokens verificados para
avançar. Usamos o prefixo que passou para cada modelo. Dentro de cada par,
a lista e a semente são iguais em PT e EN. Alternamos o idioma inicial.

| Pedido | Lista | Semente | Correta | Qwen3 PT / EN | Coder PT / EN |
|---|---|---:|---|---|---|
| Primeira | A B C | 7102 | A | A / A | A / A |
| Segunda | B C A | 7103 | C | A / A | C / A |
| Terceira | C A B | 7104 | B | A / A | C / A |

O Qwen3 acertou 1/3 em cada idioma. O Coder acertou 2/3 em PT e 1/3 em EN.
Escolher sempre A também resolve 1/3 dos pares. Cada posição foi avaliada
em uma única lista com uma única semente. Isso não permite separar posição,
letra, ordem e semente, comparar idiomas em geral ou atribuir o resultado à
capacidade matemática. A cópia em PT ainda não foi medida.

## Reprodução

[Qwen3](letters-qwen3.json) · [Coder](letters-coder.json) ·
[Protocolo](../letter-format.mjs) · [Testes](../tests/letter-format.test.mjs)

O [executor](../check-letters.mjs) verifica os SHA-256 dos GGUFs, JS e Wasm
principal do #45. Chromium 159.0.8154.6 mudo desde a abertura, wllama 4.1.0,
duas threads, CPU solicitada, contexto 4.096. Usamos `createCompletion` com
prompt pronto, temperatura 0,3, gramática `root ::= [ABC]` e limite de dois
tokens. A semente efetiva na API foi 7002 nas cópias e a da tabela nas
posições. O carregamento não define semente global, que nessa versão teria
precedência. Não observamos estado interno do gerador aleatório nem coletamos
logprobs. Os arquivos guardam bytes, IDs, peças, chamadas na ordem real,
término e uso. Os testes reproduzem o protocolo sobre esses registros sem
inferência em CI.

Em `agente-lab`, com dependências locais e `AGENTE_MODELS` apontando para os
dois arquivos ajustados do #39, executar em série.

```sh
node --test tests/letter-format.test.mjs
node check-letters.mjs
node check-letters.mjs --coder
```

**Próximo controle proposto.** Fixar a lista e a semente enquanto varia a
posição, depois permutar a lista mantendo a posição. Verificar também a
cópia em PT. Exigir todos os pares corretos antes de usar escolhas por letra
para decidir sobre contexto ou treino. Este ensaio não executou tarefas
visuais, treinamento ou mudanças no Agente publicado.
