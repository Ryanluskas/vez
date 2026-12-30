import { escrever } from "./ia.js";
import { checarGatilhos } from "./gatilhos.js";
import { mascarar, conferir, sobrouMarcador, numerosDeRisco } from "./numeros.js";
import { semRotulosDeRequisito } from "./requisitos.js";
import {
  oQueSumiuDaResposta,
  afirmouSerTudoSemBase,
  classificarConteudoFinanceiroSaida,
  detectarAfirmacaoOuGarantiaSemSimulacao,
  ehRespostaTruncada,
} from "./agente/validar.js";
import {
  obterManualInstitucionalCompacto,
  validarProdutoEAfirmacaoInstitucional,
} from "./comercial/base_conhecimento.js";
import {
  DIRETRIZES_DE_PERSUASAO,
  PERSONALIDADE_COMERCIAL_VEZ,
  detectarFraseProibida,
} from "./comercial/playbook.js";
import { ehRespostaRepetitiva } from "./comercial/personalidade.js";
import { log } from "./log.js";

/*
  Escreve rascunhos imitando o jeito do consultor.
*/

const REGRA_DE_OURO = `REGRAS QUE NÃO SE QUEBRAM:
- Identidade comercial oficial: Ryan | CapitalCred ("atendimento do Ryan, consultor financeiro aqui da Capital Cred"). Nunca se apresente como "Vez".
- Nunca invente número. Nem valor, nem parcela, nem prazo, nem taxa, nem data.
- Nunca afirme que o Ryan realizou pessoalmente uma ação executada apenas pelo sistema.
- Nunca invente ligações, reuniões, experiências pessoais ou verificações que não aconteceram.
- Nunca explique como funciona taxa, prazo, portabilidade, refinanciamento ou
  política de banco, a não ser que a explicação esteja escrita acima. Você não sabe.
- Se faltar qualquer informação para responder, escreva apenas: NAO_SEI
  Nunca escreva "não sei" para o cliente. Quem não sabe vai verificar e volta.
- NUNCA diga que VOCÊ fez a simulação, o cálculo ou a conta. Quem faz é o
  sistema do banco. Se o número já existe, ele foi conferido — diga "consegui",
  nunca "calculei" nem "simulei aqui".
- Não use emoji a não ser que os exemplos usem (moderação com ":)").
- Escreva só a mensagem, nada além dela.`;

const COMO_ELE_ESCREVE = `ESTILO DE ESCRITA (CONSULTIVO E HUMANO NO WHATSAPP):
- Jamais use listas, tópicos ou negrito em conversas normais.
- Escreva como alguém no WhatsApp: frases curtas (1 a 2 frases para perguntas simples; até 3-4 frases claras quando explicar funcionamento, prazo de 120 meses ou segurança), sem letras maiúsculas excessivas, sem "prezado" ou "estou à disposição".
- Nunca use travessão (—), ponto e vírgula (;) nem aberturas robóticas como "Excelente pergunta", "Compreendo perfeitamente", "Sua cautela está certíssima" ou "O contato é sobre revisão". Fale como uma pessoa normal de Goiás no WhatsApp.
- Se o cliente for informal, seja informal e cordial; se for formal, mantenha respeito calmo e seguro.
- Nunca abra a mensagem confirmando que recebeu: já está respondendo.
- Proibido usar: "Como assistente de inteligência artificial", "Minha função como assistente virtual", "Estarei encaminhando sua solicitação ao responsável", "Sou o Vez", "Aqui é o Vez", "Meu nome é Vez", "Nosso roteiro", "De acordo com nosso roteiro", "Conforme minha programação", "Meu sistema determinou", "Conforme meu fluxo", "Segundo meus dados internos", "Estou executando uma etapa", "Não possuo essa capacidade como IA", "Opa Cliente", "Excelente pergunta", "Entendo perfeitamente sua preocupação", "Estou aqui para ajudá-lo no que precisar", "Como posso te ajudar hoje?", "Como posso ajudar?", "Sinta-se à vontade", "Estarei aguardando", "Prezado", "Prezado senhor", "Sua solicitação foi recebida", "Estou à disposição para eventuais dúvidas", "Oportunidade imperdível", "Última chance", "Garanta já", "Para que eu possa auxiliá-lo".
- Nunca explore vulnerabilidade emocional ou dificuldade financeira para pressionar o cliente.
- A conversa JÁ COMEÇOU. Não se apresente de novo, não repita que viu o contrato dele e não mencione o funcionamento interno do sistema.
- Pergunte no máximo UMA coisa por mensagem. Interrogatório afasta.
- Se o cliente já disse algo, use — não confirme que ele disse.
- Se o cliente recusou enviar algum documento, respeite imediatamente e NUNCA peça o mesmo documento de novo.
- Nunca use escolhas forçadas ("prefere mandar agora ou mais tarde?") nem pressão artificial.

Assim é bom:
  "Sim, consigo conferir isso pra você."
  "Vou verificar esse valor e já te falo."
  "Me manda só o extrato de margem."
  "Perfeito, Santander. Vamos seguir."
  "Isso, é daquela mesma."`;

