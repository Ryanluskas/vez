-- ============================================================================
-- MIGRATION 33 — PREFERÊNCIA PERSISTENTE DE CANAL E MEMÓRIA COMERCIAL (MISSÃO 04)
--
-- STATUS: LOCAL / PENDENTE DE REVISÃO (NÃO APLICADA EM PRODUÇÃO)
-- Reversível via: banco/33_rollback_preferencia_canal_e_memoria_comercial.sql
-- ============================================================================

begin;

-- 1. Preferência persistente de canal por conversa (automatico | texto | audio)
alter table public.conversas
  add column if not exists preferencia_canal text not null default 'automatico';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'conversas_preferencia_canal_check'
  ) then
    alter table public.conversas
      add constraint conversas_preferencia_canal_check
      check (preferencia_canal in ('automatico', 'texto', 'audio'));
  end if;
end $$;

-- 2. Memória comercial estruturada (dúvidas respondidas, objetivo, objeções,
--    preferência, propostas, condições confirmadas, docs, última pergunta, próxima ação)
alter table public.memoria
  add column if not exists memoria_comercial jsonb not null default '{}'::jsonb;

create index if not exists idx_conversas_preferencia_canal
  on public.conversas (user_id, preferencia_canal)
  where preferencia_canal <> 'automatico';

commit;
