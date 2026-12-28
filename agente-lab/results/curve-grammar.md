# Quando a curva compila e a imagem ainda erra

**A gramática resolveu os limites dos parâmetros nas 16 respostas. Nenhuma
atendeu a todos os critérios visuais.** O exemplo de formato introduziu
outra dificuldade. O Qwen3 repetiu o vetor de demonstração em três de
quatro pedidos. A recomendação é manter a gramática como controle do
laboratório e adiar treino e troca de modelo.

[Protocolo congelado](https://github.com/onlyMeOrg/toolBox/commit/0da11006c23e636f8e235df1c462cf408d5a8a72)
· [Planos, diagnósticos, tempos e hashes](curve-grammar.json)
· [Piloto anterior](curves.md)

![Quadros reais da ponte em português no sandbox Wasm](curve-bridge.png)

Cada coluna mostra o mesmo instante. As três primeiras linhas são controles
manuais. As outras quatro reproduzem no sandbox os planos registrados para
a ponte em PT-BR. O desenho do Coder sem exemplo forma um arco suave, mas
é branco e se desloca apenas quatro pixels. A régua exige pelo menos cinco.
Com o exemplo ele desenha uma reta verde estática. O Qwen3 escolhe RGB zero
sem exemplo e repete a onda verde demonstrada com o exemplo. A figura mostra
seis dos sete instantes avaliados, ampliados sem interpolação.

## O que o avaliador enxerga

Executei [12 controles](../curve-contracts.mjs) em Rust/Wasm no Chromium do
laboratório. Na régua do #42 passaram a parábola `[9,0,0,5,3,255,170,40]`
e as dobras com os dois primeiros campos trocados por `[0,9]` e `[0,18]`.
A nova avaliação aceita a parábola e rejeita ambas as dobras para o pedido
de arco suave. Quando o pedido permite qualquer perfil ou exige uma dobra,
a mesma dobra de altura 9 passa. As seis verificações históricas de
`--curves` ainda coincidem com o registro anterior.

O diagnóstico estima a altura de cada coluna pelo centro ponderado pelo maior
canal RGB. Para uma distância n, toma a média das alturas nas colunas
31−n e 32+n e desconta o centro. Orienta o sinal pela curvatura solicitada
e tira a média dos sete quadros. A razão D16/D8 resume como a curva se
afasta do centro.

| Perfil renderizado | D16/D8 | Pedido suave |
|---|---:|---|
| Parábola | 3,79 | aceita |
| Dobra de altura 9 / 18 | 2,00 / 2,00 | rejeitadas |
| Cosseno | 3,19 | aceita |
| Dobra arredondada com `hypot` | 2,81 | aceita |
| Quártica | 13,16 | aceita |

Para esta resolução e estes controles de desenvolvimento, a condição suave
pede D16 maior que 0,3 pixel, D8 não negativo e D16 acima de 2,35 vezes D8.
Uma dobra explícita pede razão de 1,8 a 2,2. Sem requisito, não se aplica
nenhum corte de perfil. Isso não mede beleza, continuidade matemática geral
ou suavidade fora do centro. Fundo luminoso, curvas assimétricas ou outras
escalas podem exigir outro critério.

O sinal da cor agora pode ser escolhido independentemente da direção do
arco. Uma ponte fria e um vale quente passaram. Temperatura oposta ao
pedido e direção invertida falharam. Vermelho menos azul permanece uma
aproximação. A condição de matiz é neutra para branco e verde puro,
que não satisfazem nenhum dos dois pedidos. Os pedidos originais continuam
pareando ponte quente e rede fria. A independência foi testada nos controles.

## O que os modelos conseguiram

Reutilizei apenas os dois modelos de instruções ajustados do #39 em Q5_0.
Na [CLI](../run.mjs), wllama 4.1.0 recebeu dois literais incompatíveis
com a mesma entrada e semente 6001. Ambos os modelos produziram `X9` e
`Y3` exatamente na ordem solicitada. Um desvio interrompe o piloto.
Essas chamadas curtas estão fora das contagens abaixo.

A [gramática](../curve-grammar.mjs) começa após o colchete do prefixo
e restringe exclusivamente o domínio dos oito inteiros. É idêntica para
todos os pedidos. Não fixa sinal da curva, movimento, temperatura ou solução.
Uma saída fora dos limites interrompe a rodada. Não há ajuste posterior,
nova tentativa ou substituição pelo exemplo.

| Saída | JSON | Oito campos | Dentro dos limites | Compilou e rodou | Pedido atendido |
|---|---:|---:|---:|---:|---:|
| Planos do #42 | 8/8 | 5/8 | 0/8 | sem tentativa | 0/8 |
| Gramática | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 |
| Gramática + exemplo | 8/8 | 8/8 | 8/8 | 8/8 | 0/8 |

Os planos atuais também falharam pelos critérios antigos. A rejeição não
decorre apenas do novo requisito de suavidade. O exemplo descreve um seno
verde parado `[0,0,-6,0,4,137,245,137]`. O Coder preservou sua cor e largura
em dois pedidos. As coincidências sugerem interferência nessa amostra.
Não há braço com exemplo sozinho nem evidência de um efeito universal.

| Base ajustada | Condição | Entrada / saída em tokens | Geração total de 4 pedidos |
|---|---|---:|---:|
| Coder | gramática | 752 / 97 | 5,830 s |
| Coder | + exemplo | 916 / 97 | 6,000 s |
| Qwen3 | gramática | 752 / 78 | 8,017 s |
| Qwen3 | + exemplo | 916 / 86 | 8,246 s |

Mesmo host, motor principal, manifesto e worker registrados no #42.
Os [testes](../tests/curve-contracts.test.mjs) conferem os hashes dos
prompts sem exemplo contra o histórico e as seeds 6002–6005 por par.
Ordem dos braços AB/BA/BA/AB. Primeiro Coder, depois Qwen3, duas threads,
CPU solicitada, temperatura 0,3, 600 tokens de saída em contexto 4.096.
As cargas levaram 1.270 e 1.609 ms. Tempos incluem variação de aquecimento.
Sem medição de memória de pico, teste móvel ou julgamento humano de beleza.
São dois pedidos bilíngues da mesma família de desenvolvimento. Não é um
novo teste cego nem uma comparação entre modelos crus.

## Repetir com os arquivos em cache

A partir de `agente-lab/` com os ativos locais já preparados, execute
em série. `AGENTE_MODELS` pode apontar para a pasta local dos dois GGUFs.

```sh
node check-transfer.mjs --profiles
node run.mjs --model q2-tuned-q5.gguf --grammar --calls 1 --cpu --temp 0.3 --seed 6 --out runs/g2.json
node run.mjs --model q3-tuned-q5.gguf --grammar --calls 1 --cpu --temp 0.3 --seed 6 --out runs/g3.json
```

**Próximo passo proposto.** Antes de treinar, mudar uma palavra por vez
em pedidos pareados, incluindo quente/frio e sobe/desce. Medir se muda
o sinal certo e se o restante se conserva. Separar forma, cor e movimento
também quando a imagem falha no teste de fio. Testar campos nomeados
como intervenção isolada e reservar combinações novas para a decisão
final. Nenhum seletor, peso ou pin de produção mudou.
