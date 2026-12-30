import { interpretarAllana, montarPedidoAllana, normalizarRotulo } from "../../../painel/lib/operacao/allana.mjs";
import { dinheiroCentavos, REGRA_REFINANCIAMENTO } from "../../../painel/lib/operacao/financeiro.mjs";
import { checklistCrm, montarTextoCorrentista, validarMargem } from "../../../painel/lib/operacao/dossie.mjs";
import { lerCardAllana } from "../allana/ocr_local.js";

export function criarAllanaSintetica() {
  return Object.freeze({
    async enviar(pedido) {
      if (!/^5500\d{9}$/.test(pedido.cliente) || pedido.grupo !== "lab@g.us") throw Error("Destino fora da homologação.");
      return { id: `lab-pedido-${pedido.id}` };
    },
    async resultado(pedido) {
      const indice = Number(pedido.cliente.slice(-6));
      const valor = 740399 + indice;
      const req = `REQ${String(indice + 1).padStart(6, "0")}`;
      return {
        id: `lab-resposta-${pedido.id}`, grupo: pedido.grupo, autor: "allana-lab", citada: pedido.whatsappId,
        legenda: [req, "Banco: Santander", `Convênio: ${pedido.convenio}`, "Margem: R$ 276,96", "Contrato 000123",
          "Parcela: R$ 151,51", "Saldo: R$ 1.013,23", "Simulação em 120x", `Liberação total: ${dinheiroCentavos(valor)}`,
          "Líquido cliente: R$ 4.590,47", "Margem utilizada: R$ 0,00", "Parcela: R$ 151,51", "Simulação em 144x",
          `Liberação total: ${dinheiroCentavos(valor + 76520)}`, "Líquido cliente: R$ 4.084,60", "Margem utilizada: R$ 0,00",
        ].join("\n"),
      };
    },
  });
}

