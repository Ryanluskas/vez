/*
  ============================================================================
  MOTOR DE ANTIRREPETIÇÃO COM 6 MÉTRICAS HONESTAS — MISSÃO 04.1

  Separa rigorosamente:
    1. Repetição dentro da mesma conversa (prioridade máxima)
    2. Repetição entre clientes diferentes
    3. Repetição semântica intra-conversa (Jaccard de tokens >= 0.65)
    4. Repetição de perguntas já respondidas
    5. Repetição de apresentações na mesma conversa
    6. Repetição de áudios
  ============================================================================
*/

function norm(texto = "") {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/^[a-z]{3,18},\s+/, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(texto = "") {
  return new Set(
    norm(texto)
      .split(" ")
      .filter((w) => w.length >= 3)
  );
}

export function jaccardSemantico(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  const union = ta.size + tb.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Seleciona a melhor resposta candidata evitando repetição exata, semântica e
 * reapresentação dentro da MESMA conversa.
 */
export function escolherRespostaSemRepetirIntraConversa(
  candidatas = [],
  historicoBotConversa = [],
  { jaSeApresentou = false } = {}
) {
  const lista = (Array.isArray(candidatas) ? candidatas : []).filter(Boolean);
  if (lista.length === 0) return "";

  const prevs = (Array.isArray(historicoBotConversa) ? historicoBotConversa : [])
    .map((m) => (typeof m === "string" ? m : String(m?.texto || "")))
    .filter(Boolean);
  const prevNorm = new Set(prevs.map(norm));

  const pontuadas = lista.map((cand, idx) => {
    const cNorm = norm(cand);
    const exata = prevNorm.has(cNorm);
    const maxSem = prevs.reduce((mx, p) => Math.max(mx, jaccardSemantico(cand, p)), 0);
    const reapresenta = jaSeApresentou && /atendimento automatizado do ryan/i.test(cand);
    let penalidade = 0;
    if (exata) penalidade += 100;
    if (maxSem >= 0.65) penalidade += 40;
    if (reapresenta) penalidade += 60;
    penalidade += maxSem * 20;
    return { cand, idx, penalidade };
  });

  pontuadas.sort((a, b) => a.penalidade - b.penalidade || a.idx - b.idx);
  return pontuadas[0].cand;
}

/**
 * Mede as 6 métricas separadas de repetição sobre um conjunto de conversas.
 */
export function analisarRepeticaoConversas(conversas = []) {
  let totalTurnosBot = 0;
  let repIntra = 0;
  let repSemIntra = 0;
  let repEntreClientes = 0;
  let repPerguntasRespondidas = 0;
  let repApresentacoes = 0;
  let repAudios = 0;

  const vistasEntreClientes = new Set();

  for (const conv of conversas) {
    const turnos = Array.isArray(conv?.turnos) ? conv.turnos : [];
    const vistasNaConv = new Set();
    const textosNaConv = [];
    const perguntasFeitas = new Set();
    const audiosNaConv = new Set();
    let apresentacoesNaConv = 0;

    for (const t of turnos) {
      const resp = String(t?.textoFinal ?? t?.resposta ?? "").trim();
      if (!resp) continue;
      totalTurnosBot++;
      const n = norm(resp);

      if (vistasNaConv.has(n)) repIntra++;
      if (textosNaConv.some((prev) => jaccardSemantico(prev, resp) >= 0.65)) repSemIntra++;
      if (vistasEntreClientes.has(n)) repEntreClientes++;

      if (/atendimento automatizado do ryan/i.test(resp)) {
        apresentacoesNaConv++;
        if (apresentacoesNaConv > 1 && !/quem e|robo|pessoa/i.test(norm(t?.cliente || ""))) {
          repApresentacoes++;
        }
      }

      if (resp.includes("?")) {
        const perg = norm(resp.split(/(?<=[.!?])\s+/).pop() || "");
        if (perg.length >= 12) {
          if (perguntasFeitas.has(perg)) repPerguntasRespondidas++;
          perguntasFeitas.add(perg);
        }
      }

      if (t?.canal === "audio" && t?.audioId) {
        if (audiosNaConv.has(t.audioId)) repAudios++;
        audiosNaConv.add(t.audioId);
      }

      vistasNaConv.add(n);
      textosNaConv.push(resp);
    }

    for (const n of vistasNaConv) vistasEntreClientes.add(n);
  }

  const pct = (v) => (totalTurnosBot ? Math.round((v / totalTurnosBot) * 1000) / 10 : 0);

  return {
    totalTurnosBot,
    repeticaoDentroMesmaConversaPct: pct(repIntra),
    repeticaoSemanticaIntraConversaPct: pct(repSemIntra),
    repeticaoEntreClientesDiferentesPct: pct(repEntreClientes),
    repeticaoPerguntasRespondidas: repPerguntasRespondidas,
    repeticaoApresentacoes: repApresentacoes,
    repeticaoAudios: repAudios,
  };
}

/*
  ============================================================================
  COMPOSIÇÃO CONTEXTUAL VARIADA (REDUÇÃO REAL DA REPETIÇÃO ENTRE CLIENTES)

  Em vez de devolver sempre as mesmas 1–3 strings fixas, combina aberturas,
  núcleos factuais e fechamentos coerentes com a pergunta original e o tom,
  priorizando textos ainda não usados tanto na MESMA conversa quanto na
  janela recente entre clientes diferentes.
  ============================================================================
*/
const NUCLEOS_FACTUAIS = Object.freeze({
  produto_nao_autorizado: {
    aberturas: ["Pra deixar bem claro:", "Direto ao ponto:", "Já respondendo sua dúvida:", "Informando certinho:", "Sem rodeio:"],
    corpos: [
      "não trabalhamos com garantia de imóvel ou veículo.",
      "atuamos exclusivamente com revisão e análise de crédito consignado em folha.",
      "nosso foco é somente crédito consignado existente, sem imóvel ou carro como garantia.",
      "não operamos financiamento de veículo nem crédito com garantia imobiliária.",
      "esse tipo de garantia não faz parte da nossa operação — fazemos apenas consignado.",
    ],
    fechos: [
      "Se você tiver contrato consignado ativo, posso explicar como funciona a análise.",
      "Quer saber como revisamos contratos consignados existentes?",
      "Se o seu caso for consignado em folha, seguimos por aqui.",
      "Ficando dúvida sobre consignado, só me falar.",
      "Posso verificar se existe alternativa para seu consignado atual se quiser.",
    ],
  },
  gratuidade_ou_ps: {
    aberturas: ["Falando com total transparência:", "Explicando certinho:", "Pra não ficar nenhuma dúvida:", "Respondendo direto:", "Bem claro sobre custos:"],
    corpos: [
      "a análise inicial não cobra pagamento adiantado nem boleto prévio.",
      "você não paga nada antes de olhar a simulação oficial.",
      "não há cobrança antecipada para verificar as condições do contrato.",
      "zero Pix ou depósito antes de simular seu consignado.",
      "a consulta preliminar é sem custo antecipado.",
    ],
    fechos: [
      "Se decidir fechar uma redução, a prestação de serviço (40% PS / 60% líquido) vem discriminada antes da assinatura.",
      "Quando há fechamento, bruto, prestação de serviço e líquido aparecem separados por escrito antes de confirmar.",
      "Somente se você aprovar a proposta completa existe remuneração do serviço, tudo discriminado antes.",
      "Todos os custos e a PS ficam abertos na proposta antes de qualquer decisão.",
      "Nada é assinado sem você ver exatamente quanto fica líquido e quanto é a prestação de serviço.",
    ],
  },
  garantia_aprovacao: {
    aberturas: ["Sendo bem honesto:", "Falando com transparência:", "Sem prometer o que não depende da gente:", "Respondendo direto:", "Pra ser claro desde já:"],
    corpos: [
      "não consigo garantir aprovação na hora nem as melhores taxas sem o retorno do banco.",
      "não prometemos aprovação garantida nem prazo imediato de liberação.",
      "toda aprovação, taxa e prazo dependem exclusivamente da análise oficial do banco.",
      "nenhuma condição final pode ser garantida antes da simulação oficial.",
      "o resultado depende das regras do banco e do seu contrato atual.",
    ],
    fechos: [
      "O que fazemos é solicitar a análise pra você avaliar números reais com calma.",
      "Se autorizar a simulação, você confere o retorno oficial antes de decidir.",
      "Quer que a gente consulte as possibilidades reais sem compromisso?",
      "Quando quiser checar sem promessa prévia, me diz se autoriza a simulação.",
      "Aí você avalia os números oficiais no seu tempo.",
    ],
  },
  origem_numero: {
    aberturas: ["Boa pergunta:", "Faz bem em perguntar:", "Respondendo com transparência:", "Explicando certinho:", "Direto ao ponto:"],
    corpos: [
      "seu contato veio de uma lista de campanha comercial da Capital Cred.",
      "esse número consta em uma base comercial de acompanhamento da Capital Cred.",
      "encontramos seu contato numa lista de revisão de consignado usada pela equipe do Ryan.",
      "seu telefone está em uma lista de prospecção comercial da Capital Cred.",
      "esse contato faz parte de uma campanha de acompanhamento do atendimento do Ryan.",
    ],
    fechos: [
      "Se preferir não receber mensagens por aqui, retiro seu número imediatamente.",
      "Caso queira sair da lista, é só pedir que paro agora mesmo.",
      "Se não fizer sentido conversar sobre isso, descadastro na hora.",
      "Qualquer pedido para encerrar é respeitado imediatamente.",
      "Prefere saber o motivo do contato ou sair da lista?",
    ],
  },
  trabalha_santander: {
    aberturas: ["Deixando bem claro:", "Respondendo direto:", "Por transparência:", "Explicando certinho:", "Sem confusão:"],
    corpos: [
      "não somos funcionários diretos do Santander — a Capital Cred atua como correspondente bancário.",
      "a Capital Cred não é agência direta do Santander, somos correspondente bancário especializado em consignado.",
      "não falamos como banco Santander, e sim como correspondente bancário autorizado a encaminhar análises.",
      "somos uma assessoria/correspondente bancário independente que formaliza pelo canal oficial do banco.",
      "trabalhamos em parceria operacional, sem vínculo de funcionário direto do Santander.",
    ],
    fechos: [
      "Toda conferência e assinatura final acontecem direto no link oficial do banco.",
      "Você sempre pode validar a proposta diretamente no aplicativo do seu banco.",
      "Por isso nunca pedimos senha nem pagamento antecipado.",
      "Quer entender como funciona a verificação no canal oficial?",
      "Seguimos só se você se sentir confortável.",
    ],
  },
  quem_e: {
    aberturas: ["Olá!", "Oi, tudo bem?", "Prazer responder:", "Por transparência:", "Direto ao ponto:"],
    corpos: [
      "aqui é o atendimento automatizado do Ryan, consultor financeiro da Capital Cred.",
      "você fala com a etapa automatizada do atendimento do Ryan, na Capital Cred.",
      "sou o atendimento inicial automatizado do Ryan, consultor da Capital Cred.",
      "esta primeira etapa é automatizada e faz parte do atendimento do Ryan na Capital Cred.",
      "é o atendimento automatizado do Ryan (Capital Cred), focado em revisão de consignado.",
    ],
    fechos: [
      "Se preferir falar direto com o Ryan, é só me avisar que ele assume.",
      "Quer que eu explique rapidinho o motivo do contato?",
      "Posso resumir em duas linhas como funciona a análise.",
      "Quando quiser atendimento humano direto, me chama aqui.",
      "Como prefere seguir?",
    ],
  },
  aumenta_prazo: {
    aberturas: ["Boa pergunta sobre o prazo:", "Explicando com transparência:", "Ponto muito importante:", "Olhando isso direito:", "Falando a verdade:"],
    corpos: [
      "dependendo da opção de refinanciamento, o prazo total pode aumentar sim.",
      "manter ou aliviar a parcela não garante que o prazo continue igual.",
      "algumas alternativas estendem o prazo total e alteram a soma paga ao longo do tempo.",
      "o prazo pode se alongar conforme o desenho da operação no banco.",
      "não escondemos alongamento de prazo: só dá pra ver o impacto exato na simulação.",
    ],
    fechos: [
      "Mostramos prazo total, parcela e custo completo abertos antes de qualquer aceite.",
      "Você compara todas as condições por escrito antes de decidir se compensa.",
      "Se preferir não alongar, também respeitamos essa prioridade.",
      "Nada avança sem você conferir o número real de meses.",
      "Quer que eu veja as opções na simulação para você comparar?",
    ],
  },
  aumenta_parcela: {
    aberturas: ["Respondendo certinho:", "Falando com transparência:", "Sem cravar antes da hora:", "Explicando o funcionamento:", "Ponto importante:"],
    corpos: [
      "a revisão analisa o contrato que você já tem, mas não podemos cravar o valor da parcela antes da simulação oficial.",
      "a ideia não é criar uma segunda parcela separada, e a confirmação real só vem após o retorno do banco.",
      "não prometemos valor de parcela sem consultar o contrato — a análise mostra se mantém, reduz ou não compensa.",
      "evitamos afirmar resultado sem simulação: primeiro conferimos seu contrato atual no banco.",
      "a proposta oficial é que confirma exatamente como fica a parcela mensal.",
    ],
    fechos: [
      "Só avançamos se a condição fizer sentido de verdade pra você.",
      "Você analisa todos os números antes de tomar qualquer decisão.",
      "Quer autorizar a consulta oficial para ver os dados reais?",
      "Se não houver vantagem clara, recomendamos não fechar.",
      "Ficou mais tranquilo assim?",
    ],
  },
  golpe: {
    aberturas: ["Você faz certo em conferir:", "Cuidado hoje em dia é essencial:", "Super válido desconfiar:", "Segurança em primeiro lugar:", "Faz bem em checar:"],
    corpos: [
      "na Capital Cred nunca pedimos senha nem Pix adiantado para simular.",
      "nosso processo não exige depósito prévio, boleto antes nem senha bancária.",
      "não cobramos nenhum valor adiantado para olhar opções de consignado.",
      "toda verificação pode ser conferida por você direto no aplicativo oficial do banco.",
      "a formalização final acontece somente no link oficial do banco com biometria facial.",
    ],
    fechos: [
      "Se quiser, explico primeiro como você mesmo valida tudo com calma.",
      "Não seguimos nenhum passo sem você se sentir seguro.",
      "Caso prefira falar direto com o Ryan, é só me chamar.",
      "Posso tirar mais alguma dúvida sobre segurança?",
      "Fique à vontade para perguntar o que quiser.",
    ],
  },
  porque_cobram: {
    aberturas: ["Explicando de forma direta:", "Falando abertamente:", "Respondendo certinho:", "Sem custo escondido:", "Transparência total:"],
    corpos: [
      "a prestação de serviço remunera a análise, comparação das propostas e acompanhamento com o banco.",
      "esse valor cobre todo o trabalho de consultoria e condução da operação até a formalização.",
      "a remuneração existe apenas se você decidir fechar uma operação de redução.",
      "nada é cobrado adiantado: a PS remunera a assessoria concluída.",
      "mostramos valor bruto, remuneração do serviço (40%) e líquido (60%) separados.",
    ],
    fechos: [
      "Tudo vem discriminado por escrito antes de você assinar.",
      "Se o resultado não compensar, você não tem obrigação de fechar.",
      "Você decide somente depois de ver o valor exato.",
      "Ficou clara essa divisão?",
      "Qualquer dúvida sobre os números, me avisa.",
    ],
  },
  quanto_sobra: {
    aberturas: ["Pra não chutar número:", "Com sinceridade:", "Sem estimar no escuro:", "Falando certinho:", "Respondendo direto:"],
    corpos: [
      "só conseguimos informar quanto sobra depois da simulação oficial do banco.",
      "cada contrato gera um resultado diferente na análise oficial.",
      "não estimamos valor líquido sem consultar os dados reais do seu contrato.",
      "o valor líquido exato (já separado da PS) sai apenas na simulação oficial.",
      "só passamos números confirmados diretamente pelo retorno bancário.",
    ],
    fechos: [
      "Se quiser saber o valor real, me diz se autoriza pedir a simulação.",
      "Quer que eu solicite a análise pra você avaliar sem compromisso?",
      "Assim que o banco retornar, mostramos tudo discriminado.",
      "Sem autorização sua, não puxamos nenhuma simulação.",
      "Como prefere seguir?",
    ],
  },
  nao_entendi: {
    aberturas: ["Deixa eu falar bem mais simples:", "Vou explicar de outro jeito:", "Resumindo numa ideia só:", "Falando sem termo difícil:", "Pra ficar bem fácil:"],
    corpos: [
      "olhamos o contrato consignado que você já paga hoje e comparamos com o que o banco oferece agora.",
      "não é sair criando dívida nova — é conferir se dá pra melhorar a condição do contrato atual.",
      "comparamos seu desconto atual com as opções vigentes do banco pra ver se vale a pena.",
      "a gente checa se os juros do contrato antigo podem ser revisados por uma opção melhor.",
      "fazemos uma conferência transparente do contrato atual antes de você tomar qualquer decisão.",
    ],
    fechos: [
      "Se não melhorar de verdade, não recomendamos fechar.",
      "Você vê prazo, parcela e custos escritos antes de aceitar.",
      "Ficou mais claro agora?",
      "Me fala qual parte ficou confusa que eu explico melhor.",
      "Podemos ir bem devagar, sem pressa.",
    ],
  },
  quero_pensar: {
    aberturas: ["Tranquilo,", "Sem problema,", "Fica à vontade,", "Claro,", "Certo,"],
    corpos: [
      "pode pensar no seu tempo sem pressa nenhuma.",
      "decisão assim merece calma e análise tranquila.",
      "não criamos urgência aqui — avalie no seu ritmo.",
      "respeitamos totalmente o momento que você precisar.",
      "olhe tudo com calma antes de decidir.",
    ],
    fechos: [
      "Quando quiser retomar, é só mandar mensagem.",
      "Se surgir alguma dúvida depois, estou por aqui.",
      "Qualquer novidade que quiser conferir, me chama.",
      "Sem pressão alguma pra responder agora.",
      "Até quando achar melhor.",
    ],
  },
  conversar_familia: {
    aberturas: ["Faz todo sentido,", "Ótima escolha,", "Com certeza,", "Tranquilo demais,", "Perfeito,"],
    corpos: [
      "conversar com a família antes de decidir é o mais seguro.",
      "decidir junto com calma traz muito mais tranquilidade.",
      "apoiamos totalmente você consultar quem é de confiança.",
      "vale muito a pena mostrar os pontos em casa primeiro.",
      "tomar essa decisão em conjunto é sempre uma boa ideia.",
    ],
    fechos: [
      "Quando vocês conversarem e quiserem tirar dúvidas, só chamar.",
      "Se quiser depois um resumo simples pra mostrarem juntos, me avisa.",
      "Não tem pressa nenhuma por aqui.",
      "Estou à disposição quando quiserem retomar.",
      "Conversa com calma aí.",
    ],
  },
  verificar_no_banco: {
    aberturas: ["Pode conferir sim,", "Super válido,", "Faz muito bem,", "Apoiamos isso,", "Excelente cuidado,"],
    corpos: [
      "verificar direto no seu banco é sempre o caminho mais seguro.",
      "nunca vamos te impedir de confirmar tudo com sua própria agência ou app.",
      "checar diretamente na fonte oficial dá total tranquilidade.",
      "comparar o que aparece no seu banco ajuda você a decidir melhor.",
      "confirmar os detalhes no app oficial antes é a melhor prática.",
    ],
    fechos: [
      "Se depois quiser comparar com uma análise nossa, estou por aqui.",
      "Quando terminar de olhar, me chama se tiver alguma dúvida.",
      "Fica à vontade pra conferir tudo no seu tempo.",
      "Seguimos só se você achar vantajoso depois.",
      "Qualquer coisa, é só mandar mensagem.",
    ],
  },
  recusa_documentos: {
    aberturas: ["Respeito totalmente,", "Sem problema nenhum,", "Tranquilo,", "Tudo bem,", "Certo,"],
    corpos: [
      "você não precisa mandar documento por aqui agora.",
      "já sinalizei sua preferência pro Ryan combinar um canal mais confortável.",
      "pausamos qualquer pedido de documento neste atendimento.",
      "respeitamos seu receio com dados pessoais no WhatsApp.",
      "o Ryan vai ver com você a melhor alternativa segura.",
    ],
    fechos: [
      "Sem pressão alguma pra enviar nada.",
      "Seguimos somente no ritmo em que você se sentir seguro.",
      "Ele retorna por aqui assim que possível.",
      "Obrigado por avisar com clareza.",
      "Fico à disposição se quiser tirar só dúvidas.",
    ],
  },
  falar_humano: {
    aberturas: ["Claro,", "Sem problema,", "Beleza,", "Perfeito,", "Combinado,"],
    corpos: [
      "já pausei a etapa automática e sinalizei sua conversa pro Ryan te responder diretamente.",
      "deixei seu atendimento separado pro Ryan continuar com você.",
      "encaminhei sua conversa direto pro Ryan assumir por aqui.",
      "parei as respostas automáticas para o Ryan falar com você.",
      "já avisei o Ryan pra assumir seu atendimento pessoalmente.",
    ],
    fechos: [
      "Ele retoma com você mantendo todo o contexto da conversa.",
      "Assim que ele estiver disponível, te responde por aqui.",
      "Não vou ficar mandando mensagem automática enquanto isso.",
      "Fica tranquilo que o histórico fica salvo.",
      "Logo ele dá retorno.",
    ],
  },
  sem_interesse: {
    aberturas: ["Tudo bem,", "Tranquilo,", "Certo,", "Respeito sua decisão,", "Anotado,"],
    corpos: [
      "não vamos insistir nem te pressionar por aqui.",
      "vou encerrar este atendimento agora mesmo.",
      "obrigado por avisar com sinceridade.",
      "encerramos por aqui sem nenhuma cobrança.",
      "sua escolha está registrada e respeitada.",
    ],
    fechos: [
      "Se precisar algum dia, é só chamar.",
      "Tenha um ótimo dia!",
      "Agradeço pela atenção.",
      "Fico à disposição caso mude de ideia no futuro.",
      "Obrigado pelo retorno.",
    ],
  },
  opt_out: {
    aberturas: ["Tudo bem,", "Feito,", "Confirmado,", "Certo,", "Anotado,"],
    corpos: [
      "já tirei seu contato da lista e não vamos mais mandar mensagem por aqui.",
      "seu número foi removido da nossa lista de envios.",
      "registrei seu pedido de descadastramento imediatamente.",
      "interrompemos qualquer novo contato por este canal.",
      "você não receberá mais mensagens nossas.",
    ],
    fechos: [
      "Obrigado por avisar.",
      "Desculpe qualquer incômodo.",
      "Tenha um bom dia.",
      "Registro concluído.",
      "Encerramos por aqui.",
    ],
  },
  motivo_contato: {
    aberturas: ["Explicando rapidinho:", "Direto ao ponto:", "Oi, tudo bem?", "Respondendo sua dúvida:", "É bem simples:"],
    corpos: [
      "entramos em contato para verificar se existe oportunidade de melhorar seu contrato consignado atual.",
      "o assunto é análise de revisão do crédito consignado, buscando condições mais vantajosas se fizer sentido.",
      "nosso objetivo é checar se vale a pena revisar seu contrato consignado existente no banco.",
      "cuidamos de análise de crédito consignado para comparar opções reais junto ao banco.",
      "queríamos verificar se há possibilidade de revisar seu contrato consignado com transparência.",
    ],
    fechos: [
      "Quer que eu explique como funciona em poucas palavras?",
      "Se preferir não conversar sobre isso, é só avisar.",
      "Posso te resumir os pontos principais sem compromisso.",
      "Se quiser saber de segurança ou custos antes, pode perguntar.",
      "Como prefere seguir?",
    ],
  },
  explicacao_conceitual: {
    aberturas: ["Funciona assim:", "Em resumo direto:", "Pra explicar claro:", "Bem objetivo:", "Olha só:"],
    corpos: [
      "analisamos seu contrato consignado atual para comparar com as condições disponíveis no banco.",
      "trabalhamos com revisão e portabilidade de crédito consignado existente.",
      "verificamos se existe alternativa viável para melhorar as condições do seu consignado.",
      "comparamos seu contrato atual com as opções vigentes do banco, sempre com transparência.",
      "avaliamos seu consignado em folha para ver se compensa revisar — e só avançamos se valer a pena.",
    ],
    fechos: [
      "Tudo é mostrado por escrito antes de você decidir qualquer coisa.",
      "Se não houver vantagem clara, não recomendamos fechar.",
      "Ficou alguma dúvida específica sobre prazo, parcela ou custos?",
      "Quer entender algum ponto com mais detalhe?",
      "Sem pressão e sem cobrança adiantada pra consultar.",
    ],
  },
});

const ALIAS_CATEGORIA = {
  vai_pagar: "gratuidade_ou_ps",
  golpe_seguranca: "golpe",
  duvida_seguranca: "golpe",
  medo_golpe: "golpe",
  desconfianca_empresa: "quem_e",
  identidade_quem_e: "quem_e",
  trabalha_banco: "trabalha_santander",
  preocupacao_prazo: "aumenta_prazo",
  duvida_aumento_parcela: "aumenta_parcela",
  questionamento_remuneracao: "porque_cobram",
  comparacao_proposta_banco: "verificar_no_banco",
  receio_documentos: "recusa_documentos",
  consultar_familiares: "conversar_familia",
  tempo_para_pensar: "quero_pensar",
  dificuldade_entender: "nao_entendi",
  interesse_obter_valor: "quanto_sobra",
  recusa_encerramento: "sem_interesse",
  pedido_humano: "falar_humano",
};

/**
 * Compõe resposta natural e contextual minimizando repetição TANTO dentro da
 * conversa quanto entre clientes diferentes (janela deslizante global).
 */
export function comporRespostaContextualVariada({
  categoria = "explicacao_conceitual",
  historicoBotConversa = [],
  historicoGlobalEntreClientes = null,
  semente = null,
  jaSeApresentou = false,
} = {}) {
  const chave = NUCLEOS_FACTUAIS[categoria]
    ? categoria
    : ALIAS_CATEGORIA[categoria] || "explicacao_conceitual";
  const grupo = NUCLEOS_FACTUAIS[chave];

  const prevConv = (Array.isArray(historicoBotConversa) ? historicoBotConversa : [])
    .map((m) => (typeof m === "string" ? m : String(m?.texto || "")))
    .filter(Boolean);
  const prevConvNorm = new Set(prevConv.map(norm));

  const prevGlobal = Array.isArray(historicoGlobalEntreClientes) ? historicoGlobalEntreClientes : [];
  const freqGlobal = new Map();
  for (const g of prevGlobal) {
    const gn = norm(g);
    freqGlobal.set(gn, (freqGlobal.get(gn) || 0) + 1);
  }

  // Gera combinações determinísticas (5×5×5 = 125 variações por categoria!)
  const idxBase =
    typeof semente === "number"
      ? Math.abs(Math.floor(semente))
      : prevGlobal.length * 7 + prevConv.length * 13;

  let melhor = null;
  let menorPenalidade = Infinity;
  const maxTentativas = 36;

  for (let k = 0; k < maxTentativas; k++) {
    const h = idxBase + k * 11;
    const ab = grupo.aberturas[h % grupo.aberturas.length];
    const co = grupo.corpos[(Math.floor(h / 3) + k) % grupo.corpos.length];
    const fe = grupo.fechos[(Math.floor(h / 5) + k * 2) % grupo.fechos.length];
    const cand = `${ab} ${co} ${fe}`.replace(/\s+/g, " ").trim();
    const cn = norm(cand);

    let pen = 0;
    if (prevConvNorm.has(cn)) pen += 500;
    const maxSem = prevConv.reduce((mx, p) => Math.max(mx, jaccardSemantico(cand, p)), 0);
    if (maxSem >= 0.65) pen += 120;
    pen += (freqGlobal.get(cn) || 0) * 35;
    if (jaSeApresentou && /atendimento automatizado do ryan/i.test(cand)) pen += 90;

    if (pen < menorPenalidade) {
      menorPenalidade = pen;
      melhor = cand;
      if (pen === 0) break;
    }
  }

  const finalTxt = melhor || `${grupo.aberturas[0]} ${grupo.corpos[0]} ${grupo.fechos[0]}`;
  if (Array.isArray(historicoGlobalEntreClientes)) {
    historicoGlobalEntreClientes.push(finalTxt);
    if (historicoGlobalEntreClientes.length > 400) {
      historicoGlobalEntreClientes.splice(0, historicoGlobalEntreClientes.length - 400);
    }
  }
  return finalTxt;
}
