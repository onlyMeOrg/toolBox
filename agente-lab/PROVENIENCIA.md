# Proveniência de uma medição

O JSON que `node run.mjs` grava passa a incluir `provenance.version = 1`.
Os resultados anteriores permanecem como foram medidos.

## Conferir uma tentativa

`summary.seed` é a semente da rodada. Em `legacy-global-counter-v1`, a chamada de número
`n`, contando de 1 em toda a rodada, recebe `1000 × seed + 1 + n`. Cada etapa `write`,
`same` ou `repair` registra `effectiveSeed`, `temperature` e o SHA-256 do prompt exato em UTF-8.
Um `autofix` não chama o modelo. Uma resposta descartada (`same`) avança a semente mesmo
sem aumentar `modelCalls`.

Com semente 1, B recebe 1003 depois de A, 1004 se A precisou de um reparo e 1002 se B
abriu a fatia. Para comparar tentativas, confira também a ordem e as sementes dos passos.

## Conferir os artefatos

- `catalogSha256` resume a lista ordenada de `[id, kind, set]` medida. `promptsSha256` resume
  `[id, promptSha256]` das escritas iniciais na mesma ordem. Ambos usam JSON compacto em UTF-8.
  `taskSources` identifica os módulos das tarefas. `checkoutHead` informa o commit local e
  pode coexistir com alterações ainda sem commit.
- `modelSha256` usa uma leitura incremental do GGUF antes da medição. Exige uma resposta
  HTTP 200 para o caminho esperado e metadados de arquivo estáveis até o fim da rodada.
  A leitura adicional fica fora de `loadMs` e pode aquecer o cache do sistema.
- `runtime` guarda hashes dos corpos HTTP observados no Chromium. Uma única variante
  Wasm observada com sucesso identifica `main` ou `compat`. Se ambas responderem, ficam
  os dois hashes e a seleção fica `unknown`. A observação do download não comprova a
  instanciação. As versões dos pacotes locais ficam indisponíveis em caso de substituição.
- `compiler` registra a tag, os hashes do worker e do manifesto e, quando declarados no
  manifesto, os hashes de `rustc.wasm.gz` e `wild.wasm.gz`. Estes últimos não são recalculados.
- `unknown` indica informação indisponível ou ambígua. `summary.cpu` registra a opção pedida.
  O backend efetivo e o modelo do hardware ficam desconhecidos. O relatório inclui plataforma,
  arquitetura, versão do navegador e contagem de threads quando informada pelo motor.

`node --test tests/provenance.test.mjs` exercita a CLI e o laço do laboratório com substitutos
locais do navegador, do modelo e do compilador.
