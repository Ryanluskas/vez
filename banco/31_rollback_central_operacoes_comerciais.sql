-- =============================================================
-- Vez — Rollback da Migration 31
-- Remove apenas as 6 tabelas criadas na Migration 31.
-- =============================================================

begin;

drop table if exists public.metas_comerciais;
drop table if exists public.conhecimento_exemplos;
drop table if exists public.qualidade_auditorias;
drop table if exists public.notificacoes_operacionais;
drop table if exists public.modo_escola_config;
drop table if exists public.pausas_operacionais;

commit;
