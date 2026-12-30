-- ============================================================================
-- VEZ - MIGRATIONS PENDENTES CONSOLIDADAS (FASE 1)
-- Ordem segura, idempotente e NAO destrutiva: 21 -> 26 -> 27 -> 28
-- NAO recria tabelas existentes nem apaga dados.
-- Execute no SQL Editor do Supabase (projeto voxntxzomdymvsjhzamg) SOMENTE
-- apos revisar.
-- ============================================================================

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- ETAPA 1 DE 4: banco/21_pendencia_concluida.sql
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

/*
  ============================================================================
  A PENDÊNCIA PRECISA SABER TERMINAR

  Bug encontrado numa conversa real, e ele para o produto inteiro.

  A varredura do motor busca as pendências respondidas mais antigas, limite
  de 10, e pula as que já viraram rascunho. Só que "já virou rascunho" não
  mudava nada no banco: a linha continuava 'respondida' para sempre e
  continuava ocupando a janela das 10 mais antigas.

  Chegando à décima resposta na Fila, a janela fica cheia de trabalho já
  feito e NENHUMA resposta nova do consultor chega ao cliente. Nunca mais.
  Sem erro no log, sem alerta: ele responde no painel, o painel diz que
  está tudo certo, e o cliente não recebe nada.

  Foi exatamente o que aconteceu: a conta tinha 7 pendências antigas mais
  as 3 de um teste, deu 10, e a Fila parou.

  'concluida' é o estado que faltava — respondida E entregue. O painel não
  se importa (ele só olha 'aberta'), e a varredura passa a enxergar só o
  que ainda tem trabalho.
  ============================================================================
*/

alter table pendencias drop constraint if exists pendencias_status_check;

alter table pendencias
  add constraint pendencias_status_check
  check (status in ('aberta', 'respondida', 'concluida'));

/*
  Destrava o que já está preso: toda pendência respondida que JÁ virou
  rascunho está concluída por definição — o cliente recebeu.
*/
update pendencias p
   set status = 'concluida'
 where p.status = 'respondida'
   and exists (select 1 from rascunhos r where r.id_pendencia = p.id);

/* A varredura do motor lê por aqui. */
create index if not exists pendencias_a_processar
  on pendencias (respondida_em)
  where status = 'respondida';

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- ETAPA 2 DE 4: banco/26_consentimento_e_auditoria_lgpd.sql
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

-- ============================================================================
-- 26_CONSENTIMENTO_E_AUDITORIA_LGPD.SQL
-- Criação da tabela de auditoria formal de consentimento e opt-out (LGPD).
-- Registra todas as solicitações de descadastramento, reativações voluntárias
-- e bloqueios comerciais, vinculadas à organização (user_id) para isolamento multi-tenant.
-- ============================================================================

create table if not exists public.consentimento_historico (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  id_conversa uuid references public.conversas(id) on delete set null,
  telefone text not null,
  tipo_evento text not null check (
    tipo_evento in (
      'opt_out_solicitado',
      'opt_in_reativacao',
      'exclusao_dados',
      'bloqueio_comercial'
    )
  ),
  canal text not null default 'whatsapp',
  mensagem_gatilho text,
  ip_origem text,
  detalhes jsonb default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

-- Índices para buscas performáticas por organização e telefone
create index if not exists idx_consentimento_user_tel
  on public.consentimento_historico (user_id, telefone);

create index if not exists idx_consentimento_conversa
  on public.consentimento_historico (id_conversa);

create index if not exists idx_consentimento_criado
  on public.consentimento_historico (criado_em desc);

-- ============================================================================
-- POLÍTICAS DE ROW LEVEL SECURITY (RLS) — ISOLAMENTO MULTI-TENANT ESTRITO
-- ============================================================================

alter table public.consentimento_historico enable row level security;

-- Política de Leitura: usuários só visualizam eventos de consentimento da sua organização
drop policy if exists "consentimento_select_tenant" on public.consentimento_historico;
create policy "consentimento_select_tenant"
  on public.consentimento_historico
  for select
  using (
    auth.uid() is not null and auth.uid() = user_id
  );

-- Política de Inserção: usuários só inserem na sua organização
drop policy if exists "consentimento_insert_tenant" on public.consentimento_historico;
create policy "consentimento_insert_tenant"
  on public.consentimento_historico
  for insert
  with check (
    auth.uid() is not null and auth.uid() = user_id
  );

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- ETAPA 3 DE 4: banco/27_estado_conversacional_e_seguranca_dossie.sql
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

-- ============================================================================
-- 27_ESTADO_CONVERSACIONAL_E_SEGURANCA_DOSSIE.SQL
-- Evolução do estado conversacional explícito em public.memoria e
-- endurecimento criptográfico/idempotência em public.operacoes_pagamento.
-- Idempotente e reversível (o procedimento de reversão está disponível em
-- banco/27_rollback_estado_conversacional_e_seguranca_dossie.sql).
-- ============================================================================

-- 1. Estado conversacional explícito na tabela public.memoria
alter table public.memoria
  add column if not exists recusas jsonb not null default '[]'::jsonb,
  add column if not exists objecoes_identificadas jsonb not null default '[]'::jsonb,
  add column if not exists ultima_pergunta_agente text,
  add column if not exists ultima_pergunta_cliente text,
  add column if not exists contexto_campanha jsonb default '{}'::jsonb;

-- 2. Endurecimento de aprovação, replay protection e rastreio de envio parcial em public.operacoes_pagamento
alter table public.operacoes_pagamento
  add column if not exists documentos_hash text,
  add column if not exists dados_bancarios_hash text,
  add column if not exists aprovacao_consumida_em timestamptz,
  add column if not exists nonce_aprovacao text,
  add column if not exists texto_pagamento_enviado boolean not null default false,
  add column if not exists documentos_enviados jsonb not null default '[]'::jsonb,
  add column if not exists erro_envio text,
  add column if not exists requer_reaprovacao boolean not null default false,
  add column if not exists motivo_reaprovacao text,
  add column if not exists tentativas_envio integer not null default 0,
  add column if not exists ultima_tentativa_em timestamptz,
  add column if not exists historico_tentativas jsonb not null default '[]'::jsonb,
  add column if not exists pendente_reconciliacao boolean not null default false;

-- 3. Atualização da constraint de status de operacoes_pagamento
-- Suporta o ciclo completo: conferencia, aprovacao, lock concorrente (em_encaminhamento),
-- falhas parciais (erro_envio_parcial) e despacho confirmado (encaminhado).
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'operacoes_pagamento_status_check'
  ) then
    alter table public.operacoes_pagamento
      drop constraint operacoes_pagamento_status_check;
  end if;
