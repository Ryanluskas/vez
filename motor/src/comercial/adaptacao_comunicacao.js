/*
  ============================================================================
  MOTOR DE ADAPTAÇÃO DA COMUNICAÇÃO & HIGIENE DE VOCATIVOS

  Sinais conversacionais temporários (NUNCA diagnóstico psicológico):
    - objetivo / informal / desconfiado / confuso / preocupado / insatisfeito

  Higiene estrita:
  - Proíbe terminantemente chamar o cliente de "Cliente", "Usuário",
    "Desconhecido", "Contato", "Undefined" ou "Null".
  - Omite vocativo quando o nome não estiver confirmado.
  - Reduz emojis excessivos e repetições de saudação.
  ============================================================================
*/

const VOCATIVOS_PROIBIDOS = new Set([
  "cliente",
  "usuario",
  "usuário",
  "desconhecido",
  "contato",
  "undefined",
  "null",
  "nan",
  "lead",
  "paciente",
]);

export function nomeConfirmadoSeguro(nome) {
  const bruto = String(nome ?? "").trim();
  if (!bruto) return null;
  const primeiro = bruto.split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "");
  if (primeiro.length < 2) return null;
  if (VOCATIVOS_PROIBIDOS.has(primeiro.toLowerCase())) return null;
  return primeiro;
}

export function higienizarVocativoETexto(texto, nomeConfirmado = null) {
  let out = String(texto ?? "");

  // Remove vocativos proibidos no início de frase ou após cumprimentos
  out = out.replace(
    /\b(?:oi|ol[aá]|opa|perfeito|obrigad[oa]|combinado|tranquilo)[,\s]+(?:cliente|usu[aá]rio|desconhecido|contato|undefined|null)\b/gi,
    (m) => m.split(/[,\s]+/)[0]
  );
  out = out.replace(/^\s*(?:cliente|usu[aá]rio|desconhecido|contato|undefined|null),\s*/i, "");
  out = out.replace(/\b(?:undefined|null)\b/gi, "").replace(/\s{2,}/g, " ").trim();

  // Limita emojis excessivos (máximo 1 sorriso simples)
  let smiles = 0;
  out = out.replace(/:\)/g, () => (++smiles <= 1 ? ":)" : ""));

  // Se houver nome seguro repetido mais de 1 vez na mesma resposta curta, remove o excesso
  const primeiro = nomeConfirmadoSeguro(nomeConfirmado);
  if (primeiro && out.length < 260) {
    const rx = new RegExp(`\\b${primeiro}\\b`, "gi");
    let usos = 0;
    out = out.replace(rx, (m) => (++usos <= 1 ? m : "")).replace(/,\s*([.!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
  }

  return out;
}

export function detectarSinalConversacional(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return { sinal: "neutro", diretriz: "Comunicação clara, natural e breve." };

  if (/\b(?:p[eé]ssim|horr[ií]vel|irritad|cansad|ningu[eé]m resolve|falta de respeito|absurdo|enrolando)\b/i.test(t)) {
    return {
      sinal: "insatisfeito",
      diretriz: "Interrompa qualquer insistência comercial, reconheça o problema e ofereça atendimento humano.",
    };
  }
  if (/\b(?:golpe|fraude|cnpj|seguro|confi|medo|engan|mentira|verdade mesmo)\b/i.test(t)) {
    return {
      sinal: "desconfiado",
      diretriz: "Transparência total sobre a CapitalCred, explicação do funcionamento, verificação independente e opção de falar com o Ryan.",
    };
  }
  if (/\b(?:n[aã]o entendi|como assim|que\?|confus|explica melhor|mais simples|passo a passo)\b/i.test(t)) {
    return {
      sinal: "confuso",
      diretriz: "Explique por etapas curtas, faça apenas uma pergunta por vez e confirme o entendimento.",
    };
  }
  if (/\b(?:preocup|d[ií]vida|apertad|pesad|aumentar parcela|n[aã]o quero me enrolar|receio)\b/i.test(t)) {
    return {
      sinal: "preocupado",
      diretriz: "Tom calmo e honesto. Esclareça compromissos financeiros e reforce total liberdade de decisão sem pressão.",
    };
  }
  if (/\b(?:blz|vlw|tmj|bora|vc|pq|q|t[aá]|show|top|mano|massa)\b/i.test(t)) {
    return {
      sinal: "informal",
      diretriz: "Comunicação mais próxima e simples, preservando profissionalismo e transparência.",
    };
  }
  if (t.length <= 28 && !/[!😊😄]/.test(t)) {
    return {
      sinal: "objetivo",
      diretriz: "Mensagem direta, pouca introdução e resposta clara.",
    };
  }
  return {
    sinal: "neutro",
    diretriz: "Comunicação brasileira natural, próxima, transparente e objetiva.",
  };
}
