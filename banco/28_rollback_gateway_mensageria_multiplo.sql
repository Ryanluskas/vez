-- ============================================================================
-- 28_ROLLBACK_GATEWAY_MENSAGERIA_MULTIPLO.SQL
-- Rollback determinístico da Migration 28:
-- 1. Remove índices e colunas de estado de envio adicionados na Migration 28
-- 2. Remove a tabela public.operacoes_envio e suas políticas RLS
-- 3. Normaliza registros com valores exclusivos da Migration 28 ('waha',
--    'whatsapp_web', 'openrouter') ANTES de restaurar as constraints da Migration 27
-- ============================================================================

-- 1. Remove índices criados na Migration 28
drop index if exists public.idx_followup_estado_envio_aprovados;
drop index if exists public.idx_rascunhos_estado_envio_aprovados;
drop index if exists public.idx_operacoes_envio_incerto_reconciliacao;
drop index if exists public.idx_operacoes_envio_estado_tenant;
drop index if exists public.idx_conexoes_waha_session_tenant;
drop index if exists public.idx_conexoes_waha_session;
drop index if exists public.idx_conexoes_gateway_tipo;

-- 2. Remove colunas de máquina de estados de envio em rascunhos e solicitacoes_followup
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'rascunhos' and column_name = 'estado_envio'
  ) then
    create table if not exists public.rascunhos_estado_envio_preservado (
      id uuid primary key,
      estado_envio text,
      erro_envio text,
      preservado_em timestamptz not null default now()
    );
    alter table public.rascunhos_estado_envio_preservado enable row level security;
    drop policy if exists rascunhos_estado_envio_preservado_leitura on public.rascunhos_estado_envio_preservado;
    create policy rascunhos_estado_envio_preservado_leitura on public.rascunhos_estado_envio_preservado
      for select to authenticated
      using (exists (select 1 from public.rascunhos r where r.id = rascunhos_estado_envio_preservado.id and r.user_id = (select auth.uid())));
    insert into public.rascunhos_estado_envio_preservado (id, estado_envio, erro_envio)
    select id, estado_envio, erro_envio from public.rascunhos
    where estado_envio is not null or erro_envio is not null
    on conflict (id) do update set
      estado_envio = coalesce(excluded.estado_envio, public.rascunhos_estado_envio_preservado.estado_envio),
      erro_envio = coalesce(excluded.erro_envio, public.rascunhos_estado_envio_preservado.erro_envio),
      preservado_em = now();
  end if;
end $$;

alter table if exists public.rascunhos
  drop constraint if exists rascunhos_estado_envio_check,
  drop column if exists estado_envio,
  drop column if exists worker_envio,
  drop column if exists reservado_em,
  drop column if exists id_mensagem_externo,
  drop column if exists erro_envio,
  drop column if exists tentativas_envio;

alter table if exists public.solicitacoes_followup
  drop constraint if exists solicitacoes_followup_estado_envio_check,
  drop column if exists estado_envio,
  drop column if exists worker_envio,
  drop column if exists reservado_em,
  drop column if exists id_mensagem_externo,
  drop column if exists tentativas_envio;

