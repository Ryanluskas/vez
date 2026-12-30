begin;

-- A configuração privada é provisionada separadamente. Nenhum grupo é aceito por padrão.
create table if not exists public.allana_configuracao (
  user_id uuid primary key references auth.users(id) on delete cascade,
  grupo_jid text not null check (grupo_jid ~ '^[0-9]+(-[0-9]+)?@g[.]us$'),
  remetentes text[] not null check (cardinality(remetentes) > 0),
  conexoes uuid[] not null check (cardinality(conexoes) between 1 and 4),
  janela_resposta_minutos integer check (janela_resposta_minutos > 0),
  comissao_config jsonb not null default '{}'
);
alter table public.allana_configuracao add column if not exists janela_resposta_minutos integer check (janela_resposta_minutos > 0);

create table if not exists public.allana_solicitacoes (
  request_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cliente_id text not null,
  conversa_id uuid not null references public.conversas(id) on delete cascade,
  instancia_origem uuid not null references public.conexoes(id),
  telefone_origem text not null,
  grupo_jid text not null,
  mensagem_solicitacao_id text,
  mensagem_resposta_id text,
  req_allana text,
  status text not null default 'aguardando_envio' check (status in (
    'aguardando_envio','aguardando_allana','validando','simulacao_recebida','divergencia_comercial','revisao','negativa',
    'proposta_aprovada','proposta_apresentada','aguardando_documentos','documentacao_incompleta',
    'aguardando_conferencia','pronto_crm','encaminhado_crm','finalizado','expirada','cancelada'
  )),
  data_solicitacao timestamptz not null default now(),
  data_resposta timestamptz,
  expira_em timestamptz,
  nome text not null,
  cpf text not null,
  cidade text not null,
  convenio text not null,
  texto_pedido text not null,
  autorizacao_id uuid not null references public.mensagens(id),
  margem_autorizacao jsonb,
  resultado_original jsonb,
  resultado_recalculado jsonb,
  versao_regra_financeira text,
  versao integer not null default 0,
  proposta jsonb,
  dossie jsonb,
  comissao_confirmada_centavos bigint check (comissao_confirmada_centavos >= 0),
  crm_em timestamptz
);
alter table public.allana_solicitacoes add column if not exists comissao_confirmada_centavos bigint check (comissao_confirmada_centavos >= 0);

create unique index if not exists allana_uma_simulacao_por_cliente
  on public.allana_solicitacoes(user_id, cpf)
  where status not in ('negativa','finalizado','expirada','cancelada');
create unique index if not exists allana_uma_simulacao_por_telefone
  on public.allana_solicitacoes(user_id, cliente_id)
  where status not in ('negativa','finalizado','expirada','cancelada');
create unique index if not exists allana_requisicao_whatsapp
  on public.allana_solicitacoes(user_id, grupo_jid, mensagem_solicitacao_id);
create unique index if not exists allana_req_unico
  on public.allana_solicitacoes(user_id, grupo_jid, req_allana);
create index if not exists allana_por_conversa on public.allana_solicitacoes(user_id, conversa_id, data_solicitacao desc);

create table if not exists public.allana_respostas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null references public.allana_solicitacoes(request_id) on delete cascade,
  grupo_jid text not null,
  mensagem_id text not null,
  citada_id text not null,
  req text,
  recebido_por uuid not null references public.conexoes(id),
  recebido_em timestamptz not null default now(),
  texto text not null,
  tem_imagem boolean not null default false,
  processado_em timestamptz,
  reservado_em timestamptz,
  reserva uuid,
  resultado jsonb,
  unique(user_id, grupo_jid, mensagem_id)
);
create index if not exists allana_respostas_fila on public.allana_respostas(user_id, recebido_em) where processado_em is null;
create index if not exists allana_respostas_pedido on public.allana_respostas(request_id, recebido_em);

create table if not exists public.allana_atendimento_origem (
  user_id uuid not null references auth.users(id) on delete cascade,
  telefone text not null,
  conexao_id uuid not null references public.conexoes(id) on delete cascade,
  vence_em timestamptz not null,
  primary key(user_id, telefone)
);

create table if not exists public.allana_historico (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null references public.allana_solicitacoes(request_id) on delete cascade,
  anterior text,
  atual text not null,
  versao integer not null,
  motivo text,
  revisao_proposta jsonb,
  em timestamptz not null default now()
);
alter table public.allana_historico add column if not exists revisao_proposta jsonb;
create index if not exists allana_historico_pedido on public.allana_historico(request_id, id);

