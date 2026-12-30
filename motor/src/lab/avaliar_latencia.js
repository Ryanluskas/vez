import { writeFile } from "node:fs/promises";
import { criarAmbienteVez } from "./vez_ambiente.js";

const arquivo = process.argv[2];
if (!arquivo) throw Error("Informe o caminho do JSON de evidências.");

const curtas = ["Boa tarde", "Quem é você?", "Qual empresa?", "Obrigado", "Tudo bem?", "Oi", "Bom dia",
  "Boa noite", "Olá", "Muito obrigada", "Conversa com um robô?", "Com quem eu falo?", "Como funciona?"];
const dados = { local: [], ia: [] };
const chaveOpenRouter = process.env.VEZ_LAB_OPENROUTER_API_KEY;

async function conversar({ id, roteiro, tipo, modo }) {
  const telefone = `5500${String(id).padStart(9, "0")}`;
  const lab = await criarAmbienteVez({
    redacaoLab: { modo, chaveOpenRouter },
    cenario: { sintetico: true, telefone, idCenario: `latencia-${id}`, nomeCliente: "Cliente de Teste", operacaoAutomatica: true },
  });
  try {
    for (const [mensagem, meta] of roteiro) {
      const inicio = performance.now();
      const r = await lab.receberTurno({ mensagens: [{ texto: mensagem }], modoRedacao: modo });
      if (r.respostas.some((resposta) => resposta.destino !== telefone + "@c.us")) throw Error("Destinatário sintético divergente.");
      dados[tipo].push({ id, mensagem, meta, tempoMs: r.tempoProcessamentoMs, tempoIpcMs: Math.round(performance.now() - inicio),
        respostas: r.respostas.map(({ texto, diagnostico }) => ({ texto, fonte: diagnostico.fonte })),
        motivoSemResposta: r.motivoSemResposta, chamadas: r.chamadasIa, etapas: r.etapas });
    }
  } finally { await lab.encerrar(); }
}

for (let id = 1; id <= 12; id++) {
  const roteiro = Array.from({ length: 7 }, (_, i) => {
    const mensagem = curtas[(id + i) % curtas.length];
    return [mensagem, /^(?:boa |bom |oi$|olá$|tudo )/i.test(mensagem) ? "saudacao" : "faq"];
  });
  roteiro.push(["Quero uma simulação", "simulacao"]);
  await conversar({ id, roteiro, tipo: "local", modo: "automatico" });
}
await conversar({
  id: 13, roteiro: [["Quem é você?", "faq"], ["Não me mande mais mensagens", "opt_out"],
    ["Qual empresa?", "opt_out"], ["Quero uma simulação", "opt_out"]], tipo: "local", modo: "automatico",
});
await conversar({
  id: 14, roteiro: [["Bom dia", "saudacao"], ["Quero falar com um consultor", "handoff"],
    ["Quem é você?", "handoff"], ["Quero uma simulação", "handoff"]], tipo: "local", modo: "automatico",
});

if (!process.argv.includes("--somente-local")) {
  for (let id = 20; id < 24; id++) {
    await conversar({ id, roteiro: [["Não entendi como funciona", "redacao"], ["Como assim?", "redacao"],
      ["Preciso pensar", "redacao"], ["Tô falando com um robô?", "espontanea"]], tipo: "ia", modo: "ia" });
  }
}
await writeFile(arquivo, JSON.stringify(dados, null, 2));
