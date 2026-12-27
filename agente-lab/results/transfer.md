# Transferência de Rust e Wasm

## Protocolo fixado antes da primeira geração

Oito famílias × EN e PT × sementes 1 e 2. Uma tentativa a 0,3, ChatML comum,
sem receitas, exemplos ou novas chamadas de reparo. Mesma ordem de tarefas,
idioma inicial alternado entre famílias, sementes efetivas 1002–1017 e
2002–2017. Ordem dos modelos na semente 1, Coder cru, Qwen3 cru, Qwen3
ajustado, Coder ajustado. Ordem inversa na semente 2. O piloto incremental
vem depois, Coder e Qwen3 seguidos da ordem inversa. Todos em Q5_0 do #39.

Critério principal de cada modelo é o número de pedidos corretos após as
correções automáticas comparado ao respectivo ajuste do #39. Mostrar também
ganhos e perdas pareados, compilação direta, acertos sem correção, reparos,
falhas de execução, tempo, tokens, tamanho e RSS. Traduções e sementes são
repetições de um problema. Não somar os dois idiomas como novas habilidades.

Conferi as sementes e variantes do arquivo da release v8, o caderno de
receitas e a régua do #39. Reservo janela emprestada com estouro, escalar
Unicode final e transições adjacentes como candidatos a transferência.
Há primitivas compartilhadas, inclusive fatias e strings. Não se conhece
o pré-treino completo. Trato os outros cinco como diagnósticos conservadores.
Média sem estouro tem vizinhança com mean e lerp, troca de array com reverse
e a receita de tipos. Bordas, máscara alfa e fases temporais têm parentes
em v_frame, v_slant, v_fade, v_tick e receitas de cor e movimento.
Nenhuma das quatro tarefas do #39 faz parte deste ensaio.

Em funções, o compilador aplica `forbid(unsafe_code)`. Os dois reparos partem
de uma tentativa fixa com feedback resumido de compilação ou teste, em vez
de depender da primeira resposta de cada modelo. O template de desenho mantém
a ABI com atributos de exportação. Verifico o endereço no intervalo da memória
e copio cada RGBA após frame, antes da próxima chamada. Confiro os 3.072 pixels
em 0, 99, 100, 199 e 200 ms, com crescimento de uma página antes da última
chamada. O teste não prova validade da alocação Rust nem ausência de unsafe.

Piloto único pré-definido de 16 exemplos originais, oito escritas e oito
reparos, quatro de compilação e quatro funcionais. Mesmo LoRA continuado,
uma época, semente 1, otimizador novo e taxa constante de 0,00002 para uma
atualização curta. Sem seleção de checkpoints pelo resultado. Se houver
iteração, outro conjunto cego será necessário.