create table if not exists public.allana_documentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null references public.allana_solicitacoes(request_id) on delete cascade,
  tipo text not null check (tipo in ('documento_foto','comprovante_endereco','extrato_margem','contracheque','contratos','dados_bancarios')),
  nome text,
  mime text,
  arquivo bytea,
  status text not null check (status in ('pendente','recebido','em_conferencia','validado','incorreto','ilegivel','dispensado')),
  atualizado_em timestamptz not null default now(),
  unique(request_id, tipo),
  check (arquivo is null or (octet_length(arquivo) between 1 and 2000000 and mime in ('application/pdf','image/jpeg','image/png'))),
  check (status <> 'validado' or arquivo is not null)
);

alter table public.allana_configuracao enable row level security;
alter table public.allana_solicitacoes enable row level security;
alter table public.allana_respostas enable row level security;
alter table public.allana_historico enable row level security;
alter table public.allana_documentos enable row level security;
alter table public.allana_atendimento_origem enable row level security;

revoke all on public.allana_configuracao, public.allana_solicitacoes, public.allana_respostas, public.allana_historico from public, anon, authenticated;
revoke all on public.allana_documentos from public, anon, authenticated;
revoke all on public.allana_atendimento_origem from public, anon, authenticated;
grant select(id,user_id,request_id,tipo,nome,mime,status,atualizado_em) on public.allana_documentos to authenticated;
drop policy if exists allana_documentos_dono on public.allana_documentos;
create policy allana_documentos_dono on public.allana_documentos for select to authenticated using (user_id = (select auth.uid()));
grant select on public.allana_solicitacoes, public.allana_historico to authenticated;
drop policy if exists allana_solicitacoes_dono on public.allana_solicitacoes;
create policy allana_solicitacoes_dono on public.allana_solicitacoes for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists allana_historico_dono on public.allana_historico;
create policy allana_historico_dono on public.allana_historico for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.allana_auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.allana_historico(user_id, request_id, atual, versao)
      values (new.user_id, new.request_id, new.status, new.versao);
  elsif new.status is distinct from old.status or new.versao is distinct from old.versao or new.proposta is distinct from old.proposta then
    insert into public.allana_historico(user_id, request_id, anterior, atual, versao, revisao_proposta)
      values (new.user_id, new.request_id, old.status, new.status, new.versao,
        case when new.proposta is distinct from old.proposta then coalesce(new.proposta, old.proposta) end);
  end if;
  return new;
end;
$$;
drop trigger if exists allana_auditar on public.allana_solicitacoes;
create trigger allana_auditar after insert or update on public.allana_solicitacoes
  for each row execute function public.allana_auditar();

