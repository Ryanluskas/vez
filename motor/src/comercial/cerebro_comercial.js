/*
  ============================================================================
  CÉREBRO COMERCIAL (CAMADAS 1 E 2) + MOTOR DE OBJEÇÕES — MISSÃO 04.1

  Separa integralmente DECISÃO COMERCIAL (determinística) de REDAÇÃO (IA ou
  compositor contextual). Responde às 10 perguntas obrigatórias antes de cada
  mensagem e cobre todas as 18 objeções/perguntas reais da operação.
  ============================================================================
*/

import {
  agruparMensagensConsecutivas,
  corrigirErrosDigitacao,
  identificarMultiplasIntencoes,
} from "../conversacional/inteligencia.js";
import {
  interpretarIntencaoContextual,
  classificarFinalidadePergunta,
} from "../conversacional/interpretador_contextual.js";
import { analisarObjecaoSemantica } from "../sales_intelligence/especialista_objecoes.js";
import { compreenderMensagemSemantica } from "../sales_intelligence/compreensao_semantica.js";
import { detectarSinalFechamento } from "../sales_intelligence/motor_fechamento.js";

function norm(texto = "") {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const MAPA_OBJECOES = Object.freeze({
  opt_out: {
    acao: "encerrar_opt_out",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Tudo bem, já tirei seu contato da lista e não vamos mais mandar mensagem por aqui.",
    ],
  },
  falar_humano: {
    acao: "escalar_ryan",
    chamarRyan: true,
    pedirSimulacao: false,
    respostas: [
      "Claro, já pausei a etapa automática e sinalizei sua conversa pro Ryan te responder diretamente.",
      "Sem problema. Deixei seu atendimento separado pro Ryan continuar com você por aqui.",
      "Beleza, vou encaminhar direto pro Ryan assumir sua conversa.",
    ],
  },
  sem_interesse: {
    acao: "respeitar_recusa",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Tudo bem, respeito sua decisão. Obrigado por avisar e fico à disposição se precisar algum dia.",
      "Tranquilo, sem insistência nenhuma. Vou encerrar por aqui, obrigado pela atenção.",
      "Certo, anotado. Se em algum momento quiser conversar de novo, é só chamar.",
    ],
  },
  quem_e: {
    acao: "apresentar_atendimento",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Trabalhamos com análise de contratos consignados. Quer que eu explique o motivo do contato?",
      "É o atendimento automatizado do Ryan, consultor financeiro da Capital Cred. Olhamos possibilidades de revisão no consignado. Posso te resumir em duas linhas?",
      "Você fala com a etapa automatizada do atendimento do Ryan, na Capital Cred. Se preferir falar direto com ele, só me avisar.",
    ],
  },
  origem_numero: {
    acao: "explicar_origem_numero",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Seu telefone veio de uma base de contato comercial da Capital Cred. Se preferir não receber mensagens por aqui, é só avisar que eu descadastro agora.",
      "Esse contato está em uma lista de campanha comercial da Capital Cred. Caso queira sair da lista, paro imediatamente.",
      "Seu número consta numa lista de acompanhamento da Capital Cred. Se não quiser seguir, basta pedir pra remover.",
    ],
  },
  golpe: {
    acao: "esclarecer_seguranca",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Você faz certo em checar. Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura só acontece pelo link oficial do banco com biometria facial.",
      "Cuidado hoje em dia é essencial. Nunca cobramos valor antecipado nem pedimos senha, e você pode conferir tudo direto no aplicativo oficial do banco antes de aceitar.",
      "Sem problema desconfiar. Nosso processo não pede senha nem pagamento antes de simular, e a formalização final é feita apenas no canal oficial do banco.",
    ],
  },
  trabalha_santander: {
    acao: "esclarecer_correspondente",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Não somos funcionários diretos do Santander. A Capital Cred atua como correspondente bancário, analisando contratos consignados e encaminhando a formalização pelos canais oficiais do banco.",
      "Pra deixar bem claro: não somos o próprio banco. A Capital Cred é correspondente bancário especializada em revisão de consignado, e a assinatura final acontece direto no canal oficial do Santander.",
      "A Capital Cred não é agência direta do Santander, e sim correspondente bancário. Todo contrato oficial continua sendo conferido e formalizado direto com o banco.",
    ],
  },
  vai_pagar: {
    acao: "explicar_custo_ps",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Não há cobrança antecipada pra fazer a consulta. Se você decidir fechar uma operação de redução, existe a prestação de serviço já discriminada por escrito antes de assinar.",
      "Você não paga nada antes de simular. Quando há fechamento numa redução, a remuneração do serviço vem separada na proposta completa, junto do valor bruto e do líquido.",
      "Zero pagamento adiantado pra olhar as opções. Só existe remuneração de serviço se você aprovar e fechar a proposta depois de ver todos os números discriminados.",
    ],
  },
  porque_cobram: {
    acao: "explicar_motivo_ps",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "A prestação de serviço remunera o trabalho de análise, comparação das condições e acompanhamento até a formalização. Tudo aparece discriminado antes de você decidir.",
      "Esse valor cobre a consultoria e condução do processo com o banco. A gente mostra bruto, remuneração do serviço e líquido separados, sem custo escondido.",
      "A remuneração é pela consultoria e acompanhamento completo da operação. Nada é cobrado adiantado e os valores sempre ficam claros antes da confirmação.",
    ],
  },
  aumenta_parcela: {
    acao: "esclarecer_parcela",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "A ideia não é somar outra parcela por cima do que você já paga. A simulação permite comparar as parcelas e só avançamos se a condição fizer sentido pra você.",
      "Não é um novo desconto somado ao atual. Na análise conferimos se a parcela se mantém ou melhora, mas valor exato só sai depois da simulação oficial.",
      "A revisão avalia o contrato que você já tem, sem criar uma segunda parcela separada. Só dá pra cravar números depois que o banco retornar a análise.",
    ],
  },
  aumenta_prazo: {
    acao: "esclarecer_prazo",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Pode aumentar o prazo dependendo da opção, e por isso nunca escondemos isso. Na simulação te mostramos o prazo total e as alternativas disponíveis pra você avaliar com calma.",
      "Dependendo do refinanciamento, o prazo total pode se estender mesmo mantendo a parcela mensal. Você vê o prazo completo e o custo total antes de aceitar qualquer coisa.",
      "Boa pergunta: manter a parcela mensal não quer dizer que o prazo ficou igual. Sempre mostramos prazo e custo total abertos pra você comparar antes de decidir.",
    ],
  },
  quanto_sobra: {
    acao: "explicar_falta_simulacao",
    chamarRyan: false,
    pedirSimulacao: true,
    respostas: [
      "Não estimo valor sem a simulação oficial porque cada contrato dá um retorno diferente no banco. Quando quiser conferir o número real, me diz se autoriza pedir a análise.",
      "Só consigo informar quanto realmente sobra depois que o banco retornar os dados do seu contrato. Se quiser verificar o valor real, posso solicitar a simulação.",
      "Pra não chutar número errado, só passamos o líquido exato após a simulação oficial, já separado da remuneração do serviço.",
    ],
  },
  quero_pensar: {
    acao: "respeitar_tempo",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Tranquilo, pode pensar no seu tempo. Não tem pressa nenhuma aqui, quando quiser retomar é só mandar mensagem.",
      "Sem problema, olha com calma. Se surgir alguma dúvida nesse meio-tempo, estou por aqui.",
      "Fica à vontade pra analisar sem pressão. Quando decidir, só me dar um toque.",
    ],
  },
  conversar_familia: {
    acao: "respeitar_familia",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Faz todo sentido conversar com a família antes de decidir. Quando vocês conversarem e quiserem tirar alguma dúvida, só chamar por aqui.",
      "Ótima escolha decidir junto com calma. Se precisar que eu explique algum ponto pra vocês dois depois, é só avisar.",
      "Tranquilo demais. Conversa com calma e, se surgirem dúvidas, me chama quando quiser.",
    ],
  },
  verificar_no_banco: {
    acao: "apoiar_verificacao_banco",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Pode verificar direto no seu banco, inclusive é o mais seguro. Se depois quiser comparar o que apareceu lá com uma análise nossa, estou por aqui.",
      "Super válido conferir direto com o banco primeiro. Nunca vamos te impedir de checar sua própria conta e seus contratos.",
      "Faz muito bem em confirmar lá direto. Quando terminar de olhar, se quiser conversar ou comparar condições, me chama.",
    ],
  },
  recusa_documentos: {
    acao: "respeitar_recusa_documento",
    chamarRyan: true,
    pedirSimulacao: false,
    respostas: [
      "Respeito totalmente não querer mandar documento por aqui. Deixei sinalizado pro Ryan ver com você qual é o canal mais confortável, sem pressão.",
      "Tudo bem, não precisa mandar nada agora. Sinalizei sua preferência pro Ryan falar com você sobre alternativas seguras.",
    ],
  },
  ja_fiz_antes: {
    acao: "verificar_historico_cliente",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Entendi, às vezes mesmo quem já fez antes tem contratos em momentos diferentes — ou não vale mexer agora. Se quiser só conferir sem compromisso, me avisa.",
      "Certo! Se foi recente pode nem compensar mexer mesmo. Caso queira que a gente confira se há algo novo ou prefira deixar como está, você decide.",
    ],
  },
  nao_aumentar_divida: {
    acao: "esclarecer_impacto_divida",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Faz sentido não querer aumentar dívida. Antes de qualquer aceite, você analisa prazo, parcela e custo total juntos pra ver se realmente compensa.",
      "A preocupação é justa: alongar prazo pode aumentar o total pago no fim. Por isso a gente mostra todas as condições abertas antes de você escolher qualquer opção.",
    ],
  },
  interesse_com_medo: {
    acao: "acolher_medo_sem_pressao",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "É normal ter interesse e receio ao mesmo tempo. Podemos ir bem devagar: primeiro tiro todas as suas dúvidas por aqui, sem pedir documento nem fechar nada.",
      "Sem pressa nenhuma. Você não precisa confiar no escuro — pergunte o que quiser sobre segurança, prazo ou custos, e só avançamos se você ficar tranquilo.",
    ],
  },
  nao_entendi: {
    acao: "reformular_explicacao",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "Deixa eu falar bem mais simples: a gente olha o contrato consignado que você já paga hoje e compara com o que o banco tem agora. Se não melhorar de verdade, a gente não recomenda fechar.",
      "Vou explicar de outro jeito: não é sair fazendo dívida nova. É uma conferência do contrato atual pra ver se existe troca de condição mais vantajosa. Você vê tudo escrito antes de aceitar.",
      "Resumindo numa frase: comparamos o seu contrato atual no banco e te mostramos as opções reais, com prazo e custos, só pra você decidir se vale a pena.",
    ],
  },
  explicacao_conceitual: {
    acao: "explicar_consultoria",
    chamarRyan: false,
    pedirSimulacao: false,
    respostas: [
      "A gente analisa seu contrato consignado atual pra ver se existe condição melhor no banco. Você confere tudo por escrito antes de decidir qualquer coisa.",
      "Trabalhamos com revisão e portabilidade de crédito consignado. Comparamos as opções disponíveis e só seguimos se fizer sentido pra você.",
      "O foco é revisar o contrato consignado que você já mantém hoje, buscando redução de taxa ou outra alternativa viável pelo banco, sempre com transparência total.",
    ],
  },
});

