-- ============================================================================
-- 32_ROLLBACK_CONSOLIDACAO_P0_IDEMPOTENCIA_AUTORIA_AUDIO.SQL
-- Rollback seguro e idempotente da Migration 32.
-- Preserva todos os dados existentes nas tabelas base (operacoes_envio e allana_solicitacoes).
-- ============================================================================

begin;

drop function if exists public.operacoes_envio_consultar_autoria(text, text, text);
drop function if exists public.allana_atualizar_despacho(uuid, text, text, text, text, text);
drop function if exists public.allana_reservar_envio(uuid, text, text, integer);

drop index if exists public.idx_allana_solicitacoes_chave_idem;
drop index if exists public.idx_operacoes_envio_audio_conversa;
drop index if exists public.idx_operacoes_envio_audio_unico_entrada;
drop index if exists public.idx_operacoes_envio_msg_externo;

alter table if exists public.allana_solicitacoes
  drop constraint if exists allana_solicitacoes_estado_despacho_check;

alter table if exists public.allana_solicitacoes
  drop column if exists despacho_correlation_id,
  drop column if exists despacho_erro_detalhe,
  drop column if exists despacho_erro_classe,
  drop column if exists despacho_confirmado_em,
  drop column if exists despacho_enviado_em,
  drop column if exists despacho_reservado_em,
  drop column if exists worker_despacho,
  drop column if exists chave_idempotencia,
  drop column if exists estado_despacho;

alter table if exists public.operacoes_envio
  drop constraint if exists operacoes_envio_origem_autoria_check,
  drop constraint if exists operacoes_envio_tipo_mensagem_check;

do $$
begin
  -- Só restaura CHECKs mais restritivos se nenhuma linha histórica usar os novos valores.
  -- Nunca apaga registros de auditoria nem quebra rollback em produção.
  if not exists (
    select 1 from public.operacoes_envio
    where estado in ('enviado', 'cancelado', 'aguardando_revisao')
  ) then
    alter table public.operacoes_envio drop constraint if exists operacoes_envio_estado_check;
    alter table public.operacoes_envio
      add constraint operacoes_envio_estado_check check (
        estado in (
          'pendente',
          'reservado',
          'enviando',
          'confirmado',
          'resultado_incerto',
          'falhou_definitivamente',
          'reconciliado'
        )
      );
  else
    raise notice 'Rollback 32: operacoes_envio_estado_check mantida ampla para preservar registros historicos.';
  end if;

  if not exists (
    select 1 from public.operacoes_envio
    where tipo_origem in ('allana', 'audio')
  ) then
    alter table public.operacoes_envio drop constraint if exists operacoes_envio_tipo_origem_check;
    alter table public.operacoes_envio
      add constraint operacoes_envio_tipo_origem_check check (
        tipo_origem in ('rascunho', 'followup', 'dossie', 'manual')
      );
  else
    raise notice 'Rollback 32: operacoes_envio_tipo_origem_check mantida ampla para preservar registros historicos (allana/audio).';
  end if;
end $$;

alter table if exists public.operacoes_envio
  drop column if exists finalidade_comercial,
  drop column if exists audio_id,
  drop column if exists enviado_em,
  drop column if exists correlation_id,
  drop column if exists classe_erro,
  drop column if exists id_mensagem_entrada,
  drop column if exists origem_autoria,
  drop column if exists tipo_mensagem;

commit;