-- 3. Preservação do Ledger de Auditoria de Envios (Missão 02.5)
-- Regra Crítica: O rollback de gateway NUNCA destrói a trilha de auditoria nem os estados de bloqueio.
-- Todos os registros de operações (pendente, incerto, confirmado) são preservados permanentemente.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'operacoes_envio'
  ) then
    create table if not exists public.operacoes_envio_historico_preservado (like public.operacoes_envio including defaults including identity);
    alter table public.operacoes_envio_historico_preservado drop constraint if exists operacoes_envio_historico_preservado_id_conversa_fkey;
    alter table public.operacoes_envio_historico_preservado drop constraint if exists operacoes_envio_id_conversa_fkey;
    create unique index if not exists idx_operacoes_envio_hist_preservado_unico on public.operacoes_envio_historico_preservado (user_id, chave_operacao);
    alter table public.operacoes_envio_historico_preservado enable row level security;
    drop policy if exists operacoes_envio_preservado_leitura on public.operacoes_envio_historico_preservado;
    create policy operacoes_envio_preservado_leitura on public.operacoes_envio_historico_preservado
      for select to authenticated using ((select auth.uid()) = user_id);
    insert into public.operacoes_envio_historico_preservado
      select * from public.operacoes_envio
      on conflict (user_id, chave_operacao) do update
      set estado = case
            when public.operacoes_envio_historico_preservado.estado in ('confirmado', 'reconciliado') and excluded.estado not in ('confirmado', 'reconciliado') then public.operacoes_envio_historico_preservado.estado
            when public.operacoes_envio_historico_preservado.estado in ('resultado_incerto', 'falhou_definitivamente') and excluded.estado in ('pendente', 'reservado', 'enviando') then public.operacoes_envio_historico_preservado.estado
            else excluded.estado
          end,
          requer_revisao_humana = (public.operacoes_envio_historico_preservado.requer_revisao_humana or excluded.requer_revisao_humana),
          id_mensagem_externo = coalesce(excluded.id_mensagem_externo, public.operacoes_envio_historico_preservado.id_mensagem_externo),
          confirmado_em = coalesce(excluded.confirmado_em, public.operacoes_envio_historico_preservado.confirmado_em),
          incerto_em = coalesce(excluded.incerto_em, public.operacoes_envio_historico_preservado.incerto_em),
          reconciliado_em = coalesce(excluded.reconciliado_em, public.operacoes_envio_historico_preservado.reconciliado_em),
          reconciliado_por = coalesce(excluded.reconciliado_por, public.operacoes_envio_historico_preservado.reconciliado_por),
          resolucao_reconciliacao = coalesce(excluded.resolucao_reconciliacao, public.operacoes_envio_historico_preservado.resolucao_reconciliacao),
          ultimo_erro = coalesce(excluded.ultimo_erro, public.operacoes_envio_historico_preservado.ultimo_erro),
          historico_estados = case
            when jsonb_array_length(excluded.historico_estados) > jsonb_array_length(public.operacoes_envio_historico_preservado.historico_estados)
            then excluded.historico_estados
            else public.operacoes_envio_historico_preservado.historico_estados
          end,
          worker_id = coalesce(excluded.worker_id, public.operacoes_envio_historico_preservado.worker_id),
          tentativas = greatest(excluded.tentativas, public.operacoes_envio_historico_preservado.tentativas),
          reservado_em = coalesce(excluded.reservado_em, public.operacoes_envio_historico_preservado.reservado_em),
          enviando_em = coalesce(excluded.enviando_em, public.operacoes_envio_historico_preservado.enviando_em),
          atualizado_em = greatest(excluded.atualizado_em, public.operacoes_envio_historico_preservado.atualizado_em);
    raise notice 'Ledger de envios preservado em public.operacoes_envio_historico_preservado (% registros).', (select count(*) from public.operacoes_envio);
  end if;
end $$;

drop policy if exists operacoes_envio_leitura   on public.operacoes_envio;
drop policy if exists operacoes_envio_insercao  on public.operacoes_envio;
drop policy if exists operacoes_envio_alteracao on public.operacoes_envio;
drop policy if exists operacoes_envio_remocao   on public.operacoes_envio;

drop table if exists public.operacoes_envio cascade;

-- 4. Normaliza conexoes antes de restaurar constraint original de tipo_provedor
alter table if exists public.conexoes
  drop constraint if exists conexoes_tipo_provedor_check;

update public.conexoes
set
  tipo_provedor = 'evolution',
  ativa = false
where tipo_provedor not in ('evolution', 'wwebjs');

alter table if exists public.conexoes
  drop column if exists gateway_tipo,
  drop column if exists waha_session,
  drop column if exists waha_server_url,
  drop column if exists waha_api_key;

alter table if exists public.conexoes
  add constraint conexoes_tipo_provedor_check check (
    tipo_provedor in ('evolution', 'wwebjs')
  );

-- 5. Normaliza config_ia antes de restaurar constraints originais de provedor
alter table if exists public.config_ia
  drop constraint if exists config_ia_provedor_primario_check,
  drop constraint if exists config_ia_provedor_secundario_check;

update public.config_ia
set provedor_primario = 'gemini'
where provedor_primario = 'openrouter';

update public.config_ia
set provedor_secundario = 'ollama'
where provedor_secundario = 'openrouter';

alter table if exists public.config_ia
  drop column if exists openrouter_modelo_primario,
  drop column if exists openrouter_modelo_secundario;

alter table if exists public.config_ia
  add constraint config_ia_provedor_primario_check check (
    provedor_primario in ('gemini', 'openai', 'claude', 'groq', 'ollama')
  ),
  add constraint config_ia_provedor_secundario_check check (
    provedor_secundario in ('gemini', 'openai', 'claude', 'groq', 'ollama', 'nenhum')
  );
