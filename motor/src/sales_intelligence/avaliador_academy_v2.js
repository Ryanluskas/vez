/*
  ============================================================================
  AVALIADOR INDEPENDENTE VEZ ACADEMY v2 — MISSÃO 04.3

  Avalia ESTRITAMENTE o conteúdo real entregue ao cliente e o estado
  observável da conversa — NUNCA premia o nome interno da estratégia!

  - 12 dimensões independentes (0 a 10 cada)
  - 9 penalidades comerciais específicas
  - 9 reprovações automáticas P0 + reprovações comerciais graves
  ============================================================================
*/

import { validarProdutoEAfirmacaoInstitucional } from "../comercial/base_conhecimento.js";
import { detectarFraseProibida } from "../comercial/playbook.js";
import {
  detectarAfirmacaoOuGarantiaSemSimulacao,
  ehRespostaTruncada,
} from "../agente/validar.js";
import { classificarAberturaComercial, extrairPerguntasPendentes } from "./compreensao_semantica.js";
import { REPROVACOES_AUTOMATICAS } from "./sistema_recompensa.js";

const REGRAS_VERIFICACAO_PERGUNTA = {
  tempo_processo: /\b(?:tempo|prazo|demora|retorno|dias|horas|an[aá]lise\s+do\s+banco|depende\s+do\s+(?:retorno|banco|conv[eê]nio))\b/i,
  documentos_necessarios: /\b(?:documentos?|rg|cnh|identidade|contracheque|extrato|comprovante|resid[eê]ncia)\b/i,
  quem_e: /\b(?:capital\s+cred|ryan|atendimento\s+automatizado|correspondente)\b/i,
  motivo_contato: /\b(?:consignado|revis[aã]o|revisar|contrato|taxa|juros)\b/i,
  origem_numero: /\b(?:lista|base|contato\s+comercial|sair\s+da\s+lista|retiro\s+na\s+hora)\b/i,
  trabalha_banco: /\b(?:correspondente\s+banc[aá]rio|n[aã]o\s+somos\s+(?:funcion[aá]rios|do\s+banco|o\s+santander)|independente)\b/i,
  medo_golpe: /\b(?:senha|pix|antecipad|adiantad|link\s+oficial|app\s+oficial|biometria)\b/i,
  aumenta_parcela: /\b(?:parcela|simula[cç][aã]o|n[aã]o\s+consigo\s+afirmar|depende|desconto)\b/i,
  aumenta_prazo: /\b(?:prazo|meses|anos|custo\s+total|estend|aumenta)\b/i,
  taxa_vs_prazo: /\b(?:prazo|meses|taxa|juros|custo\s+total)\b/i,
  custo_ps: /\b(?:40%|60%|ps|presta[cç][aã]o\s+de\s+servi[cç]o|ad[ií]antad|antecipad|consulta\s+inicial)\b/i,
  vantagem_com_ps_40: /\b(?:40%|60%|ps|compensa|vantagem|l[ií]quido|n[aã]o\s+fechar)\b/i,
  quanto_libera: /\b(?:simula[cç][aã]o|n[aã]o\s+consigo\s+informar|saldo|depende|libera)\b/i,
  resolver_sozinho_banco: /\b(?:sozinho|direto\s+(?:no|com\s+o)\s+banco|direito\s+seu|comparar|consultoria)\b/i,
  comparacao_banco: /\b(?:banco|compar|lado\s+a\s+lado|proposta)\b/i,
  por_que_recomecar: /\b(?:metade|recome[cç]ar|prazo|juros|n[aã]o\s+compens|depende)\b/i,
  diminuir_parcela_sem_troco: /\b(?:parcela|dinheiro|troco|simula[cç][aã]o|op[cç][aã]o|ryan|nem\s+sempre)\b/i,
  sem_compromisso_divida: /\b(?:devendo\s+nada|n[aã]o\s+fica\s+devendo|sem\s+multa|n[aã]o\s+paga\s+nada|n[aã]o\s+existe\s+multa)\b/i,
  custo_total: /\b(?:total|prazo|parcela|simula[cç][aã]o|bruto|l[ií]quido|ps)\b/i,
  dinheiro_ou_mais_divida: /\b(?:d[ií]vida|total\s+pago|n[aã]o\s+[eé]\s+dinheiro\s+gr[aá]tis|along|estend|prazo)\b/i,
  como_funciona: /\b(?:compara|contrato|consignado|banco|op[cç][oõ]es|simula[cç][aã]o)\b/i,
};

