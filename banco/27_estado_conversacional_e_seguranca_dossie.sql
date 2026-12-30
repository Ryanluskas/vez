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
