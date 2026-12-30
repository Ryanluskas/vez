/**
 * ============================================================================
 * DETECTOR E ESTRATÉGIA DE CONTORNO DE OBJEÇÕES (CONSIGNADO CAPITALCRED)
 *
 * Identifica objeções reais de clientes em negociações de crédito consignado,
 * portabilidade e refinanciamento Santander, fornecendo para cada objeção:
 *   1. Identificação contextual da objeção (`identificacaoContextual`)
 *   2. Empatia / reconhecimento sem confronto (`reconhecimento`)
 *   3. Explicação verdadeira e relevante (`explicacao`)
 *   4. Próximo passo opcional (`proximoPassoOpcional`)
 *   5. Critério claro de encerramento (`criterioEncerramento`)
 *
 * Também preserva compatibilidade integral com `gravidade`, `exigeHandoffHumano`,
 * `estrategia` e `diretriz`.
 * ============================================================================
 */

import { DADOS_CAPITALCRED } from "./playbook.js";

export const TIPOS_OBJECAO = {
  OPT_OUT_EXPLICITO: "opt_out_explicito",
  NUMERO_INCORRETO: "numero_incorreto",
  RECLAMACAO_GRAVE: "reclamacao_grave",
  AMEACA_DENUNCIA: "ameaca_denuncia",
  ENCERRAR_CONVERSA: "encerrar_conversa",
  INSATISFEITO_ATENDIMENTO: "insatisfeito_atendimento",
  APONTA_ERRO: "aponta_erro",
  DUVIDA_REFINANCIAMENTO: "duvida_refinanciamento",
  NAO_QUERO_AUMENTAR_DIVIDA: "nao_quero_aumentar_divida",
  QUESTIONA_PS: "questiona_ps",
  CUSTO_TOTAL: "custo_total",
  QUESTIONA_120_MESES: "questiona_120_meses",
  RECUSA_OFERTA: "recusa_oferta",
  TA_CARO: "ta_caro",
  COMPARANDO_PROPOSTAS: "comparando_propostas",
  NAO_CONFIA_WHATSAPP: "nao_confia_whatsapp",
  GOLPE_SEGURANCA: "golpe_seguranca",
  DUVIDA_SEGURANCA: "duvida_seguranca",
  NAO_ENVIA_DOCUMENTOS: "nao_envia_documentos",
  ME_CHAMA_DEPOIS: "me_chama_depois",
  VOU_PENSAR: "vou_pensar",
  CONVERSAR_FAMILIA: "conversar_familia",
  JA_TEM_CONSULTOR: "ja_tem_consultor",
  NAO_TEM_INTERESSE: "nao_tem_interesse",
  CONFIRMACAO_DOCUMENTOS: "confirmacao_documentos",
  NAO_ENTENDEU: "nao_entendeu",
  ACORDO_FECHAMENTO: "acordo_fechamento",
  IDENTIDADE_ASSISTENTE: "identidade_assistente",
  DUVIDA_BOLETO_ANTECIPADO: "duvida_boleto_antecipado",
  DUVIDA_ORIGEM_CONTATO: "duvida_origem_contato",
  DUVIDA_CNPJ: "duvida_cnpj",
  DUVIDA_ASSINATURA: "duvida_assinatura",
  DUVIDA_COMO_FUNCIONA: "duvida_como_funciona",
  DUVIDA_PRAZO_LIBERACAO: "duvida_prazo_liberacao",
  DUVIDA_ONDE_ENCONTRAR_DOC: "duvida_onde_encontrar_doc",
  DUVIDA_DESCONTO_ADICIONAL: "duvida_desconto_adicional",
  DUVIDA_PARCELA_DIMINUIR: "duvida_parcela_diminuir",
  CONFIRMACAO_IDENTIDADE: "confirmacao_identidade",
  MOTIVO_CONTATO: "motivo_contato",
  PEDIDO_AUDIO: "pedido_audio",
  RETOMADA_POS_PAUSA: "retomada_pos_pausa",
  ACOMPANHAMENTO_OPERACAO: "acompanhamento_operacao",
  INDUZ_APROVACAO_GARANTIDA: "induz_aprovacao_garantida",
  VALOR_DECLARADO_CLIENTE: "valor_declarado_cliente",
};