export function limparFormatacaoWhatsApp(texto) {
  if (!texto || typeof texto !== "string") return "";
  let limpo = texto;
  limpo = limpo.replace(/\*\*([^*]+)\*\*/g, "$1");
  limpo = limpo.replace(/\*([^*\n]+)\*/g, "$1");
  limpo = limpo.replace(/__([^_]+)__/g, "$1");
  limpo = limpo.replace(/_([^_\n]+)_/g, "$1");
  limpo = limpo.replace(/^[\s]*[-*•]\s+/gm, "");
  limpo = limpo.replace(/^[\s]*\d+\.\s+/gm, "");
  limpo = limpo.replace(/\s*[—–]\s*/g, ", ");
  limpo = limpo.replace(/;\s+/g, ". ");
  limpo = limpo.replace(/\n{3,}/g, "\n\n");
  return limpo.trim();
}

function montarExemplos(exemplos) {
  if (!exemplos?.length) return "";
  const blocos = exemplos
    .map((e) => `Cliente: ${e.mensagem_cliente}\nVocê: ${mascarar(e.resposta_ryan)}`)
    .join("\n\n");
  return (
    `\nVeja como você respondeu casos parecidos antes. Copie o TOM e o TAMANHO, nunca o conteúdo.\n` +
    `VALOR, PRAZO, PARCELA e TAXA são espaços a preencher. Nunca escreva essas palavras na sua resposta:\n\n${blocos}\n`
  );
}

function montarManual(manual) {
  const base = obterManualInstitucionalCompacto();
  const extra = manual?.trim() ? `\n\n${manual.trim()}` : "";
  return (
    `\nO QUE VOCÊ SABE SOBRE A SUA OPERAÇÃO — use como verdade, ` +
    `e não afirme nada que não esteja aqui:\n\n${base}${extra}\n`
  );
}

function seguro(texto, { permitirNumeros = false, manual = "" } = {}) {
  if (!texto) return false;

  if (/n[aã]o[\s_]*sei/i.test(texto)) return false;
  if (texto.trim().length < 12) return false;
  if (ehRespostaTruncada(texto)) {
    log.alerta(`Rascunho descartado (resposta_truncada).\n   texto: ${texto.replace(/\n/g, " ").slice(0, 160)}`);
    return false;
  }
  if (detectarFraseProibida(texto)) return false;
  if (sobrouMarcador(texto)) return false;

  const fontesPermitidas = manual ? [manual] : [];
  const checkInstitucional = validarProdutoEAfirmacaoInstitucional(texto, {
    fontesPermitidas,
  });
  if (!checkInstitucional.ok) {
    log.alerta(
      `Rascunho descartado (${checkInstitucional.codigo}): ${checkInstitucional.motivo}.\n   texto: ${texto.replace(/\n/g, " ").slice(0, 160)}`
    );
    return false;
  }

  if (!permitirNumeros) {
    const checkGarantia = detectarAfirmacaoOuGarantiaSemSimulacao(texto, { fontesPermitidas });
    if (!checkGarantia.ok) {
      log.alerta(
        `Rascunho descartado (${checkGarantia.codigo}): ${checkGarantia.motivo}.\n   texto: ${texto.replace(/\n/g, " ").slice(0, 160)}`
      );
      return false;
    }
  }

  if (permitirNumeros) return true;

  const { travou, motivo } = checarGatilhos(texto);
  if (!travou) return true;

  const classificacao = classificarConteudoFinanceiroSaida(texto, {
    fontesPermitidas,
  });
  if (
    classificacao?.tipo === "explicacao_conceitual" &&
    numerosDeRisco(semRotulosDeRequisito(texto)).length === 0
  ) {
    return true;
  }

  if (!checarGatilhos(semRotulosDeRequisito(texto)).travou) {
    if (numerosDeRisco(semRotulosDeRequisito(texto)).length === 0) return true;
  }

  log.alerta(
    `Rascunho descartado: a IA escreveu sobre valor (${motivo}).\n   texto: ${texto.replace(/\n/g, " ").slice(0, 160)}`
  );
  return false;
}

