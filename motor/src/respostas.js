import { REQUISITOS } from "./requisitos.js";
import { primeiroNome } from "./abordagem.js";
import { checarGatilhos } from "./gatilhos.js";
import {
  apresentacaoAssistente,
  escolherVariacaoNaoRepetida,
  vocativoNatural,
} from "./comercial/personalidade.js";
import { higienizarVocativoETexto, nomeConfirmadoSeguro } from "./comercial/adaptacao_comunicacao.js";

/*
  ============================================================================
  O QUE O BOT SABE RESPONDER SEM IA NENHUMA (ESTILO DO RYAN / CAPITALCRED)

  Todas as respostas abaixo usam múltiplas variações naturais e passam pelo
  `escolherVariacaoNaoRepetida` para impedir repetição literal na conversa.
  Nenhuma resposta determinística aqui contém dígitos (exceto
  `formalizacaoCompleta`, que reproduz exclusivamente valores já validados
  na simulação do consultor).
  ============================================================================
*/

const nomeVendedor = () => (process.env.VEZ_NOME_VENDEDOR || "Ryan").trim();
const modoVendedorDireto = () => process.env.VEZ_PERSONA_VENDEDOR === "1";

function comNome(nome, frase) {
  const curto = nomeConfirmadoSeguro(primeiroNome(nome));
  const saida = curto ? `${curto}, ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : frase;
  return higienizarVocativoETexto(saida, curto);
}

function umaDelas(lista, semente = Date.now(), historicoBot = []) {
  return escolherVariacaoNaoRepetida(lista, historicoBot, semente);
}

/* ------------------------------------------------------------------
   Saudação
------------------------------------------------------------------ */

const SAUDACOES = [
  "Oi{nome}! Tudo bem?",
  "Oi{nome}, tudo bom? Em que posso te ajudar?",
  "Opa{nome}! Tudo certo por aí?",
];

const AGRADECIMENTOS = [
  "Imagina{nome}! Qualquer coisa é só chamar :)",
  "Por nada{nome}! Precisando, me chama que te ajudo!",
  "Tranquilo{nome}! Se ficar qualquer dúvida, tô por aqui.",
];

const ELE_AGRADECEU = /\b(?:obrigad[oa]|vlw|valeu|agradec|show|ótimo|otimo|perfeito|legal|beleza|blz|ok|entendi|certo)\b/i;

export function saudacao(mensagemCliente, nomeCliente, semente, historicoBot = []) {
  const lista = ELE_AGRADECEU.test(mensagemCliente ?? "") ? AGRADECIMENTOS : SAUDACOES;
  const curto = primeiroNome(nomeCliente);
  return umaDelas(lista, semente, historicoBot).replace("{nome}", curto ? ` ${curto}` : "");
}

/* ------------------------------------------------------------------
   Documento recebido
------------------------------------------------------------------ */

export function documentoRecebido(nomeCliente, aindaFalta = [], historicoBot = []) {
  const falta = Array.isArray(aindaFalta) ? aindaFalta : [];

  if (falta.length === 0) {
    const opcoes = [
      "Recebi tudo aqui :) Vou conferir com o gerente e te aviso.",
      "Beleza, recebi aqui! Vou conferir certinho com o gerente e te mantenho informado de tudo.",
    ];
    return comNome(nomeCliente, umaDelas(opcoes, Date.now(), historicoBot));
  }

  const nomes = falta.map((c) => REQUISITOS[c]?.rotulo ?? c);
  const lista =
    nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;

  const opcoes = [
    `Recebi, obrigado! Ainda falta ${lista} pra seguir.`,
    `Esse já chegou aqui! Pra encaminhar, ainda falta ${lista}.`,
  ];
  return comNome(nomeCliente, umaDelas(opcoes, Date.now(), historicoBot));
}

/* ------------------------------------------------------------------
   Informação recebida
------------------------------------------------------------------ */

const COMO_CHAMAR = {
  convenio: { inss: "aposentado/pensionista do INSS", servidor: "servidor público", militar: "militar" },
};

export function informacaoRecebida(fatos, nomeCliente) {
  const partes = [];

  if (fatos?.convenio) {
    partes.push(COMO_CHAMAR.convenio[fatos.convenio] ?? fatos.convenio);
  }
  if (fatos?.banco) partes.push(`com contrato no ${fatos.banco}`);

  if (partes.length === 0) return null;

  return comNome(nomeCliente, `Anotei aqui: ${partes.join(", ")}. Já ajuda bastante!`);
}

/* ------------------------------------------------------------------
   Pedido do que falta
------------------------------------------------------------------ */

export function pedirOQueFalta(pedido, nomeCliente) {
  const texto = pedido?.texto?.trim();
  if (!texto) return null;

  return comNome(nomeCliente, texto.endsWith("?") ? texto : `${texto}.`);
}

/* ------------------------------------------------------------------
   O aviso de que alguém vai olhar
------------------------------------------------------------------ */

const VOU_VERIFICAR = [
  "Mas beleza, vou conferir isso aqui e já te retorno.",
  "Deixa eu conferir certinho com o consultor e já te falo.",
  "Ainda tô confirmando isso aqui, já te mantenho informado.",
];

export function vouVerificar(nomeCliente, quantosAvisosJaMandei = 0) {
  const frase = VOU_VERIFICAR[quantosAvisosJaMandei];
  return frase ? comNome(nomeCliente, frase) : null;
}

export function ehAvisoDeQueVaiVerificar(texto) {
  const t = String(texto ?? "").toLowerCase();
  return (
    VOU_VERIFICAR.some((frase) => t.includes(frase.toLowerCase())) ||
    t.includes("vou fazer uma simulação") ||
    t.includes("já te passo as condições") ||
    t.includes("vou confirmar isso") ||
    t.includes("vou verificar isso") ||
    t.includes("já te retorno") ||
    t.includes("já te falo")
  );
}

/* ------------------------------------------------------------------
   "Mas você nem pediu isso"
------------------------------------------------------------------ */

const ME_ADIANTEI = [
  "Você tem razão, me adiantei aqui. Vamos por partes, tá bom?",
  "Verdade, me adiantei. Deixa eu voltar um passo e te explicar direitinho.",
  "É justo, pulei uma etapa. Vamos com calma.",
];

export function meAdiantei(nomeCliente, semente) {
  return comNome(nomeCliente, umaDelas(ME_ADIANTEI, semente));
}

/* ------------------------------------------------------------------
   "Você já me disse" — e eu já disse mesmo
------------------------------------------------------------------ */

const JA_TE_FALEI = [
  "Isso mesmo, é essa condição que te passei antes.",
  "Exatamente essa! Quer que eu te explique os próximos passos?",
];

export function jaTeFalei(nomeCliente, quantasVezesJaConfirmei = 0) {
  const frase = JA_TE_FALEI[quantasVezesJaConfirmei];
  return frase ? comNome(nomeCliente, frase) : null;
}

/* ------------------------------------------------------------------
   Formalização Completa (SOMENTE com valores validados da simulação)
   Exibe prazo, parcela, valor líquido, custos/IOF/CET, remuneração da
   consultoria/PS e pede confirmação explícita.
------------------------------------------------------------------ */
export function formalizacaoCompleta(simulacao, nomeCliente = null) {
  if (!simulacao || typeof simulacao !== "object") return null;
  const voc = vocativoNatural(nomeCliente);
  const linhas = [
    `Perfeito então${voc}! Agora, sobre os valores que te mandei, vou deixar tudo resumido e transparente pra você confirmar antes de seguirmos:`,
  ];
  if (simulacao.banco) linhas.push(`Banco: ${simulacao.banco}`);
  if (simulacao.prazo) linhas.push(`Prazo: ${simulacao.prazo}`);
  if (simulacao.parcela) linhas.push(`Parcela mensal: ${simulacao.parcela}`);
  if (simulacao.valor || simulacao.valor_liquido) {
    linhas.push(`Valor líquido na conta: ${simulacao.valor || simulacao.valor_liquido}`);
  }
  if (simulacao.taxa) linhas.push(`Taxa: ${simulacao.taxa}`);
  if (simulacao.cet) linhas.push(`CET: ${simulacao.cet}`);
  if (simulacao.iof) linhas.push(`IOF / encargos: ${simulacao.iof}`);
  if (simulacao.ps || simulacao.remuneracaoConsultoria || simulacao.valorEmpresa) {
    linhas.push(
      `Remuneração da consultoria (PS): ${simulacao.ps || simulacao.remuneracaoConsultoria || simulacao.valorEmpresa}`
    );
  }
  if (simulacao.valorTotal && !simulacao.ps && !simulacao.remuneracaoConsultoria && !simulacao.valorEmpresa) {
    linhas.push(`Economia bruta da operação: ${simulacao.valorTotal}`);
  }
  linhas.push(
    "Lembrando: não cobramos nada adiantado e a assinatura acontece só no link oficial do banco com biometria facial. Você confirma que entendeu e quer seguir com essa opção?"
  );
  return linhas.join("\n");
}

/* ------------------------------------------------------------------
   Respostas de Objeção e Dúvidas Conceituais (múltiplas variações!)
------------------------------------------------------------------ */

export function respostaObjecao(
  tipo,
  nomeCliente,
  { reiterada = false, historicoBot = [], tom = "neutro", semente = Date.now() } = {}
) {
  const mesmoNomeVendedor =
    Boolean(primeiroNome(nomeCliente)) &&
    primeiroNome(nomeCliente).toLowerCase() === nomeVendedor().toLowerCase();
  const nome = vocativoNatural(nomeCliente);
  const nomeSemEco = mesmoNomeVendedor ? "" : nome;
  const s = semente;

  switch (tipo) {
    case "pedido_audio":
      return umaDelas(
        [
          `Beleza${nome}, tô te mandando por áudio agora mesmo! A ideia é ver se consigo baixar a taxa do seu contrato no Santander sem cobrar nada antes. Posso puxar sua simulação sem compromisso?`,
          `Combinado${nome}, vou falar por áudio com você por aqui. Quero só te mostrar se vale a pena revisar seu contrato atual no Santander. Me confirma se posso levantar a simulação pra você olhar com calma?`,
        ],
        s,
        historicoBot
      );

    case "identidade_assistente":
      return apresentacaoAssistente(nomeCliente, tom, historicoBot, s);

    case "confirmacao_identidade":
      return modoVendedorDireto()
        ? umaDelas(
            [
              `Oi${nomeSemEco}, tudo bem? Aqui é o ${nomeVendedor()}, consultor financeiro da Capital Cred junto com o Santander. Quero te mostrar uma chance de baixar a taxa do seu contrato, posso puxar uma simulação sem compromisso?`,
              `Beleza${nomeSemEco}! Aqui é o ${nomeVendedor()}, consultor da Capital Cred. Tô te chamando porque surgiu uma condição pra revisar seu contrato no Santander. Posso te passar a simulação pra você olhar com calma?`,
            ],
            s,
            historicoBot
          )
        : umaDelas(
            [
              `Oi${nome}, tudo bem? Aqui é o assistente virtual da equipe do ${nomeVendedor()} na Capital Cred junto com o Santander. Quero te explicar uma chance de revisar a taxa do seu contrato, posso puxar uma simulação sem compromisso?`,
              `Beleza${nome}! Aqui é o assistente virtual do ${nomeVendedor()}, da Capital Cred. Surgiu uma condição pra revisar seu contrato no Santander, posso te passar a explicação rapidinho?`,
            ],
            s,
            historicoBot
          );

    case "motivo_contato":
      return umaDelas(
        [
          `Aqui é o ${nomeVendedor()}, consultor financeiro da Capital Cred junto com o Santander${nomeSemEco}. Tô te chamando porque surgiu uma oportunidade de baixar a taxa de juros do seu contrato consignado, sem cobrar nada antes. Posso puxar uma simulação pra você ver se compensa?`,
          `É o seguinte${nomeSemEco}, sou o ${nomeVendedor()}, da Capital Cred. A gente viu chance de revisar a taxa do seu contrato que já existe no banco pra melhorar suas condições. Posso levantar uma simulação sem compromisso pra você avaliar?`,
        ],
        s,
        historicoBot
      );

    case "duvida_como_funciona":
      return umaDelas(
        [
          `Bem simples${nome}: eu analiso o contrato que você já tem no banco pra ver se dá pra baixar os juros, aliviar a parcela ou liberar um troco na conta, sem abrir um segundo desconto na folha. Quer que eu já puxe a simulação pra você ver os números reais?`,
          `Funciona assim${nome}: a gente olha o contrato que você já paga no banco e busca uma taxa menor na revisão. Você olha a simulação pronta e decide se faz sentido seguir, sem compromisso e sem pagar nada adiantado. Posso conferir pra você?`,
          `De um jeito bem direto${nome}: é revisão da taxa do seu próprio contrato atual, buscando condição melhor ou uma diferença líquida na conta. Me autoriza a puxar a simulação que eu te mostro certinho?`,
        ],
        s,
        historicoBot
      );

    case "duvida_origem_contato":
      return umaDelas(
        [
          `Boa pergunta${nome}! Entramos em contato com base em registros de convênio e campanhas de revisão de crédito consignado. Se você preferir não receber mais contato, é só me avisar que retiro seu número imediatamente.`,
          `Faz bem em perguntar${nome}. Esse contato é da equipe do Ryan, da CapitalCred, referente à verificação de condições do seu consignado. Se não quiser conversar sobre isso ou preferir sair da lista, respeito na hora.`,
        ],
        s,
        historicoBot
      );

    case "duvida_boleto_antecipado":
      return umaDelas(
        [
          `Não existe boleto nem depósito prévio pra simular${nome}! A gente nunca pede Pix ou pagamento adiantado do seu bolso antes da operação. Os juros, IOF, tributos e encargos ficam todos claros no contrato oficial do banco e no CET anual antes de qualquer confirmação.`,
          `Fique tranquilo${nome}: não emitimos boleto prévio nem pedimos depósito antecipado. Todos os custos reais — juros, IOF, tributos, encargos e eventual remuneração da consultoria (PS) sobre a economia gerada — compõem o CET anual e são mostrados pra você antes de aceitar.`,
        ],
        s,
        historicoBot
      );

    case "duvida_prazo_liberacao":
      return umaDelas(
        [
          `A liberação não é instantânea e a gente não promete cair no mesmo minuto${nome}. Depois da assinatura digital no link oficial do banco e da averbação, o depósito costuma levar poucos dias úteis conforme o fluxo do banco e do convênio.`,
          `Explicando com honestidade${nome}: depende da conferência cadastral, da assinatura com biometria facial no link do banco e da averbação em folha — normalmente alguns dias úteis, sem prometer horário exato antes de o banco aprovar.`,
        ],
        s,
        historicoBot
      );

    case "duvida_assinatura":
      return umaDelas(
        [
          `A assinatura é feita direto no link oficial do próprio banco, com biometria facial pelo seu celular${nome}. A gente nunca pede senha, código de SMS nem assinatura em link estranho.`,
          `Funciona de forma segura${nome}: só depois de você aprovar os números, o banco gera o link oficial com reconhecimento facial. Nada é fechado fora do canal do banco.`,
        ],
        s,
        historicoBot
      );

    case "duvida_cnpj":
      return umaDelas(
        [
          `Perfeita sua cautela${nome}. A CapitalCred atua como correspondente bancário, não cobra nada adiantado e formaliza somente pelo canal oficial do banco. Já vou pedir pro consultor confirmar aqui os dados cadastrais completos e o comprovante documental da empresa pra você conferir com tranquilidade.`,
          `Faz muito bem em checar${nome}! Por transparência, já sinalizei o Ryan pra te passar a ficha cadastral completa da CapitalCred e você validar tudo diretamente no site oficial antes de qualquer decisão.`,
        ],
        s,
        historicoBot
      );

    case "duvida_parcela_diminuir":
      return umaDelas(
        [
          `Boa dúvida${nome}! Em alguns casos dá pra reduzir a parcela mensal, e em outros mantém a mesma parcela liberando um troco. Tudo depende do que o banco aprovar no seu contrato, então vou confirmar as opções reais pra você comparar.`,
          `Bem simples${nome}: baixar a parcela depende da taxa que o banco libera pro seu contrato atual e do prazo. Eu não chuto número, vou conferir certinho no sistema e te passo a melhor opção.`,
        ],
        s,
        historicoBot
      );

    case "duvida_desconto_adicional":
      return umaDelas(
        [
          `Boa pergunta${nome}! Não entra uma segunda parcela somando no seu benefício quando é revisão do contrato atual, a ideia é ajustar as condições do contrato que você já paga. Antes de confirmar qualquer coisa, você vê o resumo certinho de parcela, prazo e custos. Posso puxar sua simulação?`,
          `Pode ficar tranquilo${nome}: na revisão do próprio contrato a gente busca substituir a condição atual sem criar um desconto novo na folha. Você sempre vê o valor exato da parcela antes de decidir. Quer que eu confira seu caso?`,
        ],
        s,
        historicoBot
      );

    case "duvida_onde_encontrar_doc":
      return umaDelas(
        [
          `Vou te explicar direitinho${nome}: no Meu INSS você baixa o extrato de empréstimos em formato PDF; se for servidor, o contracheque sai no SouGov. Se tiver dificuldade, me chama que te ajudo!`,
          `É tranquilo de achar${nome}! Pelo aplicativo Meu INSS (ou SouGov para servidores), você gera o extrato completo sem cortar os dados. Assim que mandar aqui, eu confiro se tá certinho pra gente.`,
        ],
        s,
        historicoBot
      );

    case "retomada_pos_pausa":
      return umaDelas(
        [
          `Que bom que voltou${nome}! Sem pressa nenhuma. Quer retomar do ponto em que paramos ou ficou alguma dúvida nova?`,
          `Oi${nome}! Tudo tranquilo por aí? Quando quiser continuar, me avisa que a gente retoma exatamente de onde parou :)`,
        ],
        s,
        historicoBot
      );

    case "acompanhamento_operacao":
      return umaDelas(
        [
          `Combinado${nome}! Vou te mantendo informado de tudo por aqui assim que tiver novidade da conferência.`,
          `Perfeito então${nome} :) Já está tudo encaminhado para o consultor acompanhar. Qualquer atualização te aviso na hora.`,
        ],
        s,
        historicoBot
      );

    case "pos_venda_conclusao":
      return umaDelas(
        [
          `Fico muito feliz que deu tudo certo${nome}! Se precisar de qualquer apoio daqui pra frente ou tiver qualquer dúvida, pode me chamar por aqui. Obrigado pela confiança :)`,
          `Show${nome}, tudo concluído certinho! Nosso canal continua aberto se você precisar no futuro. Um grande abraço da equipe CapitalCred!`,
        ],
        s,
        historicoBot
      );

    case "numero_incorreto":
      return umaDelas(
        [
          `Peço desculpas pelo engano! Já vou atualizar aqui pra não te incomodar novamente. Tenha um ótimo dia.`,
          `Desculpa pelo incômodo, foi engano nosso. Vou encerrar e atualizar o cadastro agora mesmo.`,
        ],
        s,
        historicoBot
      );

    case "nao_tem_interesse":
      return umaDelas(
        [
          `Entendo perfeitamente${nome}, e fique tranquilo que não vou insistir. Respeito sua decisão e encerro por aqui. Se precisar no futuro, é só chamar!`,
          `Tudo bem${nome}, respeito sua decisão. Obrigado por me avisar!`,
        ],
        s,
        historicoBot
      );

    case "vou_pensar":
      if (reiterada) {
        return umaDelas(
          [
            `Combinado${nome}! Fica super à vontade pra pensar no seu tempo. Quando quiser olhar sua simulação, é só me chamar por aqui.`,
            `Tranquilo demais${nome}. Sem pressão nenhuma. Quando achar o momento certo, me chama que continuo daqui.`,
          ],
          s,
          historicoBot
        );
      }
      return umaDelas(
        [
          `Tranquilo${nome}, pode avaliar com calma mesmo. Só pra eu te ajudar melhor, o que ficou te deixando em dúvida, a taxa, o prazo ou a segurança?`,
          `Claro${nome}, decisão assim tem que ser com calma. Se quiser, me diz qual ponto ficou em aberto que eu já esclareço agora e deixo tudo pronto pra você decidir.`,
        ],
        s,
        historicoBot
      );

    case "conversar_familia":
      return umaDelas(
        [
          `Claro${nome}, faz todo sentido conversar em casa primeiro. Quer que eu deixe um resumo simples do que a gente tá olhando pra vocês verem juntos?`,
          `Com certeza${nome}, conversa com calma aí em casa. Se surgir alguma dúvida, me manda por aqui que eu explico.`,
        ],
        s,
        historicoBot
      );

    case "recusa_oferta":
      return umaDelas(
        [
          `Entendo seu ponto${nome}. Quer que eu peça pro consultor ver se existe outra opção ou prefere encerrar por aqui?`,
          `Tranquilo${nome}, respeito sua decisão. Se não fizer sentido agora a gente não força nada. Quer olhar outra opção ou parar por aqui?`,
        ],
        s,
        historicoBot
      );

    case "golpe_seguranca":
    case "duvida_seguranca":
      return umaDelas(
        [
          `Te entendo total${nome}. Hoje em dia tem muita gente ligando por aí mesmo, então todo cuidado é pouco. Aqui na Capital Cred eu nunca cobro nada adiantado, nunca peço senha e qualquer assinatura é só no link oficial do banco com biometria facial. Fora isso, tem mais alguma dúvida que te impeça de eu puxar a simulação pra você olhar?`,
          `Faz todo sentido ficar com o pé atrás${nomeSemEco}. Aqui é o ${nomeVendedor()}, da Capital Cred. A gente não pede Pix antes, não pede senha e você pode conferir tudo direto no canal oficial do seu banco. Quer que eu puxe a simulação sem compromisso pra você avaliar com segurança?`,
          `Super entendo o receio${nome}, tá cheio de ligação estranha mesmo. Eu trabalho pela Capital Cred sem cobrança antecipada e sem pedir senha, e você confirma tudo no app do seu banco. Posso te mostrar a simulação pra você conferir com calma?`,
        ],
        s,
        historicoBot
      );

    case "nao_confia_whatsapp":
      return umaDelas(
        [
          `Te entendo total em desconfiar de WhatsApp${nome}. Por aqui eu só faço o atendimento da Capital Cred e organizo sua simulação. Nunca peço senha nem pagamento adiantado, e a assinatura acontece só no link oficial do banco com reconhecimento facial. Fora isso, podemos puxar sua simulação pra você conferir?`,
          `Super respeito isso${nome}. Pelo WhatsApp eu só tiro dúvida e monto sua simulação, sem pedir senha nem depósito. Qualquer formalização é feita só no ambiente oficial do seu banco. Quer que eu verifique as condições pra você?`,
        ],
        s,
        historicoBot
      );

    case "duvida_refinanciamento":
      return umaDelas(
        [
          `Boa pergunta${nome}. Não é um segundo empréstimo somando outro desconto no seu benefício. É uma revisão do contrato que você já tem, buscando manter ou melhorar a parcela e sempre deixando claro o impacto no prazo total. Quer que eu puxe a simulação pra você comparar?`,
          `Bem simples${nome}: eu não abro uma parcela nova na folha. É revisão ou refinanciamento do próprio contrato atual, e quando alonga o prazo eu te aviso certinho antes de você decidir. Posso verificar quanto fica pro seu caso?`,
        ],
        s,
        historicoBot
      );

    case "nao_quero_aumentar_divida":
      return umaDelas(
        [
          `Entendo perfeitamente sua preocupação com o compromisso total${nome}. A parcela mensal não aumenta na revisão com alívio, mas estender o prazo altera a soma total paga ao longo do tempo — por isso já acionei o consultor pra verificar uma opção sem estender seu contrato.`,
          `Você tem razão em olhar o total da dívida${nome}. Manter ou baixar a parcela mensal é diferente do custo total do prazo estendido, e a gente nunca esconde isso. O consultor vai conferir se existe alternativa sem aumentar seu compromisso.`,
        ],
        s,
        historicoBot
      );

    case "questiona_120_meses":
      return umaDelas(
        [
          `Entendo sua preocupação com o tempo estendido do contrato${nome}. Voltar ao prazo máximo serve pra abrir folga na parcela mensal, mas aumenta a soma total de juros no período. O consultor pode conferir uma alternativa sem esticar tanto o prazo.`,
          `Faz muito bem em olhar o prazo${nome}. Alongar o contrato diminui ou segura o peso mensal, mas muda o valor total pago até o fim — se você preferir não alongar, peço pro Ryan buscar outra opção.`,
        ],
        s,
        historicoBot
      );

    case "questiona_ps":
      return umaDelas(
        [
          `Faz muito bem em perguntar${nome}: nunca pedimos pagamento adiantado do seu bolso nem boleto prévio pra simular. Na redução de taxa, a remuneração da assessoria (PS) incide apenas sobre a economia real gerada, e o CET anual já soma juros, IOF, tributos, tarifas e encargos no total das parcelas do contrato oficial.`,
          `Ótima pergunta sobre custos${nome}: não existe boleto prévio nem depósito antes da análise. A Prestação de Serviço (PS) é calculada somente sobre a economia efetiva da operação, e o Custo Efetivo Total (CET) anual inclui juros, tarifas, IOF, tributos e encargos no total das parcelas antes de você confirmar.`,
        ],
        s,
        historicoBot
      );

    case "custo_total":
      return umaDelas(
        [
          `Olhar o custo completo é a forma mais segura de decidir${nome}. O Custo Efetivo Total (CET) anual inclui a soma de juros, IOF, tributos, tarifas e encargos no total das parcelas do contrato, sendo diferente do valor líquido liberado. Não existe boleto prévio pra simular, e o consultor confirma os números exatos do seu contrato sem chutar nada.`,
          `Boa pergunta${nome}: o CET anual é composto por juros, impostos (IOF), tarifas e encargos que somam o total das parcelas — além da transparência sobre eventual remuneração da consultoria (PS) na economia gerada. Mas beleza, o Ryan te confirma os números exatos do seu caso antes de qualquer decisão.`,
        ],
        s,
        historicoBot
      );

    case "induz_aprovacao_garantida":
      return umaDelas(
        [
          `Quero ser bem sincero com você${nome}: não posso prometer aprovação garantida nem chutar valor sem conferir no sistema. Toda operação depende da análise de margem e das regras do banco — posso pedir pro Ryan verificar o seu caso certinho pra você avaliar, tá bom?`,
          `Prefiro ser transparente${nome}: não garanto aprovação nem invento estimativa antes de o banco analisar o contrato. Se quiser, já encaminho pro consultor puxar as informações reais do seu benefício sem compromisso.`,
        ],
        s,
        historicoBot
      );

    case "valor_declarado_cliente":
      return umaDelas(
        [
          `Anotei aqui o que você me informou${nome}! O consultor vai conferir esse dado certinho no extrato oficial do banco antes de montar qualquer simulação — nunca chutamos valores por aqui. Tá bom?`,
          `Beleza, registrei sua informação${nome}. Qualquer cálculo final depende da conferência no sistema do banco pelo Ryan pra garantir os números corretos pra você.`,
        ],
        s,
        historicoBot
      );

    case "ta_caro":
      return umaDelas(
        [
          `Entendo seu ponto${nome}, só faz sentido avançar quando o benefício compensa de verdade pra você. Posso pedir pro consultor revisar a condição do seu contrato e ver se existe alternativa melhor?`,
          `Justíssimo${nome}! Crédito tem que aliviar o bolso, não pesar. Quer que eu peça pro Ryan olhar se o banco tem uma opção mais interessante?`,
        ],
        s,
        historicoBot
      );

    case "me_chama_depois":
      return umaDelas(
        [
          `Tranquilo${nome}, não quero te atrapalhar agora. Deixo tudo anotado aqui e a gente se fala quando você estiver mais livre, tá bom?`,
          `Beleza${nome}! Fique à vontade — quando tiver um tempinho é só me dar um oi que continuo daqui.`,
        ],
        s,
        historicoBot
      );

    case "comparando_propostas":
      return umaDelas(
        [
          `Você está certíssimo em comparar${nome}. Se quiser me falar qual condição te ofereceram, já peço pro consultor conferir se conseguimos uma opção melhor — incluindo todos os juros, tarifas, IOF e CET anual no total.`,
          `Ótima prática comparar antes de fechar${nome}! Me conta o que você recebeu que o Ryan verifica se vale a pena cobrir, sempre deixando claros os juros, encargos e o CET anual total.`,
        ],
        s,
        historicoBot
      );

    case "aponta_erro":
      return umaDelas(
        [
          `Obrigado por me avisar${nome}, você tem toda razão em corrigir. Já acionei o consultor pra revisar seu cadastro agora mesmo e confirmar a informação certa.`,
          `Valeu pelo toque${nome}! Prefiro conferir do que seguir com dado errado — passei pro Ryan revisar na hora e te retornar certinho.`,
        ],
        s,
        historicoBot
      );

    case "insatisfeito_atendimento":
      return umaDelas(
        [
          `Você tem razão em cobrar agilidade${nome}, peço desculpas pelo desgaste. Já estou passando seu atendimento diretamente pro consultor responsável assumir agora mesmo.`,
          `Sinto muito por esse incômodo${nome}. Parei o atendimento automático aqui e já chamei o Ryan pra falar com você diretamente.`,
        ],
        s,
        historicoBot
      );

    case "encerrar_conversa":
      return `Combinado${nome}, respeito totalmente sua decisão e encerro nosso contato por aqui sem insistência. Tenha um ótimo dia!`;

    case "reclamacao_grave":
    case "ameaca_denuncia":
      return `Entendo sua preocupação${nome} e respeito totalmente sua posição. Estou encerrando o atendimento automático agora e passando pro responsável verificar pessoalmente.`;

    case "nao_envia_documentos":
      return umaDelas(
        [
          `Tudo bem${nome}, respeito sua decisão e não vou insistir no envio. Se quiser, podemos tirar qualquer dúvida primeiro ou falar direto com o consultor.`,
          `Tudo bem${nome}, você decide quando se sente à vontade. Se preferir só entender o processo ou falar com o Ryan, tô por aqui.`,
        ],
        s,
        historicoBot
      );

    case "ja_tem_consultor":
      return `Ótimo que você já tem alguém de confiança${nome}! Se em algum momento quiser só comparar sem compromisso, fico à disposição.`;

    case "nao_entendeu":
      return umaDelas(
        [
          `Vou te explicar direitinho e de forma simples${nome}: nós conferimos no sistema do banco se dá pra melhorar as condições do seu contrato atual, sem compromisso. Quer que eu peça pro consultor verificar o seu caso?`,
          `Desculpa se ficou confuso${nome}! Basicamente a gente analisa a taxa do contrato que você já tem pra ver se compensa reduzir ou revisar. Ficou mais claro assim?`,
        ],
        s,
        historicoBot
      );

    case "confirmacao_documentos":
      return umaDelas(
        [
          `Isso mesmo${nome}! Com a documentação conferida a gente já encaminha pra análise final no banco e te mantenho informado de tudo.`,
          `Isso mesmo${nome}. Com a documentação conferida, o consultor te orienta sobre a próxima etapa.`,
        ],
        s,
        historicoBot
      );

    default:
      return umaDelas(
        [
          `Entendo perfeitamente${nome}. Se quiser que eu verifique alguma dúvida específica com o consultor, é só me falar.`,
          `Mas beleza${nome}, vou verificar direitinho pra você e te falo. Ficou mais alguma dúvida por agora?`,
        ],
        s,
        historicoBot
      );
  }
}

export function respostaRecusaContextual(rotuloRecusado, nomeCliente) {
  const curto = primeiroNome(nomeCliente);
  const item = rotuloRecusado && rotuloRecusado !== "geral" ? ` o ${rotuloRecusado}` : " esse documento";
  const frase = `Tudo bem, respeito sua decisão e não vou pedir${item} novamente. Vou verificar com o consultor como podemos te ajudar sem isso.`;
  return curto ? `${curto}, ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : frase;
}

