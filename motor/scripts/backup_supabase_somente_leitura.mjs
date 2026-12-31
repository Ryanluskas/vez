/*
  ============================================================================
  BACKUP LOCAL SOMENTE LEITURA DO SUPABASE (PRÉ-MIGRATIONS 32–34)

  - Executa EXCLUSIVAMENTE SELECT (zero INSERT, UPDATE, DELETE ou DDL).
  - Grava o snapshot em motor/sessao/backups/ (pasta ignorada pelo Git, mode 0600).
  - NÃO imprime tokens, chaves, senhas, e-mails nem conteúdo das linhas no terminal.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";
import { lerAmbiente, RAIZ } from "../src/ambiente.js";
import { criarClienteDoMotor, entrarNaConta } from "../src/supabase.js";

const amb = lerAmbiente();
const supabase = criarClienteDoMotor({ url: amb.url, chave: amb.chave });

await entrarNaConta(supabase, { email: amb.email, senha: amb.senha });

const TABELAS = [
  "conexoes",
  "preferencias",
  "config_ia",
  "conversas",
  "mensagens",
  "memoria",
  "pendencias",
  "rascunhos",
  "listas",
  "lista_clientes",
  "solicitacoes_followup",
  "operacoes_pagamento",
  "operacoes_envio",
  "consentimento_historico",
  "allana_solicitacoes",
  "allana_historico",
  "allana_documentos",
  "bot_master_abordagens",
  "pausas_operacionais",
  "modo_escola_config",
  "notificacoes_operacionais",
  "qualidade_auditorias",
  "conhecimento_exemplos",
  "metas_comerciais",
];

async function baixarTabela(tabela) {
  const pageSize = 1000;
  let offset = 0;
  const todas = [];

  while (true) {
    const { data, error } = await supabase
      .from(tabela)
      .select("*")
      .range(offset, offset + pageSize - 1);

    if (error) {
      return { ok: false, linhas: null, erro: `${error.code || "ERR"}: ${error.message}` };
    }

    const lote = Array.isArray(data) ? data : [];
    todas.push(...lote);
    if (lote.length < pageSize) break;
    offset += pageSize;
  }

  return { ok: true, linhas: todas, erro: null };
}

const agora = new Date();
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${agora.getUTCFullYear()}${pad(agora.getUTCMonth() + 1)}${pad(agora.getUTCDate())}_${pad(agora.getUTCHours())}${pad(agora.getUTCMinutes())}${pad(agora.getUTCSeconds())}`;

const dirBackups = path.join(RAIZ, "sessao", "backups");
fs.mkdirSync(dirBackups, { recursive: true });
const arquivo = path.join(dirBackups, `supabase_backup_pre_32_34_${stamp}.json`);

const dados = {};
const resumoTabelas = {};

for (const tabela of TABELAS) {
  const r = await baixarTabela(tabela);
  if (r.ok) {
    dados[tabela] = r.linhas;
    resumoTabelas[tabela] = { linhas: r.linhas.length, erro: null };
  } else {
    resumoTabelas[tabela] = { linhas: null, erro: r.erro };
  }
}

const payload = {
  meta: {
    geradoEm: agora.toISOString(),
    modo: "SOMENTE_LEITURA",
    finalidade: "Backup local antes da aplicacao manual das migrations 32, 33 e 34",
  },
  resumoTabelas,
  dados,
};

fs.writeFileSync(arquivo, JSON.stringify(payload, null, 2), { encoding: "utf8", mode: 0o600 });
const stats = fs.statSync(arquivo);

console.log(
  JSON.stringify(
    {
      ok: true,
      arquivo,
      bytes: stats.size,
      resumoTabelas,
    },
    null,
    2
  )
);