create or replace function public.allana_cpf_valido(p_cpf text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare numero text := regexp_replace(p_cpf, '[^0-9]', '', 'g'); total integer; pos integer; i integer;
begin
  if p_cpf is null or p_cpf !~ '^[0-9]{3}[.][0-9]{3}[.][0-9]{3}-[0-9]{2}$'
    or numero = repeat(left(numero, 1), 11) then return false; end if;
  for pos in 9..10 loop
    total := 0;
    for i in 1..pos loop total := total + substr(numero, i, 1)::integer * (pos + 2 - i); end loop;
    if total * 10 % 11 % 10 <> substr(numero, pos + 1, 1)::integer then return false; end if;
  end loop;
  return true;
end;
$$;

create or replace function public.allana_criar(
  p_conversa uuid, p_autorizacao uuid, p_nome text, p_cpf text, p_cidade text, p_convenio text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); cfg public.allana_configuracao; conversa public.conversas;
  conexao public.conexoes; saida uuid; cliente text;
begin
  select * into cfg from public.allana_configuracao where user_id = titular for update;
  if not found then raise exception 'Grupo operacional ainda não configurado'; end if;
  select * into conversa from public.conversas where id = p_conversa and user_id = titular for update;
  if not found or conversa.opt_out or conversa.id_conexao is null then raise exception 'Conversa indisponível'; end if;
  select * into conexao from public.conexoes where id = conversa.id_conexao and user_id = titular and ativa
    and id = any(cfg.conexoes);
  if not found or coalesce(conexao.telefone, '') !~ '^[0-9]{10,15}$' then raise exception 'Conexão de origem indisponível'; end if;
  cliente := regexp_replace(conversa.telefone, '[^0-9]', '', 'g');
  if cliente !~ '^[0-9]{10,15}$' or coalesce(conversa.id_chat, '') like '%@lid' and conversa.id_chat like cliente || '@%'
    then raise exception 'Telefone do cliente não confirmado'; end if;
  if length(cliente) in (10,11) then cliente := '55' || cliente; end if;
  if exists (select 1 from public.conversas c where c.user_id = titular and c.opt_out
    and regexp_replace(c.telefone, '[^0-9]', '', 'g') in (cliente, substr(cliente, 3)))
    then raise exception 'Cliente com opt-out'; end if;
  if not exists (select 1 from public.mensagens where id = p_autorizacao and user_id = titular and id_conversa = p_conversa and direcao = 'recebida')
    then raise exception 'Registre a autorização na conversa de origem'; end if;
  if not public.allana_cpf_valido(p_cpf) or coalesce(btrim(p_nome),'') !~ '^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ .''’-]+ +[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ .''’-]*$'
    or length(p_nome) > 160 or coalesce(btrim(p_cidade),'') !~ '^[A-Za-zÀ-ÖØ-öø-ÿ .''’/-]{2,100}$'
    or coalesce(length(btrim(p_convenio)),0) not between 2 and 100 or p_convenio ~ '[[:cntrl:]]'
    then raise exception 'Confira nome, CPF, cidade e convênio'; end if;
  update public.allana_solicitacoes set status = 'expirada'
    where user_id = titular and status not in ('expirada','cancelada','encaminhado_crm','finalizado','negativa')
      and (expira_em <= now() or (expira_em is null and cfg.janela_resposta_minutos is not null
        and data_solicitacao + make_interval(mins => cfg.janela_resposta_minutos) <= now()));
  insert into public.allana_solicitacoes(user_id, cliente_id, conversa_id, instancia_origem, telefone_origem,
    grupo_jid, nome, cpf, cidade, convenio, texto_pedido, autorizacao_id)
  values (titular, cliente, conversa.id, conexao.id, conexao.telefone, cfg.grupo_jid,
    btrim(p_nome), p_cpf, btrim(p_cidade), btrim(p_convenio),
    upper(translate(btrim(p_nome),'àáâãäèéêëìíîïòóôõöùúûüçñ','ÀÁÂÃÄÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÇÑ'))
      || chr(10) || p_cpf || chr(10) || btrim(p_cidade), p_autorizacao)
  returning request_id into saida;
  return saida;
end;
$$;

create or replace function public.allana_autorizar_atendimento(p_conversa uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); origem public.conversas; cfg public.allana_configuracao; numero text; dono uuid;
begin
  select * into origem from public.conversas where id = p_conversa and user_id = titular;
  if not found then return false; end if;
  select * into cfg from public.allana_configuracao where user_id = titular;
  if not found then return true; end if;
  if origem.id_conexao is null or not (origem.id_conexao = any(cfg.conexoes)) then return true; end if;
  numero := regexp_replace(origem.telefone, '[^0-9]', '', 'g');
  if numero !~ '^[0-9]{10,15}$' or (coalesce(origem.id_chat,'') like '%@lid' and origem.id_chat like numero || '@%') then return false; end if;
  if length(numero) in (10,11) then numero := '55' || numero; end if;
  if exists (select 1 from public.conversas c where c.user_id = titular and c.opt_out
    and regexp_replace(c.telefone, '[^0-9]', '', 'g') in (numero, substr(numero,3))) then return false; end if;
  select instancia_origem into dono from public.allana_solicitacoes where user_id = titular and cliente_id = numero
    and status not in ('negativa','finalizado','expirada','cancelada');
  if found and dono <> origem.id_conexao then return false; end if;
  insert into public.allana_atendimento_origem as atual(user_id,telefone,conexao_id,vence_em)
    values(titular,numero,origem.id_conexao,now() + interval '3 minutes')
    on conflict(user_id,telefone) do update set conexao_id = excluded.conexao_id, vence_em = excluded.vence_em
    where atual.conexao_id = excluded.conexao_id or atual.vence_em <= now() or dono = excluded.conexao_id;
  return found;
end;
$$;

-- O webhook autenticado persiste a entrada antes de confirmar seu recebimento.
create or replace function public.allana_receber(
  p_instancia text, p_provedor text, p_grupo text, p_remetentes text[], p_mensagem text,
  p_citada text, p_texto text, p_req text, p_propria boolean, p_imagem boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); cfg public.allana_configuracao; origem uuid; pedido public.allana_solicitacoes; corpo text;
begin
  select * into cfg from public.allana_configuracao where user_id = titular and grupo_jid = p_grupo for update;
  if not found or coalesce(length(p_mensagem),0) not between 1 and 240 or coalesce(length(p_texto),0) > 16000 then return 'ignorado'; end if;
  select id into origem from public.conexoes where user_id = titular and ativa and id = any(cfg.conexoes)
    and ((p_provedor = 'evolution' and evolution_instancia = p_instancia)
      or (p_provedor = 'waha' and waha_session = p_instancia))
    and tipo_provedor = p_provedor;
  if not found then return 'instancia_ignorada'; end if;
  corpo := btrim(replace(coalesce(p_texto,''), chr(13), ''));
  if p_propria then
    update public.allana_solicitacoes set mensagem_solicitacao_id = p_mensagem, status = 'aguardando_allana'
      where user_id = titular and instancia_origem = origem and grupo_jid = p_grupo and texto_pedido = corpo
        and status = 'aguardando_envio' and (cfg.janela_resposta_minutos is null
          or data_solicitacao + make_interval(mins => cfg.janela_resposta_minutos) > now())
        and not exists (select 1 from public.conversas c where c.user_id = titular and c.opt_out
          and regexp_replace(c.telefone, '[^0-9]', '', 'g') in (cliente_id, substr(cliente_id, 3)));
    return case when found then 'pedido_identificado' else 'ignorado' end;
  end if;
  if not coalesce(cfg.remetentes && p_remetentes, false) or nullif(p_citada,'') is null then return 'ignorado'; end if;
  select * into pedido from public.allana_solicitacoes where user_id = titular and grupo_jid = p_grupo
    and mensagem_solicitacao_id = p_citada for update;
  if not found then return 'citacao_desconhecida'; end if;
  if pedido.status in ('expirada','cancelada','encaminhado_crm','finalizado') then return 'encerrada'; end if;
  if exists (select 1 from public.allana_respostas where user_id = titular and grupo_jid = p_grupo and mensagem_id = p_mensagem)
    or exists (select 1 from public.allana_respostas where request_id = pedido.request_id
      and texto = corpo and req is not distinct from p_req and tem_imagem = p_imagem)
  then return 'duplicada'; end if;
  -- Legendas sem números podem ser diferentes cards com o mesmo REQ; ambos continuam em revisão.
  insert into public.allana_respostas(user_id, request_id, grupo_jid, mensagem_id, citada_id, req, recebido_por, texto, tem_imagem)
    values (titular, pedido.request_id, p_grupo, p_mensagem, p_citada, p_req, origem, corpo, coalesce(p_imagem,false));
  update public.allana_solicitacoes set status = 'validando', proposta = null, dossie = null, expira_em = null,
    margem_autorizacao = null where request_id = pedido.request_id;
  return 'enfileirada';
end;
$$;

create or replace function public.allana_reservar() returns setof public.allana_respostas
language sql security definer set search_path = '' as $$
  update public.allana_respostas r set reservado_em = now(), reserva = gen_random_uuid()
  where r.id = (
    select e.id from public.allana_respostas e
    where e.user_id = (select auth.uid()) and e.processado_em is null
      and (e.reservado_em is null or e.reservado_em < now() - interval '2 minutes')
      and not exists (select 1 from public.allana_respostas anterior
        where anterior.request_id = e.request_id and anterior.processado_em is null
          and (anterior.recebido_em, anterior.id) < (e.recebido_em, e.id))
    order by e.recebido_em, e.id limit 1 for update of e skip locked
  ) returning r.*;
$$;

create or replace function public.allana_concluir_resposta(p_id uuid, p_reserva uuid, p_resultado jsonb, p_regra text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); evento public.allana_respostas; pedido public.allana_solicitacoes; novo text; vincular_req text; janela integer;
begin
  -- Mesma ordem de bloqueios da entrada para evitar deadlock.
  select janela_resposta_minutos into janela from public.allana_configuracao where user_id = titular for update;
  select * into evento from public.allana_respostas where user_id = titular and id = p_id
    and reserva = p_reserva and processado_em is null for update;
  if not found then return false; end if;
  select * into pedido from public.allana_solicitacoes where request_id = evento.request_id and user_id = titular for update;
  novo := p_resultado->>'estado';
  if novo is null or novo not in ('simulacao_recebida','divergencia_comercial','revisao','negativa')
    then raise exception 'Resultado inválido'; end if;
  vincular_req := evento.req;
  if evento.req is null or evento.req is distinct from p_resultado->>'req'
    or pedido.req_allana is not null and pedido.req_allana <> evento.req
    or exists (select 1 from public.allana_solicitacoes s where s.user_id = titular
      and s.grupo_jid = pedido.grupo_jid and s.req_allana = evento.req and s.request_id <> pedido.request_id)
  then
    novo := 'revisao';
    vincular_req := null;
    p_resultado := jsonb_set(p_resultado, '{pendencias}', coalesce(p_resultado->'pendencias', '[]') || '["req_nao_confirmado"]');
  end if;
  if janela is not null and pedido.data_solicitacao + make_interval(mins => janela) <= evento.recebido_em then novo := 'expirada'; end if;
  if pedido.versao > 0 and novo in ('simulacao_recebida','divergencia_comercial') then novo := 'revisao'; end if;
  update public.allana_respostas set processado_em = now(), resultado = p_resultado where id = evento.id;
  if pedido.status in ('expirada','cancelada','encaminhado_crm','finalizado') then return true; end if;
  update public.allana_solicitacoes set
    status = case when exists(select 1 from public.allana_respostas where request_id = pedido.request_id and processado_em is null)
      then 'validando' else novo end,
    mensagem_resposta_id = evento.mensagem_id, req_allana = coalesce(pedido.req_allana, vincular_req),
    data_resposta = evento.recebido_em, resultado_original = p_resultado - 'recalculadas',
    resultado_recalculado = p_resultado->'recalculadas', versao_regra_financeira = p_regra,
    versao = versao + 1, proposta = null, dossie = null, expira_em = null
  where request_id = pedido.request_id;
  return true;
end;
$$;

create or replace function public.allana_operar(p_id uuid, p_versao integer, p_estado text, p_acao text, p_dados jsonb default '{}')
returns text language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); pedido public.allana_solicitacoes; novo text; alternativa jsonb;
  autorizada bigint; usada bigint; disponivel bigint; validade timestamptz; evid uuid; etapa text; campo text;
  proposta_nova jsonb; dossie_novo jsonb; comprovacao public.mensagens; tipos text[]; janela integer;
