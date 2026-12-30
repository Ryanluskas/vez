/*
  ============================================================================
  ANONIMIZADOR DE PII PARA PROVEDORES EXTERNOS DE IA

  Nunca envia CPF, telefone/WhatsApp, RG, agência/conta bancária, e-mails/chaves
  Pix ou JIDs privados para modelos externos (Gemini, OpenAI, OpenRouter, Groq).
  ============================================================================
*/

const RX_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const RX_JID = /\b\d{5,20}(?:-\d+)?@(?:s\.whatsapp\.net|c\.us|g\.us|lid)\b/gi;
const RX_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const RX_TELEFONE = /(?:\+?55\s?)?\(?\b\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g;
const RX_AGENCIA_CONTA = /\b(?:ag[eê]ncia|ag\.?|conta|c\/c|cc|conta\s+corrente|poupan[cç]a)\s*[:#]?\s*[\d.\-/]{3,16}\b/gi;
const RX_RG = /\b(?:rg)\s*[:#]?\s*[\d.\-Xx]{6,14}\b/gi;
const RX_PIX_UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export function anonimizarParaIaExterna(texto) {
  if (texto === null || texto === undefined) return "";
  let s = String(texto);
  let substituicoes = 0;

  const trocar = (rx, token) => {
    s = s.replace(rx, () => {
      substituicoes++;
      return token;
    });
  };

  trocar(RX_JID, "[ID_OCULTO]");
  trocar(RX_EMAIL, "[EMAIL_OCULTO]");
  trocar(RX_CPF, "[CPF_OCULTO]");
  trocar(RX_AGENCIA_CONTA, "[CONTA_OCULTA]");
  trocar(RX_RG, "[RG_OCULTO]");
  trocar(RX_PIX_UUID, "[CHAVE_OCULTA]");
  trocar(RX_TELEFONE, "[TELEFONE_OCULTO]");

  return { texto: s, substituicoes, anonimizado: substituicoes > 0 };
}

export function contemPiiSensivel(texto) {
  const s = String(texto ?? "");
  return [RX_CPF, RX_JID, RX_EMAIL, RX_TELEFONE, RX_AGENCIA_CONTA, RX_RG].some((rx) => {
    rx.lastIndex = 0;
    return rx.test(s);
  });
}
