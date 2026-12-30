-- ============================================================================
-- ROLLBACK MIGRATION 34 — SALES INTELLIGENCE (MISSÃO 04.2)
--
-- STATUS: LOCAL / SOMENTE PARA REVERSÃO EM AMBIENTE CONTROLADO
-- ============================================================================

begin;

drop table if exists public.sessoes_treinamento_noturno;
drop table if exists public.aprendizados_pendentes;
drop table if exists public.avaliacoes_ryan;
drop table if exists public.experiencias_comerciais;
drop table if exists public.estado_cerebro_comercial;

commit;