function detectarObjecaoOuDuvida(textoNorm, intencoesMultiplas = []) {
  if (/\b(?:nao quero mais receber|descadastr|pare de mandar|me tira da lista|stop)\b/.test(textoNorm) || intencoesMultiplas.includes("opt_out")) return "opt_out";
  if (/\b(?:falar\s+(?:direto\s+)?com\s+(?:o\s+)?ryan|falar\s+(?:direto\s+)?com\s+(?:uma\s+)?pessoa|atendente\s+humano|humano\s+de\s+verdade|chama\s+o\s+ryan)\b/.test(textoNorm) || intencoesMultiplas.includes("pedido_humano")) return "falar_humano";
  if (/\b(?:nao tenho interesse|nao quero|deixa quieto|agora nao|nao vou fazer)\b/.test(textoNorm) && !/\b(?:nao quero (?:aumentar|passar|mandar|fazer outro))\b/.test(textoNorm)) return "sem_interesse";
  if (/\b(?:nao quero (?:passar|mandar|enviar).{0,20}(?:doc|foto|rg|cnh|contracheque)|nao passo documento)\b/.test(textoNorm)) return "recusa_documentos";
  if (/\b(?:vou verificar|vou olhar|vou conferir).{0,25}(?:no|com o|direto no) banco\b/.test(textoNorm)) return "verificar_no_banco";
  if (/\b(?:marido|esposa|familia|conversar com (?:o |a )?(?:meu |minha )?filh[oa]|falar com (?:o |a )?(?:meu |minha )?filh[oa]|conjuge)\b/.test(textoNorm)) return "conversar_familia";
  if (/\b(?:quero pensar|vou pensar|preciso pensar|depois eu vejo)\b/.test(textoNorm)) return "quero_pensar";
  if (/\b(?:ja fiz isso|ja fiz antes|fiz ha pouco|ja refinanciei)\b/.test(textoNorm)) return "ja_fiz_antes";
  if (/\b(?:nao quero aumentar|aumentar minha divida|nao quero mais divida|nao quero outro emprestimo)\b/.test(textoNorm)) return "nao_aumentar_divida";
  if (/\b(?:tenho interesse.{0,25}medo|medo.{0,25}interesse|quero ver.{0,20}receio)\b/.test(textoNorm)) return "interesse_com_medo";
  if (/\b(?:trabalha(?:m)? no santander|e do santander|voce e do banco|voce e o santander)\b/.test(textoNorm)) return "trabalha_santander";
  if (/\b(?:golpe|fraude|estelionato|nao confio|isso e seguro|cnpj)\b/.test(textoNorm)) return "golpe";
  if (/\b(?:de onde|como).{0,20}(?:consegui|tir\w*|peg\w*).{0,15}(?:numero|contato|telefone|zap)\b/.test(textoNorm)) return "origem_numero";
  if (/\b(?:quem e|quem fala|quem esta falando|voce e robo|e robo ou pessoa)\b/.test(textoNorm)) return "quem_e";
  if (/\b(?:por que|pq|porque).{0,20}(?:cobram|cobra|esse valor|ps|honorario)\b/.test(textoNorm)) return "porque_cobram";
  if (/\b(?:vou pagar|tem custo|custa alguma|cobra alguma|pago antes|pix antes|boleto antes)\b/.test(textoNorm)) return "vai_pagar";
  if (/\b(?:aumenta(?:r)? (?:meu )?prazo|prazo[\s,]+aumenta|pagar mais tempo|mais parcelas|quantos meses)\b/.test(textoNorm)) return "aumenta_prazo";
  if (/\b(?:aumenta(?:r)? (?:minha )?parcela|parcela[\s,]+aumenta|vai descontar mais|mesma parcela|desconto adicional)\b/.test(textoNorm)) return "aumenta_parcela";
  if (/\b(?:quanto (?:realmente )?sobra|quanto libera|qual (?:o )?valor|quanto fica)\b/.test(textoNorm)) return "quanto_sobra";
  if (/\b(?:nao entendi|explica melhor|nao entendi nada|como assim|me explica melhor)\b/.test(textoNorm)) return "nao_entendi";

  // Camada semântica contextual (contrações BR, Damerau-Levenshtein, vocativos, protótipos)
  const sem = compreenderMensagemSemantica(textoNorm);
  if (sem?.intencaoSemantica && sem.intencaoSemantica !== "indefinida" && sem.confianca >= 0.45) {
    const mapaSem = {
      opt_out: "opt_out",
      pedido_humano: "falar_humano",
      recusa_encerramento: "sem_interesse",
      produto_nao_autorizado: "produto_nao_autorizado",
      garantia_aprovacao: "garantia_aprovacao",
      gratuidade_ou_ps: "vai_pagar",
      medo_golpe: "golpe",
      origem_numero: "origem_numero",
      trabalha_santander: "trabalha_santander",
      identidade_quem_e: "quem_e",
      receio_documentos: "recusa_documentos",
      comparacao_proposta_banco: "verificar_no_banco",
      experiencia_negativa_anterior: "golpe",
      preocupacao_prazo: "aumenta_prazo",
      duvida_aumento_parcela: "aumenta_parcela",
      interesse_obter_valor: "quanto_sobra",
      consultar_familiares: "conversar_familia",
      tempo_para_pensar: "quero_pensar",
      dificuldade_entender: "nao_entendi",
      motivo_contato: "motivo_contato",
    };
    if (mapaSem[sem.intencaoSemantica]) return mapaSem[sem.intencaoSemantica];
  }
  return null;
}

