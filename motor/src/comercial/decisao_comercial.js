import { documentosPendentes, documentosRecebidosOuValidados } from "../dossie/checklist_inteligente.js";
import { valorConfiavel } from "../valores.js";
import { detectarSinaisDeCompra } from "./personalidade.js";

/**
 * ============================================================================
 * MOTOR DE DECISÃO COMERCIAL DINÂMICA — VEZ (FASE 2)
 *
 * Função pura que avalia o estado real da negociação antes de sugerir qualquer
 * avanço de etapa:
 * - O que o cliente já sabe
 * - O que ainda precisa ser explicado
 * - Qual é a dúvida principal
 * - Quais informações estão pendentes
 * - Qual alternativa despertou interesse (com nova confirmação se valor mudar)
 * - Se existe objeção ativa
 * - Se o cliente deseja continuar
 * - Qual é a próxima ação adequada
 *
 * Princípio: responder dúvidas primeiro, nunca forçar avanço, respeitar
 * recusas, opt-out e controle humano acima de qualquer meta comercial.
 * ============================================================================
 */

export function avaliarDecisaoComercial({
  conversa = {},
  memoria = null,
  analise = null,
  objecao = null,
  classificacao = null,
  checklist = null,
  textoCliente = "",
} = {}) {
  const intencoes = analise?.intencoes ?? [];
  const oQueClienteJaSabe = [];
  const oQueFaltaExplicar = [];
  const informacoesPendentes = [];
  const bancoConhecido = memoria?.banco || memoria?.simulacao?.banco || memoria?.coletado?.banco || null;
  const convenioConhecido = memoria?.convenio || memoria?.coletado?.convenio || null;

  if (convenioConhecido) oQueClienteJaSabe.push(`convênio (${convenioConhecido})`);
  if (bancoConhecido) oQueClienteJaSabe.push(`banco (${bancoConhecido})`);
  if (memoria?.objetivo) oQueClienteJaSabe.push(`objetivo (${memoria.objetivo})`);
  if (memoria?.simulacao?.valor || memoria?.simulacao?.parcela) {
    oQueClienteJaSabe.push("valores de simulação enviados");
  }
  if (memoria?.simulacao?.alternativaEscolhida) {
    oQueClienteJaSabe.push(`alternativa escolhida (${memoria.simulacao.alternativaEscolhida.prazo || "selecionada"})`);
  }
  if (checklist) {
    const ok = documentosRecebidosOuValidados(checklist).map((i) => i.rotulo);
    if (ok.length) oQueClienteJaSabe.push(`documentos recebidos: ${ok.join(", ")}`);
  }

  // Informações que ainda faltam (nunca repetir banco/convênio já conhecidos ou presentes na simulação)
  if (!convenioConhecido && !memoria?.simulacao?.valor) informacoesPendentes.push("convenio");
  if (!bancoConhecido && !memoria?.simulacao?.valor) informacoesPendentes.push("banco");
  if (checklist) {
    for (const p of documentosPendentes(checklist)) {
      informacoesPendentes.push(`doc:${p.chave}`);
    }
  }

  // Dúvidas que precisam ser respondidas ANTES de avançar etapa
  if (intencoes.includes("suspeita_golpe") || intencoes.includes("duvida_cnpj")) {
    oQueFaltaExplicar.push("segurança da operação e validação oficial");
  }
  if (intencoes.includes("boleto_antecipado")) {
    oQueFaltaExplicar.push("ausência de boleto/pagamento antecipado");
  }
  if (intencoes.includes("custo_cet_ps")) {
    oQueFaltaExplicar.push("composição do CET anual (juros, IOF, tributos e encargos) e PS");
  }
  if (intencoes.includes("como_funciona")) {
    oQueFaltaExplicar.push("funcionamento da revisão de contrato sem segundo desconto");
  }
  if (intencoes.includes("parcela_diminui")) {
    oQueFaltaExplicar.push("possibilidade real de reduzir parcela depende da análise do banco");
  }
  if (intencoes.includes("desconto_adicional")) {
    oQueFaltaExplicar.push("não entra desconto paralelo em folha na revisão do mesmo contrato");
  }
  if (intencoes.includes("onde_encontrar_doc")) {
    oQueFaltaExplicar.push("tutorial de onde baixar o documento solicitado");
  }
  if (intencoes.includes("prazo_liberacao")) {
    oQueFaltaExplicar.push("prazo real de liberação após assinatura e averbação");
  }

  // Identifica alternativa que despertou interesse (sem nunca inventar nem alterar valores)
  let alternativaInteresse = memoria?.simulacao?.alternativaEscolhida ?? null;
  let exigeNovaConfirmacao = false;
  if (analise?.referenciaCitada?.tipo === "escolha_alternativa") {
    const escolhida = analise.referenciaCitada.alternativa;
    const anterior = memoria?.simulacao?.alternativaEscolhida;
    if (
      anterior &&
      (anterior.parcela !== escolhida.parcela ||
        anterior.valor !== escolhida.valor ||
        anterior.valor_liquido !== escolhida.valor_liquido ||
        anterior.prazo !== escolhida.prazo)
    ) {
      exigeNovaConfirmacao = true;
    }
    alternativaInteresse = escolhida;
  }
  if (memoria?.simulacao?.valorAlteradoAposEscolha === true) {
    exigeNovaConfirmacao = true;
  }

  // Determina desejo de continuar
  let clienteQuerContinuar = "indefinido";
  if (
    conversa.opt_out === true ||
    intencoes.includes("opt_out") ||
    intencoes.includes("recusa_oferta") ||
    objecao?.tipo === "nao_tem_interesse" ||
    objecao?.tipo === "encerrar_conversa"
  ) {
    clienteQuerContinuar = "nao";
  } else if (intencoes.includes("adiar_familia") || objecao?.tipo === "vou_pensar" || objecao?.tipo === "conversar_familia") {
    clienteQuerContinuar = "pausar";
  } else if (
    intencoes.some((i) =>
      ["autoriza_explicacao", "interesse_simulacao", "autoriza_lista_docs", "confirmacao_formalizacao"].includes(i)
    ) ||
    analise?.referenciaCitada?.tipo === "escolha_alternativa"
  ) {
    clienteQuerContinuar = "sim";
  }

  const checagemSim = valorConfiavel(memoria);
  let proximaAcaoAdequada = "esclarecer_duvida";

  if (conversa.opt_out === true || intencoes.includes("opt_out")) {
    proximaAcaoAdequada = "silenciar_opt_out";
  } else if (conversa.so_voce === true || conversa.soVoce === true) {
    proximaAcaoAdequada = "aguardar_consultor";
  } else if (
    objecao?.exigeHandoffHumano ||
    intencoes.includes("pedido_humano") ||
    classificacao?.motivo === "pediu atendimento humano"
  ) {
    proximaAcaoAdequada = "handoff_humano";
  } else if (clienteQuerContinuar === "nao") {
    proximaAcaoAdequada = "encerrar_respeitosamente";
  } else if (clienteQuerContinuar === "pausar") {
    proximaAcaoAdequada = "respeitar_pausa_e_oferecer_resumo";
  } else if (oQueFaltaExplicar.length > 0) {
    proximaAcaoAdequada = "responder_duvida_antes_de_avancar";
  } else if (exigeNovaConfirmacao && alternativaInteresse) {
    proximaAcaoAdequada = "formalizar_e_pedir_nova_confirmacao";
  } else if (intencoes.includes("confirmacao_formalizacao") && checagemSim.tem) {
    proximaAcaoAdequada = "encaminhar_conferencia_final";
  } else if (analise?.referenciaCitada?.tipo === "escolha_alternativa" && checagemSim.tem) {
    proximaAcaoAdequada = "confirmar_alternativa_e_condicoes";
  } else if (intencoes.includes("autoriza_lista_docs") && checagemSim.tem) {
    proximaAcaoAdequada = "enviar_checklist_dinamica";
  } else if (intencoes.includes("pergunta_valor") && !checagemSim.tem) {
    proximaAcaoAdequada = "solicitar_simulacao_consultor";
  } else if (intencoes.includes("agradecimento_pos_venda") && conversa.etapa === "fechado") {
    proximaAcaoAdequada = "pos_venda_conclusao";
  }

  const sinaisCompra = detectarSinaisDeCompra(textoCliente);
  const temObjecaoSeguranca =
    intencoes.includes("suspeita_golpe") ||
    intencoes.includes("boleto_antecipado") ||
    intencoes.includes("duvida_cnpj") ||
    objecao?.tipo === "medo_golpe" ||
    objecao?.tipo === "desconfianca_seguranca" ||
    /\b(?:golpe|medo|desconfi|fraude|seguro)\b/i.test(String(textoCliente ?? ""));

  // Temperatura (FRIO / MORNO / QUENTE)
  let temperatura = "MORNO";
  if (temObjecaoSeguranca || conversa.etapa === "novo" || conversa.etapa === "novo_contato") {
    temperatura = "FRIO";
  }
  if (
    sinaisCompra.length > 0 ||
    intencoes.some((i) => ["autoriza_lista_docs", "confirmacao_formalizacao"].includes(i)) ||
    analise?.referenciaCitada?.tipo === "escolha_alternativa"
  ) {
    temperatura = "QUENTE";
  }

  // Estado operacional e Próxima Melhor Ação (NBA)
  let estadoOperacional = "qualificacao";
  let nba = "Aplicar SPIN (1 pergunta de situação/problema) e coletar dados para simulação.";
  if (conversa.etapa === "aguardando_consultor" || conversa.estagio === "aguardando_voce") {
    estadoOperacional = "espera_simulacao";
    nba = "Nutrição de espera: tranquilizar sobre a análise em andamento sem inventar valores.";
  } else if (checagemSim.tem || conversa.etapa === "proposta_enviada" || conversa.etapa === "aguardando_documentos") {
    estadoOperacional = "proposta_apresentada";
    nba = temperatura === "QUENTE"
      ? "Sinal de compra identificado: iniciar coleta de documentos imediatamente."
      : "Esclarecer dúvidas sobre a proposta validada usando ancoragem transparente (sem esconder PS/prazo).";
  } else if (["novo", "novo_contato", "prospeccao"].includes(conversa.etapa) || temObjecaoSeguranca) {
    estadoOperacional = "prospeccao";
    nba = temObjecaoSeguranca
      ? "Protocolo de Isolamento: Validar -> Normalizar -> Isolar/Resolver com canais oficiais do Santander."
      : "Despertar interesse e conseguir autorização leve para simulação.";
  } else if (conversa.etapa === "inativo" || conversa.retomada_apos_pausa) {
    estadoOperacional = "inatividade";
    nba = "Follow-up contextualizado trazendo atualização útil, nunca cobrando resposta.";
  }

  // Protocolo de isolamento (somente objeções moderadas — nunca sobrepõe opt-out nem ameaça grave!)
  const protocoloObjecao =
    !objecao?.exigeHandoffHumano &&
    conversa.opt_out !== true &&
    !intencoes.includes("opt_out") &&
    (temObjecaoSeguranca || intencoes.includes("prazo_liberacao"))
      ? "validar_normalizar_isolar"
      : null;

  // Canal sugerido: texto para dados/valores/confirmações; áudio para explicações complexas/fechamento
  const canalSugerido =
    oQueFaltaExplicar.length > 0 ||
    protocoloObjecao === "validar_normalizar_isolar" ||
    proximaAcaoAdequada === "confirmar_alternativa_e_condicoes" ||
    proximaAcaoAdequada === "formalizar_e_pedir_nova_confirmacao"
      ? "audio"
      : "texto";

  return {
    oQueClienteJaSabe,
    oQueFaltaExplicar,
    duvidaPrincipal: analise?.duvidaPrincipal ?? objecao?.tipo ?? null,
    informacoesPendentes,
    alternativaInteresse,
    exigeNovaConfirmacao,
    objecaoAtiva: objecao?.tipo ?? null,
    clienteQuerContinuar,
    proximaAcaoAdequada,
    temSimulacaoValida: checagemSim.tem,
    temperatura,
    sinaisCompra,
    estadoOperacional,
    nba,
    protocoloObjecao,
    canalSugerido,
  };
}
