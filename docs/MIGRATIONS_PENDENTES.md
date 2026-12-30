# Migrations Pendentes e Auditoria em PostgreSQL 16 Isolado (Missão 04.5)

> **ATENÇÃO:** Nenhuma migration foi aplicada automaticamente em produção. Todos os testes abaixo ocorreram exclusivamente em bancos descartáveis no PostgreSQL 16 local (`127.0.0.1:5433`), removidos ao final.

## 1. Cadeia de Dependências Verificada
`01–27 (base + rascunhos.enviado_em + solicitacoes_followup.enviado_em)` → **`28_gateway_mensageria_multiplo.sql`** (cria `public.operacoes_envio`) → **`29_operacao_allana.sql`** (cria tabelas e RPCs da Allana) → **`32_consolidacao_p0_idempotencia_autoria_audio.sql`** → **`33_preferencia_canal_e_memoria_comercial.sql`** → **`34_sales_intelligence.sql`**.

> **Descoberta importante da auditoria:** `32` pressupõe a existência prévia de `public.operacoes_envio` (criada na **`28`**) e das colunas `enviado_em` em `rascunhos` (`04_fase3.sql`) e `solicitacoes_followup` (`22_evolution_e_followups.sql`).

## 2. Resultado Real em PostgreSQL 16 Isolado (`auditar_migrations_pg16.mjs`)
- **Instalação limpa (`28 → 29 → 32 → 33 → 34`):** **OK**
  - `19` tabelas criadas no schema `public`.
  - **`12` tabelas com Row-Level Security (RLS) ativo:** `allana_atendimento_origem`, `allana_configuracao`, `allana_documentos`, `allana_historico`, `allana_respostas`, `allana_solicitacoes`, `aprendizados_pendentes`, `avaliacoes_ryan`, `estado_cerebro_comercial`, `experiencias_comerciais`, `operacoes_envio`, `sessoes_treinamento_noturno`.
  - **3 RPCs verificadas:** `allana_indicadores`, `allana_receber`, `allana_reservar_envio`.
- **Upgrade a partir do schema anterior com dados existentes:** **OK** (`conversas` e `solicitacoes_followup` pré-existentes integralmente preservados).
- **Concorrência real entre 2 workers independentes disputando o mesmo follow-up (`operacoes_envio`):** **OK** (`workerAInseriu = 1`, `workerBInseriu = 0`, `totalLinhasPersistidas = 1`).
- **Rollback (`34 → 33 → 32`) + reaplicação + idempotência:** **OK** (`idempotente: true`).

## 3. Procedimento Seguro para Produção (Quando Autorizado pelo Ryan)
1. **Backup:** exportar snapshot/pg_dump antes de qualquer SQL.
2. **Ordem de aplicação manual no SQL Editor do Supabase:**
   - Conferir se `28` e `29` já estão aplicadas.
   - Aplicar `32_consolidacao_p0_idempotencia_autoria_audio.sql`
   - Aplicar `33_preferencia_canal_e_memoria_comercial.sql`
   - Aplicar `34_sales_intelligence.sql`
3. **Verificação pós-aplicação:** executar `banco/VERIFICACAO_POS_MIGRACAO.sql` e confirmar RLS ativo nas 12 tabelas acima.
4. **Recuperação (rollback):** aplicar na ordem inversa `34_rollback` → `33_rollback` → `32_rollback`.
