---
license: apache-2.0
base_model: Qwen/Qwen2.5-Coder-0.5B-Instruct
base_model_relation: finetune
pipeline_tag: text-generation
language:
  - en
tags:
  - gguf
  - rust
  - webassembly
  - lora
---

# Pedro: um modelo pequeno que escreve Rust para WebAssembly

Pedro é o agente da página [outropedro.com.br/agente/](https://outropedro.com.br/agente/): recebe um
pedido em inglês ("um disco vermelho no centro, fundo preto") e escreve um programa pequeno em Rust que
desenha num quadro da página. Roda inteiro no aparelho de quem visita, dentro do navegador; nada do
que a pessoa escreve sai dele.

É um ajuste fino (LoRA, depois fundido nos pesos) do
[Qwen2.5-Coder-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct), da Alibaba
Cloud, gravado em GGUF de 5 bits (Q5_0, 490 MB).

*In English: a LoRA fine-tune of Qwen2.5-Coder-0.5B-Instruct that writes small Rust programs ("tiles")
for the browser sandbox of outropedro.com.br/agente/. The numbers below are what was measured; it is
an experiment, not a general coding model.*

## O que ele faz e o que não faz (medido)

Medição em 56 tarefas que nunca entram nos dados de treino: 32 funções com testes escondidos e 24
programas de desenho conferidos pelos pixels. Conta só a primeira resposta, em três sorteios.

| | Funções (de 32) | Desenhos de uma ideia (de 18) | Desenhos de duas ideias (de 6) | Total (de 56) |
|---|---|---|---|---|
| modelo de base, sem ajuste (8 bits) | 11, 7, 11 | 2, 1, 2 | 0, 0, 0 | 13, 8, 13 |
| `agente-v8` (este arquivo) | 11, 12, 13 | 12, 7, 13 | 0, 0, 0 | 23, 19, 26 |
| `agente-v8-q8` (o mesmo ajuste, 8 bits, 676 MB) | 15, 14, 16 | 11, 12, 12 | 0, 1, 0 | 26, 27, 28 |
| `agente-v9` (mais 1000 desenhos compostos no treino, 5 bits) | 11, 12, 13 | 13, 12, 13 | 0, 0, 1 | 24, 24, 27 |
| `agente-v9-q8` (a mesma receita do v9, 8 bits) | 10, 11, 9 | 12, 13, 12 | 0, 1, 1 | 22, 25, 22 |

- Num pedido simples de desenho (uma forma, um padrão, um movimento), acerta de primeira em pouco
  mais da metade das vezes (32 de 54).
- **Não junta duas ideias** num desenho (dois discos, uma bola que cai): um acerto em três sorteios
  nas versões `v8-q8` e `v9`, dois em três na `v9-q8`, nenhum nesta.
- **Quase não conserta o próprio erro**: ao receber o erro do compilador, devolve o mesmo programa em
  cerca de oito de cada dez vezes (medido na versão v5, com os mesmos dados de conserto).
- Em funções comuns, em 5 bits, não é melhor que o modelo de base. Em 8 bits, o `agente-v8-q8`
  acerta 15, 14, 16 de 32, mas o `agente-v9-q8` acerta 10, 11, 9: o ganho dos 8 bits não se
  repetiu, e com três sorteios por versão não dá para dizer por quê.
- **A compressão importa**: gravado em 4 bits por arredondamento simples, o ajuste perde quase todo
  o ganho nos desenhos. Por isso o arquivo é de 5 bits. Os 8 bits (186 MB a mais) ajudaram as funções
  numa versão e não na outra (acima).
- Não medido: celulares, outros navegadores, placa de vídeo (WebGPU), pedidos em português.

## Como é usado

O modelo foi treinado e medido com um pedido de formato fixo (ChatML, o contrato do quadro e o
começo do arquivo já escrito). Esse formato está em `agente-lab/prompt.mjs` do repositório abaixo;
fora dele os números desta página não valem. Roda com o [wllama](https://github.com/ngxson/wllama)
(llama.cpp em WebAssembly) ou com o próprio llama.cpp.

## De onde vem

Tudo é público e refazível em [github.com/onlyMeOrg/toolBox](https://github.com/onlyMeOrg/toolBox):

- o treino (`.github/workflows/agente-treino.yml`, em CPU, cerca de duas horas num runner do GitHub);
- os dados de treino, cada programa provado pelo compilador (`agente-lab/data/`); parte deles vem de
  [exercism/rust](https://github.com/exercism/rust) e
  [TheAlgorithms/Rust](https://github.com/TheAlgorithms/Rust), ambos MIT;
- as tarefas de medição e todos os resultados (`agente-lab/`);
- cada arquivo daqui é a cópia de uma release de lá, com o mesmo sha256 (`SHA256SUMS`).

## Licença

Apache-2.0, a mesma do modelo de base (`LICENSE-Qwen2.5-Coder.txt`). O que mudou em relação a ele:
os pesos, pelo ajuste fino, e a quantização. Avisos em `NOTICE.txt`.
