/**
 * ============================================================================
 * MÉTRICAS COMERCIAIS — VEZ / CAPITALCRED (MISSÃO 03 — FASE 7)
 *
 * Calcula indicadores reais da operação comercial, separando rigorosamente:
 *   1. `eventosObservados`: contagens factuais extraídas de conversas,
 *      memórias, mensagens, rascunhos, pendências e eventos do observador.
 *   2. `taxasObservadas`: proporções matemáticas calculadas exclusivamente
 *      quando há denominador real (> 0). Sem dados reais, retorna `null`
 *      (jamais inventa taxas de conversão).
 *   3. `atribuicaoFechamentos`: separa fechamentos com participação do agente
 *      (`comParticipacaoAgente`) de fechamentos conduzidos exclusivamente pelo
 *      humano (`exclusivamenteHumano`).
 *   4. `resultadosEstimados`: projeções sinalizadas explicitamente como
 *      estimativas (`estimado: true`), separadas dos fatos observados.
 * ============================================================================
 */

import { valorConfiavel } from "../valores.js";

function taxaSegura(numerador, denominador) {
  if (!Number.isFinite(denominador) || denominador <= 0) return null;
  if (!Number.isFinite(numerador) || numerador < 0) return null;
  return Math.round((numerador / denominador) * 10000) / 100; // percentual com 2 casas (ex: 42.5)
}

const CODIGOS_ERRO_FINANCEIRO = new Set([
  "inventou_numero",
  "numero_de_exemplo",
  "promessa_sem_lastro",
  "e_do_consultor",
]);

const STATUS_RASCUNHO_INVALIDO = new Set([
  "descartado",
  "rejeitado",
  "cancelado",
  "reprovado",
  "pendente",
]);

const ESTADOS_ENVIO_NAO_CONFIRMADOS = new Set([
  "resultado_incerto",
  "falhou_definitivamente",
  "cancelado",
  "pendente",
  "reservado",
  "autorizado",
  "transmitindo",
]);

/**
 * Calcula todas as métricas comerciais a partir dos registros operacionais.
 *
 * @param {object} dados
 * @param {Array} [dados.conversas] - Registros da tabela `conversas`
 * @param {Array} [dados.memorias] - Registros da tabela `memoria`
 * @param {Array} [dados.mensagens] - Registros da tabela `mensagens`
 * @param {Array} [dados.rascunhos] - Registros da tabela `rascunhos`
 * @param {Array} [dados.pendencias] - Registros da tabela `pendencias`
 * @param {Array} [dados.eventosObservadosLog] - Eventos capturados pelo `observar.js` / `acoes_agente`
 */
