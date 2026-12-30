/*
  ============================================================================
  BIBLIOTECA DE GRAVAÇÕES ORIGINAIS — COMPATIBILIDADE SEMÂNTICA E FACTUAL

  Gerencia as 10 finalidades comerciais estruturadas, exige aprovação humana
  explícita (NUNCA trata "não rejeitado" como aprovado) e impede o envio de
  gravações originais com informações factuais incompatíveis com o cliente.
  ============================================================================
*/

export const FINALIDADES_AUDIO = Object.freeze({
  APRESENTACAO: "apresentacao",
  EXPLICACAO_CONSULTORIA: "explicacao_consultoria",
  SOLICITACAO_SIMULACAO: "solicitacao_simulacao",
  ACOMPANHAMENTO: "acompanhamento",
  EXPLICACAO_PRAZO: "explicacao_prazo",
  DUVIDAS_FREQUENTES: "duvidas_frequentes",
  ORIENTACAO_DOCUMENTAL: "orientacao_documental",
  TUTORIAL_SANTANDER: "tutorial_santander",
  CONFIRMACAO_RECEBIMENTO: "confirmacao_recebimento",
  POS_VENDA: "pos_venda",
});

export const LISTA_FINALIDADES_AUDIO = Object.freeze(Object.values(FINALIDADES_AUDIO));

export const AVALIACOES_APROVADAS = new Set(["excelente", "natural", "aceitavel"]);
export const AVALIACOES_REPROVADAS = new Set(["robotico", "rejeitado", "ruim", "descartar"]);

export const ROTEIROS_ORIGINAIS_NECESSARIOS = Object.freeze([
  {
    finalidade: FINALIDADES_AUDIO.APRESENTACAO,
    titulo: "Apresentação inicial",
    quando_usar: "Após o cliente confirmar quem é ou perguntar quem está falando.",
    duracao_alvo_seg: 9,
    roteiro:
      "Oi, tudo bem? Aqui é o Ryan, da Capital Cred. Tô te chamando sobre uma possibilidade de revisar os contratos que você já tem, pra ver se dá pra melhorar as condições.",
  },
  {
    finalidade: FINALIDADES_AUDIO.EXPLICACAO_CONSULTORIA,
    titulo: "Explicação da consultoria",
    quando_usar: "Quando o cliente pede para entender como o trabalho funciona.",
    duracao_alvo_seg: 12,
    roteiro:
      "Funciona assim: a gente analisa o contrato que você já paga hoje e compara com as opções disponíveis no banco. Se aparecer alguma melhora de verdade, te mostro tudo certinho antes de você decidir qualquer coisa.",
  },
  {
    finalidade: FINALIDADES_AUDIO.SOLICITACAO_SIMULACAO,
    titulo: "Solicitação de simulação",
    quando_usar: "Quando for pedir permissão leve para consultar uma simulação.",
    duracao_alvo_seg: 9,
    roteiro:
      "Se você quiser, posso puxar uma simulação sem compromisso só pra gente ver como ficaria no seu caso. Aí você analisa com calma e me fala se faz sentido, tá bom?",
  },
  {
    finalidade: FINALIDADES_AUDIO.ACOMPANHAMENTO,
    titulo: "Acompanhamento sem pressão",
    quando_usar: "Quando o cliente pediu tempo ou está aguardando análise.",
    duracao_alvo_seg: 8,
    roteiro:
      "Passando só pra te manter informado! Assim que tiver retorno da sua análise eu já te aviso por aqui. E fica tranquilo, pode olhar tudo no seu tempo.",
  },
  {
    finalidade: FINALIDADES_AUDIO.EXPLICACAO_PRAZO,
    titulo: "Explicação de prazo e alongamento",
    quando_usar: "Quando o cliente pergunta sobre prazo, parcelas ou liberação.",
    duracao_alvo_seg: 11,
    roteiro:
      "Sobre prazo, é sempre importante olhar o contrato inteiro: a gente te mostra as opções disponíveis e você confere antes se prefere um prazo menor ou outra condição. Nada é fechado sem você entender tudo.",
  },
  {
    finalidade: FINALIDADES_AUDIO.DUVIDAS_FREQUENTES,
    titulo: "Dúvidas frequentes (segurança / sem custo inicial)",
    quando_usar: "Quando o cliente demonstra receio de golpe ou pergunta se paga antes.",
    duracao_alvo_seg: 11,
    roteiro:
      "Entendo totalmente seu cuidado, tem que desconfiar mesmo. Aqui a gente não pede senha e não cobra nada adiantado pra simular. Tudo é conferido nos canais oficiais do banco antes de você confirmar.",
  },
  {
    finalidade: FINALIDADES_AUDIO.ORIENTACAO_DOCUMENTAL,
    titulo: "Orientação documental",
    quando_usar: "Quando for explicar quais documentos separar e como enviar.",
    duracao_alvo_seg: 10,
    roteiro:
      "Vou te mandar por escrito os documentos que a gente precisa pra conferência. Tira uma foto bem legível ou manda em PDF, e se tiver dificuldade pra achar algum, me chama que te ajudo!",
  },
  {
    finalidade: FINALIDADES_AUDIO.TUTORIAL_SANTANDER,
    titulo: "Tutorial Santander",
    quando_usar: "Quando o cliente Santander não sabe onde achar o contrato ou assinar.",
    duracao_alvo_seg: 12,
    roteiro:
      "No aplicativo do Santander, entra na parte de empréstimos e abre os contratos ativos pra conferir os dados. Qualquer dúvida no caminho, me manda o print da tela que eu vou te guiando passo a passo.",
  },
  {
    finalidade: FINALIDADES_AUDIO.CONFIRMACAO_RECEBIMENTO,
    titulo: "Confirmação de recebimento",
    quando_usar: "Logo após o cliente enviar documento ou informação importante.",
    duracao_alvo_seg: 7,
    roteiro:
      "Perfeito, recebi certinho aqui! Já vou conferir os dados e te dou um retorno logo em seguida, tá bom?",
  },
  {
    finalidade: FINALIDADES_AUDIO.POS_VENDA,
    titulo: "Pós-venda",
    quando_usar: "Após conclusão confirmada da operação.",
    duracao_alvo_seg: 9,
    roteiro:
      "Deu tudo certo por aqui! Quero te agradecer pela confiança no atendimento. Qualquer dúvida que surgir daqui pra frente, pode me chamar nesse mesmo contato que estou à disposição.",
  },
]);