begin
  select * into pedido from public.allana_solicitacoes where request_id = p_id and user_id = titular for update;
  if not found or pedido.versao is distinct from p_versao or pedido.status is distinct from p_estado then
    raise exception 'A operação mudou. Atualize a página e confira a versão atual';
  end if;
  novo := pedido.status;
  proposta_nova := pedido.proposta;
  dossie_novo := pedido.dossie;
  validade := pedido.expira_em;
  if p_acao in ('aprovar','apresentada','confirmar','encaminhar') and exists (
    select 1 from public.conversas c where c.user_id = titular and c.opt_out
      and regexp_replace(c.telefone, '[^0-9]', '', 'g') in (pedido.cliente_id, substr(pedido.cliente_id, 3))
  ) then raise exception 'Cliente com opt-out'; end if;

  if p_acao = 'cancelar' and pedido.status not in ('validando','encaminhado_crm','finalizado','cancelada') then
    novo := 'cancelada';
  elsif p_acao = 'transcrever' and pedido.status = 'revisao'
    and pedido.req_allana is not null and pedido.req_allana = p_dados->>'req'
    and (pedido.resultado_original->'pendencias') ? 'imagem_requer_transcricao_conferida'
    and not ((pedido.resultado_original->'pendencias') ? 'req_nao_confirmado')
    and p_dados->>'estado' in ('simulacao_recebida','divergencia_comercial') then
    update public.allana_solicitacoes set resultado_original = resultado_original || jsonb_build_object('transcricao', p_dados - 'recalculadas'),
      resultado_recalculado = p_dados->'recalculadas', proposta = null, dossie = null, expira_em = null,
      status = p_dados->>'estado', versao = versao + 1 where request_id = p_id;
    return p_dados->>'estado';
  elsif p_acao = 'aprovar' and pedido.status in ('simulacao_recebida','divergencia_comercial','revisao') then
    select janela_resposta_minutos into janela from public.allana_configuracao where user_id = titular;
    if janela is not null and pedido.data_solicitacao + make_interval(mins => janela) <= now() then
      raise exception 'Solicite uma nova consulta à Allana';
    end if;
    if pedido.req_allana is null or coalesce(jsonb_array_length(coalesce(pedido.resultado_original->'transcricao'->'pendencias',
      pedido.resultado_original->'pendencias')), 1) <> 0 then raise exception 'Resolva as pendências do retorno antes de aprovar'; end if;
    if p_dados->>'checado' is distinct from 'true' then raise exception 'A conferência do consultor é obrigatória'; end if;
    select a into alternativa from jsonb_array_elements(pedido.resultado_recalculado) a where a->>'prazo' = p_dados->>'prazo';
    if not found or coalesce((alternativa->>'brutoCentavos')::bigint,0) <= 0 or coalesce((alternativa->>'liquidoCentavos')::bigint,0) <= 0
      or coalesce((alternativa->>'psCentavos')::bigint,-1) < 0 or ((alternativa->>'psCentavos')::bigint + (alternativa->>'liquidoCentavos')::bigint)
      is distinct from (alternativa->>'brutoCentavos')::bigint then raise exception 'Alternativa sem valores íntegros'; end if;
    if nullif(btrim(p_dados->>'texto'),'') is null then raise exception 'A apresentação deve estar registrada'; end if;
    validade := (p_dados->>'validade')::timestamptz;
    if validade is null or validade <= now() then raise exception 'Informe uma validade futura'; end if;
    disponivel := coalesce((pedido.resultado_original->'transcricao'->'original'->>'margemCentavos')::bigint,
      (pedido.resultado_original->'original'->>'margemCentavos')::bigint, (p_dados->>'margemDisponivel')::bigint);
    if disponivel is null or disponivel < 0 then raise exception 'Margem disponível precisa de conferência'; end if;
    usada := coalesce((p_dados->>'margemUtilizada')::bigint, 0);
    if usada < 0 or usada > disponivel or coalesce((alternativa->>'margemUtilizadaCentavos')::bigint, usada) <> usada
      then raise exception 'Margem utilizada diverge do retorno ou da margem disponível'; end if;
    if usada > 0 then
      autorizada := (p_dados->>'margemConfirmada')::bigint;
      if autorizada is distinct from usada or (alternativa->>'margemUtilizadaCentavos')::bigint is distinct from usada
        or p_dados->>'margemSolicitada' is distinct from p_dados->>'margemConfirmada' then
        raise exception 'A confirmação e a nova simulação precisam confirmar o valor exato da margem';
      end if;
      for etapa, campo in values ('recebida','solicitacao'), ('enviada','impacto'), ('recebida','confirmacao') loop
        evid := (p_dados->'evidencias'->>campo)::uuid;
        select * into comprovacao from public.mensagens where id = evid and user_id = titular
          and id_conversa = pedido.conversa_id and direcao = etapa and criado_em < pedido.data_solicitacao;
        if not found then raise exception 'As evidências de margem devem preceder a nova simulação'; end if;
        if campo = 'solicitacao' then
          p_dados := jsonb_set(p_dados, '{inicioMargem}', to_jsonb(comprovacao.criado_em));
        elsif comprovacao.criado_em <= (p_dados->>'inicioMargem')::timestamptz then
          raise exception 'Registre pedido, impacto e confirmação nesta ordem';
        else
          p_dados := jsonb_set(p_dados, '{inicioMargem}', to_jsonb(comprovacao.criado_em));
        end if;
      end loop;
    end if;
    proposta_nova := alternativa || jsonb_build_object('versao', pedido.versao, 'regra', pedido.versao_regra_financeira,
      'aprovadoEm', now(), 'texto', p_dados->>'texto', 'margemUtilizadaCentavos', usada, 'margemDisponivelCentavos', disponivel,
      'evidenciasMargem', case when usada > 0 then p_dados->'evidencias' else null end);
    novo := 'proposta_aprovada';
  elsif p_acao = 'apresentada' and pedido.status = 'proposta_aprovada' then
    if coalesce(validade <= now(),true) then raise exception 'Proposta expirada'; end if;
    select * into comprovacao from public.mensagens where id = (p_dados->>'mensagem')::uuid and user_id = titular
      and id_conversa = pedido.conversa_id and direcao = 'enviada' and texto = pedido.proposta->>'texto'
      and criado_em > (pedido.proposta->>'aprovadoEm')::timestamptz;
    if not found then raise exception 'Registre a mensagem da proposta aprovada na conversa de origem'; end if;
    proposta_nova := proposta_nova || jsonb_build_object('apresentacaoId', comprovacao.id, 'apresentadoEm', comprovacao.criado_em);
    novo := 'proposta_apresentada';
  elsif p_acao = 'confirmar' and pedido.status = 'proposta_apresentada' then
    if coalesce(validade <= now(),true) then raise exception 'Proposta expirada'; end if;
    select * into comprovacao from public.mensagens where id = (p_dados->>'mensagem')::uuid and user_id = titular
      and id_conversa = pedido.conversa_id and direcao = 'recebida' and criado_em > (pedido.proposta->>'apresentadoEm')::timestamptz;
    if not found or p_dados->>'checado' is distinct from 'true' then raise exception 'Vincule a confirmação específica à proposta apresentada'; end if;
    proposta_nova := proposta_nova || jsonb_build_object('confirmacaoId', comprovacao.id, 'confirmadoEm', comprovacao.criado_em);
    novo := 'aguardando_documentos';
  elsif p_acao = 'dossie' and pedido.status in ('aguardando_documentos','documentacao_incompleta','aguardando_conferencia') then
    if p_dados->>'completo' = 'true' and (
      not coalesce(p_dados->'fontes' ?& array['banco','cidade','nome','cpf','rg','telefone','nascimento','matricula','endereco','agencia','conta','contratos','margemAtual','ps'],false)
      or p_dados->'dados'->>'cpf' is distinct from pedido.cpf or p_dados->'dados'->>'nome' is distinct from pedido.nome
      or p_dados->'dados'->>'cidade' is distinct from pedido.cidade or p_dados->'dados'->>'telefone' is distinct from pedido.cliente_id
      or coalesce((p_dados->>'totalCentavos')::bigint,0) <= 0 or nullif(btrim(p_dados->>'contratosTexto'),'') is null
      or coalesce(jsonb_array_length(p_dados->'pendencias'),1) <> 0
      or not coalesce((p_dados->>'previa') like 'TEXTO CORRENTISTA' || chr(10) || 'Banco:%',false)
    ) then raise exception 'Dossiê incompleto ou divergente da identidade confirmada'; end if;
    dossie_novo := (p_dados - 'final') || jsonb_build_object('versao', pedido.versao);
    novo := case when p_dados->>'completo' = 'true' then 'aguardando_conferencia' else 'documentacao_incompleta' end;
  elsif p_acao = 'conferir' and pedido.status = 'aguardando_conferencia' then
    if coalesce(validade <= now(),true) or pedido.proposta->>'confirmacaoId' is null
      or (pedido.dossie->>'versao')::integer is distinct from pedido.versao or pedido.dossie->>'completo' is distinct from 'true'
      or p_dados->>'checado' is distinct from 'true' or nullif(btrim(pedido.dossie->>'previa'),'') is null
      then raise exception 'Conferência documental ou financeira pendente'; end if;
    tipos := array['documento_foto','comprovante_endereco','extrato_margem','contratos','dados_bancarios'];
    if pedido.convenio !~* 'inss' then tipos := array_append(tipos, 'contracheque'); end if;
    if exists (select 1 from unnest(tipos) t(tipo) where not exists (
      select 1 from public.allana_documentos d where d.request_id = p_id and d.tipo = t.tipo and d.status in ('validado','dispensado')
    )) then raise exception 'Ainda há documentos obrigatórios sem conferência'; end if;
    dossie_novo := pedido.dossie || jsonb_build_object('final', pedido.dossie->>'previa', 'conferidoEm', now());
    novo := 'pronto_crm';
  elsif p_acao = 'devolver' and pedido.status = 'pronto_crm' then
    dossie_novo := pedido.dossie - 'final' - 'conferidoEm';
    novo := 'aguardando_conferencia';
  elsif p_acao = 'encaminhar' and pedido.status = 'pronto_crm' then
    if coalesce(validade <= now(),true) or pedido.dossie->>'final' is null
      or (pedido.dossie->>'versao')::integer is distinct from pedido.versao then
      raise exception 'A proposta e o dossiê precisam de conferência vigente';
    end if;
    novo := 'encaminhado_crm';
  elsif p_acao = 'finalizar' and pedido.status = 'encaminhado_crm' then
    if coalesce((p_dados->>'comissaoCentavos')::bigint,0) < 0 then raise exception 'Comissão inválida'; end if;
    novo := 'finalizado';
  else
    raise exception 'Ação indisponível nesta etapa';
  end if;
  update public.allana_solicitacoes set status = novo, proposta = proposta_nova, dossie = dossie_novo, expira_em = validade,
    margem_autorizacao = case when p_acao = 'aprovar' then proposta_nova->'evidenciasMargem' else margem_autorizacao end,
    comissao_confirmada_centavos = case when novo = 'finalizado' then (p_dados->>'comissaoCentavos')::bigint else comissao_confirmada_centavos end,
    crm_em = case when novo = 'encaminhado_crm' then now() else crm_em end where request_id = p_id;
  if novo = pedido.status then
    insert into public.allana_historico(user_id,request_id,anterior,atual,versao,motivo)
      values(titular,p_id,novo,novo,pedido.versao,p_acao);
  end if;
  return novo;