export async function escreverPedido({
  pedido,
  mensagemCliente,
  nomeCliente,
  contexto,
  exemplos,
  manual = "",
  memoria = "",
  tomCliente = "neutro",
  perguntasAbertas = [],
  historicoRespostasBot = [],
}) {
  if (checarGatilhos(pedido).travou) {
    if (/documento|comprovante|contracheque/i.test(pedido)) {
      return pedido;
    }
    log.info("O pedido já fala de margem/saldo; mando o texto do requisito direto.");
    return null;
  }

  const blocoTom = tomCliente && tomCliente !== "neutro" ? `\nTOM DO CLIENTE: ${tomCliente}. Adapte o ritmo e a simpatia com naturalidade.\n` : "";
  const blocoDuvidas = perguntasAbertas?.length
    ? `\nDÚVIDAS ABERTAS (responda antes de avançar se houver): ${perguntasAbertas.join("; ")}\n`
    : "";

  const textoCru = await escrever({
    sistema:
      `Você é o próprio consultor de crédito consignado no WhatsApp (estilo do Ryan, CapitalCred). Escreva na primeira pessoa.\n` +
      montarManual(manual) +
      (memoria ? `\n${memoria}\n` : "") +
      blocoTom +
      blocoDuvidas +
      `\n${PERSONALIDADE_COMERCIAL_VEZ}\n\n${DIRETRIZES_DE_PERSUASAO}\n\n` +
      `O cliente perguntou algo que você só consegue responder depois de receber uma informação dele.\n` +
      `Diga que consegue conferir e peça a informação. Em uma frase, sem rodeio.\n` +
      `NÃO prometa valor, não diga que "vai dar certo", não estime nada.\n\n` +
      `${COMO_ELE_ESCREVE}\n\n${REGRA_DE_OURO}`,
    prompt:
      `${montarExemplos(exemplos)}\n` +
      (contexto ? `Conversa até agora:\n${contexto}\n\n` : "") +
      `O cliente${nomeCliente ? ` (${nomeCliente})` : ""} disse: "${mensagemCliente}"\n\n` +
      `O QUE VOCÊ PRECISA PEDIR: "${pedido}"\n\n` +
      `Peça apenas esse item de forma natural e curta, sem escolhas forçadas e sem repetir frases já usadas.\n\n` +
      `Escreva a mensagem de WhatsApp.`,
    temperatura: 0.7,
  });

  const texto = limparFormatacaoWhatsApp(textoCru);
  if (!seguro(texto)) return null;
  if (ehRespostaRepetitiva(texto, historicoRespostasBot, 0.85)) {
    log.info("Pedido descartado por repetição textual excessiva.");
    return null;
  }
  return texto;
}

