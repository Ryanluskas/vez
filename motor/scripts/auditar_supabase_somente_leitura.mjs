/*
  ============================================================================
  AUDITORIA SUPABASE SOMENTE LEITURA — MIGRATIONS 28 A 34

  - NÃO executa DDL, INSERT, UPDATE, DELETE nem RPCs mutantes.
  - NÃO imprime credenciais, chaves, emails ou senhas.
  - Verifica cada migration individualmente: 28, 29, 30, 31, 32, 33 e 34.
  ============================================================================
*/

import { lerAmbiente } from "../src/ambiente.js";
import { criarClienteDoMotor, entrarNaConta } from "../src/supabase.js";

const amb = lerAmbiente();

const url = amb?.url || process.env.SUPABASE_URL;
const key = amb?.chave || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const email = amb?.email || process.env.VEZ_EMAIL;
const senha = amb?.senha || process.env.VEZ_SENHA;

if (!url || !key) {
  console.error(JSON.stringify({ ok: false, erro: "SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY ausente" }));
  process.exit(1);
}

const supabase = criarClienteDoMotor({ url, chave: key });
let token = key;
let authOk = false;
try {
  const user = await entrarNaConta(supabase, { email, senha });
  const { data } = await supabase.auth.getSession();
  if (data?.session?.access_token) token = data.session.access_token;
  authOk = Boolean(user?.id);
} catch (err) {
  console.error(JSON.stringify({ ok: false, erro: "Falha de autenticacao no Supabase", detalhe: String(err?.message || err) }));
  process.exit(1);
}

async function verificarTabelaColunas(tabela, colunas = []) {
  const cols = colunas.length ? colunas.join(",") : "*";
  const { error } = await supabase.from(tabela).select(cols).limit(0);
  if (!error) return { ok: true };
  return { ok: false, code: error.code || null, message: error.message || "erro_desconhecido" };
}

