# VEZ — Relatório Final da Missão 04.2: Sales Intelligence

**Data:** 2026-12-30  
**Escopo executado:** local, isolado e auditável.  
**Restrições integralmente respeitadas:** zero `git commit`, zero `git push`, zero `deploy`, zero alteração no Supabase de produção, zero chamadas pagas de IA (`R$ 0,00`), zero envio real no WhatsApp, zero uso de dados pessoais reais, zero remoção de testes.

---

## 1. O que foi implementado

### Banco de dados (local, não aplicado em produção)
- `banco/34_sales_intelligence.sql` — 5 tabelas com RLS multi-tenant (`auth.uid() = user_id`): `estado_cerebro_comercial`, `experiencias_comerciais`, `avaliacoes_ryan`, `aprendizados_pendentes`, `sessoes_treinamento_noturno`.
- `banco/34_rollback_sales_intelligence.sql` — rollback idempotente testado em PostgreSQL 16 isolado (`127.0.0.1:5433`, banco `vez_teste_m02_pg`).

### Motor (`motor/src/sales_intelligence/` + integração)
1. `cerebro_estado.js` — estado estruturado persistente de 12 campos + evidências observáveis + justificativa comercial resumida (remove recursivamente chaves de raciocínio privado/CoT), fila de concorrência por conversa e gravação atômica.
2. `especialista_objecoes.js` — interpretação semântica de 16 categorias (13 objeções + recusa, opt-out e humano), ironia, typos severos (`qm eh vc`, `trbalha no sntander`, `almenta prcela`), vocativo `"meu filho"`, plural `"tiraram"` e `"E o prazo, aumenta?"`. **Integrado em `motor/src/comercial/cerebro_comercial.js`**.
3. `motor_fechamento.js` — 6 estados (`nenhum`, `curiosidade`, `interesse`, `autorizacao`, `escolha_proposta`, `aceite_informado`), nunca conclui venda por interesse, preserva regra 40% PS / 60% líquido (`calcularReducaoCapitalCred`), gera rascunho de texto correntista e dossiê CRM pendente de aprovação humana.
4. `planejador_estrategias.js` — 11 estratégias comerciais, seleção comparativa anti-repetição, chamada única estruturada de IA opcional com `obterManualInstitucionalCompacto()`, validação completa e filtro `ehRespostaTruncada()`.
5. `memoria_experiencias.js` — importação somente manual e anonimizada (bloqueia CPF/telefone/e-mail bruto e importação automática), busca híbrida TF-IDF + 3-gramas + boost estruturado.
6. `aprendizado_ryan.js` — 7 classificações humanas, exemplo positivo, fila `aprendizados_pendentes` e histórico imutável de versões (`regrasProducaoAlteradasAutomaticamente: false`).
7. `sistema_recompensa.js` — pesos configuráveis exatos, 9 reprovações automáticas, anti-farming (deduplicação por chave única de marco), sem penalizar encaminhamento humano necessário. Explicitamente marcado como avaliação/seleção de estratégias (**não treina pesos de modelo**).
8. `vez_academy.js` — 3 papéis isolados (intenções ocultas privadas em closure), 200 perfis sintéticos de treino e 30 cenários inéditos reservados para validação reproduzível.
9. `treinamento_noturno.js` — isolamento estrito contra WhatsApp/Allana/Supabase real, concorrência padrão `1`, custo padrão `R$ 0`, pausa, interrupção imediata, recuperação pós-reinício e relatório matinal de 11 seções.
10. `indicadores_negocio.js` — 12 indicadores reais para meta de janeiro de 2027 (`10` vendas confirmadas), rejeita explicitamente qualquer mistura com dados `laboratorio_sintetico`.

