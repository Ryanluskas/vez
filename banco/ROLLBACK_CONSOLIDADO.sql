-- ============================================================================
-- VEZ — ROLLBACK DO CONSOLIDADO PENDENTE (SEGURO / SEM DROP DE TABELAS)
-- Remove apenas os registros de seed criados por CONSOLIDADO_PENDENTE_PRODUCAO.sql.
-- Nenhuma conversa, mensagem, cliente ou dossiê é afetado.
-- ============================================================================

begin;

delete from public.modo_escola_config
where user_id = 'ba5acefa-e655-4624-a0c0-73d965cb207f';

delete from public.metas_comerciais
where user_id = 'ba5acefa-e655-4624-a0c0-73d965cb207f';

-- Descomente abaixo apenas se quiser remover também a configuração da Allana:
-- delete from public.allana_configuracao
-- where user_id = 'ba5acefa-e655-4624-a0c0-73d965cb207f';

commit;
