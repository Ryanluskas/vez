# Parser de simulações da Allana

O parser em `painel/lib/operacao/allana.mjs` aceita a legenda detalhada informada e o fallback textual implementado na Allana, com prazos em cabeçalhos e valores separados por `·`. Valores ficam em centavos e percentuais, quando presentes, ficam em strings. O parser preserva números mascarados como máscaras, separa a taxa atual do contrato da taxa da proposta e isola blocos de empréstimo novo.

Identificadores ausentes ou conflitantes, campos duplicados incompatíveis, valor líquido acima do bruto e soma original inconsistente impedem aprovação direta. A legenda curta de comparação carece de dados financeiros. Quando há imagem, o consultor transcreve os valores em revisão. A transcrição mantém o REQ, o retorno original e uma nova versão.

Negativas e falhas reconhecidas entram na central com causa e indicação de revisão técnica. O VEZ não repete tentativas por conta própria.

| Prazo | Bruto | Líquido Allana | Líquido vigente | PS vigente |
| --- | ---: | ---: | ---: | ---: |
| 120x | R$ 7.403,99 | R$ 4.590,47 | R$ 4.442,39 | R$ 2.961,60 |
| 144x | R$ 8.169,19 | R$ 4.084,60 | R$ 4.901,51 | R$ 3.267,68 |

O líquido original de 120x supera o de 144x em R$ 505,87. Pela regra vigente, o de 144x supera o de 120x em R$ 459,12. A comparação usa os valores vigentes e mantém o original visível para conferência.