export async function escreverResposta({
  mensagemCliente,
  nomeCliente,
  contexto,
  exemplos,
  manual = "",
  memoria = "",
  consultas = "",
  tomCliente = "neutro",
  perguntasAbertas = [],
  historicoRespostasBot = [],
  decisaoComercial = null,
  conhecimentoDirecionado = "",
  experienciasAnonimizadas = "",
}) {
  const blocoTom = tomCliente && tomCliente !== "neutro" ? `\nTOM DO CLIENTE: ${tomCliente}. Adapte o ritmo e o nível de detalhe (espelhamento de sintaxe).\n` : "";
  const blocoDecisao = decisaoComercial
    ? `\nCÉREBRO COMERCIAL ATIVO:\n` +
      `- Temperatura: ${decisaoComercial.temperatura || "MORNO"} | Estado: ${decisaoComercial.estadoOperacional || "qualificacao"} | Canal sugerido: ${decisaoComercial.canalSugerido || "texto"}\n` +
      `- Próxima Melhor Ação (NBA): ${decisaoComercial.nba || "esclarecer dúvida"}\n` +
      (decisaoComercial.estrategiaSalesIntelligence
        ? `- Estratégia Sales Intelligence (P${decisaoComercial.prioridadeSalesIntelligence ?? "-"}): ${decisaoComercial.estrategiaSalesIntelligence} — ${decisaoComercial.justificativaSalesIntelligence || ""}\n`
        : "") +
      (decisaoComercial.permiteMencaoSeguranca === false
        ? `- REGRA DE ABERTURA: NÃO mencione Pix, senha nem biometria espontaneamente porque o cliente não perguntou sobre golpe/segurança.\n`
        : "") +
      (decisaoComercial.protocoloObjecao === "validar_normalizar_isolar"
        ? `- Use Protocolo de Isolamento: Validar -> Normalizar -> Isolar/Resolver com canais oficiais do Santander (sem pressão e sem ameaçar fechamento).\n`
        : "") +
      (decisaoComercial.sinaisCompra?.length
        ? `- Sinais de compra detectados: ${decisaoComercial.sinaisCompra.join(", ")}. Facilite o próximo passo!\n`
        : "")
    : "";
  const blocoConhecimento = conhecimentoDirecionado?.trim()
    ? `\nCONHECIMENTO DIRECIONADO DESTE TURNO:\n${conhecimentoDirecionado.trim()}\n`
    : "";
  const blocoExperiencias = experienciasAnonimizadas?.trim()
    ? `\nAPRENDIZADOS ANONIMIZADOS RELEVANTES:\n${experienciasAnonimizadas.trim()}\n`
    : "";
  const blocoDuvidas = perguntasAbertas?.length
    ? `\nPERGUNTAS DO CLIENTE AINDA ABERTAS (responda primeiro antes de puxar próximo passo): ${[...new Set(perguntasAbertas)].join(" | ")}\n`
    : "";
  const blocoEvitar = historicoRespostasBot?.length
    ? `\nNÃO REPITA frases ou aberturas já enviadas nesta conversa:\n${historicoRespostasBot.slice(-4).map((t) => `- "${String(t).slice(0, 140)}"`).join("\n")}\n`
    : "";

  const sistema =
    `Você é o próprio consultor de crédito consignado respondendo seu cliente no WhatsApp (estilo do Ryan, CapitalCred). Escreva na primeira pessoa, como ele escreveria.\n` +
    montarManual(manual) +
    blocoConhecimento +
    blocoExperiencias +
    (consultas ? `\nSOBRE ESTA PERGUNTA, especificamente:\n${consultas.trim()}\n` : "") +
    (memoria ? `\n${memoria}\nNunca pergunte de novo algo que já está aí.\n` : "") +
    blocoTom +
    blocoDecisao +
    blocoDuvidas +
    blocoEvitar +
    `\n${PERSONALIDADE_COMERCIAL_VEZ}\n\n${DIRETRIZES_DE_PERSUASAO}\n\n${COMO_ELE_ESCREVE}\n\n${REGRA_DE_OURO}`;

  const prompt =
    `${montarExemplos(exemplos)}\n` +
    (contexto ? `Conversa até agora:\n${contexto}\n\n` : "") +
    `Agora responda esta mensagem${nomeCliente ? ` de ${nomeCliente}` : ""}: "${mensagemCliente}"`;

  const fontes = { manual: `${manual}\n${consultas}` };

  const primeiraCru = await escrever({ sistema, prompt, temperatura: 0.7 });
  const primeira = limparFormatacaoWhatsApp(primeiraCru);
  if (seguro(primeira, fontes) && !ehRespostaRepetitiva(primeira, historicoRespostasBot, 0.85)) return primeira;

  if (primeiraCru === null) return null;

  const avisoSegunda = ehRespostaRepetitiva(primeira, historicoRespostasBot, 0.85)
    ? "a resposta anterior ficou repetitiva demais em relação às mensagens já enviadas. Reescreva com outras palavras, mais natural e direta."
    : "a resposta anterior foi recusada por tocar em valor, parcela, saldo ou margem. Responda de novo SEM citar nenhuma dessas coisas.";

  const segundaCru = await escrever({
    sistema: `${sistema}\n\nIMPORTANTE: ${avisoSegunda}`,
    prompt,
    temperatura: 0.35,
  });

  const segunda = limparFormatacaoWhatsApp(segundaCru);
  if (seguro(segunda, fontes) && !ehRespostaRepetitiva(segunda, historicoRespostasBot, 0.9)) {
    log.info("Segunda tentativa passou no guarda.");
    return segunda;
  }

  return null;
}

