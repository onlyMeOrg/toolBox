# AGENTS.md — toolBox

## Premissas de desenvolvimento — onlyMeOrg

- **Branches.** Use `feature/<nome>` para funcionalidades e `fix/<nome>` para correções. Mantenha cada PR focado em uma mudança que uma pessoa possa revisar de uma vez.
- **TDD.** Antes de mudar um comportamento, escreva um teste e confirme que ele falha pelo motivo esperado. Implemente o mínimo para passar e refatore com os testes verdes. Para corrigir um bug, comece pelo teste que o reproduz e mantenha-o na suíte.
- **Código e comentários.** Escreva o código em inglês, incluindo nomes de variáveis e funções. Use nomes claros, funções coesas e fluxo fácil de seguir. Escreva comentários em português quando for preciso explicar uma decisão ou restrição que o código não revela.
- **Arquitetura.** Melhore a arquitetura a cada mudança, dentro do escopo do PR. Separe responsabilidades e mantenha dependências explícitas. Use técnicas de Domain-Driven Design (DDD), como linguagem ubíqua e contextos delimitados, quando ajudarem a expressar as regras do domínio.
- **Simplicidade, desempenho e UX.** Escolha a solução mais simples que resolva o problema. Meça o impacto de mudanças em caminhos críticos. Percorra o fluxo afetado como usuário e verifique se as ações, o retorno da interface e a recuperação de erros são claros.