async function lerOpenApiPostgrest() {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/`, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        Accept: "application/openapi+json",
      },
    });
    if (!res.ok) return { ok: false, status: res.status, paths: {} };
    const doc = await res.json();
    return {
      ok: true,
      status: res.status,
      paths: doc?.paths || {},
      definitions: doc?.definitions || {},
    };
  } catch (err) {
    return { ok: false, status: 0, erro: String(err?.message || err), paths: {} };
  }
}

const openapi = await lerOpenApiPostgrest();

const CHECKS = {
  28: {
    nome: "28_gateway_mensageria_multiplo.sql",
    tabelas: [
      { nome: "operacoes_envio", colunas: ["id", "chave_operacao", "estado", "destino", "id_mensagem_externo"] },
      { nome: "conexoes", colunas: ["gateway_tipo", "waha_session", "waha_server_url", "waha_api_key"] },
      { nome: "config_ia", colunas: ["openrouter_modelo_primario", "openrouter_modelo_secundario"] },
      { nome: "rascunhos", colunas: ["atualizado_em", "estado_envio"] },
      { nome: "solicitacoes_followup", colunas: ["estado_envio"] },
    ],
    rpcs: [],
  },
  29: {
    nome: "29_operacao_allana.sql",
    tabelas: [
      { nome: "allana_configuracao", colunas: ["user_id", "grupo_jid", "remetentes", "conexoes", "janela_resposta_minutos"] },
      { nome: "allana_solicitacoes", colunas: ["request_id", "status", "grupo_jid", "req_allana", "comissao_confirmada_centavos"] },
      { nome: "allana_respostas", colunas: ["id", "request_id", "citada_id", "mensagem_id"] },
      { nome: "allana_atendimento_origem", colunas: ["user_id", "telefone", "conexao_id"] },
      { nome: "allana_historico", colunas: ["id", "request_id", "revisao_proposta"] },
      { nome: "allana_documentos", colunas: ["id", "request_id", "tipo", "status"] },
    ],
    rpcs: ["allana_receber", "allana_indicadores"],
  },
  30: {
    nome: "30_listas_campanhas_fluxo_comercial.sql",
    tabelas: [
      { nome: "listas", colunas: ["cidade", "estado", "convenio", "origem", "id_conexao", "situacao", "responsavel", "historico"] },
      { nome: "conversas", colunas: ["estado_operacional", "id_lista_origem"] },
      { nome: "bot_master_abordagens", colunas: ["id", "telefone", "status", "id_mensagem_original", "pausar_bot_master"] },
    ],
    rpcs: [],
  },
  31: {
    nome: "31_central_operacoes_comerciais.sql",
    tabelas: [
      { nome: "pausas_operacionais", colunas: ["id", "escopo", "ativa", "motivo"] },
      { nome: "modo_escola_config", colunas: ["user_id", "ativo", "fuso", "dias_semana", "permissoes"] },
      { nome: "notificacoes_operacionais", colunas: ["id", "tipo", "prioridade", "chave_dedup", "resolvida"] },
      { nome: "qualidade_auditorias", colunas: ["id", "categoria", "gravidade", "motivo"] },
      { nome: "conhecimento_exemplos", colunas: ["id", "categoria", "status_promocao", "versao"] },
      { nome: "metas_comerciais", colunas: ["user_id", "meta_ps_mensal", "comissao_referencia_pct"] },
    ],
    rpcs: [],
  },
  32: {
    nome: "32_consolidacao_p0_idempotencia_autoria_audio.sql",
    tabelas: [
      { nome: "operacoes_envio", colunas: ["tipo_mensagem", "origem_autoria", "id_mensagem_entrada", "classe_erro", "correlation_id", "enviado_em", "audio_id", "finalidade_comercial"] },
      { nome: "allana_solicitacoes", colunas: ["estado_despacho", "chave_idempotencia", "worker_despacho", "despacho_reservado_em", "despacho_erro_classe"] },
    ],
    rpcs: ["allana_reservar_envio"],
  },
  33: {
    nome: "33_preferencia_canal_e_memoria_comercial.sql",
    tabelas: [
      { nome: "conversas", colunas: ["preferencia_canal"] },
      { nome: "memoria", colunas: ["memoria_comercial"] },
    ],
    rpcs: [],
  },
  34: {
    nome: "34_sales_intelligence.sql",
    tabelas: [
      { nome: "estado_cerebro_comercial", colunas: ["id", "id_conversa", "etapa_negociacao", "estado_json"] },
      { nome: "experiencias_comerciais", colunas: ["id", "classificacao", "origem_importacao", "contexto_anonimizado"] },
      { nome: "avaliacoes_ryan", colunas: ["id", "id_conversa", "classificacao", "contexto_anonimizado"] },
      { nome: "aprendizados_pendentes", colunas: ["id", "problema_identificado", "status"] },
      { nome: "sessoes_treinamento_noturno", colunas: ["id", "status"] },
    ],
    rpcs: [],
  },
};

const relatorio = {
  dataAuditoria: new Date().toISOString(),
  modo: "SOMENTE_LEITURA",
  authOk,
  openapiOk: openapi.ok,
  openapiStatus: openapi.status,
  migrations: {},
};

for (const [num, spec] of Object.entries(CHECKS)) {
  const tabelasRes = {};
  let tudoOk = true;

  for (const t of spec.tabelas) {
    const r = await verificarTabelaColunas(t.nome, t.colunas);
    tabelasRes[t.nome] = r;
    if (!r.ok) tudoOk = false;
  }

  const rpcsRes = {};
  for (const rpc of spec.rpcs) {
    const pathKey = `/rpc/${rpc}`;
    const presenteOpenApi = openapi.ok ? Boolean(openapi.paths[pathKey]) : null;
    rpcsRes[rpc] = {
      presenteOpenApi,
      observacao: openapi.ok
        ? presenteOpenApi
          ? "exposta_no_postgrest"
          : "ausente_no_postgrest"
        : "openapi_indisponivel_para_verificacao_nao_mutante",
    };
    if (openapi.ok && !presenteOpenApi) tudoOk = false;
  }

  relatorio.migrations[num] = {
    arquivo: spec.nome,
    status: tudoOk ? "APLICADA" : "PENDENTE_OU_PARCIAL",
    tabelas: tabelasRes,
    rpcs: rpcsRes,
  };
}

// Verificação extra somente leitura: contagem de linhas apenas de tabelas de config (sem PII)
const contagensSeguras = {};
for (const tab of ["conexoes", "listas", "allana_configuracao", "bot_master_abordagens", "metas_comerciais", "operacoes_envio"]) {
  if (relatorio.migrations[tab === "allana_configuracao" ? 29 : tab === "bot_master_abordagens" ? 30 : tab === "metas_comerciais" ? 31 : tab === "operacoes_envio" ? 28 : 30]?.tabelas?.[tab]?.ok !== false) {
    const { count, error } = await supabase.from(tab).select("*", { count: "exact", head: true });
    contagensSeguras[tab] = error ? { erro: error.code || error.message } : { linhas: count ?? 0 };
  }
}
relatorio.contagensHead = contagensSeguras;

console.log(JSON.stringify(relatorio, null, 2));