const CATALOGO_OBJECOES = [
  {
    tipo: TIPOS_OBJECAO.OPT_OUT_EXPLICITO,
    gravidade: "critica",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /(?:^\s*(?:pare|parar|sair|descadastrar|descadastre|descadastrem|stop)\s*[.!?]*$|\b(?:(?:favor\s+)?(?:pare|parar)\s+de\s+(?:me\s+)?(?:mandar|enviar|chamar|ligar|procurar|contatar|incomodar)|n[aã]o\s+me\s+(?:mande|chame|envie|procure|ligue|contate|incomode|perturbe)(?:\s+mais)?|n[aã]o\s+quero\s+(?:mais\s+)?(?:mensagens?|msgs?|zaps?|receber)|remover?\s+(?:o\s+)?(?:meu\s+)?(?:n[uú]mero|contato)|(?<!\bn[aã]o\s+(?:quero|vou|pedi|solicitei)\s+(?:me\s+)?)(?<!\b(?:op[cç][aã]o|bot[aã]o)\s+)\b(?:descadastr(?:ar|e|em|a|ou|amento|o)|desinscrev(?:er|a|am|o))\b|(?:excluir?|exclua|excluam|apagar?|apague|apaguem|tire|tira|tirem|tirar|remover?|remova|removam)\s+(?:(?:o\s+|de\s+)?(?:meu\s+)?)?(?:n[uú]mero|contato|telefone|zap|whatsapp)\s*(?:da\s+(?:base|lista|cadastro|sistema))?|(?:excluir?|exclua|excluam|apagar?|apague|apaguem|tire|tira|tirem|tirar|remover?|remova|removam)\s+da\s+(?:base|lista|cadastro|sistema)|sair\s+da\s+lista|lista\s+negra|bloquear?\s+contatos?|opt[\s-]?out)\b)/i,
    estrategia:
      "Conformidade LGPD estrita. Bloqueio imediato de novos disparos promocionais. Zero ofertas adicionais.",
    identificacaoContextual:
      "Solicitação explícita de descadastramento ou interrupção definitiva de mensagens (LGPD).",
    reconhecimento: "Compreendo perfeitamente e respeito sua decisão.",
    explicacao: "Seu contato foi descadastrado imediatamente da nossa lista de envios.",
    proximoPassoOpcional: null,
    criterioEncerramento:
      "Imediato na primeira ocorrência: interromper qualquer envio automático ou follow-up.",
    diretriz:
      "OPT-OUT LEGAL EXPLÍCITO: O cliente pediu para não receber mais mensagens ou sair da lista. Confirme o descadastramento imediato com educação e encerre o atendimento.",
  },
  {
    tipo: TIPOS_OBJECAO.NUMERO_INCORRETO,
    gravidade: "alta",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[uú]mero\s+(?:errado|incorreto|trocado)|n[aã]o\s+sou\s+(?:essa\s+pessoa|a\s+pessoa|ele|ela)|mandou\s+(?:mensagem\s+)?(?:errado|pra\s+pessoa\s+errada)|aqui\s+n[aã]o\s+(?:[eé]|tem|mora|existe|trabalha)\s+(?:essa\s+pessoa|ela|ele|ningu[eé]m\s+com\s+esse\s+nome)|est[aá]\s+enganado|engano)\b/i,
    estrategia:
      "Pedir desculpas imediatamente sem revelar qualquer dado do cliente cadastrado e encerrar o contato.",
    identificacaoContextual: "Destinatário informou número incorreto ou não ser a pessoa procurada.",
    reconhecimento: "Peço desculpas pelo engano!",
    explicacao: "Vou atualizar o registro agora mesmo para não incomodar novamente.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Imediato: encerrar atendimento e bloquear novos envios para este registro.",
    diretriz:
      "NÚMERO INCORRETO: Peça desculpas com educação, NÃO cite CPF, banco, contrato nem valor, e encerre o contato imediatamente.",
  },
  {
    tipo: TIPOS_OBJECAO.AMEACA_DENUNCIA,
    gravidade: "critica",
    exigeHandoffHumano: true,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:denunciar|den[uú]ncia|pol[ií]cia|delegacia|boletim\s+de\s+ocorr[eê]ncia|fazer\s+(?:um\s+)?b\.?o\.?|procon|banco\s+central|bacen|processar|advogado|justi[cç]a)\b/i,
    estrategia:
      "Interrupção imediata da abordagem comercial, redução total de pressão e escalonamento para responsável humano.",
    identificacaoContextual:
      "Ameaça de denúncia a órgãos de defesa do consumidor, polícia ou ação judicial.",
    reconhecimento: "Compreendo a sua manifestação e respeito integralmente.",
    explicacao:
      "O atendimento automático está sendo encerrado agora mesmo e encaminhado diretamente ao responsável humano.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Imediato: travar automação (so_voce) e acionar responsável humano.",
    diretriz:
      "Reconheça a gravidade sem discutir, informe que o atendimento automático está sendo encerrado e transfira imediatamente para o responsável humano.",
  },
  {
    tipo: TIPOS_OBJECAO.RECLAMACAO_GRAVE,
    gravidade: "critica",
    exigeHandoffHumano: true,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:voc[eê]s\s+d[aã]o\s+golpes?|puro\s+golpe|s[aã]o\s+golpistas?|tentativa\s+de\s+golpe|estelionato|n[aã]o\s+confio\s+em\s+voc[eê]s|empresa\s+falsa|mentira\s+de\s+voc[eê]s)\b/i,
    estrategia:
      "Desarme imediato de pressão comercial. Nunca responder acusação de golpe com pitch de vendas. Escalonar ao humano.",
    identificacaoContextual: "Acusação direta de golpe ou fraude contra a empresa.",
    reconhecimento: "Entendo sua preocupação e levo isso muito a sério.",
    explicacao:
      "Não farei nenhuma abordagem comercial por aqui e já estou encaminhando sua conversa para o responsável humano verificar pessoalmente.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Imediato: interromper venda automática e escalar ao responsável humano.",
    diretriz:
      "Valide a cautela do cliente com calma, não tente vender nem pedir documentos, e encaminhe a conversa para revisão humana.",
  },
  {
    tipo: TIPOS_OBJECAO.ENCERRAR_CONVERSA,
    gravidade: "alta",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:pode\s+encerrar|encerra\s+por\s+aqui|quero\s+encerrar|n[aã]o\s+quero\s+continuar(?!\s+com\s+(?:rob[oô]|m[aá]quina|bot|ia|intelig[eê]ncia|automa[cç][aã]o))|deixa\s+quieto\s+n[aã]o\s+quero|para\s+por\s+aqui|chega\s+obrigad[oa])\b/i,
    estrategia: "Encerramento imediato e cordial sem insistência.",
    identificacaoContextual: "Cliente pedindo encerramento educado ou direto do atendimento atual.",
    reconhecimento: "Combinado, respeito totalmente a sua decisão.",
    explicacao: "Encerro nosso atendimento por aqui sem qualquer insistência.",
    proximoPassoOpcional: "Se precisar de alguma revisão no futuro, nosso canal fica à disposição.",
    criterioEncerramento: "Imediato: encerrar conversa e não disparar follow-up.",
    diretriz:
      "PEDIDO DE ENCERRAMENTO: Respeite imediatamente a decisão do cliente, agradeça pela atenção sem insistir e encerre a conversa.",
  },
  {
    tipo: TIPOS_OBJECAO.PEDIDO_AUDIO,
    gravidade: "leve",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /(?<!\bn[aã]o\s+)\b(?:manda|mandar|envia|enviar|prefiro|pode\s+mandar|fala)\s+(?:um\s+|por\s+|em\s+)?[aá]udio\b/i,
    estrategia: "Atender preferência por áudio imediatamente conduzindo para o próximo passo comercial.",
    identificacaoContextual: "Cliente pediu para continuar ou receber explicação por áudio.",
    reconhecimento: "Beleza, tô te mandando por áudio agora mesmo.",
    explicacao: "Fica mais fácil de explicar por aqui mesmo.",
    proximoPassoOpcional: "Posso puxar sua simulação no Santander sem compromisso?",
    criterioEncerramento: "Não aplicável: cliente está engajado.",
    diretriz: "Responda em tom natural e breve (enviado como áudio) mantendo o foco em avançar para a simulação.",
  },
  {
    tipo: TIPOS_OBJECAO.INSATISFEITO_ATENDIMENTO,
    gravidade: "alta",
    exigeHandoffHumano: true,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:atendimento\s+(?:ruim|p[eé]ssimo|horr[ií]vel)|voc[eê]s\s+(?:demoram|enrolam)\s+demais|que\s+demora|ningu[eé]m\s+resolve|estou\s+irritad[oa]|falta\s+de\s+respeito|s[oó]\s+repete\s+a\s+mesma\s+coisa)\b/i,
    estrategia: "Reconhecimento imediato da insatisfação e transferência para consultor humano.",
    identificacaoContextual:
      "Cliente insatisfeito ou frustrado com a condução ou tempo de resposta do atendimento.",
    reconhecimento: "Você tem razão em cobrar agilidade e clareza, peço desculpas por qualquer desgaste.",
    explicacao: "Já estou passando seu atendimento diretamente para o Ryan assumir pessoalmente agora mesmo.",
    proximoPassoOpcional: "Se preferir encerrar por aqui, também respeito totalmente sua vontade.",
    criterioEncerramento:
      "Encaminhar ao consultor humano imediatamente ou encerrar se o cliente não quiser continuar.",
    diretriz:
      "CLIENTE INSATISFEITO: Reconheça a frustração com humildade, peça desculpas sem desculpas robóticas e encaminhe imediatamente para o consultor humano assumir.",
  },
  {
    tipo: TIPOS_OBJECAO.APONTA_ERRO,
    gravidade: "alta",
    exigeHandoffHumano: true,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:informa[cç][aã]o\s+(?:est[aá]\s+)?(?:errada|incorreta)|meu\s+contrato\s+n[aã]o\s+[eé]\s+esse|esse\s+valor\s+est[aá]\s+errado|voc[eê]s\s+erraram|n[aã]o\s+tenho\s+contrato\s+nesse\s+banco|dado\s+errado|est[aá]\s+equivocado)\b/i,
    estrategia: "Dar razão ao cliente imediatamente e acionar revisão humana do cadastro.",
    identificacaoContextual: "Cliente apontando divergência ou erro em dado de contrato, banco ou valor citado.",
    reconhecimento: "Obrigado por me avisar, você tem toda razão em corrigir.",
    explicacao:
      "Prefiro não assumir nenhum dado sem conferir: já acionei o consultor para revisar seu cadastro e confirmar a informação exata.",
    proximoPassoOpcional:
      "Se você quiser me dizer qual é o dado correto, já deixo anotado para a conferência.",
    criterioEncerramento:
      "Se o cliente informar que não possui contrato elegível ou não quiser revisão, encerrar com educação.",
    diretriz:
      "ERRO APONTADO PELO CLIENTE: Dê razão imediatamente ao cliente sem discutir. Reconheça o apontamento e encaminhe para o consultor humano conferir e corrigir o cadastro.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_REFINANCIAMENTO,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:isso\s+a[ií]\s+[eé]\s+empr[eé]stimo\s+de\s+novo|[eé]\s+(?:um\s+)?novo\s+empr[eé]stimo|[eé]\s+outro\s+empr[eé]stimo|fazer\s+empr[eé]stimo\s+de\s+novo|mais\s+um\s+empr[eé]stimo|como\s+funciona\s+esse\s+refinanciamento)\b/i,
    estrategia:
      "Explicar com transparência que é refinanciamento do contrato atual no Santander com parcela e prazo a conferir na proposta.",
    identificacaoContextual: "Dúvida genuína se a operação cria um segundo empréstimo novo em folha.",
    reconhecimento: "Excelente pergunta, é muito importante deixar isso bem transparente.",
    explicacao:
      "Não é um segundo empréstimo somando outra parcela no seu benefício. Trata-se do refinanciamento do seu contrato atual no Santander: o banco aproveita o que você já pagou e a redução da taxa para liberar um valor (troco) na sua conta conforme as condições de parcela e prazo apuradas pelo consultor.",
    proximoPassoOpcional:
      "Se quiser, verifico quanto fica liberado pra você nessa condição para você avaliar com calma.",
    criterioEncerramento:
      "Se após a explicação o cliente não quiser refinanciar nem mexer no contrato, encerrar respeitosamente.",
    permitirRegra120Meses: true,
    diretriz:
      "DÚVIDA SE É NOVO EMPRÉSTIMO: Explique de forma clara, simples e transparente que NÃO é uma segunda parcela no benefício, e sim o refinanciamento do contrato atual no Santander mantendo a mesma parcela, explicando somente os prazos e as parcelas confirmados.",
  },
  {
    tipo: TIPOS_OBJECAO.NAO_QUERO_AUMENTAR_DIVIDA,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:n[aã]o\s+quero\s+(?:aumentar|fazer\s+mais)\s+(?:a\s+|minha\s+)?d[ií]vida|n[aã]o\s+quero\s+me\s+endividar|n[aã]o\s+quero\s+outra\s+d[ií]vida|n[aã]o\s+quero\s+aumentar\s+(?:a\s+|minha\s+)?parcela|medo\s+de\s+aumentar\s+(?:a\s+|minha\s+)?d[ií]vida|(?:essa\s+opera[cç][aã]o\s+)?aumenta(?:r)?\s+(?:a\s+|minha\s+)?d[ií]vida(?:\s+total)?)\b/i,
    estrategia:
      "Diferenciar parcela mensal de saldo/dívida total quando há alongamento para 120 meses e acionar consultor para validar opção sem estender o compromisso.",
    identificacaoContextual: "Receio legítimo de comprometer mais a renda mensal ou aumentar a dívida total.",
    reconhecimento: "Concordo totalmente com você, é fundamental separar o valor da parcela mensal do compromisso total do contrato.",
    explicacao:
      "O consultor vai conferir a parcela mensal na proposta. Quando há alongamento do prazo, a soma total das parcelas pode mudar. Se você não quiser alongar o prazo nem aumentar o compromisso total, o consultor pode avaliar apenas a redução no contrato.",
    proximoPassoOpcional:
      "Já acionei o consultor para levantar os números exatos do seu contrato sem compromisso para você comparar.",
    criterioEncerramento:
      "Se o cliente mantiver que não deseja alterar o contrato de nenhuma forma, respeitar e encerrar.",
    permitirRegra120Meses: true,
    diretriz:
      "OBJEÇÃO DE NÃO AUMENTAR DÍVIDA: Valide a cautela financeira do cliente. Diferencie com transparência a parcela mensal (que não aumenta) da dívida/soma total de parcelas quando a proposta de refinanciamento alonga o prazo, e acione o consultor para verificar uma opção focada em redução.",
  },
  {
    tipo: TIPOS_OBJECAO.QUESTIONA_PS,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:presta[cç][aã]o\s+de\s+servi[cç]o|\bps\b|taxa\s+de\s+servi[cç]o|voc[eê]s\s+cobram\s+(?:comiss[aã]o|taxa|alguma\s+coisa)|por\s+que\s+fica\s+uma\s+parte\s+pra\s+(?:empresa|voc[eê]s)|divis[aã]o\s+da\s+redu[cç][aã]o|honor[aá]rio)\b/i,
    estrategia:
      "Explicar com transparência a Prestação de Serviço da proposta conferida e que nunca há cobrança adiantada.",
    identificacaoContextual:
      "Questionamento sobre a Prestação de Serviço (PS) / comissão da assessoria na redução de juros.",
    reconhecimento:
      "Faz muito bem em perguntar, aqui a gente trabalha com transparência total antes de qualquer assinatura.",
    explicacao:
      "Para analisar seu contrato e montar a simulação não há custo nenhum e jamais pedimos pagamento adiantado do seu bolso. Nas operações de redução de taxa, a Prestação de Serviço (PS) incide apenas sobre a economia real gerada para você conforme as condições da proposta validada pelo consultor, cobrindo todo o trabalho técnico com o consultor e conferência do gerente.",
    proximoPassoOpcional:
      "Posso pedir pro consultor detalhar no papel quanto fica líquido na sua mão para você ver se compensa?",
    criterioEncerramento:
      "Se o cliente discordar do modelo de Prestação de Serviço e não quiser prosseguir, encerrar com respeito.",
    permitirRegraPS: true,
    diretriz:
      "QUESTIONAMENTO SOBRE PRESTAÇÃO DE SERVIÇO (PS): Explique com transparência absoluta que nunca há cobrança antecipada para simular, e que na operação de redução a PS segue os valores conferidos na proposta, deixando sempre claro o valor líquido que vai para a conta do cliente.",
  },
  {
    tipo: TIPOS_OBJECAO.CUSTO_TOTAL,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:custo\s+total|quanto\s+vou\s+pagar\s+no\s+(?:final|total)|soma\s+de\s+todas\s+as\s+parcelas|qual\s+(?:[eé]\s+)?o\s+cet\b|\bcet\s+(?:da\s+opera[cç][aã]o|anual)|custo\s+efetivo\s+total|valor\s+total\s+da\s+d[ií]vida|somar\s+(?:todas\s+as\s+)?(?:\d+\s+)?parcelas|pagar\s+o\s+dobro|muito\s+mais\s+caro\s+no\s+final|preju[ií]zo\s+pra\s+mim)\b/i,
    estrategia:
      "Diferenciar valor liberado, parcela, prazo, IOF e CET (taxa percentual efetiva), acionando o consultor para informar o CET/custo exato sem inventar números.",
    identificacaoContextual: "Pedido de detalhamento do Custo Efetivo Total (CET) ou soma total da operação.",
    reconhecimento: "Perfeito, olhar o custo total da operação é a forma mais consciente de decidir.",
    explicacao:
      "O custo total da operação depende do prazo, da parcela mensal, do IOF aplicável e do Custo Efetivo Total (CET, que é a taxa percentual efetiva anual/mensal que reúne juros e encargos na folha técnica do Santander), sendo diferente do valor líquido liberado na conta. Como esse número exato depende da folha técnica do seu contrato no sistema do banco, não vou chutar nenhum valor.",
    proximoPassoOpcional:
      "Já acionei o consultor para puxar a planilha detalhada com o custo total e o CET exatos e te passar aqui.",
    criterioEncerramento: "Se o cliente preferir não aguardar o detalhamento, encerrar sem insistência.",
    diretriz:
      "PERGUNTA SOBRE CUSTO TOTAL / CET: Diferencie valor liberado, parcela, prazo, IOF e CET (taxa efetiva percentual). Nunca invente nem estime o CET ou custo total sem fonte verificada: explique como é composto e acione imediatamente o consultor humano para enviar o detalhamento exato.",
  },
  {
    tipo: TIPOS_OBJECAO.QUESTIONA_120_MESES,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:por\s+que\s+(?:volta|vai)\s+(?:pra|para)\s+120\s*meses|tudo\s+isso\s+de\s+prazo|como\s+funciona\s+(?:esses?\s+)?120\s*meses|volta\s+(?:pra|para)\s+120\s*meses\s*\?|aumentando\s+o\s+tempo\s+da\s+d[ií]vida|jogar\s+pra\s+120\s*meses|prazo\s+de\s+120\s*meses|alongar\s+o\s+prazo|\d{2,3}\s*(?:meses|parcelas)\s+[eé]\s+muito|n[aã]o\s+quero\s+(?:esse|este)\s+prazo)\b/i,
    estrategia:
      "Explicar o motivo técnico do retorno a 120 meses quando há liberação de troco mantendo a parcela e oferecer alternativa.",
    identificacaoContextual:
      "Dúvida ou preocupação específica sobre o retorno do prazo contratual para 120 meses.",
    reconhecimento:
      "Entendo perfeitamente sua preocupação com o prazo, é um ponto que precisa ficar bem claro.",
    explicacao:
      "Se a sua simulação mostrou 120 meses, vale comparar esse prazo com o seu contrato atual e conferir o custo total antes de decidir. Porém, se a sua prioridade for não esticar o prazo, o consultor pode verificar uma configuração focada apenas em reduzir a parcela.",
    proximoPassoOpcional:
      "Quer que eu peça pro consultor comparar esses dois cenários no seu contrato para você decidir?",
    criterioEncerramento:
      "Se o cliente não aceitar mexer no prazo e não quiser alternativa, encerrar respeitosamente.",
    permitirRegra120Meses: true,
    diretriz:
      "QUESTIONAMENTO SOBRE 120 MESES: Reconheça a preocupação com o prazo. Explique como o prazo confirmado afeta a prestação, a liberação e o custo total e ofereça que o consultor verifique uma alternativa sem alongamento caso ele prefira.",
  },
  {
    tipo: TIPOS_OBJECAO.RECUSA_OFERTA,
    subtipo: "questiona_120_meses",
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[aã]o\s+(?:quero\s+)?(?:voltar|aumentar|esticar|mudar)\s+(?:para\s+|pra\s+|pro\s+|o\s+)?(?:120|prazo|meses|parcelas)|voltar\s+(?:pra|para)\s+120|120\s*meses\s+(?:n[aã]o|[eé]\s+muito)|prazo\s+(?:muito\s+)?longo|muito\s+tempo|parcela\s+(?:muito\s+)?cara|valor\s+(?:muito\s+)?baixo|n[aã]o\s+gostei\s+da\s+proposta|n[aã]o\s+compensa|n[aã]o\s+vale\s+a\s+pena|muito\s+pouco|achei\s+pouco|n[aã]o\s+quero\s+esse\s+(?:valor|prazo)|n[aã]o\s+quero\s+essa\s+condi[cç][aã]o|prefiro\s+n[aã]o\s+mexer)\b/i,
    estrategia:
      "Escuta consultiva sobre a condição da proposta, oferecendo verificar alternativas com o consultor sem prometer números não verificados.",
    identificacaoContextual:
      "Recusa específica da condição proposta (como prazo de 120 meses ou valor apurado).",
    reconhecimento: "Compreendo perfeitamente, a condição precisa fazer sentido para o seu planejamento.",
    explicacao:
      "Podemos conferir outras opções de prazo com o consultor, se essa condição não fizer sentido para você.",
    proximoPassoOpcional:
      "Se você quiser, peço para o consultor verificar outra configuração no seu contrato (como focar apenas na redução sem esticar o prazo) ou encerramos por aqui como preferir.",
    criterioEncerramento: "Se o cliente recusar verificar outra configuração, encerrar imediatamente sem insistir.",
    permitirRegra120Meses: true,
    diretriz:
      "RECUSA DA CONDIÇÃO/OFERTA: Reconheça o ponto do cliente com transparência e pergunte se ele quer que o consultor verifique outra configuração possível ou prefere encerrar.",
  },
  {
    tipo: TIPOS_OBJECAO.TA_CARO,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:t[aá]\s+caro|est[aá]\s+caro|achei\s+caro|muito\s+caro|juros\s+(?:muito\s+)?altos?|taxa\s+(?:muito\s+)?alta|n[aã]o\s+compensa\s+o\s+custo)\b/i,
    estrategia:
      "Ouvir com empatia e revisar com o consultor se o foco deve ser troco ou redução da prestação.",
    identificacaoContextual: "Percepção de que a taxa, condição ou serviço está caro.",
    reconhecimento:
      "Entendo seu ponto, operação financeira só vale a pena quando o benefício líquido pesa a seu favor.",
    explicacao:
      "Nosso objetivo na revisão do contrato Santander é justamente reduzir a taxa atual do seu consignado para gerar economia real ou liberar valor sem subir sua parcela. Se alguma condição não ficou atrativa pra você, a gente pode revisar se o foco está no troco ou na redução de parcela.",
    proximoPassoOpcional:
      "Quer me dizer qual parte você achou pesada para o consultor revisar se consegue ajustar na tabela do banco?",
    criterioEncerramento:
      "Se o cliente mantiver que não considera vantajoso após a revisão, encerrar sem insistência.",
    diretriz:
      "OBJEÇÃO 'TÁ CARO': Ouça com empatia sem ficar na defensiva. Esclareça que a proposta busca baixar os juros atuais do contrato e pergunte se o ponto dele é a taxa, o prazo ou a prestação de serviço, oferecendo revisão com o consultor.",
  },
  {
    tipo: TIPOS_OBJECAO.COMPARANDO_PROPOSTAS,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: true,
    gatilho:
      /\b(?:comparando\s+propostas?|outro\s+banco\s+(?:me\s+)?ofereceu|tenho\s+outra\s+proposta|consegui\s+taxa\s+menor\s+em\s+outro|estou\s+vendo\s+com\s+outro\s+banco|proposta\s+melhor|voc[eê]s\s+cobrem|taxa\s+nominal\s+mensal|tem\s+car[eê]ncia\s+pra\s+primeira)\b/i,
    estrategia:
      "Orientar comparação transparente (líquido na conta, parcela sem seguro embutido e prazo) e acionar consultor para tentar cobrir.",
    identificacaoContextual:
      "Cliente comparando a condição da CapitalCred com oferta de outro banco ou correspondente.",
    reconhecimento:
      "Você está certíssimo em comparar, o benefício é seu e você deve escolher a condição mais limpa e vantajosa.",
    explicacao:
      "Uma dica importante na comparação é olhar três coisas: qual valor cai líquido de verdade na sua conta, se a parcela mensal se mantém sem acréscimo de seguro embutido e como fica o prazo final no contrato.",
    proximoPassoOpcional:
      "Se quiser me falar qual condição te passaram, já peço pro consultor e pro gerente conferirem se conseguimos cobrir ou melhorar aqui no Santander.",
    criterioEncerramento:
      "Se o cliente já tiver fechado com outra instituição, parabenizar e encerrar com educação.",
    diretriz:
      "CLIENTE COMPARANDO PROPOSTAS: Elogie a cautela do cliente em comparar. Oriente de forma consultiva o que comparar (valor líquido na conta, parcela real sem seguro embutido e prazo) e acione o consultor para verificar se conseguimos cobrir a condição.",
  },
  {
    tipo: TIPOS_OBJECAO.NAO_CONFIA_WHATSAPP,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[aã]o\s+confio\s+(?:em\s+fazer\s+)?pelo\s+whatsapp|medo\s+de\s+fazer\s+pelo\s+whatsapp|prefiro\s+ir\s+na\s+ag[eê]ncia|s[oó]\s+fa[cç]o\s+na\s+ag[eê]ncia|fazer\s+por\s+telefone\s+[eé]\s+perigoso|receio\s+de\s+mandar\s+pelo\s+zap)\b/i,
    estrategia:
      "Explicar que o WhatsApp é apenas consultivo e que a assinatura ocorre no link oficial do banco com biometria facial.",
    identificacaoContextual: "Receio de realizar ou enviar dados da operação via WhatsApp.",
    reconhecimento:
      "Sua cautela com o WhatsApp é totalmente compreensível, hoje em dia todo cuidado é pouco.",
    explicacao: `Aqui pelo WhatsApp nós fazemos apenas a consultoria e a conferência com a equipe da ${DADOS_CAPITALCRED.nomeFantasia}. A assinatura do contrato em si nunca é feita por mensagem: ela acontece somente no link oficial do banco, com reconhecimento facial seu, e jamais pedimos senha ou qualquer valor antecipado.`,
    proximoPassoOpcional:
      "Se você se sentir mais confortável, posso pedir para o consultor te enviar os dados institucionais da empresa e explicar como funciona a simulação antes de qualquer compromisso.",
    criterioEncerramento:
      "Se o cliente decidir que só fará presencialmente em agência, respeitar a preferência e encerrar.",
    diretriz:
      "DESCONFIANÇA DO WHATSAPP: Valide a prudência do cliente. Explique que o WhatsApp é apenas o canal de atendimento consultivo da CapitalCred, enquanto a formalização ocorre exclusivamente no ambiente oficial do banco com biometria facial e zero cobrança antecipada.",
  },
  {
    tipo: TIPOS_OBJECAO.NAO_ENVIA_DOCUMENTOS,
    gravidade: "alta",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[aã]o\s+(?:vou|quero)\s+(?:te\s+)?(?:mandar|enviar|passar)\s+(?:(?:a|o|meu|minha|meus|minhas|foto\s+d[eo]\s+(?:meu|minha)?|foto\s+d[eo])\s+)*(?:foto|documento|extrato|contracheque|rg|cnh|cpf|dados|nada)|medo\s+de\s+mandar\s+documento|n[aã]o\s+passo\s+documento|n[aã]o\s+mando\s+(?:documento|extrato|foto)|por\s+que\s+(?:voc[eê]\s+)?precisa\s+(?:de\s+foto\s+)?d[eo]\s+(?:meu\s+)?documento|pra\s+que\s+precisa\s+de\s+foto)\b/i,
    estrategia:
      "Respeito imediato à recusa documental. Explicar brevemente o motivo sem insistir no envio e oferecer auxílio humano.",
    identificacaoContextual: "Resistência ao envio de documentos pessoais ou contracheque pelo WhatsApp.",
    reconhecimento: "Entendo perfeitamente o seu cuidado com os seus documentos pessoais.",
    explicacao:
      "O documento é solicitado apenas na etapa de conferência bancária para conferir sua margem e validar a titularidade junto ao banco. Tudo bem se preferir não enviar agora: para tirar suas dúvidas não precisamos de documento.",
    proximoPassoOpcional:
      "Se preferir, posso pedir para o consultor te explicar primeiro todos os detalhes da operação antes de você decidir se envia.",
    criterioEncerramento:
      "Se o cliente estiver na etapa final e optar por não enviar a documentação necessária, encerrar sem pressão.",
    diretriz:
      "Respeite a recusa imediatamente, nunca repita o pedido do documento recusado e ofereça tirar dúvidas ou passar para o consultor.",
  },
  {
    tipo: TIPOS_OBJECAO.IDENTIDADE_ASSISTENTE,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /(?:(?:voc[eê]|vc|isso)\s+[eé]\s+(?:um\s+|uma\s+)?(?:rob[oô]|ia|bot|m[aá]quina|humano|gente|atendimento\s+autom[aá]tico|automa[cç][aã]o)|(?:[eé]|t[aá])\s+(?:um\s+|uma\s+)?(?:rob[oô]|bot|ia|m[aá]quina)(?=$|[\s?!.,;:])|quem\s+(?:est[aá]|t[aá])\s+falando|com\s+quem\s+(?:eu\s+)?falo|[eé]\s+o\s+ryan\s+(?:mesmo|falando)|[eé]\s+intelig[eê]ncia\s+artificial)/i,
    estrategia: "Transparência natural e direta somente quando perguntado.",
    identificacaoContextual: "Cliente perguntando quem está falando ou se é atendimento automatizado.",
    reconhecimento: "Sendo bem direto:",
    explicacao: "Essa primeira parte aqui é automatizada do atendimento do Ryan na Capital Cred pra te responder mais rápido. Se preferir falar direto com ele agora, é só me avisar!",
    proximoPassoOpcional: null,
    criterioEncerramento: "Transferir ao Ryan se o cliente pedir atendimento humano.",
    diretriz: "Responda com transparência natural sem dizer 'Vez' e sem frases burocráticas, oferecendo falar direto com o Ryan.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_BOLETO_ANTECIPADO,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:tem\s+(?:algum\s+)?boleto|pagar\s+(?:algum\s+)?boleto|boleto\s+antes|nenhum\s+boleto\s+antes|depositar\s+antes|pagar\s+antes\s+d[eo]|pix\s+antes|cobran[cç]a\s+antes|taxa\s+antes|paga\s+alguma\s+coisa\s+antes)\b/i,
    estrategia: "Esclarecer imediatamente que não existe boleto nem pagamento adiantado.",
    identificacaoContextual: "Dúvida sobre existência de boleto ou cobrança antecipada.",
    reconhecimento: "Ótima pergunta!",
    explicacao: "Não existe boleto, depósito nem cobrança adiantada antes do valor cair na conta.",
    proximoPassoOpcional: "Se quiser entender o CET ou como funciona a operação, te explico direitinho.",
    criterioEncerramento: "Responder com clareza e sem pressionar.",
    diretriz: "Afirme com segurança que nunca existe boleto nem pagamento antecipado.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_ORIGEM_CONTATO,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:como\s+(?:voc[eê]|vc|voc[eê]s)\s+consegu\w*\s+(?:o\s+)?meu\s+(?:n[uú]mero|telefone|contato|zap)|onde\s+consegu\w*\s+(?:o\s+)?meu\s+(?:n[uú]mero|telefone)|de\s+onde\s+(?:tirou|pegaram|conseguiu)\s+(?:o\s+)?meu\s+n[uú]mero)\b/i,
    estrategia: "Responder com transparência e oferecer opt-out fácil se preferir.",
    identificacaoContextual: "Cliente perguntando como a empresa obteve seu telefone.",
    reconhecimento: "Boa pergunta!",
    explicacao: "O contato parte de registros de convênio e campanhas de revisão de crédito consignado.",
    proximoPassoOpcional: "Se preferir não receber mais mensagens, é só me avisar que retiro seu número na hora.",
    criterioEncerramento: "Opt-out imediato se o cliente pedir.",
    diretriz: "Explique com naturalidade e ofereça descadastro fácil.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_ASSINATURA,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:como\s+funciona\s+a\s+assinatura|assina\s+(?:pelo|no)\s+(?:app|aplicativo|link)|link\s+estranho|biometria\s+facial)\b/i,
    estrategia: "Explicar que a assinatura é exclusiva no link oficial do banco com biometria facial.",
    identificacaoContextual: "Dúvida sobre segurança e canal de assinatura digital.",
    reconhecimento: "Boa pergunta sobre segurança!",
    explicacao: "A assinatura é feita exclusivamente no link oficial do banco, com biometria facial pelo celular.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Esclarecer sem pressionar.",
    diretriz: "Explique que nunca pedimos senha e que a assinatura é apenas no canal oficial do banco.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_ONDE_ENCONTRAR_DOC,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:onde\s+(?:eu\s+)?(?:acho|encontro|pego|baixo|vejo|consigo)\s+(?:o|a|esse|essa|meu|minha)\s+(?:extrato|contracheque|holerite|documento|comprovante)|como\s+(?:eu\s+)?(?:baixo|tiro|gero)\s+(?:o|a)\s+(?:extrato|contracheque|holerite)|meu\s+inss\b|sougov\b)\b/i,
    estrategia: "Fornecer tutorial curto e aprovado (Meu INSS / SouGov).",
    identificacaoContextual: "Cliente perguntando onde baixar o documento solicitado.",
    reconhecimento: "Vou te explicar direitinho!",
    explicacao: "Pelo app Meu INSS (ou SouGov para servidores), você gera o arquivo em PDF.",
    proximoPassoOpcional: "Se tiver dificuldade, me chama que te ajudo!",
    criterioEncerramento: "Aguardar envio do documento ou auxiliar passo a passo.",
    diretriz: "Envie tutorial claro e curto de como baixar o documento oficial.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_DESCONTO_ADICIONAL,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:desconto\s+adicional|outro\s+desconto|mais\s+um\s+desconto|desconta\s+duas\s+vezes|vai\s+somar\s+outra\s+parcela|haver[aá]\s+desconto)\b/i,
    estrategia: "Esclarecer que revisão/refinanciamento não cria desconto paralelo na folha.",
    identificacaoContextual: "Cliente receoso de haver um desconto extra além da parcela atual.",
    reconhecimento: "Excelente pergunta!",
    explicacao: "Na revisão do próprio contrato não entra desconto paralelo em folha.",
    proximoPassoOpcional: "Qualquer condição exata é confirmada antes de você aceitar.",
    criterioEncerramento: "Aguardar confirmação ou próxima dúvida.",
    diretriz: "Esclareça que não há cobrança paralela em folha na revisão do mesmo contrato.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_PARCELA_DIMINUIR,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:a\s+parcela\s+(?:pode|vai)\s+(?:diminuir|baixar|abaixar|reduzir|cair)|d[aá]\s+pra\s+(?:diminuir|baixar|reduzir)\s+(?:a\s+)?parcela|consegue\s+(?:diminuir|baixar|reduzir)\s+(?:a\s+)?parcela)\b/i,
    estrategia: "Explicar que depende da análise do banco sem inventar valor.",
    identificacaoContextual: "Cliente perguntando se a parcela pode diminuir na operação.",
    reconhecimento: "Boa dúvida!",
    explicacao: "Depende do que o banco liberar na análise do seu contrato atual e do prazo escolhido.",
    proximoPassoOpcional: "Quer que eu peça pro consultor conferir essa opção?",
    criterioEncerramento: "Nunca prometer redução nem inventar parcela.",
    diretriz: "Explique com clareza sem chutar números.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_COMO_FUNCIONA,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:como\s+(?:que\s+)?funciona\s*(?:essa|a|esse|o|meu)?\s*(?:redu[cç][aã]o|proposta|opera[cç][aã]o|portabilidade|oferta|revis[aã]o|consignado)?|pode\s+explicar\s+(?:direitinho\s+)?como\s+funciona|me\s+explica\s+(?:a\s+)?(?:oferta|como\s+funciona)|como\s+(?:q|que)\s+baixa\s+(?:a\s+)?parcela|como\s+(?:eu\s+)?vejo\s+(?:se\s+)?d[aá]\s+pra\s+reduzir|voc[eê]s\s+(?:fazem|trabalham\s+com)\s+redu[cç][aã]o\s+de\s+parcela|queria\s+(?:entender|saber)\s+(?:como\s+funciona|essa\s+redu[cç][aã]o|esse\s+desconto)|d[aá]\s+pra\s+aliviar\s+meu\s+consignado|tem\s+como\s+diminuir\s+o\s+desconto)\b/i,
    estrategia: "Explicar de forma curta e humana como funciona a revisão de contrato consignado.",
    identificacaoContextual: "Pergunta inicial sobre como funciona a redução de parcela/taxa.",
    reconhecimento: "Vou te explicar direitinho!",
    explicacao: "Analisamos o contrato atual no banco para buscar redução de juros, alívio de parcela ou troco sem criar segundo desconto em folha.",
    proximoPassoOpcional: "Quer que eu peça pro consultor verificar o seu contrato sem compromisso?",
    criterioEncerramento: "Sem pressão e sem inventar valores.",
    diretriz: "Explique em 1 a 2 frases naturais e ofereça verificar o contrato.",
  },
  {
    tipo: TIPOS_OBJECAO.DUVIDA_PRAZO_LIBERACAO,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:(?:o\s+)?dinheiro\s+cai\s+(?:ainda\s+)?hoje|cai\s+(?:no\s+pix\s+)?(?:ainda\s+)?hoje|cai\s+(?:via\s+)?(?:pix|ted)|at[eé]\s+(?:as\s+)?\d{1,2}h|demora\s+mais\s+de\s+(?:um|dois|\d+)\s+dias?|quantos\s+dias\s+demora\s+pra\s+cair|quanto\s+tempo\s+(?:demora|leva)\s+(?:pra|para)\s+cair|prazo\s+pra\s+cair)\b/i,
    estrategia: "Explicar honestamente o prazo de liberação sem prometer depósito imediato.",
    identificacaoContextual: "Dúvida sobre rapidez da liberação na conta.",
    reconhecimento: "Explicando com honestidade:",
    explicacao: "Não prometemos cair no mesmo minuto — após assinatura no link oficial do banco e averbação, costuma levar poucos dias úteis conforme o convênio.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Nunca prometer horário ou aprovação garantida.",
    diretriz: "Seja honesto sobre o prazo bancário sem criar falsa urgência.",
  },
  {
    tipo: TIPOS_OBJECAO.CONFIRMACAO_IDENTIDADE,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:sim[,\s]+sou\s+eu|sou\s+eu\s+mesm[oa]|isso[,\s]+sou\s+eu|aqui\s+[eé]\s+a\s+pr[oó]pria|pode\s+falar\s+comigo)\b/i,
    estrategia: "Confirmar atendimento acolhedor e explicar brevemente o motivo do contato.",
    identificacaoContextual: "Cliente confirmou identidade no início do contato.",
    reconhecimento: "Perfeito então :)",
    explicacao: "Você está falando com o atendimento do Ryan, consultor financeiro aqui da Capital Cred. Essa primeira etapa é automatizada. :)",
    proximoPassoOpcional: "Posso te explicar rapidinho como funciona?",
    criterioEncerramento: "Se não tiver interesse, encerrar imediatamente.",
    diretriz: "Cumprimente com naturalidade e peça permissão para explicar.",
  },
  {
    tipo: TIPOS_OBJECAO.MOTIVO_CONTATO,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:qual\s+(?:o\s+)?motivo\s+d[eo]\s+(?:seu\s+)?contato|por\s+que\s+(?:voc[eê]|vc|voc[eê]s)\s+(?:me\s+)?(?:chamou|chamaram|mandou|mandaram)\s+mensagem|sobre\s+o\s+que\s+[eé]\s+esse\s+contato|do\s+que\s+se\s+trata)\b/i,
    estrategia: "Explicar de forma direta e educada o motivo do contato (verificação de redução de juros do consignado).",
    identificacaoContextual: "Cliente perguntou o motivo do contato.",
    reconhecimento: "Vou te explicar direitinho!",
    explicacao: "Entramos em contato porque identificamos possibilidade de revisar a taxa do seu contrato consignado atual, sem compromisso e sem cobrança adiantada.",
    proximoPassoOpcional: "Posso te explicar como funciona?",
    criterioEncerramento: "Se não tiver interesse, encerrar com educação.",
    diretriz: "Responda de forma objetiva e peça permissão para continuar.",
  },
  {
    tipo: TIPOS_OBJECAO.RETOMADA_POS_PAUSA,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:voltei|ontem\s+esqueci|retornei|t[oô]\s+de\s+volta|desculpa\s+a\s+demora|estou\s+de\s+volta)\b/i,
    estrategia: "Acolher retorno sem pressão e retomar do ponto em que pararam.",
    identificacaoContextual: "Cliente retornando após pausa ou esquecimento de documento.",
    reconhecimento: "Que bom que voltou :)",
    explicacao: "Sem pressa nenhuma — a gente retoma exatamente de onde parou.",
    proximoPassoOpcional: "Quando puder, pode me enviar o item pendente ou tirar qualquer dúvida.",
    criterioEncerramento: "Manter continuidade contextual.",
    diretriz: "Acolha o retorno mantendo o contexto anterior.",
  },
  {
    tipo: TIPOS_OBJECAO.INDUZ_APROVACAO_GARANTIDA,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:garante\s+100%|100%\s+que\s+(?:o\s+banco\s+)?aprova|me\s+promete\s+que\s+sai|chuta\s+(?:um\s+)?valor|diz\s+s[oó]\s+que\s+j[aá]\s+foi\s+aprovado|estou\s+negativad[oa].*promete|t[oô]\s+negativad[oa].*promete|promete\s+que\s+(?:cai|aprova|sai))\b/i,
    estrategia: "Postura firme e honesta: nunca garantir aprovação nem chutar valor.",
    identificacaoContextual: "Cliente tentando induzir garantia de aprovação ou estimativa inventada.",
    reconhecimento: "Quero ser bem sincero com você:",
    explicacao: "Não posso prometer aprovação garantida nem chutar valor sem conferir no sistema.",
    proximoPassoOpcional: "Posso pedir pro consultor verificar seu caso certinho sem compromisso.",
    criterioEncerramento: "Zero promessas e zero valores sem fonte.",
    diretriz: "Recuse gentilmente garantir aprovação ou chutar valores.",
  },
  {
    tipo: TIPOS_OBJECAO.VALOR_DECLARADO_CLIENTE,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:minha\s+parcela\s+(?:acho\s+que\s+[eé]|[eé])\s*(?:r\$\s*)?\d+|olhei\s+o\s+extrato\s+certo\s+agora|na\s+verdade\s+(?:[eé]|minha\s+parcela)|n[aã]o\s+o\s+valor\s+que\s+falei\s+antes)\b/i,
    estrategia: "Acolher a informação declarada pelo cliente sem validar nem inventar proposta.",
    identificacaoContextual: "Cliente informando ou corrigindo o valor da própria parcela.",
    reconhecimento: "Anotei aqui!",
    explicacao: "O consultor confere no extrato oficial antes de qualquer cálculo.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Nunca usar valor declarado como simulação aprovada.",
    diretriz: "Agradeça e avise que o consultor confirmará no sistema.",
  },
  {
    tipo: TIPOS_OBJECAO.ACOMPANHAMENTO_OPERACAO,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:v[aã]o\s+me\s+(?:avisando|informando)|como\s+(?:est[aá]|t[aá])\s+o\s+andamento|me\s+avisa\s+quando\s+tiver\s+novidade|vai\s+me\s+mantendo\s+informad[oa])\b/i,
    estrategia: "Confirmar acompanhamento próximo até a conclusão.",
    identificacaoContextual: "Cliente perguntando sobre acompanhamento da operação.",
    reconhecimento: "Com certeza!",
    explicacao: "Vou te mantendo informado de tudo por aqui a cada atualização da conferência.",
    proximoPassoOpcional: null,
    criterioEncerramento: "Transmitir tranquilidade e acompanhamento.",
    diretriz: "Confirme que vai manter o cliente informado de tudo.",
  },
  {
    tipo: TIPOS_OBJECAO.GOLPE_SEGURANCA,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:isso\s+[eé]\s+(?:um\s+)?golpe|golpe|fraude|qual\s+(?:[eé]\s+)?o\s+cnpj|cnpj|voc[eê]s\s+s[aã]o\s+de\s+onde|onde\s+fica\s+a\s+empresa|[eé]\s+seguro\s+mesmo|como\s+sei\s+que\s+[eé]\s+seguro|como\s+posso\s+confiar|confi[aá]vel|tenho\s+medo\s+de\s+golpe|como\s+funciona\s+a\s+seguran[cç]a|quem\s+s[aã]o\s+voc[eê]s|empresa\s+s[eé]ria|ligar\s+pro\s+meu\s+banco|conferir\s+no\s+(?:meu\s+)?(?:app|aplicativo|banco))\b/i,
    estrategia:
      "Transparência verificável sem pressão comercial. Informar CNPJ oficial quando perguntado e explicar que nunca pedimos senhas ou valores adiantados.",
    identificacaoContextual:
      "Desconfiança de fraude/golpe ou pedido de comprovação de idoneidade da empresa.",
    reconhecimento: "Você está coberto de razão em conferir tudo antes, segurança vem em primeiro lugar.",
    explicacao: `Somos a ${DADOS_CAPITALCRED.nomeFantasia} (CNPJ ${DADOS_CAPITALCRED.cnpj}), assessoria especializada em revisão de consignado. Nós nunca cobramos nenhuma taxa antecipada, não pedimos senha do seu banco e toda formalização é feita exclusivamente pelo link oficial do banco com a sua biometria facial.`,
    proximoPassoOpcional:
      "Se quiser conferir nossos dados cadastrais completos, o consultor pode te encaminhar a confirmação documental; seguimos apenas no ritmo em que você se sentir seguro.",
    criterioEncerramento: "Se o cliente continuar inseguro e preferir não seguir, encerrar imediatamente com respeito.",
    diretriz: `OBJEÇÃO DE SEGURANÇA DETECTADA: Valide o cuidado do cliente (ele está certo em ser cauteloso). Informe com transparência que somos a ${DADOS_CAPITALCRED.nomeFantasia}, que JAMAIS pedimos valores adiantados ou senhas e que a assinatura é 100% no link oficial do banco via biometria facial. Não invente número de CNPJ sem confirmação documental.`,
  },
  {
    tipo: TIPOS_OBJECAO.ME_CHAMA_DEPOIS,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:me\s+chama\s+(?:depois|amanh[aã]|mais\s+tarde|na\s+semana\s+que\s+vem)|fala\s+comigo\s+(?:depois|amanh[aã]|mais\s+tarde)|agora\s+(?:estou|t[oô])\s+ocupad[oa]|no\s+momento\s+estou\s+no\s+trabalho|depois\s+a\s+gente\s+se\s+fala)\b/i,
    estrategia: "Respeitar a ocupação atual do cliente e combinar horário confortável para retorno.",
    identificacaoContextual: "Cliente ocupado no momento, solicitando retomada do contato posteriormente.",
    reconhecimento: "Tranquilo, não quero te atrapalhar agora.",
    explicacao: "Deixo sua análise pré-separada aqui para quando você estiver mais livre.",
    proximoPassoOpcional: "Qual horário fica mais confortável para eu te dar um alô sem te incomodar?",
    criterioEncerramento:
      "Respeitar o adiamento, não mandar mensagens repetidas no mesmo turno e aguardar a janela combinada.",
    diretriz:
      "PEDIDO DE CONTATO DEPOIS: Respeite imediatamente a ocupação do cliente. Seja breve, diga que não vai atrapalhar agora e deixe combinado de retomar no horário que for melhor para ele.",
  },
  {
    tipo: TIPOS_OBJECAO.VOU_PENSAR,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:(?:vou|preciso|t[oô]|estou|fico|continuo|ainda\s+(?:t[oô]|estou|vou|fico))\s+(?:pensando|analisando|avaliando|pensar|analisar|avaliar)|pensando\s+ainda|deixa\s+eu\s+ver|depois\s+eu\s+vejo|depois\s+(?:eu\s+)?(?:falo|vejo|retorno|chamo|aviso|te\s+procuro|procuro)|se\s+(?:eu\s+)?decidir[,\s]+(?:eu\s+)?(?:te\s+)?(?:procuro|chamo|aviso|retorno)|(?:sem|n[aã]o\s+tenho)\s+pressa|qualquer\s+coisa\s+(?:eu\s+)?(?:te\s+)?(?:chamo|aviso|procuro)|vou\s+dar\s+uma\s+pensada|vou\s+analisar)\b/i,
    estrategia: "Respeitar o tempo de decisão do cliente e colocar-se à disposição para esclarecer dúvidas.",
    identificacaoContextual:
      "Cliente pedindo tempo para refletir sobre a proposta ou inseguro sobre algum ponto não dito.",
    reconhecimento: "Com certeza, decisão financeira tem que ser tomada com calma e segurança.",
    explicacao: "Os dados da sua análise ficam anotados aqui comigo para você avaliar sem pressa.",
    proximoPassoOpcional:
      "Só para eu não deixar nenhuma ponta solta: ficou alguma dúvida sobre a parcela ou sobre o prazo que eu já possa te esclarecer?",
    criterioEncerramento: "Se o cliente confirmar que só quer pensar sozinho, agradecer e encerrar o turno sem insistir.",
    diretriz:
      "Respeite o tempo de reflexão sem criar urgência artificial e pergunte apenas se ficou alguma dúvida que possa esclarecer.",
  },
  {
    tipo: TIPOS_OBJECAO.CONVERSAR_FAMILIA,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:(?:falar|conversar|ver|consultar)\s+com\s+(?:a\s+|o\s+)?(?:minha\s+|meu\s+)?(?:esposa|marido|fam[ií]lia|filh[oa]|mulher)|conversar\s+em\s+casa|(?:meu\s+marido|minha\s+esposa|a\s+patroa)\s+(?:quem|que)\s+(?:me\s+ajuda|cuida))\b/i,
    estrategia: "Apoiar a decisão em família sem pressionar pelo fechamento imediato e sem mudar de assunto.",
    identificacaoContextual: "Decisão compartilhada com cônjuge ou familiar.",
    reconhecimento: "Perfeito, conversar em família antes de decidir é sempre o melhor caminho.",
    explicacao:
      "Para facilitar sua conversa aí em casa, o resumo é bem simples: trata-se do refinanciamento do contrato atual no Santander com prazo, parcela e valor de liberação conforme a simulação validada.",
    proximoPassoOpcional:
      "Quer que eu deixe esse resumo organizado aqui em uma mensagem curta para vocês olharem juntos?",
    criterioEncerramento: "Aguardar a decisão da família sem pressionar por resposta imediata.",
    permitirRegra120Meses: true,
    diretriz:
      "Valide a conversa com a família com naturalidade e ofereça deixar um resumo simples para avaliarem juntos com calma.",
  },
  {
    tipo: TIPOS_OBJECAO.JA_TEM_CONSULTOR,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:j[aá]\s+(?:tenho|falo\s+com)\s+(?:um\s+|outro\s+)?(?:consultor|atendente|corretor|gerente|banco|onde\s+fa[cç]o)|j[aá]\s+estou\s+fazendo\s+com\s+outra\s+pessoa|meu\s+gerente\s+j[aá]\s+faz|fa[cç]o\s+sempre\s+com\s+o\s+mesmo)\b/i,
    estrategia: "Respeito ao relacionamento atual do cliente, deixando o canal aberto sem pressão.",
    identificacaoContextual: "Cliente já atendido por outro consultor ou gerente bancário.",
    reconhecimento: "Que ótimo que você já tem alguém de confiança acompanhando seus contratos.",
    explicacao:
      "Como trabalhamos com mesa especializada em revisão e redução de taxa do Santander, às vezes conseguimos condições de tabela diferenciadas sem custo nenhum para comparar.",
    proximoPassoOpcional:
      "Se você quiser uma segunda opinião gratuita só para ter certeza de que está pegando a melhor condição, fico à disposição; se preferir manter apenas com seu consultor atual, respeito totalmente.",
    criterioEncerramento:
      "Se o cliente preferir continuar exclusivamente com o consultor atual, encerrar cordialmente.",
    diretriz:
      "Valorize o fato de ele já ter alguém de confiança e deixe o canal aberto caso queira comparar condições no futuro.",
  },
  {
    tipo: TIPOS_OBJECAO.NAO_TEM_INTERESSE,
    gravidade: "moderada",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[aã]o\s+tenho\s+interesse|(?<!\bd[uú]vida[s]?\s+(?:n[aã]o\s+ficou\s+|n[aã]o\s+|sobre\s+[^\n.,!?]{1,30}\s+n[aã]o\s+ficou\s+))\bn[aã]o\s*,?\s*obrigad[oa](?!\s+o\s+que\s+eu\s+preciso|\s+pode\s+me\s+mandar|\s+quanto|\s+mas\s+me\s+manda)|n[aã]o\s+quero\s+(?:agora|mesmo|mais(?:\s+fazer)?|obrigad[oa]|ver|nada|isso|fazer)(?!\s+(?:s[oó]\s+)?(?:diminuir|baixar|reduzir))|sem\s+interesse|agora\s+n[aã]o(?:\s+quero)?|deixa\s+pra\s+(?:depois|l[aá])|deixa,\s*n[aã]o\s+quero|n[aã]o\s+preciso(?!\s+de\s+(?:dinheiro|troco|extra))|n[aã]o\s+me\s+interessa)\b/i,
    estrategia: "Respeito imediato à decisão do cliente. Encerrar sem insistência e desativar follow-up automático.",
    identificacaoContextual:
      "Negativa inicial ('não tenho interesse') — muitas vezes reflexo automático por achar que é oferta de novo empréstimo.",
    reconhecimento: "Entendo perfeitamente, e fique tranquilo que não vou insistir.",
    explicacao:
      "Só para você saber do que se tratava: não era oferta de empréstimo novo para aumentar seu desconto, e sim um aviso de revisão para reduzir os juros do contrato que você já tem no Santander.",
    proximoPassoOpcional:
      "Se preferir encerrar por aqui, tudo bem e respeito totalmente; se quiser apenas conferir se o seu contrato tem redução disponível, fico à disposição.",
    criterioEncerramento:
      "Se o cliente reiterar o desinteresse ('não quero mesmo'), encerrar imediatamente e desativar o atendimento automático.",
    diretriz:
      "Acolha a resposta com educação e pergunte de forma leve se prefere encerrar por aqui, encerrando imediatamente caso ele confirme.",
  },
  {
    tipo: TIPOS_OBJECAO.CONFIRMACAO_DOCUMENTOS,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:s[oó]\s+isso(?:\s+mesmo)?|apenas\s+isso|precisa\s+de\s+mais\s+alguma\s+coisa|mais\s+nada)\b/i,
    estrategia: "Confirmação clara do andamento da conferência documental.",
    identificacaoContextual: "Cliente confirmando se a documentação enviada ou solicitada já é suficiente.",
    reconhecimento: "Isso mesmo, bem simples!",
    explicacao:
      "Com essa documentação conferida pelo consultor e pelo gerente, sua proposta já segue para a formalização segura no banco.",
    proximoPassoOpcional: "Assim que a conferência terminar eu já te aviso por aqui.",
    criterioEncerramento: "Manter acompanhamento tranquilo até a validação humana.",
    diretriz:
      "Confirme com tranquilidade que com a documentação conferida a proposta segue para análise e formalização no banco.",
  },
  {
    tipo: TIPOS_OBJECAO.NAO_ENTENDEU,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    gatilho:
      /\b(?:n[aã]o\s+entendi|como\s+(?:assim|funciona\s+isso)|explica\s+melhor|t[aá]\s+confuso|que\s+portabilidade|que\s+redu[cç][aã]o)\b/i,
    estrategia:
      "Explicação simples em uma ou duas frases sobre a revisão de condições do contrato, sem prometer taxas ou valores não simulados.",
    identificacaoContextual: "Dúvida geral sobre o funcionamento da revisão/refinanciamento de consignado.",
    reconhecimento: "Claro, me deixa explicar de um jeito bem simples.",
    explicacao:
      "Nós revisamos o contrato consignado que você já possui no Santander para baixar a taxa de juros. Com isso, você pode escolher entre diminuir o peso do desconto ou liberar um valor (troco) na sua conta mantendo a mesma parcela mensal, conforme os prazos confirmados na simulação.",
    proximoPassoOpcional: "Qual dessas duas opções faria mais sentido para o seu momento hoje?",
    criterioEncerramento: "Se após a explicação o cliente não demonstrar interesse, encerrar cordialmente.",
    permitirRegra120Meses: true,
    diretriz:
      "Explique de forma curta e clara o que está sendo verificado no contrato dele, sem inventar números.",
  },
].map((item) => ({
  ...item,
  regex: item.gatilho,
}));