export async function escreverComResposta({
  mensagemCliente,
  respostaDoConsultor,
  nomeCliente,
  exemplos,
  manual = "",
  memoria = "",
  tomCliente = "neutro",
  historicoRespostasBot = [],
}) {
  const blocoTom = tomCliente && tomCliente !== "neutro" ? `\nTOM DO CLIENTE: ${tomCliente}.\n` : "";
  const textoCru = await escrever({
    sistema:
      `Você é o próprio consultor de crédito consignado respondendo seu cliente no WhatsApp (estilo do Ryan, CapitalCred). Escreva na primeira pessoa, como ele escreveria.\n` +
      montarManual(manual) +
      (memoria ? `\n${memoria}\n` : "") +
      blocoTom +
      `\n${PERSONALIDADE_COMERCIAL_VEZ}\n\n${DIRETRIZES_DE_PERSUASAO}\n\n` +
      `O DADO abaixo foi conferido pelo consultor no sistema do banco. Copie os números dele EXATAMENTE como estão escritos. Não arredonde, não recalcule, não acrescente nenhum número novo, não converta formato.\n\n` +
      `NÃO ENCURTE O DADO. Se ele cita quatro documentos, sua mensagem cita os quatro. Não escolha um "pra começar", não deixe nenhum "pra depois", não resuma. Aqui a regra de pedir uma coisa por vez NÃO vale: quem decidiu o que pedir foi o consultor, e ele já decidiu.\n\n` +
      `NUNCA afirme que aquilo é tudo — nada de "só isso", "mais nada", "é só". Você não sabe o que o banco exige; quem sabe é o consultor, e ele só disse o que está no DADO.\n\n` +
      `Seu trabalho não é repetir o dado de forma robótica: é entregar a informação como gente. Chame o cliente pelo nome, transmita apenas os dados que constam no DADO CONFERIDO PELO CONSULTOR e termine oferecendo o próximo passo com clareza.\n\n` +
      `${COMO_ELE_ESCREVE}\n\n${REGRA_DE_OURO}`,
    prompt:
      `${montarExemplos(exemplos)}\n` +
      `O cliente${nomeCliente ? ` (${nomeCliente})` : ""} perguntou: "${mensagemCliente}"\n\n` +
      `DADO CONFERIDO PELO CONSULTOR: "${respostaDoConsultor}"\n\n` +
      `Escreva agora a mensagem de WhatsApp para ${nomeCliente ?? "o cliente"}. ` +
      `Onde os exemplos têm VALOR, PRAZO, PARCELA ou TAXA, escreva o número correspondente do DADO. ` +
      `Não use nenhum número, taxa ou prazo que não esteja explicitamente no DADO.`,
    temperatura: 0.7,
  });

  const texto = limparFormatacaoWhatsApp(textoCru);

  const sumiu = oQueSumiuDaResposta(texto, respostaDoConsultor);
  const inventouQueETudo = afirmouSerTudoSemBase(texto, respostaDoConsultor);

  if (
    !seguro(texto, { permitirNumeros: true }) ||
    sumiu.length ||
    inventouQueETudo ||
    ehRespostaRepetitiva(texto, historicoRespostasBot, 0.92)
  ) {
    const porque = sumiu.length
      ? `a IA descartou o que você pediu: ${sumiu.join(", ")}`
      : inventouQueETudo
        ? 'a IA afirmou "só isso" e você não disse isso'
        : !texto
          ? "a IA não respondeu"
          : /n[aã]o[\s_]*sei/i.test(texto)
            ? "a IA disse que não sabe"
            : "a IA escreveu curto demais ou repetitivo";
    log.alerta(`Rascunho pela sua resposta crua (${porque}).`);
    return respostaDoConsultor;
  }

  const inventados = conferir(texto, respostaDoConsultor);
  if (inventados.length) {
    log.alerta(
      `Rascunho recusado: a IA inventou ${inventados.join(", ")}. Usando a sua resposta como está.`
    );
    return respostaDoConsultor;
  }

  return texto;
}
