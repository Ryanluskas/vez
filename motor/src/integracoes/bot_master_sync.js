/*
  ============================================================================
  INTEGRACAO WHATSAPP BOT MASTER <-> VEZ (SOMENTE LEITURA + HANDOFF)

  Este modulo NAO altera o repositorio externo whatsapp-bot-master.
  Ele aceita eventos autenticados (API/webhook), exportacoes JSON/TXT ou
  leitura em disco somente leitura, mantendo separacao estrita entre:
    - importado
    - selecionado
    - abordagem_enviada
    - abordagem_confirmada
    - cliente_respondeu
    - atendimento_iniciado
    - pausado_pelo_vez

  Regras:
  - Normalizacao completa (pais + DDD + numero). Nunca casa so 8 digitos.
  - Quando o Vez assume a conversa, registra trava de handoff para impedir
    que o Bot Master continue disparando sequencias automaticas conflitantes.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";
import {
  normalizarTelefoneCompleto,
  telefonesEquivalentesEstrito,
} from "../../../painel/lib/listas/importador.mjs";

export const STATUS_ABORDAGEM_MASTER = Object.freeze({
  IMPORTADO: "importado",
  SELECIONADO: "selecionado",
  ABORDAGEM_ENVIADA: "abordagem_enviada",
  ABORDAGEM_CONFIRMADA: "abordagem_confirmada",
  CLIENTE_RESPONDEU: "cliente_respondeu",
  ATENDIMENTO_INICIADO: "atendimento_iniciado",
  PAUSADO_PELO_VEZ: "pausado_pelo_vez",
});

/**
 * Valida e normaliza um evento de abordagem vindo da API/webhook do Bot Master.
 */
export function normalizarEventoAbordagem(payload = {}) {
  const tel = normalizarTelefoneCompleto(payload.telefone, payload.ddd ?? "");
  if (!tel.valido) {
    return { ok: false, motivo: `telefone_invalido:${tel.motivo}` };
  }

  const statusInformado = String(payload.status ?? "").trim().toLowerCase();
  const status = Object.values(STATUS_ABORDAGEM_MASTER).includes(statusInformado)
    ? statusInformado
    : payload.confirmado
      ? STATUS_ABORDAGEM_MASTER.ABORDAGEM_CONFIRMADA
      : payload.enviada_em || payload.mensagem_enviada
        ? STATUS_ABORDAGEM_MASTER.ABORDAGEM_ENVIADA
        : STATUS_ABORDAGEM_MASTER.IMPORTADO;

  return {
    ok: true,
    registro: {
      telefone: tel.telefone,
      ddd: tel.ddd,
      nome: payload.nome ? String(payload.nome).trim() : null,
      id_lista: payload.id_lista ? String(payload.id_lista).trim() : null,
      nome_lista: payload.nome_lista ? String(payload.nome_lista).trim() : null,
      numero_whatsapp_origem: payload.numero_whatsapp_origem
        ? normalizarTelefoneCompleto(payload.numero_whatsapp_origem).telefone
        : null,
      mensagem_enviada: payload.mensagem_enviada ? String(payload.mensagem_enviada) : null,
      id_mensagem_original: payload.id_mensagem_original
        ? String(payload.id_mensagem_original).trim()
        : null,
      enviada_em: payload.enviada_em || null,
      confirmada: status === STATUS_ABORDAGEM_MASTER.ABORDAGEM_CONFIRMADA || Boolean(payload.confirmada),
      respondeu: status === STATUS_ABORDAGEM_MASTER.CLIENTE_RESPONDEU || Boolean(payload.respondeu),
      status,
      pausar_bot_master: Boolean(payload.pausar_bot_master),
    },
  };
}

/**
 * Le um arquivo JSON exportado pelo Bot Master em modo estritamente somente leitura.
 * Suporta formato array, { contatos: [...] } ou mapa telefone -> metadados.
 */
export function lerExportacaoBotMasterJson(caminhoArquivo) {
  const absoluto = path.resolve(caminhoArquivo);
  if (!fs.existsSync(absoluto)) {
    return { ok: false, motivo: "arquivo_nao_encontrado", registros: [], invalidos: [] };
  }
  const bruto = fs.readFileSync(absoluto, "utf8");
  const parsed = JSON.parse(bruto);
  return normalizarExportacaoBotMaster(parsed);
}

