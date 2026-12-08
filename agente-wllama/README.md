# agente-wllama

O motor que roda o modelo do agente em [outropedro.com.br/agente/](https://outropedro.com.br/agente/):
o [wllama](https://github.com/ngxson/wllama), de Xuan-Son Nguyen (MIT), que é o
[llama.cpp](https://github.com/ggml-org/llama.cpp) compilado para WebAssembly com uma camada em
JavaScript.

Esta pasta não tem código do wllama. Ela tem a receita: um workflow
(`.github/workflows/agente-wllama.yml`) que busca o wllama num commit fixado, com o llama.cpp que
esse commit fixa, compila com os scripts do próprio projeto (sem alterá-los, na imagem do Emscripten
que eles escolhem) e publica os arquivos numa release, com a tag `wllama-<versão>-<commit da receita>`.

## Por que compilar aqui

A página usava os arquivos do pacote do npm, com a versão exata e o hash fixados. Isso garante que o
arquivo não muda, mas quem compilou o binário foi o autor. Com esta receita, o binário que o
visitante roda sai de fontes que qualquer pessoa pode ler, num build que qualquer pessoa pode refazer,
como já acontece com o compilador (`agente-toolchain/`).

O workflow compara o resultado com o pacote do npm da mesma versão e diz, no resumo e em
`BUILD.json`, se os dois arquivos têm os mesmos bytes.

## O que a comparação mostrou (2026-12-08, wllama 3.13.0)

Três builds seguidos, num runner do GitHub, cinco minutos cada:

- `index.js` sai com os mesmos bytes do pacote do npm.
- `wllama.wasm` sai com o mesmo tamanho (10 244 628 bytes) e 13 das 14 seções idênticas. Na seção de
  código diferem 80 bytes, em 4 trechos, e esses bytes mudam também de um build daqui para o outro.
  Quatro trechos de 20 bytes é o tamanho de uma data com hora de compilação; não foi confirmado
  olhando os bytes.

Ou seja: o binário do npm corresponde ao código-fonte desse commit, a menos de 80 bytes que variam
a cada compilação. O build não é reprodutível bit a bit, então o site fixa o sha256 do arquivo de
uma release, não "o hash que o código-fonte dá".

## O que sai numa release

| Arquivo | O que é |
|---|---|
| `index.js` | a camada em JavaScript (um módulo só, com o código dos workers embutido) |
| `wllama.wasm` | o llama.cpp compilado |
| `LICENCE-wllama.txt`, `LICENSES-llama.cpp.txt` | as licenças do wllama, do llama.cpp e do que ele carrega |
| `BUILD.json` | os commits, a imagem do compilador e a comparação com o npm |
| `SHA256SUMS` | o hash de cada arquivo |

## Antes de o site usar

Um binário novo precisa ser medido com o modelo (`agente-lab/`), mesmo vindo da mesma fonte: os
números publicados do agente foram medidos com o arquivo do npm.

Para atualizar o wllama, troque a versão, o commit e o `integrity` no começo do workflow.
