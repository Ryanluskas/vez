-- ============================================================================
-- ROLLBACK MIGRATION 33 — PREFERÊNCIA DE CANAL E MEMÓRIA COMERCIAL
--
-- STATUS: LOCAL / VALIDADO APENAS EM POSTGRESQL 16 DESCARTÁVEL
-- Remove somente índice, constraint e colunas adicionadas pela Migration 33.
-- ============================================================================

begin;

drop index if exists public.idx_conversas_preferencia_canal;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'conversas_preferencia_canal_check'
  ) then
    alter table public.conversas
      drop constraint conversas_preferencia_canal_check;
  end if;
end $$;

alter table public.conversas
  drop column if exists preferencia_canal;

alter table public.memoria
  drop column if exists memoria_comercial;

commit;
