import { writeFile } from "node:fs/promises";
import { setTimeout as esperar } from "node:timers/promises";
import { criarAmbienteVez } from "./vez_ambiente.js";

// Entradas sintéticas. As respostas continuam passando pelo motor e pelo gateway do Lab.
const perfis = {
  desconfiado: [
    ["Bom dia", "Tenho medo de ser golpe", "Como assim?", "Quero uma simulação"],
    ["Oi", "Isso é confiável mesmo?", "Qual é o CNPJ?", "Preciso pensar"],
    ["Olá", "Eu não confio em atendimento pelo WhatsApp", "Como assim?", "Prefiro conversar com um consultor"],
  ],
  informal: [
    ["Opa, tudo bem?", "E aí, como funciona isso?", "Ah, tá. Quero simular"],
    ["Oi, tudo certo?", "Tô pensando ainda", "Deixa eu falar com minha esposa primeiro"],
    ["Boa tarde!", "Tá caro, hein", "Como assim?", "Qualquer coisa eu chamo"],
  ],
  objetivo: [
    ["Bom dia", "Quero saber como funciona", "Quero uma simulação"],
    ["Olá", "A parcela diminui?", "Quero simular", "Não autorizo"],
    ["Oi", "Quero o custo total", "E o custo total?", "Pode me explicar de novo?"],
  ],
  inseguro: [
    ["Olá, tudo bem?", "Preciso pensar", "Será que posso falar com meu marido primeiro?"],
    ["Bom dia", "Tenho receio de mandar documento", "Como assim?", "Não vou mandar documento"],
    ["Oi, bom dia", "Tenho medo de aumentar minha dívida", "Como assim?", "Ainda estou pensando"],
  ],
  confuso: [
    ["Boa tarde", "Não entendi como funciona", "Como assim?", "A parcela e o saldo são a mesma coisa?"],
    ["Olá", "Que?", "Não entendi", "Quero uma simulação"],
    ["Bom dia", "É portabilidade ou refinanciamento?", "Como assim?", "Pode explicar novamente?"],
  ],
  impaciente: [
    ["Oi", "Como funciona? Vai demorar?", "Alô?", "Quero uma simulação"],
    ["Boa tarde", "E aí, tem retorno?", "Qual o prazo de liberação?", "Quero falar com atendente"],
    ["Bom dia", "Me explica direto como funciona", "Tá caro", "Pode parar de me mandar mensagem"],
  ],
  muda_de_assunto: [
    ["Olá", "Quero saber como funciona", "Vocês também abrem aos sábados?", "Voltando, quero simular"],
    ["Oi", "Tenho que falar com a família", "Quem está falando comigo?", "Vou pensar"],
    ["Boa tarde", "Quero saber como funciona", "Onde fica a empresa?", "Por falar nisso, tenho outro consultor"],
  ],
  fragmentado: [
    ["Bom dia", ["eu queria", "tipo só entender", "como funciona"], "Como assim?", ["quero", "uma simulação"]],
    ["Oi", ["eu tô", "pensando ainda"], ["é", "isso mesmo que eu queria dizer"], "Como assim?"],
    ["Olá", ["não sei", "se entendi", "como funciona"], "Quê?", ["quero", "simular"]],
  ],
  pergunta_inesperada: [
    ["Bom dia!", "Vocês conseguem virar meu fiador?", "Como assim?", "Quero falar com um consultor"],
    ["Olá, bom dia", "Posso gravar a conversa?", "Como funciona?", "Quero pensar"],
    ["Boa tarde", "Se meu cartão for clonado, isso muda alguma coisa?", "Como assim?", "Quero simular"],
  ],
  repeticao: [
    ["Olá", "Como funciona?", "Como funciona?", "Como assim?"],
    ["Oi", "Tô pensando ainda", "Tô pensando ainda", "Como assim?"],
    ["Boa tarde", "Quero uma simulação", "Quero uma simulação", "Não autorizo"],
  ],
};

const arquivo = process.argv[2];
if (!arquivo) throw new Error("Informe o caminho do JSON de evidências.");
const cenarios = Object.entries(perfis).flatMap(([perfil, series]) =>
  series.map((turnos, variante) => ({ perfil, variante: variante + 1, turnos })));
const chaveOpenRouter = process.env.VEZ_LAB_OPENROUTER_API_KEY;
const resultados = [];
let gravacao = Promise.resolve();
let proximaJanela = performance.now();

async function aguardarJanela() {
  const janela = Math.max(performance.now(), proximaJanela);
  proximaJanela = janela + 3_750;
  await esperar(Math.max(0, janela - performance.now()));
}

async function executar({ perfil, variante, turnos }, indice, real) {
  const cenario = { sintetico: true, telefone: `5500${String(indice + 1).padStart(9, "0")}`, nomeCliente: "Cliente de Teste",
    idCenario: `redacao-${perfil}-${variante}`, seed: `redacao-${perfil}-${variante}`, operacaoAutomatica: true };
  const ambiente = await criarAmbienteVez({ cenario, redacaoLab: { chaveOpenRouter: real ? chaveOpenRouter : undefined, modo: "deterministico" } });
  const registro = [];
  let teveRedacao = false;
  try {
    for (const [ordem, entrada] of turnos.entries()) {
      // Uma redação validada por cenário é suficiente. Em caso de falha tenta no próximo ponto elegível.
      const modo = real && !teveRedacao && ordem < 3 ? "ia" : "deterministico";
      if (modo === "ia") await aguardarJanela();
      const mensagens = (Array.isArray(entrada) ? entrada : [entrada]).map((texto) => ({ texto }));
      const r = await ambiente.receberTurno({ mensagens, modoRedacao: modo });
      teveRedacao ||= r.respostas.some((resposta) => resposta.diagnostico?.fonte === "ia_real");
      registro.push({ entrada, modo, respostas: r.respostas.map(({ texto, diagnostico, destino }) => ({ texto, diagnostico, destino })),
        chamadas: r.chamadasIa, tempoMs: r.tempoProcessamentoMs, memoriaRssBytes: r.memoriaRssBytes });
    }
    return { teveRedacao, registro };
  } finally {
    await ambiente.encerrar();
  }
}

let indice = 0;
await Promise.all(Array.from({ length: 2 }, async () => {
  while (indice < cenarios.length) {
    const atual = indice++;
    const cenario = cenarios[atual];
    const deterministico = await executar(cenario, atual, false);
    const ia = await executar(cenario, atual, true);
    resultados[atual] = { perfil: cenario.perfil, variante: cenario.variante, deterministico, ia };
    process.stdout.write(`${atual + 1}/${cenarios.length} ${cenario.perfil} ${cenario.variante} ${ia.teveRedacao ? "IA entregue" : "sem entrega por IA"}\n`);
    gravacao = gravacao.then(() => writeFile(arquivo, JSON.stringify(resultados, null, 2), "utf8"));
    await gravacao;
  }
}));