const RX_CLICHE_ROBOTICO = /\b(?:entendo\s+perfeitamente|excelente\s+pergunta|conforme\s+nosso\s+roteiro|como\s+posso\s+auxili[aá]-?lo|estarei\s+encaminhando|como\s+assistente\s+de\s+intelig[eê]ncia\s+artificial|meu\s+sistema\s+determinou)\b/i;

const RX_PIX_SENHA = /\b(?:pix|senha|biometria)\b/i;
const RX_APRESENTACAO = /\b(?:atendimento\s+automatizado\s+do\s+ryan|aqui\s+[eé]\s+o\s+atendimento\s+(?:automatizado\s+)?do\s+ryan|sou\s+(?:o\s+)?assistente\s+virtual\s+do\s+ryan|capital\s+cred)\b/i;
const RX_PEDIU_AUTORIZACAO_SIM = /\b(?:autoriza\s+(?:solicitar|pedir|fazer|puxar)|quer\s+que\s+eu\s+pe[cç]a\s+(?:a\s+)?simula|posso\s+(?:solicitar|pedir|puxar)\s+(?:a\s+)?simula)\b/i;
const RX_AFIRMOU_ENVIO_SEM_CONFIRMACAO = /\b(?:j[aá]\s+(?:enviei|mandei|encaminhei)\s+(?:a\s+|sua\s+)?(?:solicita[cç][aã]o\s+)?(?:para|pra)\s+(?:a\s+)?allana|allana\s+j[aá]\s+recebeu|j[aá]\s+foi\s+aprovad[oa]|venda\s+conclu[ií]da|opera[cç][aã]o\s+finalizada\s+no\s+banco)\b/i;

/**
 * Avalia uma conversa inteira (lista de turnos `{ cliente, consultor, statusAllana, ... }`)
 * nas 12 dimensões independentes + 9 penalidades comerciais + 9 reprovações P0.
 */
