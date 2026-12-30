-- ============================================================================
-- 32_CONSOLIDACAO_P0_IDEMPOTENCIA_AUTORIA_AUDIO.SQL
-- Auditoria Corretiva P0:
--   1. Consolida registro persistente de saída em public.operacoes_envio
--      (sem duplicar tabelas) com autoria inequívoca, id_mensagem_entrada,
--      tipo_mensagem, audio_id, finalidade_comercial, classe_erro, correlation_id.
--   2. Protege contra duplicidade de áudios via índice UNIQUE parcial.
--   3. Adiciona máquina de estados persistente e RPCs atômicas (FOR UPDATE SKIP LOCKED)
--      para despacho da Allana (eliminando dependência de Set em memória).
--   4. Expõe RPC de consulta de autoria para correlação no webhook.
--
-- ATENÇÃO: NÃO aplicar automaticamente em produção.
-- Rollback correspondente: banco/32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql
-- ============================================================================

begin;

-- 1. Estender public.operacoes_envio (reaproveita a tabela da Migration 28)
alter table if exists public.operacoes_envio
  add column if not exists tipo_mensagem text not null default 'texto',
  add column if not exists origem_autoria text not null default 'VEZ_AUTOMATICO',
  add column if not exists id_mensagem_entrada text,
  add column if not exists classe_erro text,
  add column if not exists correlation_id text,
  add column if not exists enviado_em timestamptz,
  add column if not exists audio_id text,
  add column if not exists finalidade_comercial text;

-- Atualiza constraints de tipo_origem e estado (aditivo e retrocompatível)
alter table if exists public.operacoes_envio
  drop constraint if exists operacoes_envio_tipo_origem_check;
alter table if exists public.operacoes_envio
  add constraint operacoes_envio_tipo_origem_check check (
    tipo_origem in ('rascunho', 'followup', 'dossie', 'manual', 'allana', 'audio')
  );

alter table if exists public.operacoes_envio
  drop constraint if exists operacoes_envio_estado_check;
alter table if exists public.operacoes_envio
  add constraint operacoes_envio_estado_check check (
    estado in (
      'pendente',
      'reservado',
      'enviando',
      'enviado',
      'confirmado',
      'resultado_incerto',
      'falhou_definitivamente',
      'cancelado',
      'aguardando_revisao',
      'reconciliado'
    )
  );

alter table if exists public.operacoes_envio
  drop constraint if exists operacoes_envio_tipo_mensagem_check;
alter table if exists public.operacoes_envio
  add constraint operacoes_envio_tipo_mensagem_check check (
    tipo_mensagem in ('texto', 'audio', 'documento', 'simulacao_grupo')
  );

alter table if exists public.operacoes_envio
  drop constraint if exists operacoes_envio_origem_autoria_check;
alter table if exists public.operacoes_envio
  add constraint operacoes_envio_origem_autoria_check check (
    origem_autoria in (
      'RYAN_HUMANO',
      'VEZ_AUTOMATICO',
      'VEZ_APROVADO',
      'BOT_MASTER',
      'ALLANA',
      'CLIENTE',
      'OUTRO_NUMERO_INTERNO',
      'EVENTO_DE_SISTEMA',
      'DESCONHECIDO'
    )
  );

-- Índices para correlação de autoria e bloqueio de áudio duplicado
create index if not exists idx_operacoes_envio_msg_externo
  on public.operacoes_envio (user_id, id_mensagem_externo)
  where id_mensagem_externo is not null;

create unique index if not exists idx_operacoes_envio_audio_unico_entrada
  on public.operacoes_envio (user_id, id_conversa, id_mensagem_entrada)
  where tipo_mensagem = 'audio'
    and id_mensagem_entrada is not null
    and estado not in ('falhou_definitivamente', 'cancelado');

create index if not exists idx_operacoes_envio_audio_conversa
  on public.operacoes_envio (user_id, id_conversa, confirmado_em desc)
  where tipo_mensagem = 'audio';

-- 2. Estender public.allana_solicitacoes com máquina de estados de despacho persistente
alter table if exists public.allana_solicitacoes
  add column if not exists estado_despacho text not null default 'aguardando_envio',
  add column if not exists chave_idempotencia text,
  add column if not exists worker_despacho text,
  add column if not exists despacho_reservado_em timestamptz,
  add column if not exists despacho_enviado_em timestamptz,
  add column if not exists despacho_confirmado_em timestamptz,
  add column if not exists despacho_erro_classe text,
  add column if not exists despacho_erro_detalhe text,
  add column if not exists despacho_correlation_id text;

