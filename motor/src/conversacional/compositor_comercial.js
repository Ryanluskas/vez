/*
  ============================================================================
  COMPOSITOR COMERCIAL NATURAL — MISSÃO 04

  Produz respostas determinísticas variadas, naturais e livres de expressões
  proibidas, selecionando sempre a variante menos usada recentemente para
  manter baixa repetição (< 10%) sem inventar valores, taxas, CNPJ ou prazos.
  ============================================================================
*/

import { detectarFraseProibida } from "../comercial/playbook.js";
import { validarFatosInstitucionais } from "../agente/validar.js";
import { sintetizarRespostaRajada } from "./inteligencia.js";

const BANCO_VARIACOES = {
  identidade_confirmada_pergunta_quem_e: [
    "Aqui é o atendimento automatizado do Ryan, da Capital Cred. A gente revisa contratos consignados pra ver se existe condição melhor pro cliente. Posso te explicar rapidinho?",
    "Boa! É o atendimento automatizado do Ryan aqui da Capital Cred. Olhamos contratos que já estão ativos pra checar se dá pra reduzir taxa ou melhorar o prazo. Quer saber como funciona?",
    "Certo, obrigado por confirmar. Fala com o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato pra saber se vale conferir o seu contrato atual. Posso te contar em uma frase?",
    "Perfeito, então estou falando com a pessoa certa. É o atendimento automatizado do Ryan, da Capital Cred, focado em revisão de consignado. Te explico rapidinho?",
    "Valeu por confirmar! Aqui é a parte automatizada do atendimento do Ryan, na Capital Cred. Se você topar, explico em dois minutinhos sobre a análise do contrato.",
    "Tranquilo, deixa eu me apresentar: atendimento automatizado do Ryan, da Capital Cred. A gente verifica possibilidades no consignado sem compromisso. Quer que eu explique?",
  ],
  identidade_confirmada: [
    "Obrigado por confirmar! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar rapidinho o motivo do contato?",
    "Ótimo, obrigado! Essa etapa inicial é automatizada, do atendimento do Ryan na Capital Cred. Posso te contar como funciona a revisão?",
    "Certinho! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Se quiser, resumo rapidinho o que a gente verifica.",
    "Perfeito! Falando pelo atendimento automatizado do Ryan, da Capital Cred. Quer entender como funciona antes de qualquer coisa?",
    "Valeu por confirmar. Estou pelo atendimento automatizado do Ryan, na Capital Cred. Posso te explicar em poucas palavras?",
    "Beleza, então é com você mesmo. Atendimento automatizado do Ryan, da Capital Cred. Posso te mandar um resumo bem direto?",
  ],
  quem_e: [
    "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato sobre revisão de crédito consignado. Quer que eu explique como funciona?",
    "Oi! Atendimento automatizado do Ryan, da Capital Cred. Trabalhamos com análise de contratos consignados. Posso te resumir o assunto?",
    "Fala com a etapa automatizada do atendimento do Ryan, na Capital Cred. Se preferir falar direto com ele, só me avisar.",
    "É o atendimento automatizado do Ryan, consultor da Capital Cred. Se quiser entender rapidinho o motivo da mensagem, é só falar.",
    "Você está no atendimento automatizado do Ryan, da Capital Cred. Quer saber do que se trata ou prefere encerrar por aqui?",
  ],
  motivo_contato: [
    "O motivo é bem simples: conferir se os contratos consignados que você já tem aceitam revisão pra melhorar condição. Posso te explicar os detalhes?",
    "Chamei pra saber se você tem interesse em avaliar uma revisão no consignado que já paga hoje. Quer que eu explique sem compromisso?",
    "A ideia é comparar o que você tem hoje no banco com opções de revisão disponíveis. Posso te mostrar como funciona essa análise?",
    "Entramos em contato porque às vezes existe possibilidade de ajustar taxa ou condição no contrato atual. Quer entender melhor antes de decidir?",
    "É sobre análise de contratos consignados já existentes, só pra checar se existe opção mais vantajosa. Quer que eu te explique?",
    "Basicamente verificamos se há melhoria possível no contrato que você já mantém. Posso detalhar como funciona?",
  ],
  explicacao_permitida: [
    "A gente consulta o contrato atual e compara com as opções liberadas pelo banco. Só avançamos se fizer sentido pra você, com tudo por escrito antes. Quer que eu solicite uma simulação pra você olhar?",
    "Funciona assim: levantamos os dados do contrato e comparamos taxa, parcela e prazo com o que o banco oferece hoje. Sem compromisso algum. Posso pedir uma simulação?",
    "Primeiro analisamos as condições atuais e checamos se o banco tem alternativa melhor. Você vê tudo detalhado antes de confirmar qualquer coisa. Autoriza solicitar a simulação?",
    "Comparamos seu contrato de hoje com as possibilidades reais do banco. Nada é feito sem você aprovar depois de ver o resultado. Quer que eu peça essa simulação?",
    "Olhamos como o contrato está hoje e se existe revisão disponível. Se não valer a pena, a gente mesmo te fala. Posso encaminhar uma simulação?",
    "É uma análise comparativa do seu contrato com as condições atuais do banco, sem custo pra consultar. Quer autorizar a simulação pra ver os números reais?",
  ],
  pedido_esclarecimento: [
    "De forma bem direta: a gente analisa seu contrato atual pra ver se o banco libera condição melhor, e você só decide depois de ver os números reais. Quer que eu peça a simulação?",
    "Explicando simples: comparamos o que você já paga hoje com o que o banco pode oferecer em revisão. Sem compromisso pra olhar. Quer testar?",
    "Traduzindo sem enrolação: checamos se existe chance de melhorar seu contrato atual e te mostramos prazo, parcela e custos antes de fechar. Posso detalhar mais ou pedir a simulação?",
    "Na prática é uma conferência gratuita pra ver se dá pra ajustar taxa ou parcela no contrato atual. Você não fica obrigado a nada. Ficou mais claro?",
    "Basicamente conferimos se o seu contrato tem melhoria disponível no banco. A decisão final é sempre sua com tudo por escrito. Ficou alguma dúvida?",
  ],
  confirmar_finalidade_antes_de_simular: [
    "Antes de pedir a simulação, só pra garantir: você quer apenas entender melhor como funciona ou já autoriza solicitar a simulação?",
    "Só confirmando pra não avançar errado: prefere tirar mais dúvidas antes ou já autoriza pedir a simulação no banco?",
    "Pra respeitar certinho sua escolha: você quer primeiro uma explicação ou já autoriza solicitar a simulação?",
    "Confirmando antes de qualquer pedido: posso seguir com a solicitação da simulação ou prefere só entender o processo agora?",
  ],
  autorizacao_simulacao: [
    "Anotado que você autorizou a simulação. Me confirma apenas seu convênio e o banco do contrato pra eu conferir os dados.",
    "Certo, autorização registrada pra simular! Pra montar o pedido certinho, qual é o seu convênio e o banco do contrato?",
    "Perfeito, já registrei sua permissão pra simulação. Qual banco você tem o contrato hoje e qual é o seu convênio?",
    "Combinado, vou preparar o pedido da simulação. Só me confirma o convênio e o banco pra não ter erro.",
  ],
  objecao_novo_emprestimo: [
    "Faz total sentido você não querer outro empréstimo. Antes de qualquer decisão, mostramos claramente o que mudaria no contrato, incluindo prazo e custo total. Quer entender como funciona a revisão?",
    "Entendi, e a ideia não é te empurrar mais uma dívida. Sempre conferimos prazo, parcela e custo total juntos antes de qualquer escolha. Quer que eu explique a diferença?",
    "Respeito totalmente isso. Numa revisão você precisa enxergar se o prazo aumenta e qual o impacto no total antes de aceitar. Quer ver essa explicação?",
    "Sem problema nenhum, não queremos ninguém assumindo coisa que não quer. Explicamos direitinho se muda parcela, prazo ou custo total. Posso detalhar?",
  ],
  objecao_seguranca: [
    "Você faz muito certo em desconfiar. Não pedimos senha, não cobramos valor adiantado pra simular e a formalização é feita só nos canais oficiais do banco. Quer tirar mais alguma dúvida?",
    "Cuidado nunca é demais hoje em dia. Aqui ninguém pede senha nem Pix adiantado, e você confere tudo no canal oficial do banco antes de assinar. Prefere checar mais algum ponto?",
    "Pode ficar tranquilo em checar: zero cobrança antecipada e zero pedido de senha. Toda assinatura válida passa pelo link oficial do banco com biometria facial. Ficou mais seguro?",
    "Entendo seu receio. Pra te proteger, toda conferência final acontece direto nos canais oficiais do banco e sem qualquer pagamento antes. Tem outra dúvida sobre segurança?",
  ],
  custo_ps: [
    "Simular não tem custo. Se a proposta for fechada numa operação de redução, existe a remuneração de prestação de serviço já discriminada na proposta completa antes de você aceitar. Quer ver os detalhes quando simular?",
    "Pra consultar e analisar não se paga nada. Caso você decida fechar depois, o valor bruto, o líquido e a remuneração do serviço aparecem separados por escrito antes da assinatura. Ficou claro?",
    "Zero custo adiantado pra olhar a análise. Na proposta formal mostramos certinho o total liberado, a prestação de serviço e o líquido que vai pra você. Quer seguir assim?",
    "Não há taxa antecipada. Quando existe fechamento, todas as rubricas (valor bruto, prestação de serviço e líquido) são informadas antes de qualquer confirmação sua.",
  ],
  pergunta_valor: [
    "Não dá pra chutar valor antes do banco retornar a análise. Só passo número real depois da simulação oficial. Quer autorizar o pedido pra conferir?",
    "Como depende dos dados reais do seu contrato no banco, não estimo valor sem simulação. Prefere que eu peça a consulta oficial?",
    "Prefiro não inventar estimativa por alto — cada contrato dá um resultado diferente no banco. Só informamos números depois da simulação. Autoriza solicitar?",
    "Sem a simulação oficial não consigo informar taxa, parcela nem troco com segurança. Quer que a gente consulte o valor real?",
  ],
  origem_contato: [
    "Seu contato está numa base de acompanhamento comercial da Capital Cred. Se preferir não receber mensagens por aqui, me avisa que eu removo seu número agora.",
    "Entendo a pergunta. Esse número veio de uma lista de contato comercial da Capital Cred. Caso não queira continuar, é só pedir descadastramento que paro na hora.",
    "Seu telefone aparece numa lista de campanha da Capital Cred. Se quiser sair da lista agora, respeito na hora e não te chamo mais.",
  ],
  pedido_atendimento_humano: [
    "Claro! Já sinalizei sua conversa aqui pro Ryan assumir diretamente com você.",
    "Sem problema, deixei seu atendimento marcado pro Ryan continuar pessoalmente por aqui.",
    "Beleza, vou pausar a etapa automática e deixar pro Ryan te responder direto.",
  ],
  lista_documental_autorizada: [
    "Combinado! Vou te passar os documentos um por vez, com orientação de onde achar cada um.",
    "Certinho, mando a lista de documentos por partes pra ficar bem simples de enviar.",
    "Ótimo, vou te orientar com cada documento separadamente pra não dar trabalho.",
  ],
  condicoes_confirmadas: [
    "Perfeito, deixei suas condições confirmadas registradas pro Ryan fazer a conferência final antes da formalização.",
    "Anotado! O Ryan vai revisar todos os dados e condições confirmadas antes de enviar pro cadastro.",
    "Confirmado aqui. Agora passa pela conferência humana do Ryan antes de seguir pra formalização.",
  ],
  uso_margem_confirmado: [
    "Entendi que você autorizou avaliar com uso de margem. Isso fica registrado e precisa de nova simulação específica antes de apresentar valor.",
    "Certo, registrei sua solicitação de considerar margem. Vamos exigir simulação específica atualizada antes de qualquer proposta.",
  ],
  numero_incorreto: [
    "Desculpe pelo engano! Já vou atualizar aqui pra não te incomodar de novo.",
    "Opa, foi mal pelo engano. Vou marcar como número incorreto pra encerrar por aqui.",
  ],
  opt_out: [
    "Tudo bem, já registrei seu descadastramento e você não vai mais receber mensagens por aqui.",
  ],
  recusa_contextual: [
    "Tudo bem, respeito sua decisão. Se mudar de ideia no futuro, pode chamar por aqui.",
    "Tranquilo, sem pressão nenhuma. Vou encerrar por aqui e agradeço a atenção.",
    "Perfeito, obrigado por avisar. Fico à disposição se precisar um dia.",
  ],
  fallback_contextual: [
    "Entendi o que você mandou. Deixa eu conferir isso com cuidado pra não te passar informação incompleta.",
    "Anotado! Vou verificar esse ponto certinho aqui e te retorno assim que tiver confirmação.",
    "Boa observação — vou checar antes de te afirmar qualquer coisa errada.",
    "Recebi sua mensagem. Prefiro confirmar certinho esse detalhe antes de te responder com valor ou prazo.",
  ],
};

