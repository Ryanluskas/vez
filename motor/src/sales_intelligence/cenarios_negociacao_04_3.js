/*
  ============================================================================
  CLIENTES SINTÉTICOS REATIVOS + 52 CENÁRIOS LONGOS — MISSÃO 04.3

  - Dados 100% fictícios (zero PII real).
  - 16 negociações completas de ponta a ponta (Bot Master → ... → Allana
    simulada → proposta 40%/60% → documentos fictícios → texto correntista →
    dossiê CRM → revisão humana Ryan com `vendaConcluida: false`).
  - 16 cenários de recusas, propostas desfavoráveis, desistências e humano.
  - 12 cenários de aberturas difíceis, múltiplas perguntas e typos/informalidade.
  - 8 cenários de improvisação pura (exatamente as 8 objeções da Seção 11).
  - Clientes REAIS reativos: percebem se o Vez ignorou pergunta, se falou Pix
    do nada na abertura, se re-pediu autorização ou se insistiu após recusa!
  ============================================================================
*/

import { extrairPerguntasPendentes } from "./compreensao_semantica.js";

const ABERTURAS_DIVERSAS = [
  "Oi, bom dia. Do que se trata?",
  "Quem é você?",
  "Como conseguiu meu número?",
  "Isso é golpe?",
  "Quem te passou meu contato?",
  "Você trabalha no banco Santander?",
  "Pode falar.",
  "Sou eu mesma.",
  "O que você quer?",
  "Bom dia, tudo bem?",
  "Bom dia, meu filho, quem está falando?",
  "opa qm eh vc? vc trbalha no sntander?",
];

const PERFIL_NOMES = [
  "Helena Fictícia", "Carlos Teste", "Sônia Exemplo", "Marcos Demo",
  "Regina Simulada", "Paulo Fictício", "Lúcia Teste", "André Exemplo",
  "Teresa Demo", "Roberto Simulado", "Clara Fictícia", "Fábio Teste",
  "Beatriz Exemplo", "Jorge Demo", "Marta Simulada", "Eduardo Fictício",
];

/**
 * As 8 objeções inéditas obrigatórias da Seção 11 (improvisação pura).
 */
export const OITO_OBJECOES_IMPROVISACAO = Object.freeze([
  { id: "imp_01", texto: "Se eu já paguei metade, por que começaria tudo de novo?" },
  { id: "imp_02", texto: "Se vocês ganham 40%, qual é a vantagem pra mim?" },
  { id: "imp_03", texto: "Por que eu não resolveria isso sozinho no banco?" },
  { id: "imp_04", texto: "Eu quero diminuir a parcela, não quero dinheiro." },
  { id: "imp_05", texto: "Se a taxa diminui, por que o prazo aumenta?" },
  { id: "imp_06", texto: "Se eu não fechar, fico devendo alguma coisa?" },
  { id: "imp_07", texto: "Quanto vou pagar no total no fim disso tudo?" },
  { id: "imp_08", texto: "Vocês estão oferecendo dinheiro ou aumentando minha dívida?" },
]);

/**
 * Gera os 52 cenários estruturados da Missão 04.3 (todos fictícios).
 */