/**
 * Responde deterministicamente às 10 perguntas do planejador comercial antes
 * de gerar qualquer resposta (Camada 1 + Camada 2).
 */
export function planejarAtendimento({
  mensagem = "",
  mensagensRajada = null,
  conversa = {},
  memoria = {},
  historico = [],
} = {}) {
  const agrupado = mensagensRajada?.length
    ? agruparMensagensConsecutivas(mensagensRajada)
    : agruparMensagensConsecutivas([mensagem]);
  const textoCorrigido = corrigirErrosDigitacao(agrupado.textoAgrupado);
  const textoNorm = norm(textoCorrigido);
  const intencoesMultiplas = identificarMultiplasIntencoes(agrupado.textoAgrupado, { corrigido: textoCorrigido });

  const ultimaPergunta =
    memoria?.ultima_pergunta_agente ||
    memoria?.perguntado?._ultima_pergunta_agente ||
    "";
  const finalidadeUltima =
    memoria?.ultima_pergunta_finalidade ||
    classificarFinalidadePergunta(ultimaPergunta);

  const interpretacao = interpretarIntencaoContextual({
    texto: textoCorrigido,
    ultimaPergunta,
    finalidadeUltimaPergunta: finalidadeUltima,
    mensagemCitada: agrupado.mensagemCitada || "",
    estado: conversa,
    memoria,
  });

  const compreensaoSemantica = compreenderMensagemSemantica(agrupado.textoAgrupado);
  const objecao = detectarObjecaoOuDuvida(textoNorm, intencoesMultiplas);
  const perguntaOriginalTipo = objecao || (compreensaoSemantica.intencaoSemantica !== "indefinida" ? compreensaoSemantica.intencaoSemantica : null);
  const jaSabe = [];
  if (memoria?.nome) jaSabe.push(`nome:${memoria.nome}`);
  if (memoria?.banco) jaSabe.push(`banco:${memoria.banco}`);
  if (memoria?.convenio) jaSabe.push(`convenio:${memoria.convenio}`);
  if (memoria?.objetivo) jaSabe.push(`objetivo:${memoria.objetivo}`);

  const jaSeApresentou = (Array.isArray(historico) ? historico : []).some(
    (h) => h && (h.direcao === "enviada" || h.lado === "vez") && /atendimento automatizado do ryan/i.test(String(h.texto || ""))
  );

  const perguntas = [];
  if (agrupado.mensagensOriginais.length > 1) {
    perguntas.push(...agrupado.mensagensOriginais.filter((m) => m.includes("?") || m.length >= 6));
  } else if (textoCorrigido.includes("?")) {
    perguntas.push(textoCorrigido);
  }

  const naoEntendeu = objecao === "nao_entendi" || intencoesMultiplas.includes("como_funciona");
  const reformularExplicacao = objecao === "nao_entendi";

  const humanaAtiva = Boolean(conversa?.so_voce === true || conversa?.estagio === "aguardando_voce");
  const optOutAtivo = Boolean(conversa?.opt_out === true || objecao === "opt_out");
  const chamarRyan =
    Boolean(objecao && MAPA_OBJECOES[objecao]?.chamarRyan) ||
    interpretacao.intencao === "pedido_atendimento_humano";

  const autorizacaoValida = Boolean(interpretacao.autorizouSimulacao && !optOutAtivo && !humanaAtiva);

  const confirmadas = [];
  if (memoria?.simulacao?.status === "validada") confirmadas.push("simulacao_validada");
  if (memoria?.memoria_comercial?.condicoes_confirmadas) confirmadas.push("condicoes_confirmadas");

  let proximaAcaoPermitida = "responder_contextual";
  if (optOutAtivo) proximaAcaoPermitida = "silenciar_ou_confirmar_opt_out";
  else if (humanaAtiva) proximaAcaoPermitida = "aguardar_ryan";
  else if (chamarRyan) proximaAcaoPermitida = "escalar_ryan";
  else if (objecao) proximaAcaoPermitida = MAPA_OBJECOES[objecao]?.acao || `responder_${objecao}`;
  else if (autorizacaoValida) proximaAcaoPermitida = "solicitar_dados_ou_simulacao";
  else if (interpretacao.acaoPermitida) proximaAcaoPermitida = interpretacao.acaoPermitida;

  let tom = "neutro";
  if (/\b(?:senhor|senhora|poderia|gostaria|por gentileza)\b/.test(textoNorm)) tom = "formal";
  else if (/\b(?:rapido|dirigindo|trabalho|resuma|resume|curto|direto)\b/.test(textoNorm)) tom = "ocupado";
  else if (objecao === "golpe" || objecao === "origem_numero" || objecao === "interesse_com_medo") tom = "cauteloso";

  return {
    textoAgrupado: agrupado.textoAgrupado,
    textoCorrigido,
    mensagensOriginais: agrupado.mensagensOriginais,
    ehRajada: agrupado.ehRajada,
    perguntas,
    jaSabe,
    jaSeApresentou,
    naoEntendeu,
    reformularExplicacao,
    duvidaPrincipal: objecao || interpretacao.intencao,
    objecao,
    perguntaOriginalTipo,
    compreensaoSemantica,
    intencaoContextual: interpretacao.intencao,
    finalidadeUltima,
    etapa: conversa?.etapa || conversa?.estagio || "abordagem",
    autorizacaoValida,
    confirmadas,
    proximaAcaoPermitida,
    chamarRyan,
    optOutAtivo,
    humanaAtiva,
    tom,
  };
}