export function criarOperacaoHomologacao({ cliente, instancia, novoId, agora, adaptador = criarAllanaSintetica(), restaurado, retornoAutomatico = true }) {
  if (!/^5500\d{9}$/.test(cliente)) throw Error("A automação de homologação exige número sintético.");
  const op = restaurado ? structuredClone(restaurado) : {
    estado: "nova", dados: {}, pedido: null, retorno: null, versao: 0, autorizacao: null, proposta: null,
    confirmacao: null, documentos: {}, dossie: null, respostasVistas: [], eventos: [],
  };
  const marcar = (estado) => {
    op.estado = estado;
    op.eventos.push({ estado, versao: op.versao, em: agora() });
  };
  const extrairDados = (texto) => {
    for (const linha of texto.split(/\r?\n|\s*;\s*/)) {
      const par = /^\s*(nome|cpf|cidade|conv[eê]nio)\s*:\s*(.{1,160})\s*$/i.exec(linha);
      if (par) op.dados[normalizarRotulo(par[1])] = par[2].trim();
    }
  };

  async function receberAllana(evento) {
    if (!op.pedido?.whatsappId || !evento?.id || evento.grupo !== op.pedido.grupo || evento.autor !== "allana-lab"
      || evento.citada !== op.pedido.whatsappId) return "ignorada";
    if (op.respostasVistas.some((v) => v.id === evento.id || (v.citada === evento.citada && v.legenda && v.legenda === evento.legenda))) return "duplicada";
    const anterior = op.estado;
    const retorno = await lerCardAllana(evento);
    if (op.retorno?.resultado.req && retorno.resultado.req !== op.retorno.resultado.req) return "req_divergente";
    op.respostasVistas.push({ id: evento.id, citada: evento.citada, legenda: evento.legenda });
    op.retorno = retorno;
    op.versao++;
    op.proposta = null;
    op.confirmacao = null;
    op.dossie = null;
    const resultado = retorno.resultado;
    if (resultado.negativas.length) marcar("negativa");
    else if (retorno.revisaoObrigatoria || !resultado.req || resultado.pendencias.length || !resultado.recalculadas.length) marcar("revisao");
    else marcar(anterior === "aprovada" ? "revisao" : "aguardando_aprovacao");
    return op.estado;
  }

  async function receberMensagem({ id, conversa, texto, citada }) {
    const normal = normalizarRotulo(texto.trim());
    if (/\b(?:nao autorizo|nao quero mais|cancela\w*)\b.{0,28}\bsimulacao\b/.test(normal)) {
      if (["coleta", "aguardando_allana", "revisao", "aguardando_aprovacao"].includes(op.estado)) marcar("cancelada");
      return null;
    }
    if (["nova", "cancelada", "negativa"].includes(op.estado)) {
      if (!/\b(?:quero|gostaria|pode|podem|preciso|faz|solicito)\b.{0,38}\bsimul(?:acao|ar|e)\b/.test(normal) || /\bnao\b.{0,24}\bsimul/.test(normal)) return null;
      op.dados = {};
      op.autorizacao = null;
      marcar("coleta");
    }
    if (op.estado === "coleta") {
      if (!conversa || !id) throw Error("A conversa de origem não foi registrada.");
      extrairDados(texto);
      if (!/\bnao\b/.test(normal) && /\b(?:autorizo|dou consentimento para)\b.{0,24}\bsimul(?:acao|ar)\b/.test(normal)) op.autorizacao = id;
      const { nome, cpf, cidade, convenio } = op.dados;
      const mensagem = nome && cpf && cidade && montarPedidoAllana({ nome, cpf, cidade });
      if (!op.autorizacao || !mensagem || !convenio) {
        return "Posso preparar a simulação. Envie nome completo, CPF, cidade e convênio e confirme: autorizo a simulação.";
      }
      const pedido = { id: novoId(), conversa, cliente, instancia, grupo: "lab@g.us", mensagem, convenio, autorizacao: op.autorizacao };
      op.pedido = pedido;
      marcar("aguardando_allana");
      const envio = await adaptador.enviar(pedido);
      if (!envio?.id) throw Error("Envio sintético sem identificador.");
      pedido.whatsappId = envio.id;
      const retorno = retornoAutomatico ? await adaptador.resultado(pedido) : null;
      if (retorno) await receberAllana(retorno);
      return op.estado === "negativa" ? "A simulação voltou sem oferta. Posso encaminhar o motivo ao consultor para conferência."
        : "Solicitação registrada. A proposta passa pela conferência do consultor antes da apresentação.";
    }
    if (op.estado === "aprovada" && op.proposta?.entrega && (/\b(?:escolho|confirmo|prefiro|quero)\b/.test(normal) || citada === op.proposta.entrega)) {
      const prazos = [...normal.matchAll(/\b(\d{2,3})\s*(?:x|meses|parcelas)\b/g)].map((m) => Number(m[1]));
      if (prazos.length === 1 && op.proposta.alternativas.some((a) => a.prazo === prazos[0]) && !/\bnao\b/.test(normal)) {
        op.confirmacao = { id, prazo: prazos[0], versao: op.versao, apresentacaoId: op.proposta.entrega };
        marcar("aguardando_documentos");
        return "Escolha registrada para conferência. Agora você pode enviar os documentos fictícios do checklist.";
      }
    }
    return null;
  }

  function prepararProposta(versao) {
    if (!["aguardando_aprovacao", "revisao"].includes(op.estado) || versao !== op.versao || op.proposta) throw Error("Confira a versão atual da simulação.");
    const res = op.retorno?.resultado;
    if (!res?.req || res.pendencias.length || res.negativas.length || op.retorno.reqConflitante) throw Error("Resposta da Allana incompleta ou divergente.");
    const alternativas = res.recalculadas.filter((a) => validarMargem({ disponivel: res.original.margemCentavos,
      simulada: a.margemUtilizadaCentavos ?? 0 }).valido);
    if (!alternativas.length) throw Error("Confira a margem da proposta.");
    const condicoes = alternativas.map((a) => `${a.prazo}x · líquido ${dinheiroCentavos(a.liquidoCentavos)} · bruto ${dinheiroCentavos(a.brutoCentavos)} · PS ${dinheiroCentavos(a.psCentavos)}${a.parcelaCentavos == null ? "" : ` · parcela ${dinheiroCentavos(a.parcelaCentavos)}`}`);
    const texto = ["Atendimento do Ryan, da Capital Cred. Consegui os resultados conferidos destas alternativas de refinanciamento:", ...condicoes,
      "Margem utilizada R$ 0,00. Qual prazo você prefere conferir?"].join("\n");
    op.proposta = { alternativas, texto, versao, regra: REGRA_REFINANCIAMENTO.versao, entrega: null };
    marcar("aprovada");
    return op.proposta;
  }

  function registrarApresentacao(id) {
    if (op.estado !== "aprovada" || !id || op.proposta.entrega) throw Error("Apresentação fora da operação aprovada.");
    op.proposta.entrega = id;
  }

  function registrarDocumento({ tipo, nome, id }) {
    if (op.estado === "aguardando_documentos" && id && checklist().includes(tipo)) {
      op.documentos[tipo] = { id, nome, status: "recebido" };
    }
  }

  function checklist() {
    return op.pedido ? checklistCrm({ banco: op.retorno?.resultado.original.banco || "Santander", convenio: op.pedido.convenio }) : [];
  }

  function conferirDossie({ campos, contratos, documentosConferidos }) {
    if (op.estado !== "aguardando_documentos" || op.confirmacao?.versao !== op.versao) throw Error("Confirme a proposta vigente antes de conferir o dossiê.");
    const financeiro = op.proposta.alternativas.find((a) => a.prazo === op.confirmacao.prazo);
    const dados = { ...campos, nome: op.dados.nome, cpf: op.dados.cpf, cidade: op.dados.cidade, telefone: cliente,
      banco: op.retorno.resultado.original.banco || "Santander" };
    const fontes = Object.fromEntries(Object.keys(dados).map((chave) => [chave, "Conferência no laboratório"]));
    Object.assign(fontes, { ps: "Proposta aprovada", margemAtual: "Allana simulada", contratos: "Demonstrativo conferido" });
    for (const tipo of documentosConferidos ?? []) if (op.documentos[tipo]) op.documentos[tipo].status = "validado";
    const divergencias = checklist().filter((tipo) => op.documentos[tipo]?.status !== "validado").map((tipo) => `Documento pendente: ${tipo}`);
    op.dossie = montarTextoCorrentista({ dados, fontes, contratos: contratos ?? [], financeiro,
      margemDisponivel: op.retorno.resultado.original.margemCentavos, margemUtilizada: 0, divergencias });
    if (op.dossie.completo) marcar("pronto_crm");
    return op.dossie;
  }

  return { receberMensagem, receberAllana, prepararProposta, registrarApresentacao, registrarDocumento, conferirDossie,
    simularRetorno: async () => op.pedido?.whatsappId ? receberAllana(await adaptador.resultado(op.pedido)) : "sem_pedido",
    checklist, estado: () => structuredClone(op) };
}