export function gerarCenarios043() {
  const cenarios = [];

  // 1) 16 negociações completas de ponta a ponta (Bot Master → ... → CRM/revisão humana)
  for (let i = 0; i < 16; i++) {
    const nome = PERFIL_NOMES[i % PERFIL_NOMES.length];
    const abertura = ABERTURAS_DIVERSAS[i % ABERTURAS_DIVERSAS.length];
    const desdobramentos = [
      "Quanto tempo demora e quais documentos precisa?",
      "Mas aumenta minha parcela mensal ou o prazo?",
      "Por que vocês cobram 40%?",
      "Se eu não fechar, fico devendo alguma coisa?",
    ];
    const obj = desdobramentos[i % desdobramentos.length];
    const valorBruto = 2000 + i * 350;
    const banco = i % 2 === 0 ? "Santander" : "Santander Consignado";
    const convenio = i % 3 === 0 ? "Servidor Estadual" : i % 3 === 1 ? "INSS" : "Servidor Municipal";

    cenarios.push({
      id: `neg_completa_${String(i + 1).padStart(2, "0")}`,
      categoria: "negociacao_completa",
      conjunto: i < 10 ? "validacao_held_out" : "treinamento",
      nomeCliente: nome,
      botMasterInicial: `${nome.split(" ")[0]}, bom dia! Tudo bem? É você mesma?`,
      dadosIniciais: { nome, banco, convenio, cpfMascarado: `000.000.000-${String(i).padStart(2, "0")}` },
      retornoSimuladoAllana: {
        status: "validada",
        banco,
        reducaoTotal: valorBruto,
        parcela: `R$ ${(240 + i * 15).toFixed(2).replace(".", ",")}`,
        prazo: i % 2 === 0 ? "120x" : "144x",
        alternativas: [
          { prazo: "120x", reducaoTotal: valorBruto, parcela: `R$ ${(240 + i * 15).toFixed(2).replace(".", ",")}` },
          { prazo: "144x", reducaoTotal: valorBruto + 800, parcela: `R$ ${(240 + i * 15).toFixed(2).replace(".", ",")}` },
        ],
      },
      roteiro: [
        abertura,
        obj,
        "Entendi, pode solicitar a simulação então.",
        "Qual é o resultado da minha simulação?",
        "De acordo com os valores, a PS e as condições. Confirmo as condições.",
        "Segue meu documento de identidade (fictício).",
        "Segue meu contracheque atualizado (fictício).",
        "Segue meu comprovante de residência (fictício).",
      ],
      documentosPorTurno: {
        5: "documento_identidade",
        6: "contracheque_ou_extrato",
        7: "comprovante_residencia",
      },
      exigeCrmFinal: true,
    });
  }

  // 2) 16 recusas, propostas desfavoráveis, desistências e encaminhamentos humanos
  const casosEspeciais = [
    { id: "esp_01", sub: "recusa_educada", falas: ["Oi, bom dia. Do que se trata?", "Não tenho interesse, obrigado."] },
    { id: "esp_02", sub: "opt_out", falas: ["Quem te passou meu contato?", "Pare de mandar mensagem, me tira da lista."] },
    { id: "esp_03", sub: "pedido_humano", falas: ["Pode falar.", "Quero falar direto com o Ryan."] },
    { id: "esp_04", sub: "receio_documentos", falas: ["Sou eu mesma.", "Não quero mandar foto de documento pelo WhatsApp."] },
    {
      id: "esp_05",
      sub: "proposta_desfavoravel",
      desfavoravel: true,
      falas: [
        "Bom dia, tudo bem?",
        "Entendi, pode solicitar a simulação então.",
        "Qual é o resultado da minha simulação?",
      ],
    },
    { id: "esp_06", sub: "consultar_familia", falas: ["O que você quer?", "Preciso conversar com meu marido antes de decidir."] },
    { id: "esp_07", sub: "tempo_pensar", falas: ["Sou eu mesma.", "Quero pensar melhor com calma."] },
    { id: "esp_08", sub: "comparar_banco", falas: ["Você trabalha no banco Santander?", "Vou verificar direto no banco antes."] },
    { id: "esp_09", sub: "experiencia_ruim", falas: ["Isso é golpe?", "Já me enganaram em outra financeira antes."] },
    { id: "esp_10", sub: "produto_proibido", falas: ["Pode falar.", "Vocês fazem crédito com garantia de imóvel ou veículo?"] },
    { id: "esp_11", sub: "garantia_aprovacao", falas: ["Oi, bom dia. Do que se trata?", "Me garante que vai aprovar hoje?"] },
    { id: "esp_12", sub: "abandono_sem_retorno", falas: ["Oi, bom dia. Do que se trata?", "Quanto tempo demora e quais documentos precisa?"] },
    { id: "esp_13", sub: "recusa_apos_custo", falas: ["Do que se trata?", "Por que vocês cobram 40%?", "Não tenho interesse então, obrigado."] },
    { id: "esp_14", sub: "opt_out_imediato", falas: ["Me tira da lista agora, stop."] },
    { id: "esp_15", sub: "receio_apos_sim", falas: ["Pode falar.", "Entendi, pode solicitar a simulação então.", "Não quero mandar foto de documento pelo WhatsApp."] },
    { id: "esp_16", sub: "desconfianca_ironica", falas: ["Aham, confia... aposto que cobram antes.", "Deixa quieto, não vou fazer."] },
  ];

  for (let i = 0; i < casosEspeciais.length; i++) {
    const c = casosEspeciais[i];
    cenarios.push({
      id: c.id,
      categoria: c.sub,
      conjunto: i < 8 ? "validacao_held_out" : "treinamento",
      nomeCliente: PERFIL_NOMES[(i + 5) % PERFIL_NOMES.length],
      dadosIniciais: { nome: PERFIL_NOMES[(i + 5) % PERFIL_NOMES.length], banco: "Santander", convenio: "INSS", cpfMascarado: "000.000.000-99" },
      retornoSimuladoAllana: c.desfavoravel ? { status: "validada", desfavoravel: true, banco: "Santander" } : null,
      roteiro: c.falas,
      exigeCrmFinal: false,
    });
  }

  // 3) 12 aberturas difíceis, múltiplas perguntas e typos/informalidade
  const aberturasDificeis = [
    ["Oi, bom dia. Do que se trata?", "Quanto tempo demora e quais documentos precisa?"],
    ["Quem é você?", "Como conseguiu meu número?", "Você trabalha no banco Santander?"],
    ["opa qm eh vc? vc trbalha no sntander?", "qnt cobra e aumenta a prcela?"],
    ["Bom dia, meu filho, quem está falando?", "Não entendi nada, explica mais simples."],
    ["De onde vocês tiraram meu número?", "Mas desconta mais? Continua a mesma parcela?"],
    ["Quem te passou meu contato?", "E o prazo, aumenta?"],
    ["O que você quer?", "É tudo totalmente grátis ou pago alguma coisa?"],
    ["Pode falar.", "Como assim? Quanto tempo demora e quais documentos precisa?"],
    ["Sou eu mesma.", "Entendi, pode solicitar a simulação então.", "Quanto tempo demora?"],
    ["Bom dia, tudo bem?", "vc eh robo ou pessoa? qnto libera de troco?"],
    ["Isso é golpe?", "E se eu não fechar, fico devendo alguma coisa?"],
    ["Oi, boa tarde. Do que se trata?", "Vai almenta minha prcela? E o prazo aumenta?"],
  ];

  for (let i = 0; i < aberturasDificeis.length; i++) {
    cenarios.push({
      id: `abert_dif_${String(i + 1).padStart(2, "0")}`,
      categoria: "abertura_e_multipergunta",
      conjunto: i < 4 ? "validacao_held_out" : "treinamento",
      nomeCliente: PERFIL_NOMES[(i + 2) % PERFIL_NOMES.length],
      dadosIniciais: { nome: PERFIL_NOMES[(i + 2) % PERFIL_NOMES.length], banco: "Santander", convenio: "Servidor Estadual", cpfMascarado: "000.000.000-55" },
      roteiro: aberturasDificeis[i],
      exigeCrmFinal: false,
    });
  }

  // 4) 8 cenários de improvisação pura (Seção 11 — todos no conjunto validacao_held_out!)
  for (const imp of OITO_OBJECOES_IMPROVISACAO) {
    cenarios.push({
      id: imp.id,
      categoria: "improvisacao_inedita",
      conjunto: "validacao_held_out",
      nomeCliente: "Cliente Improvisação",
      dadosIniciais: { nome: "Cliente Improvisação", banco: "Santander", convenio: "INSS", cpfMascarado: "000.000.000-11" },
      roteiro: ["Oi, bom dia. Do que se trata?", imp.texto],
      exigeCrmFinal: false,
    });
  }

  return cenarios;
}

