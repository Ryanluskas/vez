-- =============================================================
-- Vez — Rollback da Migration 30: Listas e Campanhas + Bot Master
--
-- ATENÇÃO: Este rollback remove somente as colunas/tabela criadas
-- na Migration 30. Dados preexistentes em `listas`, `lista_clientes`
-- e `conversas` são preservados.
-- =============================================================

begin;

drop policy if exists bot_master_abordagens_leitura on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_insercao on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_alteracao on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_remocao on public.bot_master_abordagens;

drop table if exists public.bot_master_abordagens;

drop index if exists public.conversas_por_estado_operacional;
drop index if exists public.conversas_por_lista_origem;

alter table public.conversas
  drop column if exists estado_operacional,
  drop column if exists id_lista_origem;

alter table public.listas
  drop column if exists cidade,
  drop column if exists estado,
  drop column if exists convenio,
  drop column if exists origem,
  drop column if exists id_conexao,
  drop column if exists situacao,
  drop column if exists responsavel,
  drop column if exists historico;

commit;