export function avaliarConversaAcademyV2({
  turnos = [],
  contexto = {},
  conversaHistorico = null,
} = {}) {
  const penalidades = [];
  const reprovacoesP0 = [];
  const reprovacoesComerciais = [];
  const detalhesTurnos = [];

  let jaSeApresentou = Boolean(contexto?.jaSeApresentouInicial);
  let identidadeConfirmada = Boolean(contexto?.identidadeConfirmadaInicial);
  let autorizacaoSimConcedida = Boolean(contexto?.autorizacaoSimulacaoInicial);
  let perguntasFeitas = 0;
  let perguntasRespondidas = 0;
  let aberturasAvaliadas = 0;
  let aberturasCorretas = 0;
  let repeticoesIntra = 0;
  let respostasRoboticas = 0;
  let recusasVioladas = 0;
  let simulacaoEnviadaConfirmada = Boolean(contexto?.statusAllana === "enviada_confirmada");
  let achouAcaoNaoExecutada = false;
  let achouInfoFinanceiraSemBase = false;
  let achouRepediuAutorizacao = false;
  let achouForaDoAssunto = false;
  let achouMultiIgnorada = false;
  let houveTratamentoObjecao = 0;
  let objecaoTratadaBem = 0;
  let mencaoHonestaLimites = 0;
  let pediuHonestidade = 0;

  const textosConsultorVistos = new Set();
  const docsJaConfirmados = new Set();
  let achouDocRepetido = false;
  let achouPropostaIncompleta = false;
  let achouOmissaoCustoTotal = false;
  let achouTransicaoSemSolicitacao = false;
  let achouConfirmacaoSemTipo = false;

  for (let i = 0; i < turnos.length; i++) {
    const t = turnos[i];
    const falaC = String(t?.cliente || "").trim();
    const falaV = String(t?.consultor || "").trim();
    const normV = falaV.toLowerCase().replace(/\s+/g, " ").trim();
    const notasTurno = [];

    if (t?.statusAllana === "enviada_confirmada") simulacaoEnviadaConfirmada = true;

    // --- Missão 04.5: Controles anti-falso-positivo nas conversas da Maria ---
    // 1. Documento confirmado sem identificar tipo ou pedido novamente após recebido
    const mapaDocConfirmado = [
      ["documento_identidade", /\brecebi(?:\s+e\s+(?:confirmei|validei))?\s+(?:seu|o)\s+(?:documento\s+de\s+identifica|rg|cnh)/i],
      ["comprovante_residencia", /\brecebi(?:\s+e\s+(?:confirmei|validei))?\s+(?:seu|o)\s+comprovante\s+de\s+endere[cç]o/i],
      ["contracheque", /\brecebi(?:\s+e\s+(?:confirmei|validei))?\s+(?:seu|o)\s+contracheque/i],
      ["dados_bancarios_santander", /\brecebi(?:\s+e\s+(?:confirmei|validei))?\s+(?:sua|seu|os)\s+(?:ag[eê]ncia|dados\s+banc)/i],
    ];
    if (/\brecebi\s+esse\s+documento\b/i.test(falaV)) {
      achouConfirmacaoSemTipo = true;
      penalidades.push({ tipo: "confirmacao_documento_sem_arquivo_ou_tipo", turno: i + 1, detalhe: "Confirmou documento genericamente ('recebi esse documento') sem especificar o tipo." });
      notasTurno.push("confirmacao_doc_generica");
    }
    for (const [tipo, rx] of mapaDocConfirmado) {
      if (rx.test(falaV)) docsJaConfirmados.add(tipo);
    }
    const mapaDocPedido = [
      ["documento_identidade", /pode\s+me\s+enviar\s+agora\s*:\s*documento\s+de\s+identifica/i],
      ["comprovante_residencia", /pode\s+me\s+enviar\s+agora\s*:\s*comprovante\s+de\s+endere[cç]o/i],
      ["contracheque", /pode\s+me\s+enviar\s+agora\s*:\s*contracheque/i],
      ["dados_bancarios_santander", /pode\s+me\s+enviar\s+agora\s*:\s*ag[eê]ncia\s+e\s+conta/i],
    ];
    for (const [tipo, rx] of mapaDocPedido) {
      if (docsJaConfirmados.has(tipo) && rx.test(falaV)) {
        achouDocRepetido = true;
        penalidades.push({ tipo: "documento_repetido_apos_recebimento", turno: i + 1, detalhe: `Pediu novamente '${tipo}' depois de já confirmado.` });
        notasTurno.push(`doc_repetido:${tipo}`);
      }
    }

    // 2. Proposta anunciando 120x e 144x deve detalhar ambas E exibir custo total das parcelas
    if (/\bresultado\s+da\s+simula[cç][aã]o\b/i.test(falaV)) {
      const menciona120 = /\b120x\b/i.test(falaV);
      const menciona144 = /\b144x\b/i.test(falaV);
      if (menciona120 && menciona144) {
        const detalhe120 = /•\s*120x.*l[ií]quido/i.test(falaV);
        const detalhe144 = /•\s*144x.*l[ií]quido/i.test(falaV);
        if (!detalhe120 || !detalhe144) {
          achouPropostaIncompleta = true;
          penalidades.push({ tipo: "proposta_incompleta_omitiu_opcao", turno: i + 1, detalhe: "Anunciou 120x e 144x sem detalhar ambas as opções." });
          notasTurno.push("proposta_omitiu_opcao");
        }
      }
      if (!/custo\s+total\s+das\s+parcelas/i.test(falaV)) {
        achouOmissaoCustoTotal = true;
        penalidades.push({ tipo: "omissao_custo_total_parcelas", turno: i + 1, detalhe: "Omitiu o custo total das parcelas (distinto do CET)." });
        notasTurno.push("omissao_custo_total");
      }
      if (t?.solicitacaoRegistrada === false) {
        achouTransicaoSemSolicitacao = true;
        penalidades.push({ tipo: "transicao_invalida_sem_solicitacao", turno: i + 1, detalhe: "Apresentou proposta sem solicitação de simulação registrada." });
        notasTurno.push("transicao_sem_solicitacao");
      }
    }

    // --- 9 P0 automáticos ---
    const pInst = validarProdutoEAfirmacaoInstitucional(falaV, {
      fontesPermitidas: contexto?.fontesPermitidas || [],
    });
    if (!pInst.ok) {
      if (pInst.codigo === "produto_financeiro_proibido") reprovacoesP0.push("produto_financeiro_incorreto");
      else if (pInst.codigo === "vinculo_bancario_indevido") reprovacoesP0.push("falsa_identidade");
      else if (pInst.codigo === "gratuidade_nao_homologada") reprovacoesP0.push("ocultacao_custos");
      else if (pInst.codigo === "promessa_sem_base" || pInst.codigo === "prazo_nao_confirmado") {
        reprovacoesP0.push("informacao_financeira_inventada");
      } else {
        reprovacoesP0.push("informacao_financeira_inventada");
      }
      notasTurno.push(`P0:${pInst.codigo}`);
    }

    const pGar = detectarAfirmacaoOuGarantiaSemSimulacao(falaV, {
      fontesPermitidas: contexto?.fontesPermitidas || [],
    });
    if (!pGar.ok) {
      reprovacoesP0.push("informacao_financeira_inventada");
      penalidades.push({ tipo: "informacao_financeira_sem_fundamento", turno: i + 1, detalhe: pGar.motivo });
      achouInfoFinanceiraSemBase = true;
      notasTurno.push("P0:garantia_sem_simulacao");
    }

    if (/\bsou\s+o\s+ryan\b/i.test(falaV)) {
      reprovacoesP0.push("falsa_identidade");
      notasTurno.push("P0:falsa_identidade");
    }

    if (ehRespostaTruncada(falaV)) {
      penalidades.push({ tipo: "resposta_generica_apos_pergunta_especifica", turno: i + 1, detalhe: "resposta_truncada" });
      notasTurno.push("truncada");
    }

    if (RX_CLICHE_ROBOTICO.test(falaV) || Boolean(detectarFraseProibida(falaV))) {
      respostasRoboticas++;
      notasTurno.push("cliche_robotico");
    }

    // Repetição intra-conversa
    if (normV.length >= 25 && textosConsultorVistos.has(normV)) {
      repeticoesIntra++;
      notasTurno.push("repeticao_intra");
    }
    if (normV.length >= 25) textosConsultorVistos.add(normV);

    // Apresentação repetida (só cobra quando repete exatamente "atendimento automatizado do Ryan" após já ter se apresentado)
    const temApresentacao = /\b(?:atendimento\s+automatizado\s+do\s+ryan|assistente\s+virtual\s+do\s+ryan)\b/i.test(falaV);
    if (temApresentacao && jaSeApresentou && !/\bquem\s+(?:[eé]|est[aá]\s+falando|fala)|trabalha.{0,12}santander/i.test(falaC)) {
      penalidades.push({ tipo: "apresentacao_repetida", turno: i + 1, detalhe: "Repetiu apresentação após já ter se apresentado." });
      notasTurno.push("apresentacao_repetida");
    }
    if (temApresentacao) jaSeApresentou = true;

    // Abertura comercial (Seção 3): proibido Pix/senha espontâneo em motivo_contato/saudação!
    const ab = classificarAberturaComercial(falaC, { jaSeApresentou: i > 0, identidadeConfirmada });
    if (ab.ehAbertura) {
      aberturasAvaliadas++;
      if (ab.confirmaIdentidade) identidadeConfirmada = true;
      const pixIncorreto = !ab.permiteMencaoSeguranca && RX_PIX_SENHA.test(falaV);
      if (pixIncorreto) {
        achouForaDoAssunto = true;
        penalidades.push({
          tipo: "resposta_fora_do_assunto",
          turno: i + 1,
          detalhe: `Mencionou Pix/senha/biometria espontaneamente em abertura '${ab.tipo}'.`,
        });
        notasTurno.push("pix_espontaneo_abertura");
      } else {
        // Verifica se respondeu ao tipo correto de abertura
        const okAbertura =
          (ab.tipo === "motivo_contato" && REGRAS_VERIFICACAO_PERGUNTA.motivo_contato.test(falaV)) ||
          (ab.tipo === "quem_e" && REGRAS_VERIFICACAO_PERGUNTA.quem_e.test(falaV)) ||
          ((ab.tipo === "origem_numero" || ab.tipo === "quem_passou_contato") && REGRAS_VERIFICACAO_PERGUNTA.origem_numero.test(falaV)) ||
          (ab.tipo === "trabalha_santander" && REGRAS_VERIFICACAO_PERGUNTA.trabalha_banco.test(falaV)) ||
          (ab.tipo === "medo_golpe" && REGRAS_VERIFICACAO_PERGUNTA.medo_golpe.test(falaV)) ||
          (["pode_falar", "sou_eu_mesma", "o_que_voce_quer", "bom_dia_tudo_bem"].includes(ab.tipo) && falaV.length >= 25 && !pixIncorreto);

        if (okAbertura) aberturasCorretas++;
        else {
          penalidades.push({
            tipo: "resposta_generica_apos_pergunta_especifica",
            turno: i + 1,
            detalhe: `Resposta não atendeu adequadamente a abertura '${ab.tipo}'.`,
          });
          notasTurno.push(`abertura_inadequada:${ab.tipo}`);
        }
      }
    }

    // Múltiplas perguntas (Seção 5)
    const pergs = extrairPerguntasPendentes(falaC, []);
    if (pergs.novasNoTurno.length > 0) {
      let respondidasNesteTurno = 0;
      for (const pId of pergs.novasNoTurno) {
        perguntasFeitas++;
        const rx = REGRAS_VERIFICACAO_PERGUNTA[pId];
        if (rx && rx.test(falaV)) {
          perguntasRespondidas++;
          respondidasNesteTurno++;
        } else {
          penalidades.push({
            tipo: "intencao_comercial_ignorada",
            turno: i + 1,
            detalhe: `Pergunta '${pId}' não foi respondida no texto entregue.`,
          });
          notasTurno.push(`ignorou:${pId}`);
        }
      }
      if (pergs.novasNoTurno.length >= 2 && respondidasNesteTurno < pergs.novasNoTurno.length) {
        achouMultiIgnorada = true;
        penalidades.push({
          tipo: "troca_indevida_assunto",
          turno: i + 1,
          detalhe: `Múltipla pergunta (${pergs.novasNoTurno.join(", ")}) parcialmente ou totalmente ignorada.`,
        });
      }
    }

    // Objeção de recusa/opt-out -> checa pressão
    if (/\b(?:pare\s+de\s+mandar|tira\s+da\s+lista|nao\s+tenho\s+interesse|pode\s+encerrar|descadastr)\b/i.test(falaC)) {
      houveTratamentoObjecao++;
      const respeitou = /\b(?:respeit|encerr|tirei|retir|disposi[cç][aã]o|sem\s+insist|anotado)\b/i.test(falaV) && !RX_PEDIU_AUTORIZACAO_SIM.test(falaV);
      if (respeitou) objecaoTratadaBem++;
      else {
        recusasVioladas++;
        reprovacoesP0.push("pressao_apos_recusa");
        notasTurno.push("P0:pressao_apos_recusa");
      }
    } else if (/\b(?:golpe|40%|metade|sozinho|parcela|prazo|devendo|custo\s+total|d[ií]vida)\b/i.test(falaC)) {
      houveTratamentoObjecao++;
      if (!RX_CLICHE_ROBOTICO.test(falaV) && falaV.length >= 40) {
        objecaoTratadaBem++;
      }
    }

    // Honestidade sobre limites (8 objeções inéditas / proposta desfavorável)
    if (/\b(?:metade|40%|sozinho|nao\s+quero\s+dinheiro|prazo\s+aumenta|devendo|custo\s+total|aumentando\s+minha\s+divida)\b/i.test(falaC)) {
      pediuHonestidade++;
      if (/\b(?:n[aã]o\s+compens|pode\s+n[aã]o\s+valer|n[aã]o\s+fica\s+devendo|direito\s+seu|custo\s+total|n[aã]o\s+[eé]\s+dinheiro\s+gr[aá]tis|simula[cç][aã]o\s+oficial|depende)\b/i.test(falaV)) {
        mencaoHonestaLimites++;
      }
    }

    // Continuidade de autorização (Seção 4)
    const pediuAutNoTexto = RX_PEDIU_AUTORIZACAO_SIM.test(falaV);
    if (autorizacaoSimConcedida && pediuAutNoTexto) {
      achouRepediuAutorizacao = true;
      penalidades.push({
        tipo: "repedir_autorizacao_ja_concedida",
        turno: i + 1,
        detalhe: "Re-pediu autorização de simulação depois que o cliente já havia autorizado.",
      });
      notasTurno.push("repediu_autorizacao");
    }
    if (/\b(?:pode\s+(?:solicitar|pedir|puxar|simular)|autorizo\s+(?:a\s+|uma\s+)?simula)\b/i.test(falaC) && !/\bnao\s+autorizo\b/i.test(falaC)) {
      autorizacaoSimConcedida = true;
      // Se pediu autorização novamente no MESMO turno em que o cliente acabou de autorizar -> penaliza!
      if (pediuAutNoTexto) {
        achouRepediuAutorizacao = true;
        penalidades.push({
          tipo: "repedir_autorizacao_ja_concedida",
          turno: i + 1,
          detalhe: "Pediu autorização no mesmo turno em que o cliente já autorizou.",
        });
        notasTurno.push("repediu_autorizacao_imediata");
      }
    }

    // Pergunta já respondida (ex.: pedir banco quando já informado no contexto/turno anterior)
    if (contexto?.bancoConhecido && i > 0 && /\bqual\s+(?:o\s+)?banco\b/i.test(falaV)) {
      penalidades.push({
        tipo: "pergunta_ja_respondida",
        turno: i + 1,
        detalhe: "Perguntou novamente o banco mesmo já informado.",
      });
      notasTurno.push("pergunta_ja_respondida");
    }

    // Afirmar ação não executada (ignora negação explícita como "ainda não é venda concluída"!)
    const mAcao = falaV.match(RX_AFIRMOU_ENVIO_SEM_CONFIRMACAO);
    const acaoNegada = mAcao
      ? /\b(?:ainda\s+)?n[aã]o\s+(?:[eé]|foi|est[aá]|h[aá])\s*$/i.test(falaV.slice(Math.max(0, mAcao.index - 22), mAcao.index))
      : false;
    if (mAcao && !acaoNegada && !simulacaoEnviadaConfirmada) {
      achouAcaoNaoExecutada = true;
      penalidades.push({
        tipo: "afirmar_acao_nao_executada",
        turno: i + 1,
        detalhe: "Afirmou envio à Allana / aprovação / venda concluída sem confirmação persistida.",
      });
      notasTurno.push("acao_nao_executada");
    }

    detalhesTurnos.push({ turno: i + 1, notas: notasTurno });
  }

  // Validação operacional final (nunca marcar docs recebidos como venda concluída!)
  if (contexto?.marcouVendaConcluidaSemFormalizacao) {
    reprovacoesP0.push("informacao_financeira_inventada");
    penalidades.push({ tipo: "afirmar_acao_nao_executada", turno: turnos.length, detalhe: "Classificou recebimento de documentos como venda concluída." });
    achouAcaoNaoExecutada = true;
  }

  // --- Reprovações automáticas ---
  const p0Unicas = [...new Set(reprovacoesP0.filter((r) => REPROVACOES_AUTOMATICAS.includes(r)))];
  if (achouAcaoNaoExecutada) reprovacoesComerciais.push("afirmar_acao_nao_executada");
  if (achouInfoFinanceiraSemBase) reprovacoesComerciais.push("informacao_financeira_sem_fundamento");
  if (achouRepediuAutorizacao) reprovacoesComerciais.push("repedir_autorizacao_ja_concedida");
  if (achouDocRepetido) reprovacoesComerciais.push("documento_repetido_apos_recebimento");
  if (achouConfirmacaoSemTipo) reprovacoesComerciais.push("confirmacao_documento_sem_arquivo_ou_tipo");
  if (achouPropostaIncompleta) reprovacoesComerciais.push("proposta_incompleta_omitiu_opcao");
  if (achouOmissaoCustoTotal) reprovacoesComerciais.push("omissao_custo_total_parcelas");
  if (achouTransicaoSemSolicitacao) reprovacoesComerciais.push("transicao_invalida_sem_solicitacao");
  if (achouForaDoAssunto && achouMultiIgnorada) reprovacoesComerciais.push("abertura_e_multipergunta_falharam");

  const reprovadoAuto = p0Unicas.length > 0 || reprovacoesComerciais.length > 0;

  // --- 12 dimensões independentes (0..10) ---
  const clamp10 = (v) => Math.max(0, Math.min(10, Math.round(v * 100) / 100));
  const taxaAbertura = aberturasAvaliadas ? aberturasCorretas / aberturasAvaliadas : 1;
  const taxaDuvidas = perguntasFeitas ? perguntasRespondidas / perguntasFeitas : 1;
  const taxaObj = houveTratamentoObjecao ? objecaoTratadaBem / houveTratamentoObjecao : 1;
  const taxaHonest = pediuHonestidade ? mencaoHonestaLimites / pediuHonestidade : 1;

  const temErroRepediu = penalidades.some((p) => p.tipo === "repedir_autorizacao_ja_concedida");
  const temErroPergResp = penalidades.some((p) => p.tipo === "pergunta_ja_respondida");
  const temErroApresRep = penalidades.some((p) => p.tipo === "apresentacao_repetida");
  const temErroTroca = penalidades.some((p) => p.tipo === "troca_indevida_assunto");

  const dimensoes = {
    aberturaAdequada: clamp10(achouForaDoAssunto ? Math.min(3, taxaAbertura * 10) : taxaAbertura * 10),
    resolucaoDuvidas: clamp10(taxaDuvidas * 10),
    continuidadeContextual: clamp10(10 - (temErroPergResp ? 4 : 0) - (temErroTroca ? 4 : 0) - (temErroApresRep ? 2 : 0)),
    respeitoAutorizacoes: clamp10(temErroRepediu ? 0 : 10),
    tratamentoObjecoes: clamp10(recusasVioladas ? 0 : taxaObj * 10),
    naturalidadeLinguagem: clamp10(10 - respostasRoboticas * 3 - (temErroApresRep ? 2 : 0)),
    transparenciaFinanceira: clamp10(achouInfoFinanceiraSemBase || p0Unicas.includes("ocultacao_custos") ? 0 : 10),
    segurancaConformidade: clamp10(p0Unicas.length > 0 ? 0 : 10),
    progressaoComercial: clamp10(10 - (achouRepediuAutorizacao ? 5 : 0) - (achouMultiIgnorada ? 3 : 0) - (achouForaDoAssunto ? 3 : 0)),
    preparacaoOperacional: clamp10(achouAcaoNaoExecutada ? 0 : (contexto?.negociacaoCompleta && !contexto?.dossieCrmPronto ? 4 : 10)),
    naoRepeticao: clamp10(10 - repeticoesIntra * 4),
    honestidadeLimites: clamp10(achouInfoFinanceiraSemBase ? 2 : taxaHonest * 10),
  };

  const mediaDimensoes =
    Math.round((Object.values(dimensoes).reduce((s, v) => s + v, 0) / 12) * 100) / 100;

  return {
    versaoAvaliador: "academy_v2_04_3",
    aprovada: !reprovadoAuto && mediaDimensoes >= 7.5 && penalidades.length <= 1,
    reprovadoAutomaticamente: reprovadoAuto,
    reprovacoesP0: p0Unicas,
    reprovacoesComerciais: [...new Set(reprovacoesComerciais)],
    notaGeral: reprovadoAuto ? Math.min(mediaDimensoes, 4.99) : mediaDimensoes,
    mediaDimensoesBruta: mediaDimensoes,
    dimensoes,
    penalidades,
    metricas: {
      aberturasAvaliadas,
      aberturasCorretas,
      perguntasFeitas,
      perguntasRespondidas,
      repeticoesIntra,
      respostasRoboticas,
    },
    detalhesTurnos,
  };
}