export function respostaEsclarecimentoContextual(contexto = {}, nomeCliente = null) {
  const curto = primeiroNome(nomeCliente);
  const { ultimoRequisito, ultimaPerguntaAgente } = contexto;
  let frase;
  if (ultimoRequisito && REQUISITOS[ultimoRequisito]) {
    frase = `Perdão se ficou confuso! Eu estava perguntando sobre o ${REQUISITOS[ultimoRequisito].rotulo} só pro consultor conseguir conferir os dados do seu contrato.`;
  } else if (ultimaPerguntaAgente) {
    frase = `Me desculpa se não ficou claro! Eu quis confirmar os dados básicos pro consultor analisar o seu caso certinho.`;
  } else {
    frase = `Me desculpa se não ficou claro! Estou verificando as informações do seu contrato com o consultor pra te explicar passo a passo.`;
  }
  return curto ? `${curto}, ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : frase;
}

export function respostaEsclarecimentoNumero(contexto = {}, nomeCliente = null) {
  const curto = primeiroNome(nomeCliente);
  const pergunta =
    contexto.perguntaEsclarecimento ||
    "Você poderia me confirmar a qual valor ou prazo você se refere?";
  return curto ? `${curto}, ${pergunta.charAt(0).toLowerCase()}${pergunta.slice(1)}` : pergunta;
}

export function respostaCobrancaContextual(contexto = {}, nomeCliente = null) {
  const curto = primeiroNome(nomeCliente);
  let frase;
  if (contexto.aguardandoConsultor) {
    frase = "Oi! Ainda estou aguardando a confirmação do consultor aqui no sistema e vou te mantendo informado de tudo assim que sair.";
  } else if (contexto.ultimoRequisito && REQUISITOS[contexto.ultimoRequisito]) {
    frase = `Oi! Estou por aqui. Ficou alguma dúvida sobre o que conversamos antes?`;
  } else {
    frase = "Oi! Estou por aqui, pode falar.";
  }
  return curto ? `${curto}, ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : frase;
}

