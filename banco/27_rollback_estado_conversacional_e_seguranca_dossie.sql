-- ============================================================================
-- 27_ROLLBACK_ESTADO_CONVERSACIONAL_E_SEGURANCA_DOSSIE.SQL
-- Procedimento executável de reversão da Migration 27.
-- Restaura integralmente o esquema e as constraints para o estado da Migration 25.
-- Idempotente: pode ser executado sem erros mesmo se partes já tiverem sido revertidas.
-- ============================================================================

-- 0. Preservação de integridade de operacoes_pagamento para rollback seguro (Missão 05 / P0-07)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'operacoes_pagamento'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'operacoes_pagamento' and column_name = 'nonce_aprovacao'
  ) then
    create table if not exists public.operacoes_pagamento_historico_preservado (
      id                      uuid primary key,
      user_id                 uuid not null,
      id_conversa             uuid,
      codigo_operacao         text,
      status                  text,
      nonce_aprovacao         text,
      pendente_reconciliacao  boolean,
      tentativas_envio        integer,
      historico_tentativas    jsonb,
      documentos_enviados     jsonb,
      erro_envio              text,
      documentos_hash         text,
      dados_bancarios_hash    text,
      ultima_tentativa_em     timestamptz,
      motivo_reaprovacao      text,
      requer_reaprovacao      boolean,
      texto_pagamento_enviado boolean,
      aprovacao_consumida_em  timestamptz,
      preservado_em           timestamptz not null default now()
    );

    alter table public.operacoes_pagamento_historico_preservado enable row level security;
    drop policy if exists operacoes_pagamento_preservado_leitura on public.operacoes_pagamento_historico_preservado;
    create policy operacoes_pagamento_preservado_leitura on public.operacoes_pagamento_historico_preservado
      for select to authenticated using ((select auth.uid()) = user_id);

    insert into public.operacoes_pagamento_historico_preservado (
      id, user_id, id_conversa, codigo_operacao, status, nonce_aprovacao, pendente_reconciliacao,
      tentativas_envio, historico_tentativas, documentos_enviados, erro_envio, documentos_hash,
      dados_bancarios_hash, ultima_tentativa_em, motivo_reaprovacao, requer_reaprovacao,
      texto_pagamento_enviado, aprovacao_consumida_em
    )
    select
      id, user_id, id_conversa, codigo_operacao, status, nonce_aprovacao, pendente_reconciliacao,
      tentativas_envio, historico_tentativas, documentos_enviados, erro_envio, documentos_hash,
      dados_bancarios_hash, ultima_tentativa_em, motivo_reaprovacao, requer_reaprovacao,
      texto_pagamento_enviado, aprovacao_consumida_em
    from public.operacoes_pagamento
    on conflict (id) do update
    set status = excluded.status,
        nonce_aprovacao = excluded.nonce_aprovacao,
        pendente_reconciliacao = excluded.pendente_reconciliacao,
        tentativas_envio = excluded.tentativas_envio,
        historico_tentativas = excluded.historico_tentativas,
        documentos_enviados = excluded.documentos_enviados,
        erro_envio = excluded.erro_envio,
        documentos_hash = excluded.documentos_hash,
        dados_bancarios_hash = excluded.dados_bancarios_hash,
        ultima_tentativa_em = excluded.ultima_tentativa_em,
        motivo_reaprovacao = excluded.motivo_reaprovacao,
        requer_reaprovacao = excluded.requer_reaprovacao,
        texto_pagamento_enviado = excluded.texto_pagamento_enviado,
        aprovacao_consumida_em = excluded.aprovacao_consumida_em,
        preservado_em = now();
  end if;
end $$;

-- 1. Normalização de dados para compatibilidade com a constraint da Migration 25
-- Converte estados introduzidos na Migration 27 para estados válidos da Migration 25
update public.operacoes_pagamento
set status = 'conferido_pendente_aprovacao'
where status in ('pendente_aprovacao', 'em_conferencia', 'em_encaminhamento', 'erro_envio_parcial');

update public.operacoes_pagamento
set status = 'rejeitado'
where status = 'cancelado';

-- 2. Remoção dos índices criados na Migration 27
drop index if exists public.idx_operacoes_pagamento_nonce_unico;
drop index if exists public.idx_operacoes_pagamento_status_tenant;

-- 3. Reversão da constraint de status de operacoes_pagamento para a Migration 25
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
      'conferido_pendente_aprovacao',
      'aprovado',
      'encaminhado',
      'rejeitado'
    )
  );

-- 4. Remoção das colunas adicionadas em public.operacoes_pagamento
alter table public.operacoes_pagamento
  drop column if exists documentos_hash,
  drop column if exists dados_bancarios_hash,
  drop column if exists pendente_reconciliacao,
  drop column if exists historico_tentativas,
  drop column if exists ultima_tentativa_em,
  drop column if exists tentativas_envio,
  drop column if exists motivo_reaprovacao,
  drop column if exists requer_reaprovacao,
  drop column if exists erro_envio,
  drop column if exists documentos_enviados,
  drop column if exists texto_pagamento_enviado,
  drop column if exists nonce_aprovacao,
  drop column if exists aprovacao_consumida_em;

-- 5. Remoção das colunas adicionadas em public.memoria
alter table public.memoria
  drop column if exists contexto_campanha,
  drop column if exists ultima_pergunta_cliente,
  drop column if exists ultima_pergunta_agente,
  drop column if exists objecoes_identificadas,
  drop column if exists recusas;
