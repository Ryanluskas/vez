-- =============================================================
-- Vez — Migration 31: Central Inteligente de Operações Comerciais
-- (pausas, modo escola, notificações, qualidade, conhecimento, metas)
--
-- ATENÇÃO: NÃO aplicar automaticamente em produção.
-- Execute manualmente no SQL Editor do Supabase após revisão.
-- Rollback: banco/31_rollback_central_operacoes_comerciais.sql
-- =============================================================

begin;

create table if not exists public.pausas_operacionais (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  escopo       text not null check (escopo in ('global','instancia','conversa','campanha','cliente','modulo')),
  alvo         text,
  ativa        boolean not null default true,
  motivo       text not null default 'Pausa manual',
  ativada_por  text,
  ativada_em   timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);

create table if not exists public.modo_escola_config (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  ativo        boolean not null default true,
  fuso         text not null default 'America/Sao_Paulo',
  dias_semana  jsonb not null default '{}'::jsonb,
  permissoes   jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.notificacoes_operacionais (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  tipo          text not null,
  prioridade    text not null check (prioridade in ('P0','P1','P2','P3')),
  titulo        text not null,
  mensagem      text not null,
  link          text,
  chave_dedup   text,
  resolvida     boolean not null default false,
  adiada_ate    timestamptz,
  criada_em     timestamptz not null default now()
);

create unique index if not exists notificacoes_dedup_aberta
  on public.notificacoes_operacionais (user_id, chave_dedup)
  where resolvida = false and chave_dedup is not null;

create table if not exists public.qualidade_auditorias (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  id_conversa         uuid references public.conversas (id) on delete set null,
  categoria           text not null,
  gravidade           text not null check (gravidade in ('baixa','media','alta','critica')),
  mensagem_origem     text,
  resposta_enviada    text,
  motivo              text not null,
  sugestao_melhoria   text,
  cenario_regressao   jsonb,
  criado_em           timestamptz not null default now()
);

create table if not exists public.conhecimento_exemplos (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  categoria            text not null,
  acao                 text not null,
  contexto             text not null,
  sugestao_vez         text,
  resposta_ryan        text,
  resultado_posterior  text,
  status_promocao      text not null default 'aguardando_laboratorio',
  versao               integer not null default 1,
  historico_versoes    jsonb not null default '[]'::jsonb,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now()
);

create table if not exists public.metas_comerciais (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  meta_ps_mensal         numeric(12,2) not null default 50000.00,
  comissao_referencia_pct numeric(5,2) not null default 37.00,
  divisao_cliente_pct    numeric(5,2) not null default 60.00,
  divisao_ps_pct         numeric(5,2) not null default 40.00,
  atualizado_em          timestamptz not null default now()
);

-- RLS estrito (isolamento por user_id)
alter table public.pausas_operacionais       enable row level security;
alter table public.modo_escola_config        enable row level security;
alter table public.notificacoes_operacionais enable row level security;
alter table public.qualidade_auditorias      enable row level security;
alter table public.conhecimento_exemplos     enable row level security;
alter table public.metas_comerciais          enable row level security;

drop policy if exists pausas_operacionais_owner on public.pausas_operacionais;
create policy pausas_operacionais_owner on public.pausas_operacionais
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists modo_escola_config_owner on public.modo_escola_config;
create policy modo_escola_config_owner on public.modo_escola_config
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists notificacoes_operacionais_owner on public.notificacoes_operacionais;
create policy notificacoes_operacionais_owner on public.notificacoes_operacionais
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists qualidade_auditorias_owner on public.qualidade_auditorias;
create policy qualidade_auditorias_owner on public.qualidade_auditorias
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists conhecimento_exemplos_owner on public.conhecimento_exemplos;
create policy conhecimento_exemplos_owner on public.conhecimento_exemplos
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists metas_comerciais_owner on public.metas_comerciais;
create policy metas_comerciais_owner on public.metas_comerciais
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

commit;