end;
$$;

create or replace function public.allana_documento(p_id uuid, p_tipo text, p_status text, p_nome text default null,
  p_mime text default null, p_bytes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare titular uuid := auth.uid(); pedido public.allana_solicitacoes; bin bytea;
begin
  select * into pedido from public.allana_solicitacoes where request_id = p_id and user_id = titular for update;
  if not found or pedido.status not in ('aguardando_documentos','documentacao_incompleta','aguardando_conferencia') then
    raise exception 'Recebimento indisponível nesta etapa';
  end if;
  if p_bytes is not null then
    if p_status <> 'recebido' or coalesce(length(p_bytes),0) > 2666668 then raise exception 'Arquivo inválido'; end if;
    bin := decode(p_bytes,'base64');
    if not coalesce(case p_mime
      when 'application/pdf' then substring(bin from 1 for 5) = decode('255044462d','hex')
      when 'image/png' then substring(bin from 1 for 8) = decode('89504e470d0a1a0a','hex')
      when 'image/jpeg' then substring(bin from 1 for 3) = decode('ffd8ff','hex')
      else false end, false) then raise exception 'Tipo de arquivo incompatível'; end if;
    insert into public.allana_documentos(user_id,request_id,tipo,nome,mime,arquivo,status)
      values(titular,p_id,p_tipo,left(p_nome,180),p_mime,bin,p_status)
      on conflict(request_id,tipo) do update set nome = excluded.nome, mime = excluded.mime, arquivo = excluded.arquivo,
        status = excluded.status, atualizado_em = now();
  else
    if p_status in ('validado','em_conferencia','incorreto','ilegivel') then
      update public.allana_documentos set status = p_status, atualizado_em = now()
        where request_id = p_id and tipo = p_tipo and arquivo is not null;
      if not found then raise exception 'Receba o documento antes de conferir'; end if;
    elsif p_status in ('dispensado','pendente') then
      insert into public.allana_documentos(user_id,request_id,tipo,status) values(titular,p_id,p_tipo,p_status)
        on conflict(request_id,tipo) do update set status = excluded.status, atualizado_em = now();
    else raise exception 'Situação documental inválida'; end if;
  end if;
  insert into public.allana_historico(user_id,request_id,anterior,atual,versao,motivo)
    values(titular,p_id,pedido.status,pedido.status,pedido.versao,p_tipo || ': ' || p_status);
end;
$$;

create or replace function public.allana_arquivo(p_id uuid) returns table(nome text, mime text, conteudo text)
language sql stable security definer set search_path = '' as $$
  select d.nome, d.mime, encode(d.arquivo,'base64') from public.allana_documentos d
    where d.id = p_id and d.user_id = (select auth.uid()) and d.arquivo is not null;
$$;

create or replace function public.allana_exportar(p_id uuid) returns table(texto text, arquivos jsonb)
language sql stable security definer set search_path = '' as $$
  select s.dossie->>'final', coalesce((select jsonb_agg(jsonb_build_object('tipo', d.tipo, 'mime', d.mime,
    'conteudo', encode(d.arquivo, 'base64')) order by d.tipo) from public.allana_documentos d
    where d.request_id = s.request_id and d.user_id = s.user_id and d.status = 'validado' and d.arquivo is not null), '[]'::jsonb)
  from public.allana_solicitacoes s where s.request_id = p_id and s.user_id = (select auth.uid())
    and (s.status in ('encaminhado_crm','finalizado') or s.status = 'pronto_crm' and s.expira_em > now())
    and s.dossie->>'final' is not null;
$$;

create or replace function public.allana_indicadores() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'solicitadas', count(*) filter (where mensagem_solicitacao_id is not null),
    'recebidas', count(*) filter (where mensagem_resposta_id is not null),
    'apresentadas', count(*) filter (where proposta->>'apresentacaoId' is not null),
    'confirmadas', count(*) filter (where proposta->>'confirmacaoId' is not null),
    'documentosPendentes', count(*) filter (where status in ('aguardando_documentos','documentacao_incompleta','aguardando_conferencia')),
    'prontasCrm', count(*) filter (where status = 'pronto_crm'),
    'revisoes', count(*) filter (where status in ('divergencia_comercial','revisao')),
    'psPotencial', coalesce(sum((proposta->>'psCentavos')::bigint) filter (where proposta->>'confirmacaoId' is null and expira_em > now()),0),
    'psConfirmada', coalesce(sum((proposta->>'psCentavos')::bigint) filter (where proposta->>'confirmacaoId' is not null),0),
    'comissaoConfirmada', sum(comissao_confirmada_centavos) filter (where status = 'finalizado'),
    'porNumero', coalesce((select jsonb_agg(to_jsonb(n) order by n.telefone) from (
      select telefone_origem as telefone, count(mensagem_solicitacao_id) as solicitadas, count(mensagem_resposta_id) as recebidas
      from public.allana_solicitacoes where user_id = (select auth.uid()) group by telefone_origem
    ) n), '[]'::jsonb)
  ) from public.allana_solicitacoes where user_id = (select auth.uid());