/* ------------------------------------------------------------------
   A escolha
------------------------------------------------------------------ */

export function respostaDeterministica({
  categoria,
  mensagemCliente,
  nomeCliente = null,
  pedido = null,
  fatosNovos = null,
  objecao = null,
  reiterada = false,
  historicoBot = [],
  tom = "neutro",
  semente,
}) {
  let texto = null;

  if (categoria === "objecao" || objecao) {
    texto = respostaObjecao(objecao?.tipo, nomeCliente, { reiterada, historicoBot, tom, semente });
    return conferidoConceitual(texto);
  } else if (categoria === "saudacao") {
    texto = saudacao(mensagemCliente, nomeCliente, semente, historicoBot);
  } else if (pedido?.texto) {
    texto = pedirOQueFalta(pedido, nomeCliente);
  } else if (fatosNovos && (fatosNovos.convenio || fatosNovos.banco)) {
    texto = informacaoRecebida(fatosNovos, nomeCliente);
  }

  return conferido(texto);
}

const ROTULOS_DE_REQUISITO = Object.values(REQUISITOS).map((r) => r.rotulo);

/*
  Validador estrito para respostas conceituais de objeção/FAQ escritas à mão:
  - PROIBIDO qualquer dígito (nenhum valor, parcela, prazo, taxa ou percentual)
  - PROIBIDO moeda ou símbolo percentual (R$, %)
  - PROIBIDO promessa de aprovação garantida ou depósito imediato
  Permite explicar conceitos em português ("taxa", "parcela", "CET anual",
  "IOF", "juros", "valor líquido") sem congelar o atendimento em silêncio.
*/
export function conferidoConceitual(texto) {
  if (!texto || !texto.trim()) return null;
  if (/\d/.test(texto)) return null;
  if (/R\$|%/.test(texto)) return null;
  const s = texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const promessa = /\b(?:credito|proposta|operacao)\b.{0,30}\b(?:aprov(?:ado|ada|ou)|garantid[oa])\b|\bcai\s+hoje\b|\bliberacao\s+garantida\b/.exec(s);
  if (promessa) {
    const antes = s.slice(Math.max(0, promessa.index - 25), promessa.index);
    if (!/\b(?:nao|sem|nunca)\b/.test(antes)) return null;
  }
  return texto;
}

export function conferido(texto) {
  if (!texto || !texto.trim()) return null;

  if (/\d/.test(texto)) return null;

  if (!checarGatilhos(texto).travou) return texto;

  let semRotulos = texto;
  for (const rotulo of ROTULOS_DE_REQUISITO) {
    semRotulos = semRotulos.replaceAll(rotulo, "documento");
  }

  return checarGatilhos(semRotulos).travou ? null : texto;
}

export function ehConfirmacaoDeQueJaFalei(texto) {
  const t = String(texto ?? "").toLowerCase();
  return JA_TE_FALEI.some((frase) => t.includes(frase.toLowerCase()));
}
