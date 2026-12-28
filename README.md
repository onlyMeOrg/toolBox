# toolBox

Ferramentas públicas que os outros projetos do outroPedro usam. Cada uma mora na sua pasta, com o
próprio README.

| Pasta | O que é |
|---|---|
| [`agente-toolchain/`](agente-toolchain/) | a receita que constrói o compilador de Rust que roda no navegador em [outropedro.com.br/agente/](https://outropedro.com.br/agente/), publicado nas releases daqui |
| [`agente-wllama/`](agente-wllama/) | a receita que compila o wllama (o llama.cpp em WebAssembly), o motor que roda o modelo do agente no navegador, publicado nas releases daqui |
| [`agente-lab/`](agente-lab/) | laboratório do agente com 41 + 18 tarefas no catálogo geral e avaliações visuais específicas em Chromium sem tela |
| [`.agents/skills/rust-wasm/`](.agents/skills/rust-wasm/) | a skill de Rust + WebAssembly (navegadores mobile e desktop) versionada para agentes de código e validada na CI |

Para entender o que o agente já consegue desenhar, consulte a
[auditoria do treinamento e da avaliação visual](agente-lab/results/auditoria-visual.md).

## Licença

Apache-2.0 ([`LICENSE`](LICENSE)): código, dados de treino e os pesos publicados nas releases. O que vem
de terceiros e o que cada release redistribui está em [`NOTICE`](NOTICE); os programas importados do
Exercism e do TheAlgorithms nos dados de treino continuam sob MIT ([`agente-lab/NOTICE.md`](agente-lab/NOTICE.md)).