let contadorRotacao = 0;

function escolherVariante(chave, historicoRespostas = []) {
  const opcoes = BANCO_VARIACOES[chave] || BANCO_VARIACOES.fallback_contextual;
  const recentes = new Set((historicoRespostas || []).slice(-12));

  // Prefere opção que NÃO apareceu no histórico recente nem no diálogo atual
  const naoUsadas = opcoes.filter((o) => !recentes.has(o));
  const pool = naoUsadas.length > 0 ? naoUsadas : opcoes;
  const idx = contadorRotacao++ % pool.length;
  return pool[idx];
}

function adaptarAoPerfil(texto, perfil = "neutro", nomeCliente = "") {
  let out = String(texto || "").trim();
  if (perfil === "ocupado" && out.length > 160) {
    const primeira = out.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
    out = primeira;
  }
  const primeiroNome = String(nomeCliente || "").trim().split(/\s+/)[0];
  if (
    primeiroNome &&
    primeiroNome.length >= 3 &&
    !/^(?:cliente|teste|contato|usuario|usuário|desconhecido|opa|null|undefined)$/i.test(primeiroNome) &&
    !/^oi\b|^aqui\b|^você\b|^entendi\b/i.test(out)
  ) {
    // Adiciona vocativo só em ~30% para não soar mecânico
    if (contadorRotacao % 3 === 0) {
      out = `${primeiroNome}, ${out.charAt(0).toLowerCase() + out.slice(1)}`;
    }
  }
  return out;
}

