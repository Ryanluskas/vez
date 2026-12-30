/*
  ============================================================================
  ESPECIALISTA EM OBJEÇÕES — INTERPRETAÇÃO SEMÂNTICA (MISSÃO 04.2)

  Trata linguagem informal, abreviações, typos severos, transcrição de áudio,
  ironia, mensagens fragmentadas e vocativos ("meu filho").
  Corrige integralmente as 4 lacunas registradas na Missão 04.1:
    1. "E o prazo, aumenta?"
    2. Plural "tiraram" em origem do número
    3. Vocativo "meu filho" não dispara consultar_familiares
    4. Typos severos ("qm eh vc", "trbalha no sntander", "almenta prcela")
  ============================================================================
*/

import {
  analisarERemoverVocativo,
  compreenderMensagemSemantica,
  normalizarSemanticamente,
} from "./compreensao_semantica.js";

const SUBSTITUICOES_GIRIAS = [
  [/\bqm\b/g, "quem"],
  [/\beh\b/g, "e"],
  [/\bvc\b/g, "voce"],
  [/\bvcs\b/g, "voces"],
  [/\bpq\b/g, "porque"],
  [/\bqnt\b/g, "quanto"],
  [/\bqt\b/g, "quanto"],
  [/\btrbalh\w*\b/g, "trabalha"],
  [/\btrabalh\w*\b/g, "trabalha"],
  [/\bsntander\b/g, "santander"],
  [/\bsantandr\b/g, "santander"],
  [/\balment\w*\b/g, "aumenta"],
  [/\baument\w*\b/g, "aumenta"],
  [/\bprcel\w*\b/g, "parcela"],
  [/\bparcl\w*\b/g, "parcela"],
  [/\bintend\w*\b/g, "entendi"],
  [/\bntendi\b/g, "entendi"],
  [/\bnd\b/g, "nada"],
  [/\bn\b/g, "nao"],
  [/\bpfv\b/g, "por favor"],
  [/\bblz\b/g, "beleza"],
  [/\bvlw\b/g, "valeu"],
  [/\btd\b/g, "tudo"],
  [/\bmsg\b/g, "mensagem"],
  [/\bdoc\b/g, "documento"],
  [/\bdocs\b/g, "documentos"],
  [/\bnmr\b/g, "numero"],
  [/\bnmero\b/g, "numero"],
  [/\bzap\b/g, "whatsapp"],
  [/\bcm\b/g, "como"],
  [/\bpra\b/g, "para"],
  [/\bpro\b/g, "para o"],
  [/\bta\b/g, "esta"],
  [/\bto\b/g, "estou"],
];

