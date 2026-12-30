# VEZ — Arquitetura Sales Intelligence (Missão 04.2)

**Data:** 2026-12-30  
**Natureza técnica transparente:**
- **Decisão comercial, estado do cérebro, objeções semânticas, fechamento, memória híbrida, recompensa e isolamento:** determinísticos / algorítmicos (zero dependência externa nova).
- **Redação adaptativa:** suporta chamada única estruturada de IA (`iaEstruturadaFn`) com `obterManualInstitucionalCompacto()`, protegida por porteiro determinístico e filtro de truncamento; na indisponibilidade ou modo `R$ 0`, usa compositor determinístico inspirado no estilo do Ryan.
- **Vez Academy e Treinamento Noturno:** simulação sintética isolada — **não treina os pesos de um modelo** e **não representa previsão de vendas reais**.

---

## 1. Diagrama de componentes

```text
Mensagem Cliente / Rajada
        │
        ▼
[especialista_objecoes.js]  ── normaliza gírias, typos, ironia e vocativos
        │
        ▼
[motor_fechamento.js]       ── curiosidade / interesse / autorização / escolha / aceite
        │                      (nunca conclui venda por interesse; preserva 40% PS / 60% líquido)
        ▼
[memoria_experiencias.js]   ── busca híbrida (TF-IDF + 3-gramas + tags; manual anonimizada)
        │
        ▼
[planejador_estrategias.js] ── avalia 2–3 caminhos entre 11 estratégias + 1 chamada IA opcional
        │                      + filtro de truncamento + base_conhecimento + validarTexto
        ▼
[cerebro_estado.js]         ── persiste 12 campos + evidências observáveis (sem CoT privado)
        │
        ▼
Entrega / Revisão Humana / Aprendizado Ryan (aprovação manual obrigatória)
```

---

## 2. Módulos criados (`motor/src/sales_intelligence/`)

1. `cerebro_estado.js` — Estado estruturado de 12 campos persistente (`motor/sessao/sales_intelligence/cerebro_estados.json` + suporte a `public.estado_cerebro_comercial`), sanitização recursiva de chaves privadas (`thinking`, `chainOfThought`, `reasoning`), fila de concorrência por conversa.
2. `especialista_objecoes.js` — 16 categorias (13 objeções comerciais + `recusa_encerramento` + `opt_out` + `pedido_humano`), ironia, typos severos, plural `"tiraram"`, `"E o prazo, aumenta?"` e vocativo `"meu filho"`. Integrado diretamente em `motor/src/comercial/cerebro_comercial.js`.
3. `motor_fechamento.js` — 6 estados estritos (`nenhum`, `curiosidade`, `interesse`, `autorizacao`, `escolha_proposta`, `aceite_informado`), checklist de fechamento 40%/60% (`calcularReducaoCapitalCred`), rascunho de texto correntista e dossiê CRM pendente de aprovação humana.
4. `planejador_estrategias.js` — 11 estratégias comerciais, pontuação de alternativas com penalidade anti-repetição, chamada única estruturada de IA, e filtro `ehRespostaTruncada()`.
5. `memoria_experiencias.js` — 7 classificações, bloqueio de importação automática e de dados sensíveis brutos (CPF/tel/e-mail), anonimização estrita e busca híbrida sem dependências extras.
6. `aprendizado_ryan.js` — 7 classificações humanas, exemplo positivo, fila `aprendizados_pendentes` e histórico imutável `versoes_estrategia.json` (`regrasProducaoAlteradasAutomaticamente: false`).
7. `sistema_recompensa.js` — Pesos configuráveis exatos, 9 reprovações automáticas que zeram a nota, anti-farming (deduplicação por chave única de marco por conversa), sem penalizar handoff humano necessário.
8. `vez_academy.js` — 3 papéis isolados (`_intencoesOcultas` privadas em closure), 200 perfis de treino e 30 cenários inéditos reservados para validação reproduzível.
9. `treinamento_noturno.js` — Isolamento rígido contra recursos externos (`validarIsolamentoTreinamento`), concorrência padrão `1`, custo padrão `R$ 0`, pausa, interrupção imediata (sem inventar resultados parciais), recuperação pós-reinício e relatório matinal de 11 seções.
10. `indicadores_negocio.js` — 12 indicadores reais para meta de janeiro de 2027 (`10` vendas confirmadas); lança erro se receber registro `laboratorio_sintetico`.

---

## 3. Persistência e Banco (`banco/34_sales_intelligence.sql`)

5 tabelas novas com RLS multi-tenant (`auth.uid() = user_id`), **não aplicadas em produção** (testadas localmente em PostgreSQL 16 isolado `vez_teste_m02_pg` com rollback idempotente `banco/34_rollback_sales_intelligence.sql`):
- `public.estado_cerebro_comercial`
- `public.experiencias_comerciais`
- `public.avaliacoes_ryan`
- `public.aprendizados_pendentes`
- `public.sessoes_treinamento_noturno`

---

## 4. Painel — Seção `Inteligência Comercial`

7 páginas integradas ao layout atual do Vez (`painel/app/(painel)/inteligencia-comercial/`):
- Visão geral (`/inteligencia-comercial`)
- Biblioteca de experiências (`/inteligencia-comercial/experiencias`)
- Estratégias (`/inteligencia-comercial/estrategias`)
- Treinamento noturno (`/inteligencia-comercial/treinamento-noturno`)
- Avaliação de conversas (`/inteligencia-comercial/avaliacao`)
- Aprendizados pendentes (`/inteligencia-comercial/aprendizados`)
- Histórico de versões (`/inteligencia-comercial/versoes`)

Atalho `"Avaliar Vez"` adicionado em `ControlesDaConversa.tsx` quando o Ryan assume a conversa (`soVoce && atendendo`).
