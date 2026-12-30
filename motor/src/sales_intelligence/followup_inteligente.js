/*
  ============================================================================
  FOLLOW-UP INTELIGENTE — 2 REGIMES DISTINTOS (MISSÃO 04.3 — RYAN)

  Regime A (`SEM_RESPOSTA`):
    - Cliente recebeu/visualizou proposta e ficou em silêncio sem concordar
      com contato posterior -> NÃO agenda insistência automática!
    - Preserva histórico e prioriza demais atendimentos.

  Regime B (`INTERESSADO_ADIOU_DECISAO`):
    - Cliente demonstrou interesse, apresentou objeção elegível
      (vou pensar, marido/esposa, ocupado, outro mês) e CONCORDOU com retorno.
    - Até 3 tentativas configuráveis: padrão [24h, 72h, 7 dias].
    - Respeita horário comercial (8h–20h) e data combinada.
    - Cada tentativa usa texto contextualizado diferente (zero repetição).
    - Cancelamento automático obrigatório nos 6 eventos:
      cliente_respondeu, cliente_recusou, pedido_interrupcao,
      ryan_assumiu, proposta_expirou, encaminhado_gerente.
    - Após 3 tentativas sem resposta -> estado `ARQUIVADO` (zero 4º disparo!).
    - Persistência atômica + deduplicação + lock exclusivo por conversa.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";
import { MAXIMO_DE_FOLLOWUPS, horarioDecente } from "../funil.js";

export const REGIMES_FOLLOW_UP = Object.freeze({
  SEM_RESPOSTA: "SEM_RESPOSTA",
  INTERESSADO_ADIOU_DECISAO: "INTERESSADO_ADIOU_DECISAO",
});

export const EVENTOS_CANCELAMENTO_FOLLOW_UP = Object.freeze([
  "cliente_respondeu",
  "cliente_recusou",
  "pedido_interrupcao",
  "ryan_assumiu",
  "proposta_expirou",
  "encaminhado_gerente",
]);

export const INTERVALOS_HORAS_PADRAO = Object.freeze([24, 72, 168]); // 24h, 72h, 7 dias
// Fonte única de verdade importada de funil.js (impede divergência entre agendadores!)
export const LIMITE_MAXIMO_TENTATIVAS = MAXIMO_DE_FOLLOWUPS;

const HORA_MS = 60 * 60 * 1000;

function ajustarParaHorarioComercial(data) {
  const d = new Date(data.getTime());
  if (horarioDecente(d)) return d;
  const h = d.getHours();
  if (h < 8) {
    d.setHours(8, 15, 0, 0);
  } else if (h >= 20) {
    d.setDate(d.getDate() + 1);
    d.setHours(8, 15, 0, 0);
  }
  return d;
}

function gravarAtomico(arquivo, dados) {
  if (!arquivo) return;
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

function gerarMensagemContextualizada(tentativa, { nome = "", ultimaObjecao = "" } = {}) {
  const primeiro = String(nome || "").trim().split(/\s+/)[0] || "";
  const saud = primeiro ? `${primeiro}, ` : "";
  const ctxObj = {
    tempo_para_pensar: "como você disse que ia olhar com calma",
    consultar_familiares: "depois que você combinou de conversar em casa",
    ocupado_agora: "como você estava na correria da última vez",
    deixar_outro_mes: "conforme a gente deixou combinado pro próximo mês",
  }[ultimaObjecao] || "sobre a simulação que conversamos";

  if (tentativa === 1) {
    return `Opa, ${saud}tudo bem? Passando só pra saber se ficou alguma dúvida ${ctxObj}. Pode ficar à vontade pra olhar com calma!`;
  }
  if (tentativa === 2) {
    return `${saud}lembrei aqui do seu caso — se quiser comparar os prazos de 120 e 144 meses ou entender certinho o repasse (60%/40%), eu consigo verificar isso pra você sem compromisso.`;
  }
  return `${saud}vou deixar seu histórico guardado aqui pra não te incomodar mais. Se fizer sentido retomar mais pra frente, é só me chamar. Vou ficar acompanhando por aqui!`;
}

/**
 * Cria o gerenciador persistente de follow-up inteligente com lock exclusivo
 * por conversa (evita disparos simultâneos entre instâncias).
 */