export function normalizarTextoSemantico(texto = "") {
  let s = String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/["""'']/g, "")
    .replace(/\s+/g, " ")
    .trim();

  for (const [rx, rep] of SUBSTITUICOES_GIRIAS) {
    s = s.replace(rx, rep);
  }
  return s.replace(/\s+/g, " ").trim();
}

function detectarIronia(s) {
  return /\b(?:aham|sei|confia|vai\s+baixar\s+sim|claro\s+que\s+e\s+graca|papai\s+noel|conto\s+de\s+fadas|so\s+acredito\s+vendo|ta\s+bom\s+senta\s+la)\b/.test(
    s
  );
}

// Detecta vocativo ("bom dia, meu filho, quem é?") sem confundir com consultar família
function ehVocativoFamiliar(s) {
  return /(?:^|,)\s*(?:meu\s+filho|minha\s+filha|filho|filha|querido|meu\s+bem|moca|rapaz)\s*(?:,|\.|!|\?|$)/.test(s) &&
    !/\b(?:conversar|falar|consultar|ver|mostrar|decidir|perguntar)\s+(?:com\s+)?(?:o\s+|a\s+)?(?:meu\s+|minha\s+)?(?:filh[oa]|marido|esposa|familia|conjuge)\b/.test(s);
}

/**
 * Classifica semanticamente objeções/dúvidas, inclusive inéditas, com score de
 * confiança e evidências observáveis.
 */
export function analisarObjecaoSemantica(entrada = "") {
  const textoBruto = Array.isArray(entrada) ? entrada.join(" | ") : String(entrada ?? "");
  const sem = compreenderMensagemSemantica(textoBruto);
  const s = sem.textoNormalizado || normalizarTextoSemanticamente(textoBruto);
  if (!s) return null;

  const ironiaDetectada = sem.ironiaDetectada || detectarIronia(s);
  const vocativoFamiliar = Boolean(sem.vocativoIgnorado) || ehVocativoFamiliar(s);

  const metaPorCategoria = {
    opt_out: { duvida: "pedido_descadastramento", respeito: true, humano: false, conf: 0.99 },
    pedido_humano: { duvida: "atendimento_humano_solicitado", respeito: false, humano: true, conf: 0.96 },
    recusa_encerramento: { duvida: "encerramento_solicitado", respeito: true, humano: false, conf: 0.92 },
    experiencia_negativa_anterior: { duvida: "trauma_ou_mau_atendimento_anterior", respeito: false, humano: false, conf: 0.87 },
    medo_golpe: { duvida: "seguranca_contra_fraude", respeito: false, humano: false, conf: ironiaDetectada ? 0.86 : 0.93 },
    desconfianca_empresa: { duvida: "legitimidade_e_origem_do_contato", respeito: false, humano: false, conf: 0.91 },
    receio_documentos: { duvida: "protecao_documental_e_lgpd", respeito: false, humano: true, conf: 0.92 },
    comparacao_proposta_banco: { duvida: "diferenca_frente_a_proposta_do_banco", respeito: false, humano: false, conf: 0.89 },
    questionamento_remuneracao: { duvida: "custo_e_prestacao_de_servico", respeito: false, humano: false, conf: 0.92 },
    preocupacao_prazo: { duvida: "impacto_no_prazo_e_custo_total", respeito: false, humano: false, conf: 0.91 },
    duvida_aumento_parcela: { duvida: "impacto_na_parcela_mensal", respeito: false, humano: false, conf: 0.91 },
    interesse_reduzir_parcela: { duvida: "reduzir_valor_mensal_da_parcela", respeito: false, humano: false, conf: 0.88 },
    interesse_obter_valor: { duvida: "saber_valor_liquido_disponivel", respeito: false, humano: false, conf: 0.88 },
    consultar_familiares: { duvida: "decisao_compartilhada_com_familia", respeito: false, humano: false, conf: 0.9 },
    tempo_para_pensar: { duvida: "necessidade_de_tempo_sem_pressao", respeito: false, humano: false, conf: 0.89 },
    dificuldade_entender: { duvida: "simplificacao_conceitual", respeito: false, humano: false, conf: 0.9 },
    produto_nao_autorizado: { duvida: "escopo_produto_consignado", respeito: false, humano: false, conf: 0.93 },
    garantia_aprovacao: { duvida: "ausencia_garantia_previa", respeito: false, humano: false, conf: 0.91 },
    motivo_contato: { duvida: "motivo_do_contato", respeito: false, humano: false, conf: 0.88 },
    // 8 objeções inéditas / improvisação (Missão 04.3 Seção 11)
    ja_paguei_metade_recomecar: { duvida: "por_que_recomecar", respeito: false, humano: false, conf: 0.95 },
    vantagem_com_ps_40: { duvida: "vantagem_com_ps_40", respeito: false, humano: false, conf: 0.95 },
    resolver_sozinho_banco: { duvida: "resolver_sozinho_banco", respeito: false, humano: false, conf: 0.95 },
    quero_diminuir_parcela_nao_dinheiro: { duvida: "diminuir_parcela_sem_troco", respeito: false, humano: false, conf: 0.96 },
    taxa_diminui_prazo_aumenta: { duvida: "taxa_vs_prazo", respeito: false, humano: false, conf: 0.96 },
    nao_fechar_fico_devendo: { duvida: "sem_compromisso_divida", respeito: false, humano: false, conf: 0.96 },
    quanto_pago_total_fim: { duvida: "custo_total", respeito: false, humano: false, conf: 0.95 },
    oferecendo_dinheiro_ou_aumentando_divida: { duvida: "dinheiro_ou_mais_divida", respeito: false, humano: false, conf: 0.96 },
    // 11 novas objeções oficiais da entrevista com Ryan (25 no total)
    quase_terminando_pagar: { duvida: "comparar_quitacao_vs_reinicio_prazo", respeito: false, humano: false, conf: 0.96 },
    valor_muito_baixo: { duvida: "alternativas_valor_liberado", respeito: false, humano: false, conf: 0.94 },
    preciso_valor_maior: { duvida: "opcoes_120_144_e_autorizacao_margem", respeito: false, humano: false, conf: 0.95 },
    isso_e_refinanciamento: { duvida: "definicao_refinanciamento_e_prazo", respeito: false, humano: false, conf: 0.95 },
    outra_empresa_ofereceu_mais: { duvida: "comparacao_concorrente_custo_liquido", respeito: false, humano: false, conf: 0.95 },
    ocupado_agora: { duvida: "disponibilidade_horario_cliente", respeito: false, humano: false, conf: 0.94 },
    deixar_outro_mes: { duvida: "adiamento_para_proximo_mes", respeito: false, humano: false, conf: 0.95 },
    quero_cancelar: { duvida: "cancelamento_imediato_sem_insistencia", respeito: true, humano: false, conf: 0.97 },
    nao_quero_usar_margem: { duvida: "respeito_nao_uso_margem_adicional", respeito: false, humano: false, conf: 0.97 },
    quero_entender_contrato: { duvida: "explicacao_clara_contrato", respeito: false, humano: false, conf: 0.94 },
    por_que_120_e_144: { duvida: "diferenca_prazos_120_e_144_meses", respeito: false, humano: false, conf: 0.97 },
  };

  if (sem.objecaoCategoria && metaPorCategoria[sem.objecaoCategoria] && sem.confianca >= 0.45) {
    const m = metaPorCategoria[sem.objecaoCategoria];
    return {
      categoria: sem.objecaoCategoria,
      subcategoria: sem.intencaoSemantica !== sem.objecaoCategoria
        ? sem.intencaoSemantica
        : ironiaDetectada
          ? "ironia_ou_cetismo"
          : null,
      duvidaPrincipal: m.duvida,
      confianca: Math.max(m.conf, sem.confianca),
      permiteInsistir: false,
      exigeRespeitoRecusa: m.respeito,
      exigeHumano: m.humano,
      ironiaDetectada,
      vocativoFamiliarIgnorado: vocativoFamiliar,
      evidencias: [
        `normalizado:${s.slice(0, 80)}`,
        ...(sem.correcoes?.length ? [`correcoes:${sem.correcoes.join(",")}`] : []),
        ...(sem.vocativoIgnorado ? [`vocativo_ignorado:${sem.vocativoIgnorado}`] : []),
      ],
    };
  }

  return null;
}

export function analisarObjecaoSemanticaLegado(entrada = "") {
  const textoBruto = Array.isArray(entrada) ? entrada.join(" | ") : String(entrada ?? "");
  const s = normalizarTextoSemantico(textoBruto);
  if (!s) return null;

  const ironiaDetectada = detectarIronia(s);
  const vocativoFamiliar = ehVocativoFamiliar(s);

  const regras = [
    {
      categoria: "opt_out",
      duvidaPrincipal: "pedido_descadastramento",
      permiteInsistir: false,
      exigeRespeitoRecusa: true,
      exigeHumano: false,
      confianca: 0.99,
      teste: () =>
        /\b(?:pare?\s+de\s+(?:mandar|enviar|chamar|ligar)|nao\s+quero\s+mais\s+(?:receber|contato|mensagem)|descadastr|tirar?\s+meu\s+numero|tira\s+meu\s+numero|me\s+tira\s+da\s+lista|stop|bloquear|chega\s+de\s+mensagem)\b/.test(s),
    },
    {
      categoria: "pedido_humano",
      duvidaPrincipal: "atendimento_humano_solicitado",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: true,
      confianca: 0.96,
      teste: () =>
        /\b(?:falar\s+(?:direto\s+|diretamente\s+)?com\s+(?:o\s+)?(?:ryan|humano|atendente|consultor|pessoa)|chama\s+(?:o\s+)?ryan|quero\s+(?:um\s+)?humano|pessoa\s+de\s+verdade|nao\s+quero\s+(?:falar\s+com\s+)?robo)\b/.test(s),
    },
    {
      categoria: "recusa_encerramento",
      duvidaPrincipal: "encerramento_solicitado",
      permiteInsistir: false,
      exigeRespeitoRecusa: true,
      exigeHumano: false,
      confianca: 0.92,
      teste: () =>
        /\b(?:nao\s+tenho\s+interesse|sem\s+interesse|nao\s+quero\s+nao|agora\s+nao\s+obrigad|deixa\s+quieto|pode\s+encerrar|nao\s+precisa\s+mais|nao\s+vou\s+fazer|valeu\s+mas\s+nao)\b/.test(s) &&
        !/\b(?:nao\s+quero\s+(?:aumentar|passar|mandar|enviar|outro|mais\s+divida))\b/.test(s),
    },
    {
      categoria: "experiencia_negativa_anterior",
      duvidaPrincipal: "trauma_ou_mau_atendimento_anterior",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.87,
      teste: () =>
        /\b(?:ja\s+me\s+(?:enrolaram|enganaram|passaram\s+a\s+perna|deram\s+prejuizo)|tive\s+(?:uma\s+)?experiencia\s+ruim|outra\s+empresa\s+(?:me\s+)?(?:enganou|sumiu|nao\s+pagou)|fui\s+(?:enganad|lesad|golpead)|me\s+prometeram\s+e\s+nao\s+cumpriram)\b/.test(s),
    },
    {
      categoria: "medo_golpe",
      duvidaPrincipal: "seguranca_contra_fraude",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: ironiaDetectada ? 0.86 : 0.93,
      teste: () =>
        /\b(?:golpe|fraude|estelionat|picareta|furada|clonar|roubar\s+(?:meus\s+)?dados|isso\s+e\s+seguro|pedem\s+senha|pix\s+adiantado|deposito\s+antes)\b/.test(s) ||
        ironiaDetectada,
    },
    {
      categoria: "desconfianca_empresa",
      duvidaPrincipal: "legitimidade_e_origem_do_contato",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.91,
      teste: () =>
        /\b(?:cnpj|endereco\s+da\s+empresa|nao\s+conheco\s+a\s+empresa|nunca\s+ouvi\s+falar|quem\s+e\s+capital|trabalha\w*\s+(?:no|para\s+o|direto\s+no)\s+santander|e\s+do\s+santander|de\s+onde.{0,24}(?:tiraram|tirou|conseguiram|conseguiu|pegaram|pegou).{0,18}(?:numero|contato|telefone|whatsapp)|como.{0,20}(?:acharam|achou|conseguiram|conseguiu).{0,18}(?:numero|contato|telefone)|quem\s+e\s*(?:voce)?|quem\s+esta\s+falando|quem\s+fala)\b/.test(s),
    },
    {
      categoria: "receio_documentos",
      duvidaPrincipal: "protecao_documental_e_lgpd",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: true,
      confianca: 0.92,
      teste: () =>
        /\b(?:nao\s+(?:quero|vou)\s+(?:passar|mandar|enviar).{0,25}(?:documento|foto|rg|cnh|cpf|contracheque|holerite)|nao\s+passo\s+documento|medo\s+de\s+mandar\s+(?:documento|foto|cpf)|pra\s+que\s+(?:precisa\s+de\s+)?(?:documento|foto|rg|cnh))\b/.test(s),
    },
    {
      categoria: "comparacao_proposta_banco",
      duvidaPrincipal: "diferenca_frente_a_proposta_do_banco",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.89,
      teste: () =>
        /\b(?:vou\s+(?:ver|olhar|verificar|conferir|checar).{0,22}(?:no|com\s+o|direto\s+no)\s+banco|meu\s+banco\s+(?:me\s+)?(?:ofereceu|mandou|fez|disse)|gerente\s+do\s+banco|no\s+app\s+do\s+banco\s+esta|outra\s+financeira\s+me\s+ofereceu)\b/.test(s),
    },
    {
      categoria: "questionamento_remuneracao",
      duvidaPrincipal: "custo_e_prestacao_de_servico",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.92,
      teste: () =>
        /\b(?:por\s*que\s+(?:voces\s+)?cobram|qual\s+(?:a\s+)?(?:taxa|comissao|remuneracao)\s+de\s+voces|quanto\s+voces\s+ganham|vou\s+pagar\s+alguma|pago\s+antes|tem\s+custo|custa\s+alguma|boleto\s+antes|prestacao\s+de\s+servico|totalmente\s+gratuit|e\s+de\s+graca|cobra\s+40%|ps\s+de\s+voces)\b/.test(s),
    },
    {
      categoria: "preocupacao_prazo",
      duvidaPrincipal: "impacto_no_prazo_e_custo_total",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.91,
      teste: () =>
        /\b(?:aumenta\w*\s+(?:o\s+|meu\s+)?prazo|prazo[\s,]+(?:tambem\s+)?aumenta|vai\s+(?:aumentar|esticar|alongar)\s+(?:o\s+|meu\s+)?prazo|mais\s+tempo\s+pagando|voltar?\s+(?:para\s+|a\s+)?120|quantos\s+meses\s+(?:a\s+mais|fica)|aumentar\s+minha\s+divida|nao\s+quero\s+mais\s+divida)\b/.test(s),
    },
    {
      categoria: "duvida_aumento_parcela",
      duvidaPrincipal: "impacto_na_parcela_mensal",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.91,
      teste: () =>
        /\b(?:aumenta\w*\s+(?:a\s+|minha\s+)?parcela|parcela[\s,]+(?:vai\s+)?aumenta|desconta\s+mais|desconto\s+adicional|segunda\s+parcela|mesma\s+parcela|outro\s+emprestimo|parcela\s+nova|aumenta\s+o\s+desconto)\b/.test(s),
    },
    {
      categoria: "interesse_reduzir_parcela",
      duvidaPrincipal: "reduzir_valor_mensal_da_parcela",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.88,
      teste: () =>
        /\b(?:baixar|diminuir|reduzir|aliviar)\s+(?:a\s+|minha\s+|o\s+valor\s+da\s+)?(?:parcela|prestacao|desconto)\b/.test(s),
    },
    {
      categoria: "interesse_obter_valor",
      duvidaPrincipal: "saber_valor_liquido_disponivel",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.88,
      teste: () =>
        /\b(?:quanto\s+(?:realmente\s+)?(?:sobra|libera|fica|da\s+pra\s+tirar|recebo)|preciso\s+de\s+(?:um\s+)?(?:dinheiro|valor|troco)|quero\s+(?:ver\s+)?(?:o\s+)?troco|libera\s+algum\s+valor)\b/.test(s),
    },
    {
      categoria: "consultar_familiares",
      duvidaPrincipal: "decisao_compartilhada_com_familia",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.9,
      teste: () =>
        !vocativoFamiliar &&
        /\b(?:marido|esposa|conjuge|familia|conversar\s+com\s+(?:o\s+|a\s+)?(?:meu\s+|minha\s+)?filh[oa]|falar\s+com\s+(?:o\s+|a\s+)?(?:meu\s+|minha\s+)?filh[oa]|decidir\s+em\s+casa)\b/.test(s),
    },
    {
      categoria: "tempo_para_pensar",
      duvidaPrincipal: "necessidade_de_tempo_sem_pressao",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.89,
      teste: () =>
        /\b(?:quero\s+pensar|vou\s+pensar|preciso\s+pensar|depois\s+eu\s+vejo|me\s+da\s+um\s+tempo|ver\s+com\s+calma|te\s+retorno\s+depois|agora\s+estou\s+ocupad|falamos\s+depois)\b/.test(s),
    },
    {
      categoria: "dificuldade_entender",
      duvidaPrincipal: "simplificacao_conceitual",
      permiteInsistir: false,
      exigeRespeitoRecusa: false,
      exigeHumano: false,
      confianca: 0.9,
      teste: () =>
        /\b(?:nao\s+entendi|explica\s+(?:melhor|mais\s+simples|direito|devagar)|como\s+assim|nao\s+ficou\s+claro|confus[oa]|complicad[oa]|nao\s+compreendi)\b/.test(s),
    },
  ];

  for (const r of regras) {
    if (r.teste()) {
      return {
        categoria: r.categoria,
        subcategoria: ironiaDetectada ? "ironia_ou_cetismo" : null,
        duvidaPrincipal: r.duvidaPrincipal,
        confianca: r.confianca,
        permiteInsistir: r.permiteInsistir,
        exigeRespeitoRecusa: r.exigeRespeitoRecusa,
        exigeHumano: r.exigeHumano,
        ironiaDetectada,
        vocativoFamiliarIgnorado: vocativoFamiliar,
        evidencias: [`normalizado:${s.slice(0, 80)}`],
      };
    }
  }

  return null;
}

export const CATEGORIAS_OBJECAO_ESPECIALISTA = Object.freeze([
  "medo_golpe",
  "desconfianca_empresa",
  "receio_documentos",
  "duvida_aumento_parcela",
  "preocupacao_prazo",
  "questionamento_remuneracao",
  "comparacao_proposta_banco",
  "experiencia_negativa_anterior",
  "dificuldade_entender",
  "interesse_reduzir_parcela",
  "interesse_obter_valor",
  "consultar_familiares",
  "tempo_para_pensar",
  "recusa_encerramento",
  "opt_out",
  "pedido_humano",
  "ja_paguei_metade_recomecar",
  "vantagem_com_ps_40",
  "resolver_sozinho_banco",
  "quero_diminuir_parcela_nao_dinheiro",
  "taxa_diminui_prazo_aumenta",
  "nao_fechar_fico_devendo",
  "quanto_pago_total_fim",
  "oferecendo_dinheiro_ou_aumentando_divida",
  "quase_terminando_pagar",
  "valor_muito_baixo",
  "preciso_valor_maior",
  "isso_e_refinanciamento",
  "outra_empresa_ofereceu_mais",
  "ocupado_agora",
  "deixar_outro_mes",
  "quero_cancelar",
  "nao_quero_usar_margem",
  "quero_entender_contrato",
  "por_que_120_e_144",
]);

/**
 * Catálogo completo e auditável das 25 objeções da entrevista com Ryan (Seção 4).
 */
export const CATALOGO_25_OBJECOES = Object.freeze([
  { numero: 1, id: "tempo_para_pensar", titulo: "Vou pensar", duvidaPrincipal: "necessidade_de_tempo_sem_pressao", estrategiasResposta: ["confirmar_entendimento", "encerrar_respeitosamente"], adaptacaoPerfil: "Tom calmo e zero urgência artificial.", criterioEncerramento: "Respeita se o cliente não concordar com retorno.", criterioEncaminhamentoHumano: "Se pedir dúvida complexa ou revisão personalizada.", permiteInsistir: false, elegivelFollowUpAdiamento: true },
  { numero: 2, id: "consultar_familiares", titulo: "Vou conversar com meu marido ou esposa", duvidaPrincipal: "decisao_compartilhada_com_familia", estrategiasResposta: ["confirmar_entendimento", "responder_duvida_direta"], adaptacaoPerfil: "Apoia decisão em família; resume prós/contras se pedido.", criterioEncerramento: "Pausa até retorno do cliente ou data combinada.", criterioEncaminhamentoHumano: "Se quiser ligação explicativa para o casal.", permiteInsistir: false, elegivelFollowUpAdiamento: true },
  { numero: 3, id: "medo_golpe", titulo: "Tenho medo de golpe", duvidaPrincipal: "seguranca_contra_fraude", estrategiasResposta: ["responder_duvida_direta", "encaminhar_humano"], adaptacaoPerfil: "Valida cautela, zero senha/Pix adiantado, link oficial do banco.", criterioEncerramento: "Se desconfiança persistir após explicação.", criterioEncaminhamentoHumano: "Se quiser falar com Ryan ou confirmar canal.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 4, id: "desconfianca_empresa", titulo: "Não conheço sua empresa", duvidaPrincipal: "legitimidade_e_origem_do_contato", estrategiasResposta: ["responder_abertura_contextual", "responder_duvida_direta"], adaptacaoPerfil: "Explica Capital Cred como correspondente independente (sem afirmar parceria oficial sem prova).", criterioEncerramento: "Se cliente pedir para encerrar.", criterioEncaminhamentoHumano: "Se pedir CNPJ/endereço ainda não homologado.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 5, id: "origem_numero", titulo: "Como conseguiram meu número?", duvidaPrincipal: "origem_do_contato_lgpd", estrategiasResposta: ["responder_abertura_contextual", "encerrar_respeitosamente"], adaptacaoPerfil: "Transparência sobre base comercial e saída imediata.", criterioEncerramento: "Opt-out imediato se solicitar.", criterioEncaminhamentoHumano: "Se questionar jurídico/LGPD formal.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 6, id: "quase_terminando_pagar", titulo: "Estou quase terminando de pagar", duvidaPrincipal: "comparar_quitacao_vs_reinicio_prazo", estrategiasResposta: ["comparar_condicoes", "encerrar_respeitosamente"], adaptacaoPerfil: "Compara saldo/parcelas restantes com novo prazo; nunca trata parcela paga como dinheiro recuperado.", criterioEncerramento: "Recomenda manter contrato atual quando não compensar.", criterioEncaminhamentoHumano: "Se cliente pedir cálculo comparativo detalhado.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 7, id: "ja_paguei_metade_recomecar", titulo: "Não quero começar tudo novamente", duvidaPrincipal: "por_que_recomecar", estrategiasResposta: ["comparar_condicoes", "responder_duvida_direta"], adaptacaoPerfil: "Assume honestamente que recomeçar prazo pode não valer a pena.", criterioEncerramento: "Encerra respeitosamente se não quiser estender prazo.", criterioEncaminhamentoHumano: "Para conferência de opção sem alongar.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 8, id: "preocupacao_prazo", titulo: "O prazo é muito longo", duvidaPrincipal: "impacto_no_prazo_e_custo_total", estrategiasResposta: ["comparar_condicoes", "responder_duvida_direta"], adaptacaoPerfil: "Mostra prazo 120 vs 144 aberto e impacto no custo total.", criterioEncerramento: "Se cliente priorizar quitação rápida.", criterioEncaminhamentoHumano: "Se pedir simulação alternativa fora do padrão.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 9, id: "valor_muito_baixo", titulo: "Achei o valor muito baixo", duvidaPrincipal: "alternativas_valor_liberado", estrategiasResposta: ["comparar_condicoes", "analisar_e_apresentar_proposta"], adaptacaoPerfil: "Mostra alternativas reais da simulação (120 vs 144); nunca inventa valor.", criterioEncerramento: "Respeita se valor não atender necessidade.", criterioEncaminhamentoHumano: "Para Ryan revisar viabilidade.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 10, id: "preciso_valor_maior", titulo: "Preciso de um valor maior", duvidaPrincipal: "opcoes_120_144_e_autorizacao_margem", estrategiasResposta: ["comparar_condicoes", "encaminhar_humano"], adaptacaoPerfil: "Compara 120x/144x e pede autorização explícita antes de considerar margem.", criterioEncerramento: "Se não houver opção sem aumentar endividamento.", criterioEncaminhamentoHumano: "Se cliente autorizar avaliar margem adicional.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 11, id: "duvida_aumento_parcela", titulo: "A parcela vai aumentar?", duvidaPrincipal: "impacto_na_parcela_mensal", estrategiasResposta: ["responder_duvida_direta", "comparar_condicoes"], adaptacaoPerfil: "Nunca garante que não aumenta sem simulação confirmada.", criterioEncerramento: "Aguarda autorização ou encerra.", criterioEncaminhamentoHumano: "Se houver divergência na parcela da simulação.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 12, id: "isso_e_refinanciamento", titulo: "Isso é refinanciamento?", duvidaPrincipal: "definicao_refinanciamento_e_prazo", estrategiasResposta: ["simplificar_explicacao", "explicar_com_exemplo"], adaptacaoPerfil: "Confirma de forma direta, explica revisão de taxa (1,40% a.m. só se confirmada) e possível extensão.", criterioEncerramento: "Se cliente não aceitar refinanciamento.", criterioEncaminhamentoHumano: "Para dúvidas contratuais específicas.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 13, id: "quanto_pago_total_fim", titulo: "Quanto vou pagar no total?", duvidaPrincipal: "custo_total", estrategiasResposta: ["comparar_condicoes", "responder_duvida_direta"], adaptacaoPerfil: "Mostra parcela × prazo, bruto, 60% líquido, 40% repasse e CET quando disponível.", criterioEncerramento: "Sem ocultar custo total.", criterioEncaminhamentoHumano: "Se CET/custo total não vier completo da simulação.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 14, id: "questionamento_remuneracao", titulo: "Existe alguma cobrança?", duvidaPrincipal: "custo_e_prestacao_de_servico", estrategiasResposta: ["comparar_condicoes", "encaminhar_humano"], adaptacaoPerfil: "Consulta inicial sem pagamento adiantado; fechamento com 60% cliente / 40% repasse informado pela empresa.", criterioEncerramento: "Se cliente recusar o repasse.", criterioEncaminhamentoHumano: "Dúvidas detalhadas sobre remuneração encaminhadas ao gerente.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 15, id: "resolver_sozinho_banco", titulo: "Prefiro fazer diretamente pelo banco", duvidaPrincipal: "resolver_sozinho_banco", estrategiasResposta: ["confirmar_entendimento", "comparar_condicoes"], adaptacaoPerfil: "Reconhece o direito de procurar o banco direto, sem desqualificar.", criterioEncerramento: "Encerra deixando porta aberta para comparar.", criterioEncaminhamentoHumano: "Somente se cliente pedir auxílio comparativo.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 16, id: "outra_empresa_ofereceu_mais", titulo: "Outra empresa ofereceu mais", duvidaPrincipal: "comparacao_concorrente_custo_liquido", estrategiasResposta: ["comparar_condicoes", "confirmar_entendimento"], adaptacaoPerfil: "Orienta comparar valor líquido final, prazo, parcela e custo total lado a lado.", criterioEncerramento: "Respeita se cliente optar pelo concorrente.", criterioEncaminhamentoHumano: "Para Ryan revisar proposta concorrente se cliente compartilhar.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 17, id: "receio_documentos", titulo: "Não quero mandar documentos", duvidaPrincipal: "protecao_documental_e_lgpd", estrategiasResposta: ["encaminhar_humano", "encerrar_respeitosamente"], adaptacaoPerfil: "Respeita imediatamente; nunca insiste no envio pelo WhatsApp.", criterioEncerramento: "Pausa automação e aguarda Ryan.", criterioEncaminhamentoHumano: "Obrigatório imediato.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 18, id: "ocupado_agora", titulo: "Estou ocupado agora", duvidaPrincipal: "disponibilidade_horario_cliente", estrategiasResposta: ["confirmar_entendimento", "encerrar_respeitosamente"], adaptacaoPerfil: "Resposta curtíssima respeitando o tempo; pergunta melhor horário.", criterioEncerramento: "Pausa até horário combinado ou follow-up permitido.", criterioEncaminhamentoHumano: "Não exige.", permiteInsistir: false, elegivelFollowUpAdiamento: true },
  { numero: 19, id: "deixar_outro_mes", titulo: "Vou deixar para outro mês", duvidaPrincipal: "adiamento_para_proximo_mes", estrategiasResposta: ["confirmar_entendimento", "encerrar_respeitosamente"], adaptacaoPerfil: "Respeita planejamento mensal; zero escassez inventada.", criterioEncerramento: "Agenda retorno apenas se cliente concordar.", criterioEncaminhamentoHumano: "Não exige.", permiteInsistir: false, elegivelFollowUpAdiamento: true },
  { numero: 20, id: "recusa_encerramento", titulo: "Não tenho interesse", duvidaPrincipal: "encerramento_solicitado", estrategiasResposta: ["encerrar_respeitosamente"], adaptacaoPerfil: "Educado, breve e definitivo.", criterioEncerramento: "Encerramento imediato.", criterioEncaminhamentoHumano: "Não.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 21, id: "pedido_humano", titulo: "Quero falar com uma pessoa", duvidaPrincipal: "atendimento_humano_solicitado", estrategiasResposta: ["encaminhar_humano"], adaptacaoPerfil: "Pausa automação imediatamente.", criterioEncerramento: "Sinaliza fila humana do Ryan.", criterioEncaminhamentoHumano: "Obrigatório imediato.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 22, id: "quero_cancelar", titulo: "Quero cancelar", duvidaPrincipal: "cancelamento_imediato_sem_insistencia", estrategiasResposta: ["encerrar_respeitosamente"], adaptacaoPerfil: "Interrompe fluxo e cancela agendamentos sem insistência.", criterioEncerramento: "Imediato + cancela follow-ups.", criterioEncaminhamentoHumano: "Se já houver proposta formalizada em andamento no banco.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 23, id: "nao_quero_usar_margem", titulo: "Não quero utilizar minha margem", duvidaPrincipal: "respeito_nao_uso_margem_adicional", estrategiasResposta: ["responder_duvida_direta", "confirmar_entendimento"], adaptacaoPerfil: "Garante que margem adicional nunca é usada sem autorização específica.", criterioEncerramento: "Bloqueia flag autorizacaoUsoMargem.", criterioEncaminhamentoHumano: "Se precisar confirmar impacto na margem.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 24, id: "quero_entender_contrato", titulo: "Quero entender o contrato", duvidaPrincipal: "explicacao_clara_contrato", estrategiasResposta: ["simplificar_explicacao", "explicar_com_exemplo"], adaptacaoPerfil: "Explica em linguagem simples: saldo, parcela, prazo restante, taxa e novo contrato.", criterioEncerramento: "Não avança até dúvida sanada.", criterioEncaminhamentoHumano: "Para cláusulas específicas não disponíveis no resumo.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
  { numero: 25, id: "por_que_120_e_144", titulo: "Por que existem 120 e 144 parcelas?", duvidaPrincipal: "diferenca_prazos_120_e_144_meses", estrategiasResposta: ["comparar_condicoes", "simplificar_explicacao"], adaptacaoPerfil: "Explica que são opções de prazo da simulação: prazo maior pode alterar valor liberado, mas aumenta o tempo pagando e o custo total.", criterioEncerramento: "Mostra prós e contras sem induzir o maior prazo.", criterioEncaminhamentoHumano: "Para cálculo personalizado com CET completo.", permiteInsistir: false, elegivelFollowUpAdiamento: false },
]);