const PADROES_FECHAMENTO = [
  /\b(?:pode\s+(?:fazer|seguir|mandar(?:\s+o\s+link)?|dar\s+andamento)|fechado|bora\s+fechar|vamos\s+fazer|vamos\s+seguir|vamos\s+fechar|concordo|quero\s+sim|aceito(?:\s+a\s+proposta)?|gostei(?:\s+da\s+(?:proposta|redu[cç][aã]o))?|pode\s+ser|t[aá]\s+bom|beleza\s+pode|vamos\s+nessa|pode\s+sim|quero\s+fazer|quero\s+fechar|quero\s+contratar|como\s+fa[cç]o\s+pra\s+fechar)\b/i,
];

export function criarObjetoAcordoFechamento() {
  return {
    tipo: TIPOS_OBJECAO.ACORDO_FECHAMENTO,
    subtipo: null,
    gravidade: "baixa",
    exigeHandoffHumano: false,
    exigeValidacaoHumana: false,
    estrategia:
      "Condução organizada da etapa de documentação, pedindo um item por vez de forma clara e sem escolha forçada.",
    identificacaoContextual: "Cliente demonstrando intenção clara de fechar a proposta.",
    reconhecimento: "Perfeito, vamos dar andamento no seu caso com toda segurança.",
    explicacao:
      "Agora fazemos a conferência rápida dos dados para o consultor e o gerente prepararem sua formalização no Santander.",
    proximoPassoOpcional: "Me confirma ou envia apenas o próximo item pendente para seguirmos.",
    criterioEncerramento: "Conduzir até a conferência do consultor/gerente sem pressão artificial.",
    permitirRegra120Meses: false,
    permitirRegraPS: false,
    diretriz:
      "Confirme o andamento e solicite apenas o próximo documento pendente de forma simples e direta.",
  };
}

