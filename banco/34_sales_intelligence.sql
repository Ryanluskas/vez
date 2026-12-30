-- ============================================================================
-- MIGRATION 34 — SALES INTELLIGENCE (MISSÃO 04.2)
--
-- STATUS: LOCAL / PENDENTE DE REVISÃO (NÃO APLICADA EM PRODUÇÃO)
-- Reversível via: banco/34_rollback_sales_intelligence.sql
--
-- Tabelas criadas:
--   1. public.estado_cerebro_comercial     (estado estruturado persistente, sem CoT privado)
--   2. public.experiencias_comerciais      (biblioteca manual anonimizada)
--   3. public.avaliacoes_ryan              (classificação humana de respostas do Vez)
--   4. public.aprendizados_pendentes       (sugestões aguardando aprovação humana)
--   5. public.sessoes_treinamento_noturno  (configuração, progresso e relatório matinal)
-- ============================================================================

begin;

-- 1. Estado persistente do Cérebro Comercial por conversa
create table if not exists public.estado_cerebro_comercial (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  id_conversa         uuid not null references public.conversas (id) on delete cascade,
  intencao_atual      text,
  objetivo_declarado  text,
  etapa_negociacao    text not null default 'abordagem',
  estado_json         jsonb not null default '{}'::jsonb,
  grau_confianca      numeric(4,3) not null default 0.500
                      check (grau_confianca >= 0 and grau_confianca <= 1),
  versao_estrategia   text not null default 'v1.0.0',
  atualizado_em       timestamptz not null default now(),
  constraint estado_cerebro_comercial_conversa_unica unique (user_id, id_conversa)
);

alter table public.estado_cerebro_comercial enable row level security;
drop policy if exists estado_cerebro_comercial_rls on public.estado_cerebro_comercial;
create policy estado_cerebro_comercial_rls on public.estado_cerebro_comercial
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists idx_estado_cerebro_etapa
  on public.estado_cerebro_comercial (user_id, etapa_negociacao, atualizado_em desc);

-- 2. Biblioteca privada de experiências comerciais (somente importação manual anonimizada)
create table if not exists public.experiencias_comerciais (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  classificacao          text not null check (
                           classificacao in (
                             'venda_concluida',
                             'venda_perdida',
                             'negociacao_interrompida',
                             'objecao_resolvida',
                             'atendimento_exemplar',
                             'atendimento_inadequado',
                             'intervencao_humana'
                           )
                         ),
  origem_importacao      text not null default 'manual_anonimizada'
                         check (origem_importacao = 'manual_anonimizada'),
  etapa                  text,
  objecao                text,
  contexto_anonimizado   text not null,
  problema_encontrado    text,
  estrategia_utilizada   text,
  resultado_observado    text,
  aprendizados           jsonb not null default '[]'::jsonb,
  limitacoes             jsonb not null default '[]'::jsonb,
  tokens_busca           text,
  criado_em              timestamptz not null default now()
);

alter table public.experiencias_comerciais enable row level security;
drop policy if exists experiencias_comerciais_rls on public.experiencias_comerciais;
create policy experiencias_comerciais_rls on public.experiencias_comerciais
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists idx_experiencias_filtro
  on public.experiencias_comerciais (user_id, classificacao, etapa, objecao);

-- 3. Avaliações humanas do Ryan ao assumir conversas
create table if not exists public.avaliacoes_ryan (
  id                          uuid primary key default gen_random_uuid(),
  user_id                     uuid not null references auth.users (id) on delete cascade,
  id_conversa                 text not null,
  classificacao               text not null check (
                                classificacao in (
                                  'excelente',
                                  'boa',
                                  'fraca',
                                  'robotica',
                                  'incorreta',
                                  'perdeu_oportunidade',
                                  'precisou_intervencao'
                                )
                              ),
  exemplo_positivo            boolean not null default false,
  contexto_anonimizado        text not null,
  resposta_vez_anonimizada    text,
  resposta_ryan_anonimizada   text,
  observacao                  text,
  criado_em                   timestamptz not null default now()
);

alter table public.avaliacoes_ryan enable row level security;
drop policy if exists avaliacoes_ryan_rls on public.avaliacoes_ryan;
create policy avaliacoes_ryan_rls on public.avaliacoes_ryan
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists idx_avaliacoes_ryan_data
  on public.avaliacoes_ryan (user_id, criado_em desc);

-- 4. Fila de aprendizados pendentes (aprovação humana obrigatória)
create table if not exists public.aprendizados_pendentes (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  origem_avaliacao_id     uuid references public.avaliacoes_ryan (id) on delete set null,
  problema_identificado   text not null,
  exemplo_anonimizado     text not null,
  melhoria_proposta       text not null,
  beneficio_esperado      text,
  risco_identificado      text,
  resultado_laboratorio   jsonb not null default '{}'::jsonb,
  status                  text not null default 'pendente'
                          check (status in ('pendente', 'aprovado', 'rejeitado')),
  revisado_em             timestamptz,
  criado_em               timestamptz not null default now()
);

alter table public.aprendizados_pendentes enable row level security;
drop policy if exists aprendizados_pendentes_rls on public.aprendizados_pendentes;
create policy aprendizados_pendentes_rls on public.aprendizados_pendentes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists idx_aprendizados_status
  on public.aprendizados_pendentes (user_id, status, criado_em desc);

-- 5. Sessões isoladas de Treinamento Noturno (nunca misturar com dados reais)
create table if not exists public.sessoes_treinamento_noturno (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  status                 text not null default 'agendado' check (
                           status in (
                             'agendado',
                             'em_execucao',
                             'pausado',
                             'interrompido',
                             'concluido',
                             'falhou'
                           )
                         ),
  config                 jsonb not null default '{}'::jsonb,
  progresso              jsonb not null default '{}'::jsonb,
  relatorio_matinal      jsonb,
  versao_estrategia      text not null default 'v1.0.0',
  custo_estimado_reais   numeric(10,4) not null default 0
                         check (custo_estimado_reais >= 0),
  iniciado_em            timestamptz,
  finalizado_em          timestamptz,
  atualizado_em          timestamptz not null default now()
);

alter table public.sessoes_treinamento_noturno enable row level security;
drop policy if exists sessoes_treinamento_noturno_rls on public.sessoes_treinamento_noturno;
create policy sessoes_treinamento_noturno_rls on public.sessoes_treinamento_noturno
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists idx_sessoes_treinamento_status
  on public.sessoes_treinamento_noturno (user_id, status, atualizado_em desc);

commit;
