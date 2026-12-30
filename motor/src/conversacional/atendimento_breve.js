import { simplificar } from "../extrair.js";

const IDENTIDADE = "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Tudo bem? :) Posso te explicar o motivo do contato?";
const JA_APRESENTADO = "É o atendimento automatizado do Ryan, da Capital Cred. Se preferir falar direto com ele, é só avisar.";
const IDENTIFICACOES = [
  JA_APRESENTADO,
  "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Quando quiser falar direto com ele, me avisa.",
  "Atendimento automatizado do Ryan na Capital Cred. Se preferir falar diretamente com ele, é só me dizer.",
];

export function respostaBreve(texto, contexto) {
  const frase = simplificar(texto).replace(/^[\s,.!?]+|[\s,.!?]+$/g, "").replace(/\s*[,.!?]+\s*/g, " ");
  const enviadas = (contexto ?? "").split("\n").filter((linha) => linha.startsWith("Você: ")).map((linha) => linha.slice(6));
  const apresentou = enviadas.some((linha) => /atendimento (?:automatizado )?do ryan/i.test(linha) || IDENTIFICACOES.includes(linha));
  if (/^(?:quem (?:e )?(?:voce|vc)|quem (?:esta|ta) falando|com quem (?:eu )?falo|(?:voce |vc )?e (?:robo|bot|ia|uma ia|um robo|uma pessoa|humano|humana)|(?:conversa|(?:to|estou) falando) com (?:um )?robo)$/.test(frase)) {
    const texto = !apresentou ? IDENTIDADE :
      IDENTIFICACOES.find((opcao) => !enviadas.includes(opcao)) ?? IDENTIFICACOES.find((opcao) => opcao !== enviadas.at(-1));
    return { categoria: "informacao", texto, motivo: "Identificação do atendimento Ryan | CapitalCred." };
  }
  if (/^(?:qual (?:e )?a? ?empresa(?: e essa)?|de qual empresa(?: (?:voce|vc) e)?|(?:voce|vc) (?:e|fala) de qual empresa|qual (?:e )?o nome da empresa)$/.test(frase)) {
    const descricao = "É a Capital Cred. O Ryan é o consultor responsável.";
    const texto = !apresentou ? "É a Capital Cred. Você está falando com o atendimento do Ryan, consultor financeiro." :
      enviadas.includes(descricao) ? "O atendimento é da Capital Cred." : descricao;
    return { categoria: "informacao", texto, motivo: "Identificação da empresa." };
  }
  if (/^como funciona(?: a simulacao| isso)?$/.test(frase)) {
    return { categoria: "duvida", motivo: "Explicação geral da simulação.",
      texto: "A gente analisa seu contrato. Se houver uma alternativa, o consultor confere as condições com você. A decisão de seguir é sua." };
  }
  if (/^(?:(?:muito )?obrigad[oa]|valeu|agradeco)(?: pela (?:ajuda|atencao))?$/.test(frase)) {
    const opcoes = ["Por nada! Fico à disposição.", "De nada! Se precisar, é só me chamar."];
    return { categoria: "saudacao", texto: opcoes.find((opcao) => !enviadas.includes(opcao)) ?? opcoes[0], motivo: "Agradecimento." };
  }
  if (frase === "tudo bem" || frase === "tudo bem e com voce") {
    return { categoria: "saudacao", texto: enviadas.length ? "Tudo bem, sim! Pode me contar como posso te ajudar." :
      "Tudo bem, e com você? Como posso te ajudar?", motivo: "Cumprimento." };
  }
  const cumprimento = frase.match(/^(oi|ola|opa|bom dia|boa tarde|boa noite)(?: (?:tudo (?:bem|certo)|como vai))?$/)?.[1];
  if (!cumprimento) return null;
  const abertura = { oi: "Oi", ola: "Olá", opa: "Oi", "bom dia": "Bom dia", "boa tarde": "Boa tarde", "boa noite": "Boa noite" }[cumprimento];
  const opcoes = enviadas.length
    ? [`${abertura}! Estou por aqui. Pode falar.`, `${abertura}! Como posso te ajudar?`]
    : [`${abertura}! Tudo bem? :)`];
  return { categoria: "saudacao", texto: opcoes.find((opcao) => !enviadas.includes(opcao)) ?? opcoes[0], motivo: "Saudação resolvida localmente." };
}