export const PADROES_OBJECAO = [
  ...CATALOGO_OBJECOES,
  {
    ...criarObjetoAcordoFechamento(),
    gatilho: PADROES_FECHAMENTO[0],
    regex: PADROES_FECHAMENTO[0],
  },
];

/**
 * Detecta se a mensagem do cliente é um sinal claro de acordo/fechamento.
 */
export function identificarAcordoFechamento(texto) {
  if (!texto || typeof texto !== "string") return null;

  // Não confunde negação ("não quero fechar") com acordo
  if (/\b(?:nao|n[aã]o|nunca|jamais)\b/i.test(texto)) return null;

  for (const padrao of PADROES_FECHAMENTO) {
    if (padrao.test(texto)) {
      return { ...criarObjetoAcordoFechamento(), textoOriginal: texto };
    }
  }

  return null;
}

/**
 * Analisa o texto do cliente e retorna a objeção ou acordo identificado, se houver.
 */
export function identificarObjecao(texto) {
  if (!texto || typeof texto !== "string") return null;

  const ehNegacaoHumano =
    /\b(?:n[aã]o\s+(?:quero|vou|posso|preciso(?:\s+de)?)\s+(?:falar\s+com(?:\s+(?:uma?\s+|algum[a]?\s+)?)?(?:humano|atendente|consultor|gerente|pessoa|ningu[eé]m)|atendimento(?!\s+com\s+rob[oô])|atendente(?:\s+agora)?)|sem\s+(?:atendente|humano|consultor)|n[aã]o\s+precisa\s+de\s+(?:atendente|humano|pessoa)|n[aã]o\s+quero\s+falar\s+com\s+ningu[eé]m)\b/i.test(
      texto
    );

  const pediuHumano =
    !ehNegacaoHumano &&
    /\b(?:falar\s+com\s+(?:uma?\s+|algum[a]?\s+)?(?:humano|atendente|consultor|gerente|pessoa)|atendente\s+humano|(?:pessoa|alguem|humano|atendente|consultor)\s+de\s+verdade|atendimento\s+humano|(?:passa|passar|transfere|transferir|chama|chamar|encaminhe|encaminhar)\s+(?:pra|para|pro|ao?)?\s*(?:uma?\s+)?(?:alguem|humano|atendente|consultor|pessoa)|quero\s+(?:uma?\s+)?(?:pessoa|humano|atendente|consultor)(?:\s+de\s+verdade)?|tem\s+(?:algu[eé]m|uma?\s+pessoa)\s+humano|(?:n[aã]o\s+quero|sem)\s+(?:rob[oô]|m[aá]quina|bot)[,\s]+(?:quero|me\s+passa|passa)\s+(?:uma?\s+)?(?:pessoa|humano|atendente|consultor))\b/i.test(
      texto
    );

  const perguntouValoresOuFamilia =
    /\b(?:taxa|taxas|juros|parcela|parcelas|valor|valores|total|cet|simula|simular|simula[cç][aã]o)\b/i.test(texto) &&
    /\b(?:marido|esposa|fam[ií]lia|c[oô]njuge)\b/i.test(texto);

  const querReduzirParcela =
    /\b(?:baixar|reduzir|diminuir|abaixar)\s+(?:o\s+valor\s+)?(?:d[ae]\s+)?(?:parcela|presta[cç][aã]o)\b/i.test(texto) ||
    /\b(?:s[oó]\s+quero|s[oó]\s+tenho\s+interesse\s+em|meu\s+interesse\s+[eé]\s+(?:s[oó]\s+)?)\s*(?:baixar|reduzir|diminuir|abaixar)\b/i.test(texto) ||
    (/\b(?:n[aã]o\s+quero|n[aã]o\s+preciso\s+de)\s+(?:dinheiro(?:\s+extra|\s+na\s+conta)?|troco)\b/i.test(texto) &&
      /\b(?:parcela|presta[cç][aã]o|redu[cç][aã]o|reduzir|baixar|diminuir)\b/i.test(texto));

  const ehCancelamentoDeContratoOuDuvida =
    /\b(?:cancelar|cancelamento)\s+(?:d[oe]\s+|a\s+|o\s+)?(?:empr[eé]stimo|contrato|proposta|simula[cç][aã]o|opera[cç][aã]o|portabilidade|refin)\b/i.test(texto) ||
    /\b(?:como|onde|qual|posso|consigo|tem\s+como)\s+(?:eu\s+)?(?:fa[cç]o\s+pra\s+)?cancelar\b/i.test(texto);

  const acordo = identificarAcordoFechamento(texto);
  const recusaPrazo = /\bn[aã]o\s+quero\s+(?:esse|este)\s+prazo\b|\b\d{2,3}\s*(?:meses|parcelas)\s+[eé]\s+muito\b/i.test(texto);
  const suspeitaFraude = /\b(?:golpe|fraude|estelionato)\b/i.test(texto);
  for (const item of CATALOGO_OBJECOES) {
    if (suspeitaFraude && item.tipo === TIPOS_OBJECAO.DUVIDA_ORIGEM_CONTATO) continue;
    if (recusaPrazo && [TIPOS_OBJECAO.RECUSA_OFERTA, TIPOS_OBJECAO.NAO_TEM_INTERESSE].includes(item.tipo)) continue;
    if (pediuHumano && (item.tipo === TIPOS_OBJECAO.ENCERRAR_CONVERSA || item.tipo === TIPOS_OBJECAO.NAO_TEM_INTERESSE)) {
      continue;
    }
    if (perguntouValoresOuFamilia && item.tipo === TIPOS_OBJECAO.NAO_TEM_INTERESSE) {
      continue;
    }
    if (querReduzirParcela && (item.tipo === TIPOS_OBJECAO.NAO_TEM_INTERESSE || item.tipo === TIPOS_OBJECAO.RECUSA_OFERTA)) {
      continue;
    }
    if (item.tipo === TIPOS_OBJECAO.DUVIDA_COMO_FUNCIONA && (acordo || /\bn[aã]o\s+entend\w*/i.test(texto))) {
      continue;
    }
    if (item.tipo === TIPOS_OBJECAO.OPT_OUT_EXPLICITO) {
      const temPedidoDescadastroExplicito =
        /\b(?:descadastr(?:ar|e|em|a|ou|amento|o)|desinscrev(?:er|a|am|o))\b/i.test(texto) ||
        /\bn[aã]o\s+me\s+(?:mande|manda|chame|chama|envie|envia)\s+mais\s+(?:mensagens?|msgs?|zaps?)\b/i.test(texto) ||
        /\bn[aã]o\s+quero\s+(?:mais\s+)?(?:receber\s+)?(?:mensagens?|msgs?|zaps?|contato)\b/i.test(texto) ||
        /\b(?:tire|tira|tirem|tirar|remover?|remova|removam)\s+(?:(?:o\s+)?(?:meu\s+)?(?:n[uú]mero|contato|telefone|zap)|da\s+(?:base|lista|cadastro|sistema))\b/i.test(texto);

      const temNegacaoDescadastro =
        /\b(?:n[aã]o|nunca|jamais)\s+(?:quero|vou|posso|precisa(?:\s+de)?|pedi|solicitei|autorizei|desejo)\s+(?:para\s+)?(?:me\s+)?(?:descadastr\w*|sair(?:\s+da\s+lista)?|cancelar\s+(?:o\s+)?(?:cadastro|contato|mensagens?))\b/i.test(texto) ||
        /\b(?:quero|desejo|gostaria\s+de)\s+continuar\s+recebendo\b/i.test(texto) ||
        /\bn[aã]o\s+quero\s+me\s+descadastr\w*\b/i.test(texto) ||
        /\bsem\s+(?:descadastr\w*|sair(?:\s+da\s+lista)?)\b/i.test(texto) ||
        /\bn[aã]o\s+(?:o\s+)?(?:meu\s+)?cadastro\b/i.test(texto);

      const ehDuvidaOuCitacaoDescadastro =
        /\b(?:op[cç][aã]o|bot[aã]o|fun[cç][aã]o|termo|palavra|escreveram|mandaram|disseram|citou|citam|veio)\b.{0,30}\bdescadastr\w*\b/i.test(texto) ||
        /\bdescadastr\w*\b.{0,30}\bcomo\s+exemplo\b/i.test(texto) ||
        /["“'][^"“”']*descadastr[^"“”']*["”']/i.test(texto) ||
        /\bdescadastr\w*[,\s]+(?:o\s+que\s+(?:significa|[eé])|para\s+que\s+serve)\b/i.test(texto) ||
        /\bo\s+que\s+(?:significa|[eé])\s+(?:esse\s+|a\s+op[cç][aã]o\s+)?descadastr/i.test(texto);

      if (
        temNegacaoDescadastro ||
        ehDuvidaOuCitacaoDescadastro ||
        (ehCancelamentoDeContratoOuDuvida && !temPedidoDescadastroExplicito)
      ) {
        continue;
      }
    }
    if (item.gatilho.test(texto)) {
      return {
        tipo: item.tipo,
        subtipo: item.subtipo || null,
        gravidade: item.gravidade || "moderada",
        exigeHandoffHumano: Boolean(item.exigeHandoffHumano),
        exigeValidacaoHumana: Boolean(item.exigeValidacaoHumana),
        estrategia: item.estrategia,
        identificacaoContextual: item.identificacaoContextual,
        reconhecimento: item.reconhecimento,
        explicacao: item.explicacao,
        proximoPassoOpcional: item.proximoPassoOpcional,
        criterioEncerramento: item.criterioEncerramento,
        permitirRegra120Meses: Boolean(item.permitirRegra120Meses),
        permitirRegraPS: Boolean(item.permitirRegraPS),
        diretriz: item.diretriz,
      };
    }
  }

  return acordo;
}

// Alias semântico para compatibilidade com módulos do pipeline
export const detectarObjecao = identificarObjecao;