export function calcularMetricasComerciais({
  conversas = [],
  memorias = [],
  mensagens = [],
  rascunhos = [],
  pendencias = [],
  eventosObservadosLog = [],
} = {}) {
  const listaConversas = Array.isArray(conversas) ? conversas : [];
  const listaMemorias = Array.isArray(memorias) ? memorias : [];
  const listaMensagens = Array.isArray(mensagens) ? mensagens : [];
  const listaRascunhos = Array.isArray(rascunhos) ? rascunhos : [];
  const listaPendencias = Array.isArray(pendencias) ? pendencias : [];
  const listaEventos = Array.isArray(eventosObservadosLog) ? eventosObservadosLog : [];

  const mapaMemoria = new Map();
  for (const m of listaMemorias) {
    if (m?.id_conversa) mapaMemoria.set(m.id_conversa, m);
  }

  // Agrupamento de mensagens por conversa
  const msgsPorConversa = new Map();
  for (const msg of listaMensagens) {
    const idConv = msg?.id_conversa;
    if (!idConv) continue;
    if (!msgsPorConversa.has(idConv)) msgsPorConversa.set(idConv, []);
    msgsPorConversa.get(idConv).push(msg);
  }

  // Rascunhos do agente efetivamente enviados por conversa (ignora descartados, pendentes ou não enviados)
  const rascunhosAgentePorConversa = new Map();
  for (const r of listaRascunhos) {
    const idConv = r?.id_conversa;
    if (!idConv) continue;
    if (r.status && STATUS_RASCUNHO_INVALIDO.has(String(r.status).toLowerCase())) {
      continue;
    }
    const estadoEnvio = String(r.estado_envio || "").toLowerCase();
    if (estadoEnvio && ESTADOS_ENVIO_NAO_CONFIRMADOS.has(estadoEnvio)) {
      continue;
    }
    // Regra Crítica: Rascunho apenas aprovado/pendente mas SEM enviado_em NÃO conta como envio efetuado
    const ehAgente = r.origem === "bot" || r.automatico === true;
    const temMensagemEnviadaNaConversa = (msgsPorConversa.get(idConv) || []).some((m) => m.direcao === "enviada");
    const efetivamenteEnviado =
      Boolean(r.enviado_em) ||
      (r.enviado_em === undefined && r.status !== "aprovado" && r.status !== "pendente" && temMensagemEnviadaNaConversa);

    if (ehAgente && efetivamenteEnviado) {
      rascunhosAgentePorConversa.set(
        idConv,
        (rascunhosAgentePorConversa.get(idConv) || 0) + 1
      );
    }
  }

  // Pendências / handoffs por conversa
  const pendenciasPorConversa = new Map();
  for (const p of listaPendencias) {
    const idConv = p?.id_conversa;
    if (!idConv) continue;
    pendenciasPorConversa.set(idConv, (pendenciasPorConversa.get(idConv) || 0) + 1);
  }

  const totalConversas = listaConversas.length;
  let conversasComRespostaCliente = 0;
  let conversasComInteresse = 0;
  let conversasComSimulacao = 0;
  let conversasEncaminhadasConsultor = 0;
  let conversasComIntervencaoHumana = 0;
  let conversasOptOut = 0;

  let fechamentosConfirmadosTotal = 0;
  let fechamentosComParticipacaoAgente = 0;
  let fechamentosExclusivamenteHumanos = 0;

  const abandonoPorEtapa = {};
  const contagemObjecoes = {};

  for (const c of listaConversas) {
    const id = c.id;
    const mem = mapaMemoria.get(id) || c.memoria || {};
    const msgs = msgsPorConversa.get(id) || [];

    const temRecebida =
      Boolean(c.ultima_recebida_em) ||
      msgs.some((m) => m.direcao === "recebida");
    if (temRecebida) conversasComRespostaCliente++;

    const demonstrouInteresse =
      ["qualificado", "proposta_enviada", "simulacao_apresentada", "aguardando_documentos", "documentos_recebidos", "em_analise", "fechado", "convertido"].includes(c.etapa) ||
      ["quente", "morna"].includes(c.qualificacao) ||
      Boolean(mem.objetivo);
    if (demonstrouInteresse) conversasComInteresse++;

    const checagemSim = valorConfiavel(mem);
    const teveRascunhoSimulacaoValido = listaRascunhos.some(
      (r) =>
        r.id_conversa === id &&
        Boolean(r.enviado_em) &&
        (!r.status || !STATUS_RASCUNHO_INVALIDO.has(String(r.status).toLowerCase())) &&
        (!r.estado_envio || !ESTADOS_ENVIO_NAO_CONFIRMADOS.has(String(r.estado_envio).toLowerCase())) &&
        (r.categoria === "valor" ||
          (r.categoria !== "saudacao" &&
            r.texto_sugerido &&
            /\b(?:r\$\s*\d+|\d+(?:[.,]\d+)?\s*(?:mil|reais))\b/i.test(r.texto_sugerido)))
    );
    const teveSimulacao =
      checagemSim.tem ||
      teveRascunhoSimulacaoValido ||
      c.etapa === "fechado" ||
      c.etapa === "convertido" ||
      c.etapa === "proposta_enviada";
    if (teveSimulacao) conversasComSimulacao++;

    const encaminhadaAoConsultor =
      (pendenciasPorConversa.get(id) || 0) > 0 ||
      (c.escalonamentos ?? 0) > 0 ||
      c.estagio === "aguardando_voce" ||
      c.estagio === "aguardando_consultor";
    if (encaminhadaAoConsultor) conversasEncaminhadasConsultor++;

    const teveIntervencaoHumana =
      c.so_voce === true ||
      encaminhadaAoConsultor ||
      listaRascunhos.some(
        (r) =>
          r.id_conversa === id &&
          (!r.status || !STATUS_RASCUNHO_INVALIDO.has(String(r.status).toLowerCase())) &&
        (!r.estado_envio || !ESTADOS_ENVIO_NAO_CONFIRMADOS.has(String(r.estado_envio).toLowerCase())) &&
          r.origem === "consultor"
      );
    if (teveIntervencaoHumana) conversasComIntervencaoHumana++;

    if (c.opt_out === true || c.motivo_perda === "opt_out_lgpd" || c.motivo_perda === "opt_out_explicito") {
      conversasOptOut++;
    }

    // Fechamentos confirmados: separa participação do agente vs exclusivamente humano
    if (
      ["fechado", "convertido"].includes(c.etapa) ||
      ["fechado", "convertido"].includes(c.status_operacao)
    ) {
      fechamentosConfirmadosTotal++;
      const temMsgEnviadaAgente = msgs.some(
        (m) =>
          m.direcao === "enviada" &&
          (m.origem === "bot" || m.automatico === true) &&
          m.status_entrega !== "incerto" &&
          m.status_entrega !== "falha" &&
          m.status_entrega !== "cancelado" &&
          m.status_entrega !== "descartado"
      );
      const participacaoAgente =
        ((rascunhosAgentePorConversa.get(id) || 0) > 0 || temMsgEnviadaAgente) &&
        Boolean(c.participacao_agente !== false);

      if (participacaoAgente && c.exclusivamente_humano !== true) {
        fechamentosComParticipacaoAgente++;
      } else {
        fechamentosExclusivamenteHumanos++;
      }
    }

    // Abandono / perda por etapa
    const estaPerdidaOuInativa =
      c.etapa === "perdido" ||
      c.atender === false ||
      (c.followups_enviados ?? 0) >= 3;
    if (estaPerdidaOuInativa && c.etapa !== "fechado") {
      const etapaAbandono = c.etapa_anterior || c.etapa || "desconhecida";
      abandonoPorEtapa[etapaAbandono] = (abandonoPorEtapa[etapaAbandono] || 0) + 1;
    }

    // Objeções registradas na memória da conversa
    const objList = Array.isArray(mem.objecoes_identificadas)
      ? mem.objecoes_identificadas
      : [];
    for (const item of objList) {
      const tipo = typeof item === "string" ? item : item?.tipo;
      if (tipo) {
        contagemObjecoes[tipo] = (contagemObjecoes[tipo] || 0) + 1;
      }
    }
  }

  // Cálculo do tempo médio de resposta (entre mensagem recebida e próxima enviada na mesma conversa)
  const temposRespostaMs = [];
  for (const msgs of msgsPorConversa.values()) {
    const ordenadas = [...msgs]
      .filter((m) => m.criado_em)
      .sort((a, b) => new Date(a.criado_em).getTime() - new Date(b.criado_em).getTime());

    for (let i = 0; i < ordenadas.length - 1; i++) {
      if (ordenadas[i].direcao === "recebida" && ordenadas[i + 1].direcao === "enviada") {
        const delta =
          new Date(ordenadas[i + 1].criado_em).getTime() -
          new Date(ordenadas[i].criado_em).getTime();
        if (Number.isFinite(delta) && delta >= 0 && delta <= 24 * 60 * 60 * 1000) {
          temposRespostaMs.push(delta);
        }
      }
    }
  }

  // Latências de escrita da IA registradas nos eventos do observador (separadas do tempo de resposta real)
  const temposEscritaIaMs = [];
  for (const ev of listaEventos) {
    if ((ev?.tipo === "escreveu" || ev?.evento === "escreveu") && Number.isFinite(ev?.ms) && ev.ms > 0) {
      temposEscritaIaMs.push(ev.ms);
    }
  }

  const tempoMedioRespostaMs =
    temposRespostaMs.length > 0
      ? Math.round(temposRespostaMs.reduce((acc, v) => acc + v, 0) / temposRespostaMs.length)
      : null;

  // Contagem de erros de informação financeira bloqueados pelo validador
  let errosFinanceirosBloqueados = 0;
  const detalhamentoErrosFinanceiros = {};
  for (const ev of listaEventos) {
    const ehValidacao = ev?.tipo === "validou" || ev?.evento === "validou";
    const codigo = ev?.codigo || (typeof ev?.detalhe === "string" ? ev.detalhe.split(":")[0].trim() : null);
    if (ehValidacao && ev?.ok === false && codigo && CODIGOS_ERRO_FINANCEIRO.has(codigo)) {
      errosFinanceirosBloqueados++;
      detalhamentoErrosFinanceiros[codigo] = (detalhamentoErrosFinanceiros[codigo] || 0) + 1;
    }
  }

  const totalObjecoes = Object.values(contagemObjecoes).reduce((a, b) => a + b, 0);
  const objecoesMaisComuns = Object.entries(contagemObjecoes)
    .sort((a, b) => b[1] - a[1])
    .map(([tipo, quantidade]) => ({
      tipo,
      quantidade,
      percentual: taxaSegura(quantidade, totalObjecoes),
    }));

  return {
    possuiDadosReais: totalConversas > 0,
    eventosObservados: {
      totalConversas,
      conversasComRespostaCliente,
      conversasComInteresse,
      conversasComSimulacao,
      conversasEncaminhadasConsultor,
      conversasComIntervencaoHumana,
      conversasOptOut,
      fechamentosConfirmados: {
        total: fechamentosConfirmadosTotal,
        comParticipacaoAgente: fechamentosComParticipacaoAgente,
        exclusivamenteHumanos: fechamentosExclusivamenteHumanos,
      },
      errosInformacaoFinanceiraBloqueados: {
        total: errosFinanceirosBloqueados,
        porCodigo: detalhamentoErrosFinanceiros,
      },
      tempoMedioRespostaMs,
      tempoMedioRespostaSegundos:
        tempoMedioRespostaMs !== null ? Math.round((tempoMedioRespostaMs / 1000) * 100) / 100 : null,
      objecoesMaisComuns,
      abandonoPorEtapa,
    },
    taxasObservadas: {
      taxaResposta: taxaSegura(conversasComRespostaCliente, totalConversas),
      taxaInteresse: taxaSegura(conversasComInteresse, totalConversas),
      taxaSimulacao: taxaSegura(conversasComSimulacao, totalConversas),
      taxaEncaminhamentoConsultor: taxaSegura(conversasEncaminhadasConsultor, totalConversas),
      taxaFechamentoConfirmado: taxaSegura(fechamentosConfirmadosTotal, totalConversas),
      taxaFechamentoComAgente: taxaSegura(fechamentosComParticipacaoAgente, totalConversas),
      taxaFechamentoExclusivamenteHumano: taxaSegura(fechamentosExclusivamenteHumanos, totalConversas),
      taxaOptOut: taxaSegura(conversasOptOut, totalConversas),
      taxaIntervencaoHumana: taxaSegura(conversasComIntervencaoHumana, totalConversas),
    },
    resultadosEstimados: {
      estimado: true,
      aviso:
        "Estimativas potenciais de pipeline em aberto; nunca devem ser reportadas como conversão realizada.",
      pipelineComSimulacaoEmAberto: Math.max(
        0,
        conversasComSimulacao - fechamentosConfirmadosTotal
      ),
    },
  };
}