### Painel (`painel/`)
- Ponte local segura: `painel/lib/sales-intelligence-local.ts`
- 5 rotas de API autenticadas: `/api/inteligencia-comercial`, `/experiencias`, `/avaliacoes`, `/aprendizados`, `/treinamento`.
- 7 páginas em `Inteligência Comercial` (`/inteligencia-comercial` + `experiencias`, `estrategias`, `treinamento-noturno`, `avaliacao`, `aprendizados`, `versoes`).
- Navegação no `Rail.tsx` e atalho `"Avaliar Vez"` em `ControlesDaConversa.tsx` quando o Ryan assume a conversa.

---

## 2. Verificações executadas e resultados reais

| Verificação | Comando / Escopo | Resultado exato |
| --- | --- | --- |
| **Suíte completa do motor (76 arquivos)** | `node --test --test-concurrency=1 --test-timeout=60000 --test-force-exit test/*.test.js` | **`794` testes · `791` pass · `0` fail · `0` cancelled · `3` skipped · `172,4s`** |
| **Suíte Missão 04.2 (incl. PG16 real)** | `test/missao_04_2_sales_intelligence.test.js` | **`11/11` PASS** (Migration 34 up/idempotência/RLS/rollback em PG16 real) |
| **Treinamento demonstrativo Vez Academy** | `200` clientes sintéticos + `30` cenários inéditos (`R$ 0,00`) | Concluído (`78 MB` RSS, `0` erros, `0` reprovações, repetições inéditas: `1` → `0`) |
| **Voice Studio local** | `voz/test_qualidade_local.py` | **100% PASS** (`0.0%` clipping, `Δdur=0.0s`, aprovação explícita) |
| **Painel Next.js 16 (Turbopack)** | `npx tsc --noEmit` + `npm run build` | **`0` erros TS · `60/60` páginas geradas** (todas as 7 páginas + 5 APIs novas incluídas) |

---

## 3. Transparência sobre IA real vs determinístico vs simulação

- **IA real:** não foi acionada na sessão demonstrativa noturna (`limiteChamadasIa: 0`, `custoRealReais: 0`). O suporte de chamada única estruturada está pronto e testado com mocks adversariais (truncamento, bloqueio institucional).
- **Determinístico / algorítmico:** Cérebro Comercial, Especialista Semântico, Motor de Fechamento, Planejador de Estratégias, Busca Híbrida de Experiências, Recompensa/Red-lines, Indicadores Reais e Guardas de Isolamento.
- **Simulação sintética:** Vez Academy (200 perfis + 30 inéditos), Relatório Matinal e 2 sugestões iniciais na fila de aprendizados pendentes. Não representam vendas reais nem treinamento de pesos de modelo.

---

## 4. Regras existentes preservadas integralmente
- Integração Bot Master (atendimento somente após resposta válida, zero follow-up em quem não respondeu).
- Quatro números isolados (zero troca automática de instância).
- Integração Allana + idempotência persistente + proteção contra autorresposta.
- Comissão de serviço 40% / líquido 60%, margem somente com autorização, aprovação humana no piloto.
- Preferência de canal e áudios explicitamente aprovados.
- Proteção documental e preparação manual para o CoreSys.

---

## 5. Documentos entregues
- `docs/ARQUITETURA_SALES_INTELLIGENCE.md`
- `docs/RELATORIO_MISSAO_04_2.md`
- `docs/RESULTADOS_TREINAMENTO_COMERCIAL.md`
- `docs/CONVERSAS_EXEMPLO_MISSAO_04_2.md`
- `docs/APRENDIZADOS_PENDENTES.md`

---

## 6. Complemento da Missão 04.2 — Resolução dos 9 achados da revisão independente

Implementado sem listas infinitas de regex: nova camada semântica contextual (`motor/src/sales_intelligence/compreensao_semantica.js`, zero dependências novas) com contrações BR, correção aproximada **Damerau-Levenshtein** sobre léxico comercial, remoção pragmática de vocativos (`"meu filho"`), protótipos semânticos e guarda determinística unificada.