const MAPA_CHAVE_FINALIDADE = {
  saudacao_inicial: FINALIDADES_AUDIO.APRESENTACAO,
  apresentacao: FINALIDADES_AUDIO.APRESENTACAO,
  explicacao_consultoria: FINALIDADES_AUDIO.EXPLICACAO_CONSULTORIA,
  como_funciona: FINALIDADES_AUDIO.EXPLICACAO_CONSULTORIA,
  solicitacao_simulacao: FINALIDADES_AUDIO.SOLICITACAO_SIMULACAO,
  pedir_simulacao: FINALIDADES_AUDIO.SOLICITACAO_SIMULACAO,
  acompanhamento: FINALIDADES_AUDIO.ACOMPANHAMENTO,
  vou_verificar: FINALIDADES_AUDIO.ACOMPANHAMENTO,
  encerramento_calma: FINALIDADES_AUDIO.ACOMPANHAMENTO,
  simulacao_pronta: FINALIDADES_AUDIO.ACOMPANHAMENTO,
  explicacao_prazo: FINALIDADES_AUDIO.EXPLICACAO_PRAZO,
  duvidas_frequentes: FINALIDADES_AUDIO.DUVIDAS_FREQUENTES,
  seguranca_golpe: FINALIDADES_AUDIO.DUVIDAS_FREQUENTES,
  orientacao_documental: FINALIDADES_AUDIO.ORIENTACAO_DOCUMENTAL,
  lista_documentos: FINALIDADES_AUDIO.ORIENTACAO_DOCUMENTAL,
  tutorial_santander: FINALIDADES_AUDIO.TUTORIAL_SANTANDER,
  confirmacao_recebimento: FINALIDADES_AUDIO.CONFIRMACAO_RECEBIMENTO,
  pos_venda: FINALIDADES_AUDIO.POS_VENDA,
};