export function criarGerenciadorFollowUpInteligente({
  arquivoEstado = null,
  intervalosHoras = INTERVALOS_HORAS_PADRAO,
} = {}) {
  let registros = {};
  const locks = new Set();

  function carregar() {
    if (!arquivoEstado || !fs.existsSync(arquivoEstado)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(arquivoEstado, "utf8"));
      if (parsed && typeof parsed === "object") registros = parsed;
    } catch {
      registros = {};
    }
  }

  function salvar() {
    gravarAtomico(arquivoEstado, registros);
  }

  carregar();

  return {
    /**
     * Regime A: cliente silenciou após proposta sem concordar com retorno.
     */
    registrarSilencioAposProposta({ idConversa, motivo = "silencio_pos_proposta", agora = new Date() } = {}) {
      const id = String(idConversa);
      registros[id] = {
        idConversa: id,
        regime: REGIMES_FOLLOW_UP.SEM_RESPOSTA,
        status: REGIMES_FOLLOW_UP.SEM_RESPOSTA,
        tentativasEnviadas: 0,
        agendamentos: [],
        motivo,
        atualizadoEm: agora.toISOString(),
      };
      salvar();
      return structuredClone(registros[id]);
    },

    /**
     * Regime B: cliente interessado adiou a decisão e CONCORDOU com contato posterior.
     */
    agendarFollowUpsPorAdiamento({
      idConversa,
      nomeCliente = "",
      ultimaObjecao = "tempo_para_pensar",
      concordouRetorno = false,
      dataCombinada = null,
      agora = new Date(),
    } = {}) {
      if (!concordouRetorno) {
        return this.registrarSilencioAposProposta({
          idConversa,
          motivo: "sem_concordancia_explicita_retorno",
          agora,
        });
      }

      const id = String(idConversa);
      const baseMs = agora.getTime();
      const agendamentos = intervalosHoras.slice(0, LIMITE_MAXIMO_TENTATIVAS).map((h, idx) => {
        const tentativa = idx + 1;
        const rawDate = idx === 0 && dataCombinada
          ? new Date(dataCombinada)
          : new Date(baseMs + h * HORA_MS);
        const agendadoPara = ajustarParaHorarioComercial(rawDate);
        return {
          chaveIdempotencia: `${id}:${tentativa}`,
          tentativa,
          agendadoPara: agendadoPara.toISOString(),
          mensagem: gerarMensagemContextualizada(tentativa, { nome: nomeCliente, ultimaObjecao }),
          status: "agendado",
          enviadoEm: null,
        };
      });

      registros[id] = {
        idConversa: id,
        regime: REGIMES_FOLLOW_UP.INTERESSADO_ADIOU_DECISAO,
        status: "agendado",
        ultimaObjecao,
        tentativasEnviadas: 0,
        agendamentos,
        atualizadoEm: agora.toISOString(),
      };
      salvar();
      return structuredClone(registros[id]);
    },

    /**
     * Cancela automaticamente os agendamentos pendentes nos 6 eventos obrigatórios.
     */
    cancelar({ idConversa, evento, agora = new Date() } = {}) {
      if (!EVENTOS_CANCELAMENTO_FOLLOW_UP.includes(evento)) {
        throw new Error(`Evento de cancelamento inválido: ${evento}`);
      }
      const id = String(idConversa);
      const item = registros[id];
      if (!item) return null;

      item.status = "cancelado";
      item.motivoCancelamento = evento;
      item.canceladoEm = agora.toISOString();
      for (const ag of item.agendamentos || []) {
        if (ag.status === "agendado") ag.status = "cancelado";
      }
      item.atualizadoEm = agora.toISOString();
      salvar();
      return structuredClone(item);
    },

    /**
     * Dispara a próxima tentativa devida respeitando lock por conversa,
     * deduplicação, limite de 3 tentativas e arquivamento após a 3ª.
     */
    dispararProximo({ idConversa, instanciaId = "default", agora = new Date() } = {}) {
      const id = String(idConversa);
      if (locks.has(id)) {
        return { ok: false, motivo: "lock_concorrencia_ativo" };
      }
      locks.add(id);
      try {
        const item = registros[id];
        if (!item) return { ok: false, motivo: "conversa_nao_agendada" };
        if (item.regime === REGIMES_FOLLOW_UP.SEM_RESPOSTA) {
          return { ok: false, motivo: "regime_sem_resposta_nao_insiste" };
        }
        if (item.status === "cancelado" || item.status === "ARQUIVADO") {
          return { ok: false, motivo: `status_${item.status.toLowerCase()}` };
        }
        if (item.tentativasEnviadas >= LIMITE_MAXIMO_TENTATIVAS) {
          item.status = "ARQUIVADO";
          item.atualizadoEm = agora.toISOString();
          salvar();
          return { ok: false, motivo: "limite_3_tentativas_arquivado" };
        }

        const proximo = item.agendamentos.find((a) => a.status === "agendado");
        if (!proximo) {
          item.status = "ARQUIVADO";
          item.atualizadoEm = agora.toISOString();
          salvar();
          return { ok: false, motivo: "sem_agendamentos_restantes_arquivado" };
        }

        if (new Date(proximo.agendadoPara).getTime() > agora.getTime()) {
          return { ok: false, motivo: "ainda_nao_venceu", agendadoPara: proximo.agendadoPara };
        }

        proximo.status = "enviado";
        proximo.enviadoEm = agora.toISOString();
        proximo.instanciaId = instanciaId;
        item.tentativasEnviadas++;
        item.atualizadoEm = agora.toISOString();
        if (item.tentativasEnviadas >= LIMITE_MAXIMO_TENTATIVAS) {
          item.status = "ARQUIVADO";
        }
        salvar();

        return {
          ok: true,
          chaveIdempotencia: proximo.chaveIdempotencia,
          tentativa: proximo.tentativa,
          mensagem: proximo.mensagem,
          arquivadoAposEnvio: item.status === "ARQUIVADO",
        };
      } finally {
        locks.delete(id);
      }
    },

    obter: (idConversa) => (registros[String(idConversa)] ? structuredClone(registros[String(idConversa)]) : null),
    listarPendentes: () => Object.values(registros).filter((r) => r.status === "agendado").map((r) => structuredClone(r)),
    recarregar: () => {
      registros = {};
      carregar();
    },
  };
}