$$;

revoke execute on function public.allana_auditar(), public.allana_cpf_valido(text),
  public.allana_criar(uuid,uuid,text,text,text,text), public.allana_receber(text,text,text,text[],text,text,text,text,boolean,boolean),
  public.allana_reservar(), public.allana_concluir_resposta(uuid,uuid,jsonb,text) from public, anon;
grant execute on function public.allana_criar(uuid,uuid,text,text,text,text),
  public.allana_receber(text,text,text,text[],text,text,text,text,boolean,boolean), public.allana_reservar(),
  public.allana_concluir_resposta(uuid,uuid,jsonb,text) to authenticated;
revoke execute on function public.allana_operar(uuid,integer,text,text,jsonb),
  public.allana_documento(uuid,text,text,text,text,text), public.allana_arquivo(uuid), public.allana_exportar(uuid),
  public.allana_indicadores() from public, anon;
grant execute on function public.allana_operar(uuid,integer,text,text,jsonb),
  public.allana_documento(uuid,text,text,text,text,text), public.allana_arquivo(uuid), public.allana_exportar(uuid),
  public.allana_indicadores() to authenticated;
revoke execute on function public.allana_autorizar_atendimento(uuid) from public, anon;
grant execute on function public.allana_autorizar_atendimento(uuid) to authenticated;

commit;