const PALAVRAS_CHAVE_FINALIDADE = {
  [FINALIDADES_AUDIO.APRESENTACAO]: ["capital cred", "consultor", "chamando", "ryan", "apresentacao", "ola", "oi", "bom dia", "boa tarde"],
  [FINALIDADES_AUDIO.EXPLICACAO_CONSULTORIA]: ["analisa", "compara", "contrato", "revisao", "funciona", "consultoria", "condicoes", "taxa"],
  [FINALIDADES_AUDIO.SOLICITACAO_SIMULACAO]: ["simulacao", "sem compromisso", "autoriza", "puxar", "solicitar", "olhada"],
  [FINALIDADES_AUDIO.ACOMPANHAMENTO]: ["acompanha", "informado", "retorno", "calma", "aguardando", "conferir", "verificando", "analise"],
  [FINALIDADES_AUDIO.EXPLICACAO_PRAZO]: ["prazo", "parcela", "meses", "alongamento", "liberacao", "custo total", "tempo"],
  [FINALIDADES_AUDIO.DUVIDAS_FREQUENTES]: ["golpe", "senha", "adiantado", "cobranca", "oficial", "seguranca", "cuidado", "receio", "desconfi"],
  [FINALIDADES_AUDIO.ORIENTACAO_DOCUMENTAL]: ["documento", "listinha", "foto", "legivel", "pdf", "contracheque", "rg", "cnh"],
  [FINALIDADES_AUDIO.TUTORIAL_SANTANDER]: ["santander", "aplicativo", "app", "contrato", "passo a passo", "print"],
  [FINALIDADES_AUDIO.CONFIRMACAO_RECEBIMENTO]: ["recebi", "recebido", "certinho", "anotei", "conferir"],
  [FINALIDADES_AUDIO.POS_VENDA]: ["deu tudo certo", "agradecer", "confianca", "concluido", "finalizado", "pos venda", "qualquer duvida"],
};

const BANCOS_CONHECIDOS = [
  { canonico: "santander", regex: /\bsantander\b/i },
  { canonico: "bradesco", regex: /\bbradesco\b/i },
  { canonico: "itau", regex: /\bita[uú]\b/i },
  { canonico: "banco_do_brasil", regex: /\b(?:banco\s+do\s+brasil|\bbb\b)\b/i },
  { canonico: "caixa", regex: /\bcaixa(?:\s+econ[oô]mica)?\b/i },
  { canonico: "bmg", regex: /\bbmg\b/i },
  { canonico: "pan", regex: /\b(?:banco\s+)?pan\b/i },
  { canonico: "c6", regex: /\bc6(?:\s+bank)?\b/i },
  { canonico: "mercantil", regex: /\bmercantil\b/i },
  { canonico: "banrisul", regex: /\bbanrisul\b/i },
];

const NOMES_COMUNS_IGNORADOS = new Set([
  "ryan", "rian", "capital", "cred", "santander", "tudo", "bem", "bom", "boa",
  "aqui", "esse", "essa", "voce", "cliente", "teste", "senhor", "senhora",
  "dona", "seu", "fala", "ola", "oi", "como", "pode", "quer", "para", "sobre",
]);

function norm(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function primeiroTokenNome(nome) {
  const tokens = norm(nome)
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !NOMES_COMUNS_IGNORADOS.has(t));
  return tokens[0] || null;
}

/**
 * Exige aprovação humana explícita.
 * NUNCA trata `status !== "rejeitado"` ou `status === "gerado"` como aprovado.
 */
export function ehItemExplicitamenteAprovado(item) {
  if (!item || typeof item !== "object") return false;
  const status = String(item.status || "").trim().toLowerCase();
  const av = String(item.avaliacao_humana || "").trim().toLowerCase();
  if (AVALIACOES_REPROVADAS.has(av) || status === "rejeitado") return false;
  return status === "aprovado";
}

export function ehItemRejeitado(item) {
  if (!item || typeof item !== "object") return false;
  const status = String(item.status || "").trim().toLowerCase();
  const av = String(item.avaliacao_humana || "").trim().toLowerCase();
  return status === "rejeitado" || AVALIACOES_REPROVADAS.has(av);
}

export function normalizarFinalidadeAudio(valor) {
  const raw = norm(valor).replace(/[\s-]+/g, "_");
  if (!raw) return null;
  if (LISTA_FINALIDADES_AUDIO.includes(raw)) return raw;
  return MAPA_CHAVE_FINALIDADE[raw] || null;
}

