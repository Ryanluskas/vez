# Backup e Procedimento de Aplicação no Supabase (Piloto Supervisionado)

> **Status:** Aguardando autorização explícita do Ryan. **Nenhuma escrita ou DDL foi executada no banco de produção.**

## 1. Diagnóstico Somente Leitura (Migrations 28 a 34)

Auditoria executada em `2026-12-30` via `motor/scripts/auditar_supabase_somente_leitura.mjs` (estritamente `SELECT ... LIMIT 0` + `allana_indicadores` somente leitura):

| Migration | Arquivo | Estado Real no Supabase | Evidência |
|---|---|---|---|
| **28** | `28_gateway_mensageria_multiplo.sql` | **APLICADA** | `operacoes_envio` (25 linhas), `conexoes` (2 linhas), `config_ia`, `rascunhos`, `solicitacoes_followup` OK |
| **29** | `29_operacao_allana.sql` | **APLICADA** | `allana_solicitacoes`, `allana_historico`, `allana_documentos` acessíveis; `allana_configuracao`, `allana_respostas`, `allana_atendimento_origem` com `REVOKE` (`42501`) conforme script; RPC `allana_indicadores()` respondeu `ok: true` |
| **30** | `30_listas_campanhas_fluxo_comercial.sql` | **APLICADA** | `listas` (metadados), `conversas.estado_operacional`, `conversas.id_lista_origem`, `bot_master_abordagens` (0 linhas) OK |
| **31** | `31_central_operacoes_comerciais.sql` | **APLICADA** | `pausas_operacionais`, `modo_escola_config`, `notificacoes_operacionais`, `qualidade_auditorias`, `conhecimento_exemplos`, `metas_comerciais` (0 linhas) OK |
| **32** | `32_consolidacao_p0_idempotencia_autoria_audio.sql` | **PENDENTE** | Faltam `operacoes_envio.tipo_mensagem` e `allana_solicitacoes.estado_despacho` (`42703`) |
| **33** | `33_preferencia_canal_e_memoria_comercial.sql` | **PENDENTE** | Faltam `conversas.preferencia_canal` e `memoria.memoria_comercial` (`42703`) |
| **34** | `34_sales_intelligence.sql` | **PENDENTE** | Faltam as 5 tabelas (`estado_cerebro_comercial`, `experiencias_comerciais`, `avaliacoes_ryan`, `aprendizados_pendentes`, `sessoes_treinamento_noturno` — `PGRST205`) |

> **Atenção:** `banco/SQL_PENDENTE_PILOTO_SUPERVISIONADO.sql` contém **exclusivamente** as migrations `32`, `33` e `34` (as `28`, `29`, `30` e `31` já estão aplicadas e não são reexecutadas). Todas as 3 pendentes já foram validadas em instalação limpa, upgrade com dados existentes, rollback e concorrência real no PostgreSQL 16 isolado (`127.0.0.1:5433`).

## 2. Backup Obrigatório Antes de Aplicar
1. No painel do **Supabase → Project Settings → Database → Backups**, confirme que existe um ponto de restauração recente ou clique em **Create backup** (se disponível no plano).
2. Caso tenha `DATABASE_URL` / `pg_dump` local, exporte um dump somente-leitura antes da alteração:
   ```powershell
   pg_dump "$env:DATABASE_URL" --schema=public --format=custom --file="backup_vez_pre_32_34.dump"
   ```
   *(Nunca versionar arquivos `.dump` ou `.sql` de backup com dados reais!)*
3. Alternativa rápida sem `pg_dump`: no **Supabase → Table Editor**, exporte CSV de `operacoes_envio` (25 linhas), `conexoes` (2 linhas), `conversas` e `memoria`.

## 3. Procedimento de Aplicação Manual (Quando Autorizado pelo Ryan)
1. Abra o **Supabase → SQL Editor → New query**.
2. Cole o conteúdo integral de [`banco/SQL_PENDENTE_PILOTO_SUPERVISIONADO.sql`](../banco/SQL_PENDENTE_PILOTO_SUPERVISIONADO.sql).
3. Revise rapidamente e clique em **Run**.
   - As migrations `32`, `33` e `34` rodam cada uma em sua transação (`begin; ... commit;`), são aditivas e preservam os 25 registros de `operacoes_envio` e demais dados existentes.
4. Após executar, rode novamente a auditoria somente leitura:
   ```powershell
   Set-Location 'D:\01_Projetos\Programacao\Bots_Automacoes\vez\motor'
   node scripts/auditar_supabase_somente_leitura.mjs
   ```
   O resultado esperado é **todas as migrations 28 a 34 com status `APLICADA`** (ou `29` apenas com `42501` esperado nas tabelas protegidas por `REVOKE` e `allana_indicadores: ok`).

## 4. Plano de Reversão (Rollback)
Caso ocorra qualquer inconsistência após aplicar, execute no **SQL Editor** na ordem inversa:
1. `banco/34_rollback_sales_intelligence.sql`
2. `banco/33_rollback_preferencia_canal_e_memoria_comercial.sql`
3. `banco/32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql`
*(Não há perda de dados nas tabelas originais `conversas`, `memoria`, `conexoes`, `operacoes_envio` ou `allana_solicitacoes`.)*