alter table if exists public.allana_solicitacoes
  drop constraint if exists allana_solicitacoes_estado_despacho_check;
alter table if exists public.allana_solicitacoes
  add constraint allana_solicitacoes_estado_despacho_check check (
    estado_despacho in (
      'aguardando_envio',
      'reservado',
      'enviando',
      'enviado',
      'resultado_incerto',
      'confirmado',
      'falha_definitiva',
      'cancelado',
      'aguardando_revisao'
    )
  );

create unique index if not exists idx_allana_solicitacoes_chave_idem
  on public.allana_solicitacoes (user_id, chave_idempotencia)
  where chave_idempotencia is not null;

-- 3. RPC atômica: reserva exclusiva de despacho da Allana
--    - Nunca reenvia operação em estado reservado/enviando expirado (converte para resultado_incerto)
--    - Valida opt-out global (inclusive em outra conversa do mesmo telefone)
--    - Persiste intenção em public.operacoes_envio na mesma transação
create or replace function public.allana_reservar_envio(
  p_request_id uuid,
  p_worker_id text,
  p_correlation_id text default null,
  p_lease_segundos integer default 60
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  titular uuid := auth.uid();
  pedido public.allana_solicitacoes;
  chave text;
  op public.operacoes_envio;
  tel_norm text;
  tel_sem_ddi text;
  em_opt_out boolean;
  agora timestamptz := now();
  lease_seg integer := greatest(15, coalesce(p_lease_segundos, 60));
  hist jsonb;
begin
  if titular is null then
    return jsonb_build_object('permitido', false, 'motivo', 'nao_autenticado', 'estado', 'aguardando_revisao');
  end if;

  if p_request_id is null or coalesce(btrim(p_worker_id), '') = '' then
    return jsonb_build_object('permitido', false, 'motivo', 'parametros_invalidos', 'estado', 'falha_definitiva');
  end if;

  select * into pedido
  from public.allana_solicitacoes
  where request_id = p_request_id
    and user_id = titular
  for update skip locked;

  if not found then
    -- Ou não existe para este tenant, ou outro worker segura o lock agora
    return jsonb_build_object('permitido', false, 'motivo', 'bloqueado_ou_inexistente', 'concorrencia', true);
  end if;

  chave := coalesce(pedido.chave_idempotencia, 'allana:' || pedido.request_id::text);

  -- Se já existe mensagem enviada ou status comercial avançado, bloqueia imediatamente
  if pedido.mensagem_solicitacao_id is not null or pedido.status <> 'aguardando_envio' then
    return jsonb_build_object(
      'permitido', false,
      'motivo', 'pedido_ja_despachado_ou_encerrado',
      'estado', pedido.estado_despacho,
      'chave_operacao', chave
    );
  end if;

  -- Verifica se havia reserva/envio anterior interrompido (lease expirada => resultado_incerto, NUNCA reenvia!)
  if pedido.estado_despacho in ('reservado', 'enviando') then
    if pedido.despacho_reservado_em is not null
      and pedido.despacho_reservado_em > agora - make_interval(secs => lease_seg)
      and pedido.worker_despacho is distinct from p_worker_id then
      return jsonb_build_object(
        'permitido', false,
        'motivo', 'reservado_por_outro_worker',
        'concorrencia', true,
        'estado', pedido.estado_despacho,
        'chave_operacao', chave
      );
    end if;

    update public.allana_solicitacoes
    set estado_despacho = 'resultado_incerto',
        despacho_erro_classe = 'reserva_expirada_em_voo',
        despacho_erro_detalhe = 'Reserva anterior expirou antes da confirmação; bloqueado para revisão humana.'
    where request_id = pedido.request_id and user_id = titular;

    update public.operacoes_envio
    set estado = 'resultado_incerto',
        classe_erro = 'reserva_expirada_em_voo',
        ultimo_erro = 'Reserva anterior expirou antes da confirmação; bloqueado para revisão humana.',
        requer_revisao_humana = true,
        incerto_em = coalesce(incerto_em, agora),
        atualizado_em = agora
    where user_id = titular and chave_operacao = chave
      and estado in ('pendente', 'reservado', 'enviando');

    return jsonb_build_object(
      'permitido', false,
      'motivo', 'reserva_expirada_resultado_incerto',
      'resultado_incerto', true,
      'estado', 'resultado_incerto',
      'chave_operacao', chave
    );
  end if;

  if pedido.estado_despacho <> 'aguardando_envio' then
    return jsonb_build_object(
      'permitido', false,
      'motivo', 'estado_despacho_bloqueante',
      'estado', pedido.estado_despacho,
      'resultado_incerto', pedido.estado_despacho in ('resultado_incerto', 'aguardando_revisao', 'enviado'),
      'chave_operacao', chave
    );
  end if;

  -- Verifica se já existe registro bloqueante em operacoes_envio
  select * into op
  from public.operacoes_envio
  where user_id = titular and chave_operacao = chave
  for update;

  if found and op.estado <> 'pendente' then
    return jsonb_build_object(
      'permitido', false,
      'motivo', 'operacao_persistente_existente',
      'estado', op.estado,
      'resultado_incerto', op.estado in ('reservado', 'enviando', 'enviado', 'resultado_incerto', 'aguardando_revisao'),
      'chave_operacao', chave
    );
  end if;

  -- Verifica opt-out global (na própria conversa ou em outra conversa do mesmo telefone)
  tel_norm := regexp_replace(coalesce(pedido.cliente_id, ''), '[^0-9]', '', 'g');
  tel_sem_ddi := case when tel_norm ~ '^55[0-9]{10,11}$' then substr(tel_norm, 3) else tel_norm end;

  select exists (
    select 1 from public.conversas c
    where c.user_id = titular
      and c.opt_out is true
      and (
        c.id = pedido.conversa_id
        or regexp_replace(coalesce(c.telefone, ''), '[^0-9]', '', 'g') in (tel_norm, tel_sem_ddi)
      )
  ) into em_opt_out;

  if em_opt_out then
    update public.allana_solicitacoes
    set estado_despacho = 'cancelado',
        despacho_erro_classe = 'opt_out_global',
        despacho_erro_detalhe = 'Cliente em opt-out global.'
    where request_id = pedido.request_id and user_id = titular;

    return jsonb_build_object(
      'permitido', false,
      'motivo', 'opt_out_global',
      'estado', 'cancelado',
      'chave_operacao', chave
    );
  end if;

  hist := jsonb_build_array(
    jsonb_build_object('de', 'aguardando_envio', 'para', 'reservado', 'em', agora, 'worker', p_worker_id)
  );

  insert into public.operacoes_envio (
    user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
    id_conexao, destino, texto_hash, texto_envio, estado, worker_id, tentativas,
    reservado_em, tipo_mensagem, origem_autoria, correlation_id, historico_estados,
    criado_em, atualizado_em
  ) values (
    titular, pedido.conversa_id, chave, 'allana', pedido.request_id::text, 'evolution',
    pedido.instancia_origem::text, pedido.grupo_jid,
    encode(sha256(convert_to(btrim(coalesce(pedido.texto_pedido, '')), 'UTF8')), 'hex'),
    btrim(coalesce(pedido.texto_pedido, '')), 'reservado', p_worker_id, 1,
    agora, 'simulacao_grupo', 'ALLANA', p_correlation_id, hist,
    agora, agora
  )
  on conflict (user_id, chave_operacao) do update
  set estado = 'reservado',
      worker_id = p_worker_id,
      reservado_em = agora,
      tentativas = public.operacoes_envio.tentativas + 1,
      correlation_id = coalesce(p_correlation_id, public.operacoes_envio.correlation_id),
      historico_estados = public.operacoes_envio.historico_estados || hist,
      atualizado_em = agora
  where public.operacoes_envio.estado = 'pendente';

  update public.allana_solicitacoes
  set estado_despacho = 'reservado',
      chave_idempotencia = chave,
      worker_despacho = p_worker_id,
      despacho_reservado_em = agora,
      despacho_correlation_id = coalesce(p_correlation_id, despacho_correlation_id)
  where request_id = pedido.request_id and user_id = titular;

  return jsonb_build_object(
    'permitido', true,
    'estado', 'reservado',
    'chave_operacao', chave,
    'worker_id', p_worker_id,
    'request_id', pedido.request_id
  );
end;
$$;

-- 4. RPC atômica: atualização de transição de estado de despacho com fencing token
create or replace function public.allana_atualizar_despacho(
  p_request_id uuid,
  p_worker_id text,
  p_novo_estado text,
  p_mensagem_id text default null,
  p_erro_classe text default null,
  p_erro_detalhe text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  titular uuid := auth.uid();
  pedido public.allana_solicitacoes;
  chave text;
  agora timestamptz := now();
  estado_ledger text;
begin
  if titular is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
  end if;

  if p_novo_estado not in (
    'enviando', 'enviado', 'resultado_incerto', 'confirmado',
    'falha_definitiva', 'cancelado', 'aguardando_revisao'
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'estado_invalido');
  end if;

  select * into pedido
  from public.allana_solicitacoes
  where request_id = p_request_id and user_id = titular
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pedido_nao_encontrado');
  end if;

  if pedido.worker_despacho is distinct from p_worker_id then
    return jsonb_build_object('ok', false, 'motivo', 'fencing_token_divergente');
  end if;

  chave := coalesce(pedido.chave_idempotencia, 'allana:' || pedido.request_id::text);
  estado_ledger := case
    when p_novo_estado = 'falha_definitiva' then 'falhou_definitivamente'
    else p_novo_estado
  end;

  update public.allana_solicitacoes
  set estado_despacho = p_novo_estado,
      despacho_enviado_em = case when p_novo_estado in ('enviando', 'enviado', 'confirmado') then coalesce(despacho_enviado_em, agora) else despacho_enviado_em end,
      despacho_confirmado_em = case when p_novo_estado = 'confirmado' then coalesce(despacho_confirmado_em, agora) else despacho_confirmado_em end,
      despacho_erro_classe = coalesce(p_erro_classe, despacho_erro_classe),
      despacho_erro_detalhe = coalesce(p_erro_detalhe, despacho_erro_detalhe)
  where request_id = pedido.request_id and user_id = titular;

  update public.operacoes_envio
  set estado = estado_ledger,
      id_mensagem_externo = coalesce(p_mensagem_id, id_mensagem_externo),
      enviando_em = case when p_novo_estado = 'enviando' then coalesce(enviando_em, agora) else enviando_em end,
      enviado_em = case when p_novo_estado in ('enviado', 'confirmado') then coalesce(enviado_em, agora) else enviado_em end,
      confirmado_em = case when p_novo_estado = 'confirmado' then coalesce(confirmado_em, agora) else confirmado_em end,
      incerto_em = case when p_novo_estado in ('resultado_incerto', 'aguardando_revisao') then coalesce(incerto_em, agora) else incerto_em end,
      requer_revisao_humana = p_novo_estado in ('resultado_incerto', 'aguardando_revisao'),
      classe_erro = coalesce(p_erro_classe, classe_erro),
      ultimo_erro = coalesce(p_erro_detalhe, ultimo_erro),
      atualizado_em = agora
  where user_id = titular and chave_operacao = chave;

  return jsonb_build_object('ok', true, 'estado', p_novo_estado, 'chave_operacao', chave);
end;
$$;

-- 5. RPC de consulta determinística de autoria para o webhook
create or replace function public.operacoes_envio_consultar_autoria(
  p_id_mensagem_externo text,
  p_id_conexao text default null,
  p_destino text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  titular uuid := auth.uid();
  op public.operacoes_envio;
begin
  if titular is null or coalesce(btrim(p_id_mensagem_externo), '') = '' then
    return jsonb_build_object('encontrado', false);
  end if;

  select * into op
  from public.operacoes_envio
  where user_id = titular
    and id_mensagem_externo = btrim(p_id_mensagem_externo)
    and (p_id_conexao is null or id_conexao is null or id_conexao = p_id_conexao)
  order by atualizado_em desc
  limit 1;

  if not found then
    return jsonb_build_object('encontrado', false);
  end if;

  return jsonb_build_object(
    'encontrado', true,
    'id', op.id,
    'chave_operacao', op.chave_operacao,
    'tipo_origem', op.tipo_origem,
    'origem_autoria', op.origem_autoria,
    'tipo_mensagem', op.tipo_mensagem,
    'estado', op.estado,
    'id_conexao', op.id_conexao,
    'id_conversa', op.id_conversa,
    'destino', op.destino
  );
end;
$$;

commit;
