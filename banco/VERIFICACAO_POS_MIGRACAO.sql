-- ============================================================================
-- VEZ — VERIFICAÇÃO PÓS-MIGRAÇÃO (SOMENTE LEITURA)
-- Rode no SQL Editor do Supabase após executar CONSOLIDADO_PENDENTE_PRODUCAO.sql.
-- ============================================================================

-- 1. Confirma tabelas das migrations 26 a 31
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'consentimento_historico',
    'operacoes_pagamento',
    'operacoes_envio',
    'allana_configuracao',
    'allana_solicitacoes',
    'allana_respostas',
    'allana_documentos',
    'allana_historico',
    'allana_atendimento_origem',
    'bot_master_abordagens',
    'pausas_operacionais',
    'modo_escola_config',
    'notificacoes_operacionais',
    'qualidade_auditorias',
    'conhecimento_exemplos',
    'metas_comerciais'
  )
order by table_name;

-- 2. Confirma RLS habilitado nas tabelas críticas
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'consentimento_historico',
    'operacoes_pagamento',
    'operacoes_envio',
    'allana_configuracao',
    'allana_solicitacoes',
    'bot_master_abordagens',
    'pausas_operacionais',
    'modo_escola_config',
    'notificacoes_operacionais',
    'qualidade_auditorias',
    'conhecimento_exemplos',
    'metas_comerciais'
  )
order by tablename;

-- 3. Confirma seeds de Modo Escola e Metas (esperado: 1 linha cada)
select user_id, ativo, fuso, atualizado_em from public.modo_escola_config;
select user_id, meta_ps_mensal, comissao_referencia_pct, divisao_cliente_pct, divisao_ps_pct
from public.metas_comerciais;

-- 4. Confirma presença de configuração da Allana (sem expor outros dados)
select user_id, grupo_jid, cardinality(remetentes) as qtd_remetentes, cardinality(conexoes) as qtd_conexoes, janela_resposta_minutos
from public.allana_configuracao;