export function normalizarExportacaoBotMaster(parsed) {
  const itens = [];
  if (Array.isArray(parsed)) {
    itens.push(...parsed);
  } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.contatos)) {
    itens.push(...parsed.contatos);
  } else if (parsed && typeof parsed === "object") {
    for (const [chave, val] of Object.entries(parsed)) {
      if (val && typeof val === "object") {
        itens.push({ telefone: val.telefone ?? chave, ...val });
      } else {
        itens.push({
          telefone: chave,
          enviada_em: typeof val === "string" ? val : null,
          status: STATUS_ABORDAGEM_MASTER.ABORDAGEM_ENVIADA,
        });
      }
    }
  }

  const registros = [];
  const invalidos = [];
  for (const item of itens) {
    const res = normalizarEventoAbordagem(item);
    if (res.ok) registros.push(res.registro);
    else invalidos.push({ bruto: item, motivo: res.motivo });
  }

  return { ok: true, registros, invalidos };
}

/**
 * Cria um registro de controle em memoria (ou adaptador persistente) para
 * sincronizar abordagens e travar sequencias conflitantes do Bot Master.
 */
export function criarRegistroBotMaster(iniciais = []) {
  const abordagens = [];
  const travasHandoff = new Map();

  for (const item of iniciais) {
    const res = normalizarEventoAbordagem(item);
    if (res.ok) abordagens.push(res.registro);
  }

  return {
    registrar(evento) {
      const res = normalizarEventoAbordagem(evento);
      if (!res.ok) return res;
      const r = res.registro;
      const existenteIdx = abordagens.findIndex(
        (a) =>
          telefonesEquivalentesEstrito(a.telefone, r.telefone) &&
          (a.id_mensagem_original && r.id_mensagem_original
            ? a.id_mensagem_original === r.id_mensagem_original
            : a.id_lista === r.id_lista)
      );
      if (existenteIdx >= 0) {
        abordagens[existenteIdx] = {
          ...abordagens[existenteIdx],
          ...r,
          pausar_bot_master:
            abordagens[existenteIdx].pausar_bot_master || r.pausar_bot_master,
        };
        return { ok: true, atualizado: true, registro: abordagens[existenteIdx] };
      }
      abordagens.push(r);
      return { ok: true, atualizado: false, registro: r };
    },

    /**
     * Busca TODAS as abordagens desse telefone (em qualquer lista/campanha),
     * exigindo equivalencia estrita de pais + DDD.
     */
    buscarPorTelefone(telefoneBruto) {
      return abordagens.filter((a) => telefonesEquivalentesEstrito(a.telefone, telefoneBruto));
    },

    /**
     * Quando o Vez assume a conversa, ativa trava de handoff para impedir
     * que o Bot Master envie nova abordagem ou follow-up conflitante.
     */
    registrarAssuncaoVez({ telefone, idLista = null, idConversa = null, motivo = "cliente_respondeu" }) {
      const tel = normalizarTelefoneCompleto(telefone);
      if (!tel.valido) return { ok: false, motivo: tel.motivo };

      const trava = {
        telefone: tel.telefone,
        id_lista: idLista,
        id_conversa: idConversa,
        pausado: true,
        motivo,
        assumido_em: new Date().toISOString(),
      };
      travasHandoff.set(tel.telefone, trava);

      for (const a of abordagens) {
        if (telefonesEquivalentesEstrito(a.telefone, tel.telefone)) {
          a.status = STATUS_ABORDAGEM_MASTER.PAUSADO_PELO_VEZ;
          a.respondeu = true;
          a.pausar_bot_master = true;
        }
      }

      return { ok: true, trava };
    },

    devePausarBotMaster(telefoneBruto) {
      for (const [tel, trava] of travasHandoff.entries()) {
        if (trava.pausado && telefonesEquivalentesEstrito(tel, telefoneBruto)) {
          return { pausar: true, trava };
        }
      }
      const encontrada = abordagens.find(
        (a) => a.pausar_bot_master && telefonesEquivalentesEstrito(a.telefone, telefoneBruto)
      );
      if (encontrada) {
        return { pausar: true, trava: { telefone: encontrada.telefone, motivo: "abordagem_em_atendimento_vez" } };
      }
      return { pausar: false, trava: null };
    },

    listar() {
      return [...abordagens];
    },
  };
}
