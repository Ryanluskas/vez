-- ============================================================================
-- 28_GATEWAY_MENSAGERIA_MULTIPLO.SQL
-- Preparação para suporte multi-gateway (Evolution API e WAHA), OpenRouter e
-- Máquina de Estados Persistente de Envios (Missão 02.3).
-- Permite migração gradual, bloqueio persistente de resultados incertos após
-- reboot, reconciliação segura e rollback determinístico sem perda de histórico.
-- ============================================================================

-- 1. Suporte a Múltiplos Gateways em public.conexoes
alter table if exists public.conexoes
  add column if not exists gateway_tipo text not null default 'evolution' check (
    gateway_tipo in ('evolution', 'waha', 'whatsapp_web')
  ),
  add column if not exists waha_session text,
  add column if not exists waha_server_url text,
  add column if not exists waha_api_key text;

-- Atualiza constraint de tipo_provedor em conexoes para aceitar 'waha' e 'whatsapp_web'
alter table if exists public.conexoes
  drop constraint if exists conexoes_tipo_provedor_check;

alter table if exists public.conexoes
  add constraint conexoes_tipo_provedor_check check (
    tipo_provedor in ('evolution', 'waha', 'wwebjs', 'whatsapp_web')
  );

-- 2. Suporte a OpenRouter na tabela public.config_ia
alter table if exists public.config_ia
  add column if not exists openrouter_modelo_primario text default 'anthropic/claude-3.5-haiku',
  add column if not exists openrouter_modelo_secundario text default 'google/gemini-2.5-flash';

alter table if exists public.config_ia
  drop constraint if exists config_ia_provedor_primario_check,
  drop constraint if exists config_ia_provedor_secundario_check;

alter table if exists public.config_ia
  add constraint config_ia_provedor_primario_check check (
    provedor_primario in ('openrouter', 'gemini', 'openai', 'claude', 'groq', 'ollama')
  ),
  add constraint config_ia_provedor_secundario_check check (
    provedor_secundario in ('openrouter', 'gemini', 'openai', 'claude', 'groq', 'ollama', 'nenhum')
  );

-- 3. Máquina de Estados Persistente de Envios (public.operacoes_envio)
-- Estados oficiais:
--   pendente -> reservado -> enviando -> confirmado | resultado_incerto | falhou_definitivamente -> reconciliado
create table if not exists public.operacoes_envio (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  id_conversa             uuid references public.conversas (id) on delete cascade,
  chave_operacao          text not null,
  tipo_origem             text not null check (
                            tipo_origem in ('rascunho', 'followup', 'dossie', 'manual')
                          ),
  id_origem               text not null,
  gateway                 text not null default 'evolution' check (
                            gateway in ('evolution', 'waha', 'whatsapp_web')
                          ),
  id_conexao              text,
  destino                 text not null,
  texto_hash              text not null,
  texto_envio             text,
  estado                  text not null default 'pendente' check (
                            estado in (
                              'pendente',
                              'reservado',
                              'enviando',
                              'confirmado',
                              'resultado_incerto',
                              'falhou_definitivamente',
                              'reconciliado'
                            )
                          ),
  worker_id               text,
  tentativas              integer not null default 0 check (tentativas >= 0),
  id_mensagem_externo     text,
  ultimo_erro             text,
  resolucao_reconciliacao text,
  requer_revisao_humana   boolean not null default false,
  reservado_em            timestamptz,
  enviando_em             timestamptz,
  confirmado_em           timestamptz,
  incerto_em              timestamptz,
  reconciliado_em         timestamptz,
  reconciliado_por        text,
  historico_estados       jsonb not null default '[]'::jsonb,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now(),
  constraint operacoes_envio_chave_unica unique (user_id, chave_operacao)
);

comment on table public.operacoes_envio is
  'Ledger transacional e máquina de estados persistente de envios WhatsApp para impedir duplicidade após timeout, queda de banco ou reinicialização do motor.';

-- RLS multi-tenant em public.operacoes_envio
alter table public.operacoes_envio enable row level security;