/**
 * Compõe resposta comercial segura, variada e contextual (sem inventar fatos).
 */
export function comporRespostaComercial({
  intencao = "",
  textoCliente = "",
  mensagensRajada = null,
  perfil = "neutro",
  nomeCliente = "",
  historicoRespostas = [],
  fontesPermitidas = [],
} = {}) {
  // Rajada com múltiplas dúvidas -> resposta ÚNICA consolidada
  if (Array.isArray(mensagensRajada) && mensagensRajada.length > 1) {
    const rajada = sintetizarRespostaRajada({ mensagens: mensagensRajada, nomeCliente });
    if (rajada?.texto) {
      const proibidaR = detectarFraseProibida(rajada.texto);
      const fatoR = validarFatosInstitucionais(rajada.texto, { fontesPermitidas });
      if (!proibidaR && fatoR.ok) {
        return { texto: rajada.texto, origem: "rajada_consolidada", chave: "rajada", intencoesAtendidas: rajada.intencoesAtendidas };
      }
    }
  }

  const s = String(textoCliente || "").toLowerCase();
  let chave = BANCO_VARIACOES[intencao] ? intencao : null;

  if (!chave) {
    if (/\b(?:descadastr|nao quero mais receber|não quero mais receber|pare de mandar|stop)\b/i.test(s)) chave = "opt_out";
    else if (/\b(?:golpe|fraude|senha|adiantad|pix antes|boleto antes|cnpj|confio|segur)\b/i.test(s)) chave = "objecao_seguranca";
    else if (/\b(?:prestac|honor|custo|\bps\b|comiss|taxa escondid|paga pra simular|gratis|grátis)\b/i.test(s)) chave = "custo_ps";
    else if (/\b(?:quanto libera|quanto fica|qual a taxa|qual o valor|estimativa|troco)\b/i.test(s)) chave = "pergunta_valor";
    else if (/\b(?:nao tenho interesse|não tenho interesse|deixa quieto|agora nao|agora não)\b/i.test(s)) chave = "recusa_contextual";
    else chave = "fallback_contextual";
  }

  const bruta = escolherVariante(chave, historicoRespostas);
  const texto = adaptarAoPerfil(bruta, perfil, nomeCliente);

  const proibida = detectarFraseProibida(texto);
  const fato = validarFatosInstitucionais(texto, { fontesPermitidas });
  if (proibida || !fato.ok) {
    return {
      texto: "Prefiro confirmar esse ponto direitinho antes de te responder com precisão.",
      origem: "fallback_seguro",
      chave: "fallback_seguro",
      bloqueio: proibida || fato.codigo,
    };
  }

  return { texto, origem: "compositor_contextual", chave };
}

export function resetarContadorCompositor() {
  contadorRotacao = 0;
}