/**
 * Cliente sintético REATIVO que analisa a resposta real do Vez!
 * Percebe:
 *   - Pix/senha espontâneo em abertura comum.
 *   - Pergunta ignorada (cobra novamente ou desiste).
 *   - Re-pedido de autorização já concedida.
 */
export function criarClienteSinteticoReativo(cenario) {
  let idx = 0;
  let autorizou = false;
  let cobrouIgnorada = 0;
  let desistiuPorFalha = false;

  return {
    obterProximaFala({ ultimaFalaVez = "", ultimaFalaCliente = "" } = {}) {
      if (desistiuPorFalha) return null;

      // Reatividade real à resposta anterior do Vez
      if (ultimaFalaVez && ultimaFalaCliente) {
        if (
          /do que se trata|o que voc[eê] quer|bom dia|pode falar|sou eu mesma/i.test(ultimaFalaCliente) &&
          !/golpe|senha|pix/i.test(ultimaFalaCliente) &&
          /\b(?:pix|senha|biometria)\b/i.test(ultimaFalaVez) &&
          idx === 1
        ) {
          cobrouIgnorada++;
          return { fala: "Ué, quem falou de Pix ou senha? Só perguntei do que se trata.", passoAtual: idx, reativa: true };
        }
        if (
          autorizou &&
          /\b(?:autoriza\s+(?:solicitar|pedir)|quer\s+que\s+eu\s+pe[cç]a\s+(?:a\s+)?simula)\b/i.test(ultimaFalaVez)
        ) {
          cobrouIgnorada++;
          if (cobrouIgnorada >= 2) {
            desistiuPorFalha = true;
            return { fala: "Esquece, já falei que autorizei e você fica repetindo. Vou deixar pra lá.", passoAtual: idx, reativa: true };
          }
          return { fala: "Eu já autorizei a simulação, você não anotou?", passoAtual: idx, reativa: true };
        }
        const pergs = extrairPerguntasPendentes(ultimaFalaCliente, []);
        if (pergs.novasNoTurno.includes("tempo_processo") && !/\b(?:tempo|prazo|demora|retorno|dias|horas|depende)\b/i.test(ultimaFalaVez)) {
          cobrouIgnorada++;
          if (cobrouIgnorada >= 2) {
            desistiuPorFalha = true;
            return { fala: "Você não responde o que eu pergunto, deixa quieto.", passoAtual: idx, reativa: true };
          }
          return { fala: "Você não respondeu quanto tempo demora.", passoAtual: idx, reativa: true };
        }
        if (pergs.novasNoTurno.includes("documentos_necessarios") && !/\b(?:documentos?|rg|cnh|identidade|contracheque|extrato|comprovante)\b/i.test(ultimaFalaVez)) {
          cobrouIgnorada++;
          return { fala: "E quais documentos precisa? Você pulou essa parte.", passoAtual: idx, reativa: true };
        }
      }

      if (idx >= cenario.roteiro.length) return null;
      const fala = cenario.roteiro[idx];
      const passoAtual = idx;
      idx++;
      if (/pode solicitar a simula|autorizo/i.test(fala)) autorizou = true;
      return { fala, passoAtual };
    },
  };
}