export function inferirFinalidadeComercial({
  categoria = "",
  texto = "",
  etapa = "",
  chaveFrequente = "",
} = {}) {
  const porChave = normalizarFinalidadeAudio(chaveFrequente);
  if (porChave) return porChave;

  const cat = norm(categoria);
  const t = norm(texto);
  const et = norm(etapa);

  if (/\bsantander\b/.test(t) && /\b(?:app|aplicativo|print|passo a passo|como\s+(?:achar|ver|entrar|assinar)|tutorial)\b/.test(t)) {
    return FINALIDADES_AUDIO.TUTORIAL_SANTANDER;
  }
  if (cat === "pos_venda" || /\b(?:deu tudo certo|agradecer pela confianca|operacao concluida|pos[- ]venda)\b/.test(t) || et === "fechado") {
    return FINALIDADES_AUDIO.POS_VENDA;
  }
  if (cat === "confirmacao" || /\b(?:recebi certinho|recebi aqui|recebemos seus documentos|ja recebi)\b/.test(t)) {
    return FINALIDADES_AUDIO.CONFIRMACAO_RECEBIMENTO;
  }
  if (cat === "documentos" || cat === "orientacao" || /\b(?:listinha|lista de documentos|contracheque|holerite|foto bem legivel|envie? o pdf)\b/.test(t)) {
    return FINALIDADES_AUDIO.ORIENTACAO_DOCUMENTAL;
  }
  if (cat === "objecao" || /\b(?:golpe|senha|adiantad[oa]|sem cobranca|canais oficiais|receio|desconfi)\b/.test(t)) {
    return FINALIDADES_AUDIO.DUVIDAS_FREQUENTES;
  }
  if (/\b(?:prazo|alongamento|120\s*meses|144\s*meses|quantos\s+(?:dias|meses)|custo total)\b/.test(t)) {
    return FINALIDADES_AUDIO.EXPLICACAO_PRAZO;
  }
  if (/\b(?:posso (?:puxar|solicitar|fazer|encaminhar).{0,25}simulac|quer que eu (?:solicite|puxe).{0,25}simulac|autoriza.{0,20}simulac)\b/.test(t)) {
    return FINALIDADES_AUDIO.SOLICITACAO_SIMULACAO;
  }
  if (cat === "acompanhamento" || cat === "status" || cat === "followup" || /\b(?:te manter informado|assim que tiver retorno|olhar com calma|verificar aqui|deixa eu conferir)\b/.test(t)) {
    return FINALIDADES_AUDIO.ACOMPANHAMENTO;
  }
  if (cat === "apresentacao") {
    return FINALIDADES_AUDIO.APRESENTACAO;
  }
  if (cat === "explicacao" || /\b(?:funciona assim|a gente analisa|compara com as opcoes|revisao de)\b/.test(t)) {
    return FINALIDADES_AUDIO.EXPLICACAO_CONSULTORIA;
  }
  return null;
}

function extrairDadosFactuaisEspecificos(texto) {
  const s = String(texto || "");
  const moedas = Array.from(s.matchAll(/R\$\s*\d[\d.,]*/gi)).map((m) => m[0].replace(/\s+/g, "").toLowerCase());
  const taxas = Array.from(s.matchAll(/\b\d+(?:[.,]\d+)?\s*%/g)).map((m) => m[0].replace(/\s+/g, "").toLowerCase());
  const prazos = Array.from(s.matchAll(/\b\d{2,3}\s*(?:x|vezes|parcelas|meses)\b/gi)).map((m) => m[0].replace(/\s+/g, "").toLowerCase());
  const cpfs = Array.from(s.matchAll(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g)).map((m) => m[0].replace(/\D/g, ""));
  const bancos = BANCOS_CONHECIDOS.filter((b) => b.regex.test(s)).map((b) => b.canonico);
  return { moedas, taxas, prazos, cpfs, bancos };
}

