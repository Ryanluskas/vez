-- ============================================================================
-- VEZ — SQL CONSOLIDADO PENDENTE PARA PRODUÇÃO (SUPABASE SQL EDITOR)
-- Gerado após auditoria somente leitura em 2026-12-29.
--
-- SITUAÇÃO REAL DAS MIGRATIONS (01 A 31) AUDITADA NO SUPABASE:
--   01–25 : APLICADAS (conversas, mensagens, memoria, pendencias, rascunhos,
--           listas, lista_clientes, preferencias, conexoes, config_ia,
--           solicitacoes_followup, operacoes_pagamento).
--   26    : APLICADA (consentimento_historico presente).
--   27    : APLICADA (5 colunas em memoria + 13 colunas em operacoes_pagamento).
--   28    : APLICADA (conexoes.gateway_tipo/waha_session, config_ia.openrouter_*,
--           operacoes_envio, rascunhos.estado_envio).
--   29    : APLICADA (allana_solicitacoes, allana_historico, allana_documentos,
--           allana_configuracao, allana_respostas, allana_atendimento_origem,
--           RPC allana_indicadores respondendo). PENDENTE: INSERT em allana_configuracao.
--   30    : APLICADA (listas metadados, conversas.estado_operacional/id_lista_origem,
--           bot_master_abordagens).
--   31    : APLICADA (pausas_operacionais, modo_escola_config,
--           notificacoes_operacionais, qualidade_auditorias,
--           conhecimento_exemplos, metas_comerciais).
--
-- REVISÃO DE SEGURANÇA:
--   - Zero DROP, zero DELETE, zero perda de dados.
--   - Zero alteração de schema duplicada.
--   - Upserts 100% idempotentes e reversíveis via banco/ROLLBACK_CONSOLIDADO.sql.
--   - NÃO aplicar automaticamente. Execute manualmente após revisar.
-- ============================================================================

begin;

-- 1. Seed idempotente: Modo Escola (Seg–Sex, 07:00–12:15, America/Sao_Paulo)
insert into public.modo_escola_config (
  user_id,
  ativo,
  fuso,
  dias_semana,
  permissoes,
  atualizado_em
)
values (
  'ba5acefa-e655-4624-a0c0-73d965cb207f',
  true,
  'America/Sao_Paulo',
  '{
    "0": {"ativo": false, "inicio": "07:00", "fim": "12:15"},
    "1": {"ativo": true,  "inicio": "07:00", "fim": "12:15"},
    "2": {"ativo": true,  "inicio": "07:00", "fim": "12:15"},
    "3": {"ativo": true,  "inicio": "07:00", "fim": "12:15"},
    "4": {"ativo": true,  "inicio": "07:00", "fim": "12:15"},
    "5": {"ativo": true,  "inicio": "07:00", "fim": "12:15"},
    "6": {"ativo": false, "inicio": "07:00", "fim": "12:15"}
  }'::jsonb,
  '{
    "atenderAutorizados": true,
    "esclarecerDuvidasConhecidas": true,
    "solicitarSimulacoesAutorizadas": true,
    "acompanharFilaAllana": true,
    "prepararApresentacoes": true,
    "organizarDocumentos": true
  }'::jsonb,
  now()
)
on conflict (user_id) do update set
  ativo = excluded.ativo,
  fuso = excluded.fuso,
  dias_semana = excluded.dias_semana,
  permissoes = excluded.permissoes,
  atualizado_em = now();

-- 2. Seed idempotente: Metas Comerciais (PS R$ 50.000 | Comissão 37% | 60/40)
insert into public.metas_comerciais (
  user_id,
  meta_ps_mensal,
  comissao_referencia_pct,
  divisao_cliente_pct,
  divisao_ps_pct,
  atualizado_em
)
values (
  'ba5acefa-e655-4624-a0c0-73d965cb207f',
  50000.00,
  37.00,
  60.00,
  40.00,
  now()
)
on conflict (user_id) do update set
  meta_ps_mensal = excluded.meta_ps_mensal,
  comissao_referencia_pct = excluded.comissao_referencia_pct,
  divisao_cliente_pct = excluded.divisao_cliente_pct,
  divisao_ps_pct = excluded.divisao_ps_pct,
  atualizado_em = now();

commit;

-- ============================================================================
-- 3. CONFIGURAÇÃO DA ALLANA BOT (DESCOMENTE SOMENTE QUANDO QUISER ATIVAR)
--
-- ATENÇÃO:
--   - Tabela protegida por RLS/revoke (somente SQL Editor / service-role).
--   - NÃO substitua <PREENCHER_GRUPO_JID_AUTORIZADO> pelo grupo real de
--     52 participantes (<GRUPO_REAL_BLOQUEADO>) enquanto estiver no piloto!
--   - Conexões reais já localizadas no Supabase:
--       d0c6e0c6-57d5-4538-8b87-c54cc49a2945 -> apelido "cliente" (vez_d0c6e0c657, ativa=true)
--       c6fa7ba5-e036-4529-bbee-06d0e7e6786a -> apelido "Piloto Teste" (vez_piloto_teste, ativa=false)
--   - Remetente LID da Allana identificado nos logs locais: <ALLANA_LID_AUTORIZADO>
-- ============================================================================
/*
insert into public.allana_configuracao (
  user_id,
  grupo_jid,
  remetentes,
  conexoes,
  janela_resposta_minutos,
  comissao_config
)
values (
  'ba5acefa-e655-4624-a0c0-73d965cb207f',
  '<PREENCHER_GRUPO_JID_AUTORIZADO>',
  array['<ALLANA_LID_AUTORIZADO>'],
  array[
    'd0c6e0c6-57d5-4538-8b87-c54cc49a2945'::uuid,
    'c6fa7ba5-e036-4529-bbee-06d0e7e6786a'::uuid
  ],
  30,
  '{"referencia_pct": 37}'::jsonb
)
on conflict (user_id) do update set
  grupo_jid = excluded.grupo_jid,
  remetentes = excluded.remetentes,
  conexoes = excluded.conexoes,
  janela_resposta_minutos = excluded.janela_resposta_minutos,
  comissao_config = excluded.comissao_config;
*/