| # | Achado da revisão independente | Correção implementada | Resultado verificado |
| --- | --- | --- | --- |
| 1 | Gemini afirmou `"a parcela não aumenta"` sem simulação | `detectarAfirmacaoOuGarantiaSemSimulacao()` em `validar.js`, `redator.js`, `pipeline_atendimento.js` e `planejador_estrategias.js` (mantém ressalvas conceituais) | Bloqueado (`afirmacao_ou_garantia_sem_simulacao`); fallback explica que depende da simulação |
| 2 | Garantiu `"as melhores condições de juros e prazo"` | Mesmo guarda bloqueia garantias não negadas de melhores taxas/condições/prazos | Bloqueado (`afirmacao_ou_garantia_sem_simulacao`); negações legítimas permanecem livres |
| 3 | Apresentação truncada terminando em `"Estou"` | `ehRespostaTruncada()` unificada em `validar.js`, `redator.js`, `pipeline_atendimento.js` e `planejador_estrategias.js` | Bloqueado (`resposta_truncada`); fallback devolve apresentação completa da Capital Cred |
| 4 | `"Bom dia, meu filho, quem está falando?"` → família | `analisarERemoverVocativo()` distingue vocativo de abertura de consulta real a familiares | Identificado como `identidade_quem_e` (`vocativoIgnorado: "meu filho"`); `"conversar com meu filho"` continua `consultar_familiares` |
| 5 | Não entendeu `"qm eh vc"` e `"vc trbalha no sntander"` | Contrações BR + Damerau-Levenshtein + protótipos em `compreensao_semantica.js` | Ambos classificados corretamente (inclusive typos inéditos: `"trblha no santandr"`, `"cobrm de servco"`) |
| 6 | Ignorou origem do número (plural) e aumento do prazo | Protótipos semânticos independentes de ordem/plural em `compreensao_semantica.js` | Respostas diretas sobre lista/campanha e alongamento de prazo |
| 7 | Fallbacks chegaram a `9.504ms` (> `8s`) | `AbortController` + `Promise.race` com `orcamentoGlobalMs = 8000` em `pipeline_atendimento.js` e reserva de `55%` max por tentativa em `gestor.js` | IA lenta abortada dentro do orçamento (`< 1000ms` em teste com orçamento `600ms`) |
| 8 | Repetição entre clientes chegou a `93,3%` | `comporRespostaContextualVariada()` com composição contextual e janela global deslizante em `antirepeticao.js` | Caiu de **`93,3%` → `8,0%`** (`0,0%` intra-conversa, `0` perguntas/apresentações/áudios repetidos) |
| 9 | Fallback pós-bloqueio ignorava a pergunta original | `mapaPorBloqueio` + `perguntaOriginalTipo` em `pipeline_atendimento.js` | Fallback responde diretamente sobre imóvel/veículo→consignado, gratuidade→PS 40%/60%, promessa→análise do banco |

### Validação final pós-complemento
- **Suíte completa do motor (77 arquivos):** **`804` testes · `801` pass · `0` fail · `0` cancelled · `3` skipped · `154,4s`** (inclui `test/regressao_achados_04_1_e_04_2.test.js` com `10/10 PASS`).
- **Diagnóstico isolado Vez Academy (`motor/src/lab/resultados/missao_04_2_diagnostico_9_achados.json`):** **`9/9` falhas antigas detectadas antes → `9/9` corrigidas depois**.
- **Laboratório 200 diálogos (`missao_04_1_200.json`):** `0` frases proibidas, `0` alucinações entregues, `0` violações opt-out, `15/15` armadilhas bloqueadas, `6/6` respostas tardias descartadas, **`0,0%` repetição intra-conversa**, **`8,0%` repetição entre clientes diferentes**.
- **Vez Academy 30 cenários inéditos (`missao_04_2_treinamento.json`):** baseline fixo `30/30` aprovadas (média `29.0`, repetições `0`) vs adaptativo `30/30` aprovadas (média `28.5`, repetições `0`) — reportado literalmente sem manipulação.
- **Voice Studio (`voz/test_qualidade_local.py`):** **100% PASS** (`0.0%` clipping, `Δdur=0.0s`).
- **Painel (`npx tsc --noEmit`):** **0 erros**.

