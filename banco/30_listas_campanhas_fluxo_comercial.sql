-- =============================================================
-- Vez — Migration 30: Listas e Campanhas + Fluxo Comercial Real
--   + Sincronização WhatsApp Bot Master (aditiva e idempotente)
--
-- ATENÇÃO: NÃO aplicar automaticamente em produção.
-- Execute manualmente no SQL Editor do Supabase após revisão.
-- Rollback correspondente: banco/30_rollback_listas_campanhas_fluxo_comercial.sql
-- =============================================================

begin;

-- 1. Metadados operacionais em public.listas (preserva 100% das listas anteriores)
alter table public.listas
  add column if not exists cidade text,
  add column if not exists estado text,
  add column if not exists convenio text,
  add column if not exists origem text not null default 'importacao_manual',
  add column if not exists id_conexao uuid references public.conexoes (id) on delete set null,
  add column if not exists situacao text not null default 'ativa'
    check (situacao in ('importada', 'ativa', 'em_campanha', 'pausada', 'encerrada')),
  add column if not exists responsavel text,
  add column if not exists historico jsonb not null default '[]'::jsonb;

-- 2. Estado operacional canônico e vínculo com lista de origem em public.conversas
alter table public.conversas
  add column if not exists estado_operacional text
    check (estado_operacional is null or estado_operacional in (
      'IMPORTADO',
      'AGUARDANDO_ABORDAGEM',
      'ABORDADO',
      'AGUARDANDO_RESPOSTA',
      'RESPONDEU',
      'IDENTIDADE_CONFIRMADA',
      'APRESENTACAO_REALIZADA',
      'AGUARDANDO_AUTORIZACAO',
      'SIMULACAO_AUTORIZADA',
      'SIMULACAO_SOLICITADA',
      'AGUARDANDO_ALLANA',
      'SIMULACAO_RECEBIDA',
      'PROPOSTA_EM_REVISAO',
      'PROPOSTA_APRESENTADA',
      'NEGOCIACAO',
      'INTERESSADO',
      'AGUARDANDO_DOCUMENTOS',
      'DOCUMENTACAO_PARCIAL',
      'DOCUMENTACAO_RECEBIDA',
      'PRONTO_PARA_CONFERENCIA',
      'PRONTO_PARA_CRM',
      'ENCAMINHADO_CRM',
      'CONCLUIDO',
      'SEM_INTERESSE',
      'NUMERO_INCORRETO',
      'NAO_CONTATAR',
      'ATENDIMENTO_HUMANO'
    )),
  add column if not exists id_lista_origem uuid references public.listas (id) on delete set null;

create index if not exists conversas_por_estado_operacional
  on public.conversas (user_id, estado_operacional)
  where estado_operacional is not null;

create index if not exists conversas_por_lista_origem
  on public.conversas (user_id, id_lista_origem)
  where id_lista_origem is not null;

-- 3. Registro estruturado de abordagens do WhatsApp Bot Master (sem duplicação)
create table if not exists public.bot_master_abordagens (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  id_lista               uuid references public.listas (id) on delete set null,
  id_conversa            uuid references public.conversas (id) on delete set null,

  telefone               text not null,
  nome                   text,
  numero_whatsapp_origem text,
  mensagem_enviada       text,
  id_mensagem_original   text,

  status                 text not null default 'importado'
    check (status in (
      'importado',
      'selecionado',
      'abordagem_enviada',
      'abordagem_confirmada',
      'cliente_respondeu',
      'atendimento_iniciado',
      'pausado_pelo_vez'
    )),
  confirmada             boolean not null default false,
  respondeu              boolean not null default false,
  pausar_bot_master      boolean not null default false,

  enviada_em             timestamptz,
  respondida_em          timestamptz,
  assumido_vez_em        timestamptz,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);

comment on table public.bot_master_abordagens is
  'Registro de abordagens do WhatsApp Bot Master com trava de handoff para impedir sequencias conflitantes.';

-- Evita duplicar a mesma mensagem original do Bot Master para o mesmo usuario.
create unique index if not exists bot_master_msg_original_unica
  on public.bot_master_abordagens (user_id, id_mensagem_original)
  where id_mensagem_original is not null;

create index if not exists bot_master_por_telefone
  on public.bot_master_abordagens (user_id, telefone, enviada_em desc);

create index if not exists bot_master_por_lista
  on public.bot_master_abordagens (user_id, id_lista, status);

-- 4. Row-Level Security estrito (isolamento por user_id)
alter table public.bot_master_abordagens enable row level security;

drop policy if exists bot_master_abordagens_leitura on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_insercao on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_alteracao on public.bot_master_abordagens;
drop policy if exists bot_master_abordagens_remocao on public.bot_master_abordagens;

create policy bot_master_abordagens_leitura on public.bot_master_abordagens
  for select to authenticated using ((select auth.uid()) = user_id);

create policy bot_master_abordagens_insercao on public.bot_master_abordagens
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy bot_master_abordagens_alteracao on public.bot_master_abordagens
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy bot_master_abordagens_remocao on public.bot_master_abordagens
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