exception
  when others then null;
end $$;

alter table public.operacoes_pagamento
  add constraint operacoes_pagamento_status_check
  check (
    status in (
      'em_coleta',
      'em_conferencia',
      'conferido_pendente_aprovacao',
      'pendente_aprovacao',
      'aprovado',
      'em_encaminhamento',
      'encaminhado',
      'erro_envio_parcial',
      'rejeitado',
      'cancelado'
    )
  );

-- 4. Migração controlada de operações legadas aprovadas sem hashes completos ou com assinatura legada
-- Padronizado em 'conferido_pendente_aprovacao' conforme migration 25 e motor/src/dossie/aprovacao.js
update public.operacoes_pagamento
set
  status = 'conferido_pendente_aprovacao',
  hash_aprovacao = null,
  aprovado_em = null,
  requer_reaprovacao = true,
  motivo_reaprovacao = 'Reaprovação exigida pela política de integridade HMAC-SHA256 exclusiva (Migration 27)'
where
  status = 'aprovado'
  and (
    documentos_hash is null
    or dados_bancarios_hash is null
    or hash_aprovacao is null
    or length(hash_aprovacao) <> 64
  );

-- 5. Índices para auditoria e prevenção de replay
create index if not exists idx_operacoes_pagamento_status_tenant
  on public.operacoes_pagamento (user_id, status);

create unique index if not exists idx_operacoes_pagamento_nonce_unico
  on public.operacoes_pagamento (nonce_aprovacao)
  where nonce_aprovacao is not null;

-- 6. Restauração automática de operações de pagamento preservadas durante rollback (Missão 05 / P0-07)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'operacoes_pagamento_historico_preservado'
  ) then
    update public.operacoes_pagamento op
    set status = case
          when op.status = 'encaminhado' then op.status
          else p.status
        end,
        pendente_reconciliacao = case
          when op.status = 'encaminhado' then false
          else p.pendente_reconciliacao
        end,
        nonce_aprovacao = coalesce(op.nonce_aprovacao, p.nonce_aprovacao),
        tentativas_envio = greatest(coalesce(op.tentativas_envio, 0), coalesce(p.tentativas_envio, 0)),
        historico_tentativas = coalesce(op.historico_tentativas, p.historico_tentativas),
        documentos_enviados = coalesce(op.documentos_enviados, p.documentos_enviados),
        erro_envio = case
          when op.status = 'encaminhado' then op.erro_envio
          else coalesce(op.erro_envio, p.erro_envio)
        end,
        documentos_hash = coalesce(op.documentos_hash, p.documentos_hash),
        dados_bancarios_hash = coalesce(op.dados_bancarios_hash, p.dados_bancarios_hash),
        ultima_tentativa_em = greatest(op.ultima_tentativa_em, p.ultima_tentativa_em),
        motivo_reaprovacao = coalesce(op.motivo_reaprovacao, p.motivo_reaprovacao),
        requer_reaprovacao = coalesce(op.requer_reaprovacao, p.requer_reaprovacao),
        texto_pagamento_enviado = coalesce(op.texto_pagamento_enviado, p.texto_pagamento_enviado),
        aprovacao_consumida_em = coalesce(op.aprovacao_consumida_em, p.aprovacao_consumida_em)
    from public.operacoes_pagamento_historico_preservado p
    where op.id = p.id;
    raise notice 'Dados preservados de operacoes_pagamento restaurados com sucesso.';
  end if;
end $$;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- ETAPA 4 DE 4: banco/28_gateway_mensageria_multiplo.sql
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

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

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>
-- ETAPA 5: VERIFICACAO FINAL SOMENTE LEITURA
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
select count(*)::int as total_tabelas_sem_rls from pg_tables where schemaname = 'public' and rowsecurity = false;
select routine_name from information_schema.routines where routine_schema = 'public' order by routine_name;
select trigger_name, event_object_table from information_schema.triggers where trigger_schema = 'public' order by event_object_table, trigger_name;
