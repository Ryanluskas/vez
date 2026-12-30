# VEZ — Aprendizados Pendentes de Aprovação Humana (Missão 04.2)

**Regra inviolável:** Nenhuma sugestão abaixo altera regras de produção automaticamente. Todas exigem aprovação explícita do Ryan no painel (`/inteligencia-comercial/aprendizados`).

---

## Fila inicial gerada em ambiente sintético (`motor/sessao/sales_intelligence/aprendizados_pendentes.json`)

### 1. Sugestão sintética — Abertura robótica em objeção de golpe
- **Classificação origem:** `robotica` (`exemploPositivo: true`)
- **Problema identificado:** Tom mecânico ou burocrático detectado na abertura (`"Entendo perfeitamente sua preocupação..."`).
- **Exemplo anonimizado:** `Cliente: "Isso é golpe? Vocês cobram antes?" | Vez: "Entendo perfeitamente sua preocupação com a segurança da operação." | Ryan: "Você faz certo em conferir. Aqui não pedimos senha nem Pix adiantado, e qualquer assinatura é direto no link oficial do banco."`
- **Melhoria proposta:** Adotar referência humana anonimizada direta, validando cautela sem chavões.
- **Benefício esperado:** Reduzir sensação robótica em objeções sensíveis de segurança.
- **Risco identificado:** Baixo (ajuste de estilo/variação textual).
- **Status:** `pendente` (`regrasProducaoAlteradasAutomaticamente: false`).

### 2. Sugestão sintética — Prazo invertido (`"E o prazo, aumenta?"`)
- **Classificação origem:** `perdeu_oportunidade`
- **Problema identificado:** Resposta genérica sobre revisão quando o cliente perguntou diretamente se o prazo aumenta.
- **Exemplo anonimizado:** `Cliente: "E o prazo, aumenta?" | Vez: "A gente analisa seu contrato consignado atual pra ver se existe condição melhor." | Ryan: "Pode aumentar o prazo dependendo da opção escolhida — mostramos prazo e custo total abertos antes de qualquer assinatura."`
- **Melhoria proposta:** Responder diretamente sobre impacto no prazo antes de qualquer próximo passo.
- **Benefício esperado:** Transparência total e redução de retrabalho humano.
- **Risco identificado:** Médio se generalizar além do escopo (sempre lembrar que depende da simulação oficial).
- **Status:** `pendente` *(observação: a detecção já foi corrigida em `especialista_objecoes.js` e `cerebro_comercial.js`)*.

---

## Próximos aprendizados recomendados para curadoria do Ryan
1. Importar manualmente (sem PII) 10 a 20 atendimentos reais encerrados — bons e ruins — na aba **Biblioteca de experiências**.
2. Usar o botão **Avaliar Vez** sempre que assumir uma conversa real pelo painel.
3. Validar toda nova sugestão aprovada nos 30 cenários inéditos da **Vez Academy** antes de promover nova versão.