function extrairVocativoProvavel(transcricao) {
  const s = String(transcricao || "").trim();
  // Ex.: "Oi Maria, tudo bem?" / "Fala João!" / "Dona Ana, recebi aqui"
  const m = s.match(/^(?:[Oo]i|[Oo]l[aá]|[Bb]om\s+dia|[Bb]oa\s+tarde|[Bb]oa\s+noite|[Ff]ala|[Ee]i|[Dd]ona|[Ss]eu)\s+([A-ZÀ-Ý][a-zà-ý]{2,20})(?=[,!.\s]|$)/);
  if (!m) return null;
  const cand = norm(m[1]);
  if (NOMES_COMUNS_IGNORADOS.has(cand)) return null;
  return cand;
}

/**
 * Valida compatibilidade de finalidade, semântica e factual entre uma gravação
 * original e o turno atual do cliente.
 */
export function validarCompatibilidadeOriginal(
  item,
  {
    textoAlvo = "",
    finalidadeAlvo = null,
    nomeCliente = "",
    bancoCliente = "",
    cidadeCliente = "",
    convenioCliente = "",
  } = {}
) {
  if (!item || item.categoria !== "original") {
    return { compativel: false, motivo: "nao_eh_original", score: 0 };
  }
  if (!ehItemExplicitamenteAprovado(item)) {
    return { compativel: false, motivo: "nao_aprovado_explicitamente", score: 0 };
  }

  const finItem =
    normalizarFinalidadeAudio(item.finalidade_comercial) ||
    normalizarFinalidadeAudio(item.chave_frequente) ||
    inferirFinalidadeComercial({ texto: item.texto || "", chaveFrequente: item.chave_frequente || "" });

  const finAlvo = normalizarFinalidadeAudio(finalidadeAlvo) || inferirFinalidadeComercial({ texto: textoAlvo });

  if (!finItem || !finAlvo || finItem !== finAlvo) {
    return { compativel: false, motivo: "finalidade_incompativel", score: 0 };
  }

  const transcricao = String(item.texto || "").trim();
  const transcNorm = norm(transcricao);
  const alvoNorm = norm(textoAlvo);
  const restricoes = item.restricoes_factuais || {};

  // Bloqueio se o texto do turno for recusa/opt-out/handoff humano e o áudio for comercial
  if (/\b(?:nao quero mais receber|descadastr|numero errado|chamar o ryan|falar direto com ele)\b/.test(alvoNorm)) {
    return { compativel: false, motivo: "intencao_contraditoria_optout_ou_humano", score: 0 };
  }

  // 1. Verificação factual de nome do cliente (metadado OU vocativo na transcrição)
  const nomeCliToken = primeiroTokenNome(nomeCliente);
  const nomeMeta = primeiroTokenNome(restricoes.nome_cliente);
  const nomeTransc = extrairVocativoProvavel(transcricao);
  if (nomeMeta && (!nomeCliToken || nomeMeta !== nomeCliToken)) {
    return { compativel: false, motivo: "nome_cliente_incompativel", score: 0 };
  }
  if (nomeTransc && (!nomeCliToken || nomeTransc !== nomeCliToken)) {
    return { compativel: false, motivo: "vocativo_incompativel_na_transcricao", score: 0 };
  }

  // 2. Verificação factual de valores financeiros, taxas, prazos e CPF
  const factItem = extrairDadosFactuaisEspecificos(transcricao);
  const factAlvo = extrairDadosFactuaisEspecificos(textoAlvo);
  if (factItem.cpfs.some((cpf) => !factAlvo.cpfs.includes(cpf))) {
    return { compativel: false, motivo: "cpf_incompativel", score: 0 };
  }
  if (factItem.moedas.some((v) => !factAlvo.moedas.includes(v))) {
    return { compativel: false, motivo: "valor_monetario_incompativel", score: 0 };
  }
  if (factItem.taxas.some((t) => !factAlvo.taxas.includes(t))) {
    return { compativel: false, motivo: "taxa_incompativel", score: 0 };
  }
  if (factItem.prazos.some((p) => !factAlvo.prazos.includes(p))) {
    return { compativel: false, motivo: "prazo_incompativel", score: 0 };
  }

  // 3. Verificação factual de banco, cidade e convênio
  const bancoCliNorm = norm(bancoCliente);
  const bancoMeta = norm(restricoes.banco);
  if (bancoMeta && bancoCliNorm && !bancoCliNorm.includes(bancoMeta) && !bancoMeta.includes(bancoCliNorm)) {
    return { compativel: false, motivo: "banco_meta_incompativel", score: 0 };
  }
  if (factItem.bancos.length > 0 && bancoCliNorm) {
    const cliCanon = BANCOS_CONHECIDOS.filter((b) => b.regex.test(bancoCliNorm)).map((b) => b.canonico);
    if (cliCanon.length > 0 && factItem.bancos.some((b) => !cliCanon.includes(b))) {
      return { compativel: false, motivo: "banco_incompativel_na_transcricao", score: 0 };
    }
  } else if (factItem.bancos.length > 0 && !bancoCliNorm && finAlvo !== FINALIDADES_AUDIO.TUTORIAL_SANTANDER) {
    // Áudio cita banco específico mas não sabemos o banco do cliente (exceto tutorial explícito Santander)
    const alvoCanon = BANCOS_CONHECIDOS.filter((b) => b.regex.test(alvoNorm)).map((b) => b.canonico);
    if (factItem.bancos.some((b) => !alvoCanon.includes(b))) {
      return { compativel: false, motivo: "banco_nao_confirmado_para_cliente", score: 0 };
    }
  }

  const cidadeMeta = norm(restricoes.cidade);
  const cidadeCliNorm = norm(cidadeCliente);
  if (cidadeMeta && (!cidadeCliNorm || cidadeCliNorm !== cidadeMeta)) {
    return { compativel: false, motivo: "cidade_incompativel", score: 0 };
  }

  const convMeta = norm(restricoes.convenio);
  const convCliNorm = norm(convenioCliente);
  if (convMeta && (!convCliNorm || !convCliNorm.includes(convMeta))) {
    return { compativel: false, motivo: "convenio_incompativel", score: 0 };
  }

  // 4. Pontuação semântica (NÃO exige igualdade literal)
  let score = 50; // base por finalidade exata + aprovação explícita + zero conflito factual
  const palavrasFin = PALAVRAS_CHAVE_FINALIDADE[finAlvo] || [];
  const hitsAlvo = palavrasFin.filter((p) => alvoNorm.includes(p)).length;
  const hitsItem = palavrasFin.filter((p) => transcNorm.includes(p)).length;
  score += Math.min(20, hitsItem * 5 + hitsAlvo * 3);

  // Sobreposição lexical de apoio (sinônimos/termos relevantes com >= 4 chars)
  const tokensAlvo = new Set(alvoNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
  const tokensItem = transcNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  if (tokensAlvo.size > 0 && tokensItem.length > 0) {
    const comuns = tokensItem.filter((w) => tokensAlvo.has(w)).length;
    score += Math.min(20, comuns * 4);
  }
  if (item.generico_para_finalidade === true) score += 10;
  if (item.oficial === true) score += 100;

  const av = String(item.avaliacao_humana || "").toLowerCase();
  if (av === "excelente") score += 30;
  else if (av === "natural") score += 20;
  else if (av === "aceitavel") score += 10;

  // Se houver transcrição longa e nenhuma palavra da finalidade nem termo comum, exige cuidado
  if (transcricao.length > 40 && hitsItem === 0 && item.generico_para_finalidade !== true) {
    return { compativel: false, motivo: "baixa_aderencia_semantica", score };
  }

  return { compativel: true, motivo: "ok", score, finalidade: finAlvo };
}

/**
 * Seleciona a melhor gravação original explicitamente aprovada e compatível.
 */
export function selecionarAudioOriginalAprovado(itensBiblioteca = [], contexto = {}) {
  if (!Array.isArray(itensBiblioteca) || itensBiblioteca.length === 0) return null;

  const candidatos = [];
  for (const item of itensBiblioteca) {
    const check = validarCompatibilidadeOriginal(item, contexto);
    if (check.compativel) {
      candidatos.push({ item, ...check });
    }
  }
  if (candidatos.length === 0) return null;

  candidatos.sort((a, b) => {
    if (Boolean(b.item.oficial) !== Boolean(a.item.oficial)) {
      return Number(Boolean(b.item.oficial)) - Number(Boolean(a.item.oficial));
    }
    return b.score - a.score;
  });

  return candidatos[0].item;
}
