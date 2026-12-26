# Piloto de receitas Rust/Wasm para tiles

O caderno opcional `rust-wasm-v1` adapta a [skill Rust/Wasm v1.7](../.agents/skills/rust-wasm/SKILL.md)
e as [seções 1 e 2 sobre memória](../.agents/skills/rust-wasm/references/memory-ffi-jspi.md)
do commit [ab3cb41e](https://github.com/onlyMeOrg/toolBox/commit/ab3cb41e4bbcc0b244c015ea0a5c4603843db98c).
O modelo recebe apenas o exemplo selecionado por `pick` e formatado por `recipesText`.

| Receita | Exemplo | Tarefas pré-selecionadas |
|---|---|---|
| `rw_offset` | Um ponto de costura usa `checked_sub` para ignorar posições antes da origem | `border`, `disc_corner` |
| `rw_rgba` | Uma textura violeta escreve quatro bytes na posição já reservada pelo laço | `batched_linear_update`, `dynamic_growth_safety` |
| Controle | Prompt idêntico em A e B | `solid`, `ring` |

Ambos os exemplos usam o esqueleto de tile do laboratório, Rust 2024 e apenas a biblioteca
padrão. A busca usa os termos de intenção da receita. Sem correspondência, o prompt não cresce.
Sem `--recipe-book`, a seleção do caderno original continua a mesma. O piloto busca somente
nas duas receitas novas. A escrita no buffer não garante que o host atualize a vista JavaScript
após `memory.grow()`. Essa responsabilidade continua no host.

## Experimento A/B com zero ou uma receita

Com o GGUF, o compilador local, o motor do laboratório e Chromium já disponíveis, execute
em `agente-lab/` com Bash ou Zsh. Defina `GGUF` como o nome do arquivo em `models/` ou
`AGENTE_MODELS`. Use o mesmo checkout limpo e a mesma máquina nas duas rodadas.

```bash
node verify.mjs --seeds
destino=$(mktemp -d)
opcoes=(--model "${GGUF:?informe o nome do GGUF local}" --cpu --calls 1 --retry 0
  --seed 1 --temp 0.3 --set all --kind tile
  --only solid,border,disc_corner,ring,batched_linear_update,dynamic_growth_safety)
node run.mjs "${opcoes[@]}" --recipes 0 --out "$destino/a.json" &&
node run.mjs "${opcoes[@]}" --recipes 1 --recipe-book rust-wasm-v1 --out "$destino/b.json" &&
node recipe-pilot.mjs "$destino/a.json" "$destino/b.json"
```

A variável intencional é a inclusão de até uma receita em B. O relatório específico confere
a seleção, os hashes dos prompts reconstruídos, a ordem e as sementes efetivas 1002 a 1007.
Exige o mesmo GGUF, Wasm observado, motor JS, fontes das tarefas, worker, manifesto e commit.
Identidade obrigatória ausente invalida a comparação. Backend e hardware desconhecidos aparecem
em `naoVerificados`. O [comparador geral](compare.mjs) continua rejeitando configurações diferentes.

Cada par traz acerto, tokens de entrada e saída e tempo de geração em ms, na ordem A, B.
`null` significa métrica indisponível. O piloto interrompe a rodada sem gravar um novo resultado se o
caderno for inválido ou o prompt ultrapassar 3.000 bytes UTF-8. Esse limite em bytes não mede tokens. Para concluir sobre o contexto, confirme a contagem
real de entrada mais a reserva de 600 tokens de saída dentro de 4.096. O relatório rejeita
contagens informadas acima desse limite.

Para conferir o efeito da ordem sobre o tempo, repita em outro diretório com B antes de A.
Mantenha a ordem interna das tarefas e passe sempre os arquivos na ordem A, B ao relatório.
Repetir a mesma semente não aumenta o número de casos independentes.

Examine cada perda e qualquer variação nos controles antes de ampliar o piloto. Só avance para
mais sementes com ao menos um ganho nas tarefas-alvo, sem perdas, controles estáveis e custos
de tokens e latência conhecidos. Seis pares servem para triagem. O motor do laboratório difere
do motor da página, e esta etapa não autoriza publicação nem mudança dos pins do OutroPedro.

## Comparação separada com uma receita por tarefa

Para investigar uma troca de receita a `k=1`, mantenha as seis posições de B e rode o
caderno original com as mesmas opções, no mesmo checkout e na mesma máquina.

```bash
node run.mjs "${opcoes[@]}" --recipes 1 --out "$destino/original.json"
```

Confira os hashes do modelo, motor, Wasm e catálogo, o commit, a ordem e a semente efetiva
antes de parear `original.json` com `b.json`. Compare acerto, tokens e tempo apenas nas quatro
posições em que cada lado usou exatamente uma receita. Em `border` e `disc_corner`,
`r_outline` e `r_dist` dão lugar a `rw_offset`. Nas duas tarefas de buffer, `r_move` dá
lugar a `rw_rgba`. Em `solid` e `ring`, só o original fornece receita. Essas duas posições
ficam fora da comparação a `k` fixo.

Isso mede substituições pontuais. Para avaliar um caderno ampliado, uma rodada futura precisa
usar uma política própria que conserve a seleção original onde o piloto não for pertinente.
Exija uma receita em ambos os lados e prompts idênticos nos controles antes de comparar.
Não combine linhas de rodadas distintas para simular esse resultado.

Para medir a inclusão de receitas, use A como referência e um caderno por vez.
`compare.mjs` exige
a mesma política nos dois lados e entre sementes. No histórico, só `recipes > 0` com o campo
`recipeBook` ausente identifica o original. Caderno explícito desconhecido, vazio ou nulo
invalida a comparação.

## Repetir com tuplas RGB e arrays RGBA

O [ensaio v2](results/piloto-receitas-v8-tipos.md) preserva A sem receitas e B com
`rust-wasm-v1`. A condição C usa `rust-wasm-v2` com os mesmos termos de seleção,
desenhos e verificadores de B. O exemplo escolhe uma tupla `(r, g, b)` e só cria o
array de quatro bytes na cópia para o buffer. A explicação e o enunciado são mais
curtos. O ensaio mede esse conjunto de mudanças.

Com `opcoes` definido acima, use um diretório novo e execute A, C, B no mesmo commit.

```bash
destino=$(mktemp -d)
node run.mjs "${opcoes[@]}" --recipes 0 --out "$destino/a.json" &&
node run.mjs "${opcoes[@]}" --recipes 1 --recipe-book rust-wasm-v2 --out "$destino/c.json" &&
node run.mjs "${opcoes[@]}" --recipes 1 --recipe-book rust-wasm-v1 --out "$destino/b.json" &&
node recipe-pilot.mjs "$destino/a.json" "$destino/b.json" &&
node recipe-pilot.mjs "$destino/a.json" "$destino/c.json"
```

Os relatórios compartilham A. Para comparar B e C, alinhe as linhas pelo ID e semente
e confira `tasks[].last` nos JSONs da CLI. Uma tarefa que passou a compilar ainda pode
errar a imagem. O comparador geral continua rejeitando cadernos diferentes.

## Trocar apenas as cores do exemplo v2

O [teste de paleta](results/piloto-receitas-v8-paleta.md) compara C (`rust-wasm-v2`)
e D (`rust-wasm-v2-palette`). D usa a seleção de C e substitui apenas os dois
valores RGB na receita de deslocamento. A descrição do exemplo fica idêntica,
inclusive os nomes das cores. O verificador da receita D usa a nova paleta.

Use o mesmo ambiente local. Defina `GGUF` como no primeiro experimento.
`--palette-pilot` fixa as seis posições e impede filtros `--only` e `--shard`.
Execute em um diretório de saída vazio.

```bash
destino=$(mktemp -d)
paleta=(--model "${GGUF:?informe o nome do GGUF local}" --cpu --calls 1 --retry 0
  --seed 1 --temp 0.3 --set all --kind tile --recipes 1 --palette-pilot)
node run.mjs "${paleta[@]}" --recipe-book rust-wasm-v2 --out "$destino/c.json" &&
node run.mjs "${paleta[@]}" --recipe-book rust-wasm-v2-palette --out "$destino/d.json" &&
node recipe-pilot.mjs "$destino/c.json" "$destino/d.json"
```

Nesta comparação, as quatro tarefas com prompts idênticos são controles. Confira
`tasks[].last` e `tasks[].samples` em cada JSON. As amostras RGBA vêm do último
quadro no sandbox e só aparecem quando há imagem. Elas não alteram a nota.
O comparador geral continua exigindo o mesmo caderno dos dois lados.

## Comparar exemplos estruturais

O [relatório](results/piloto-receitas-v8-estrutura.md) separa a seleção bilíngue
da geração em inglês. Rode `node --test tests/selector.test.mjs` sem modelo.
Só avance se as operações e os negativos passarem nos dois idiomas.

Defina `GGUF` como no primeiro piloto. C e E usam a seleção da v2 e a mesma
ordem de seis tarefas. Cada receita mantém seu ID e muda de caderno. O modo
`--structure-pilot` bloqueia recortes e coleta amostras como o teste de paleta.

```bash
destino=$(mktemp -d)
estrutura=(--model "${GGUF:?informe o nome do GGUF local}" --cpu --calls 1 --retry 0
  --seed 1 --temp 0.3 --set all --kind tile --recipes 1 --structure-pilot)
node run.mjs "${estrutura[@]}" --recipe-book rust-wasm-v2 --out "$destino/c.json" &&
node run.mjs "${estrutura[@]}" --recipe-book rust-wasm-v2-structure --out "$destino/e.json" &&
node recipe-pilot.mjs "$destino/c.json" "$destino/e.json"
```

Confira `tasks[].autofixes`, `last` e `samples` antes de concluir sobre compilação
e pixels. O comparador geral continua rejeitando cadernos diferentes.