drop policy if exists operacoes_envio_leitura   on public.operacoes_envio;
drop policy if exists operacoes_envio_insercao  on public.operacoes_envio;
drop policy if exists operacoes_envio_alteracao on public.operacoes_envio;
drop policy if exists operacoes_envio_remocao   on public.operacoes_envio;

create policy operacoes_envio_leitura on public.operacoes_envio
  for select to authenticated using ((select auth.uid()) = user_id);

create policy operacoes_envio_insercao on public.operacoes_envio
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy operacoes_envio_alteracao on public.operacoes_envio
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy operacoes_envio_remocao on public.operacoes_envio
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 4. Colunas de controle de estado de envio em public.rascunhos e public.solicitacoes_followup
alter table if exists public.rascunhos
  add column if not exists atualizado_em timestamptz default now(),
  add column if not exists estado_envio text not null default 'pendente',
  add column if not exists worker_envio text,
  add column if not exists reservado_em timestamptz,
  add column if not exists id_mensagem_externo text,
  add column if not exists erro_envio text,
  add column if not exists tentativas_envio integer not null default 0;

alter table if exists public.rascunhos
  drop constraint if exists rascunhos_estado_envio_check;

alter table if exists public.rascunhos
  add constraint rascunhos_estado_envio_check check (
    estado_envio in (
      'pendente',
      'reservado',
      'enviando',
      'confirmado',
      'resultado_incerto',
      'falhou_definitivamente',
      'reconciliado'
    )
  );

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'rascunhos_estado_envio_preservado'
  ) then
    update public.rascunhos r
    set estado_envio = coalesce(p.estado_envio, r.estado_envio),
        erro_envio = coalesce(r.erro_envio, p.erro_envio)
    from public.rascunhos_estado_envio_preservado p
    where r.id = p.id and p.estado_envio is not null;
  end if;

  update public.rascunhos
  set estado_envio = 'resultado_incerto'
  where (erro_envio like '%[RESULTADO_INCERTO]%' or erro_envio like '%incerto%')
    and (estado_envio is null or estado_envio = 'pendente');
end $$;

alter table if exists public.solicitacoes_followup
  add column if not exists estado_envio text not null default 'pendente',
  add column if not exists worker_envio text,
  add column if not exists reservado_em timestamptz,
  add column if not exists id_mensagem_externo text,
  add column if not exists tentativas_envio integer not null default 0;

alter table if exists public.solicitacoes_followup
  drop constraint if exists solicitacoes_followup_estado_envio_check;

alter table if exists public.solicitacoes_followup
  add constraint solicitacoes_followup_estado_envio_check check (
    estado_envio in (
      'pendente',
      'reservado',
      'enviando',
      'confirmado',
      'resultado_incerto',
      'falhou_definitivamente',
      'reconciliado'
    )
  );

-- 5. Índices para consultas por gateway, concorrência e reconciliação
create index if not exists idx_conexoes_gateway_tipo
  on public.conexoes (user_id, gateway_tipo);

create unique index if not exists idx_conexoes_waha_session_tenant
  on public.conexoes (user_id, waha_session)
  where waha_session is not null;

create index if not exists idx_operacoes_envio_estado_tenant
  on public.operacoes_envio (user_id, estado, atualizado_em desc);

create index if not exists idx_operacoes_envio_incerto_reconciliacao
  on public.operacoes_envio (user_id, estado, id_conversa)
  where estado in ('resultado_incerto', 'reservado', 'enviando');

create index if not exists idx_rascunhos_estado_envio_aprovados
  on public.rascunhos (user_id, estado_envio, criado_em asc)
  where status = 'aprovado' and enviado_em is null;

create index if not exists idx_followup_estado_envio_aprovados
  on public.solicitacoes_followup (user_id, estado_envio, criado_em asc)
  where status = 'aprovada' and enviado_em is null;

-- 6. Restauração automática de registros do ledger preservados durante rollback (Missão 02.5 / Missão 06B)
do $$
begin
  -- Preserva e sincroniza estado_envio incerto para rascunhos sem ledger
  update public.rascunhos
  set estado_envio = 'resultado_incerto'
  where (erro_envio like '%[RESULTADO_INCERTO]%' or erro_envio like '%incerto%')
    and (estado_envio is null or estado_envio = 'pendente');

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'operacoes_envio_historico_preservado'
  ) then
    insert into public.operacoes_envio (
      id, user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
      id_conexao, destino, texto_envio, texto_hash, estado, worker_id, tentativas,
      id_mensagem_externo, ultimo_erro, requer_revisao_humana, resolucao_reconciliacao,
      reconciliado_por, historico_estados, reservado_em, enviando_em, confirmado_em,
      incerto_em, reconciliado_em, criado_em, atualizado_em
    )
    select
      a.id, a.user_id,
      case when c.id is not null then a.id_conversa else null end as id_conversa,
      a.chave_operacao, a.tipo_origem, a.id_origem, a.gateway,
      a.id_conexao, a.destino, a.texto_envio, a.texto_hash, a.estado, a.worker_id, a.tentativas,
      a.id_mensagem_externo, a.ultimo_erro, a.requer_revisao_humana, a.resolucao_reconciliacao,
      a.reconciliado_por, a.historico_estados, a.reservado_em, a.enviando_em, a.confirmado_em,
      a.incerto_em, a.reconciliado_em, a.criado_em, a.atualizado_em
    from public.operacoes_envio_historico_preservado a
    left join public.conversas c on c.id = a.id_conversa
    on conflict (user_id, chave_operacao) do update
    set estado = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.estado
          when public.operacoes_envio.estado in ('confirmado', 'reconciliado') then public.operacoes_envio.estado
          when excluded.estado in ('confirmado', 'reconciliado') then excluded.estado
          when public.operacoes_envio.estado in ('resultado_incerto', 'falhou_definitivamente') then public.operacoes_envio.estado
          when excluded.estado in ('resultado_incerto', 'falhou_definitivamente') and public.operacoes_envio.estado in ('pendente', 'reservado', 'enviando') then excluded.estado
          else public.operacoes_envio.estado
        end,
        requer_revisao_humana = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.requer_revisao_humana
          else (public.operacoes_envio.requer_revisao_humana or excluded.requer_revisao_humana)
        end,
        id_mensagem_externo = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.id_mensagem_externo
          else coalesce(public.operacoes_envio.id_mensagem_externo, excluded.id_mensagem_externo)
        end,
        confirmado_em = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.confirmado_em
          else coalesce(public.operacoes_envio.confirmado_em, excluded.confirmado_em)
        end,
        incerto_em = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.incerto_em
          else coalesce(public.operacoes_envio.incerto_em, excluded.incerto_em)
        end,
        reconciliado_em = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.reconciliado_em
          else coalesce(public.operacoes_envio.reconciliado_em, excluded.reconciliado_em)
        end,
        reconciliado_por = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.reconciliado_por
          else coalesce(public.operacoes_envio.reconciliado_por, excluded.reconciliado_por)
        end,
        resolucao_reconciliacao = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.resolucao_reconciliacao
          else coalesce(public.operacoes_envio.resolucao_reconciliacao, excluded.resolucao_reconciliacao)
        end,
        ultimo_erro = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.ultimo_erro
          else coalesce(public.operacoes_envio.ultimo_erro, excluded.ultimo_erro)
        end,
        historico_estados = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.historico_estados
          when jsonb_array_length(public.operacoes_envio.historico_estados) >= jsonb_array_length(excluded.historico_estados)
          then public.operacoes_envio.historico_estados
          else excluded.historico_estados
        end,
        worker_id = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.worker_id
          else coalesce(public.operacoes_envio.worker_id, excluded.worker_id)
        end,
        tentativas = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.tentativas
          else greatest(public.operacoes_envio.tentativas, excluded.tentativas)
        end,
        reservado_em = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.reservado_em
          else coalesce(public.operacoes_envio.reservado_em, excluded.reservado_em)
        end,
        enviando_em = case
          when public.operacoes_envio.atualizado_em >= excluded.atualizado_em then public.operacoes_envio.enviando_em
          else coalesce(public.operacoes_envio.enviando_em, excluded.enviando_em)
        end,
        atualizado_em = greatest(public.operacoes_envio.atualizado_em, excluded.atualizado_em);
    raise notice 'Ledger de envios restaurado com sucesso a partir de operacoes_envio_historico_preservado.';
  end if;
end $$;
