#!/usr/bin/env node
/**
 * Runner JSON de comando único para uso pelas rotas autenticadas do Painel Vez Lab.
 * Opera 100% em sandbox sintético (prefixo reservado 5500, sem WhatsApp/Evolution/clientes reais).
 */
import { createRequire } from "node:module";
import { gerarCenarios } from "./perfis.js";
import { gerar30CenariosComerciais, SIMULACAO_DUAS_ALTERNATIVAS_CASO_001 } from "./cenarios_comerciais.js";
import { OrquestradorLab } from "./orquestrador.js";
import { criarAmbienteVez } from "./vez_ambiente.js";
import { AvaliadorLab } from "./avaliador.js";

async function lerStdin() {
  const partes = [];
  for await (const chunk of process.stdin) partes.push(chunk);
  return JSON.parse(Buffer.concat(partes).toString("utf8") || "{}");
}

function obterCenario(idCenario) {
  const todos = [...gerarCenarios(42, { variacoes: 5 }), ...gerar30CenariosComerciais()];
  return todos.find((c) => c.idCenario === idCenario) ?? null;
}

function presetSimulacao(preset) {
  if (preset === "duas_alternativas" || preset === "caso_001") {
    return SIMULACAO_DUAS_ALTERNATIVAS_CASO_001;
  }
  return null;
}

function montarConfigVez(modoIa) {
  if (modoIa === "openai" && process.env.OPENAI_API_KEY) {
    return {
      usarOpenAI: true,
      fallbackOllama: true,
      chave: process.env.OPENAI_API_KEY,
      modelo: process.env.OPENAI_MODELO || "gpt-4o-mini",
      modeloOllama: process.env.OLLAMA_MODELO || "qwen2.5:1.5b",
    };
  }
  if (modoIa === "gemini" && process.env.GEMINI_API_KEY) {
    return {
      usarGemini: true,
      fallbackOllama: true,
      chave: process.env.GEMINI_API_KEY,
      modelo: process.env.GEMINI_MODELO || "gemini-3.5-flash-lite",
      modeloOllama: process.env.OLLAMA_MODELO || "qwen2.5:1.5b",
    };
  }
  if (modoIa === "ollama") {
    return {
      usarOllama: true,
      modelo: process.env.OLLAMA_MODELO || "qwen2.5:1.5b",
      ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
    };
  }
  return null;
}

const entrada = await lerStdin();

if (entrada.acao === "reexecutar") {
  const cenario = obterCenario(entrada.idCenario);
  if (!cenario) {
    console.log(JSON.stringify({ ok: false, erro: `Cenário não encontrado: ${entrada.idCenario}` }));
    process.exit(1);
  }
  const modo = entrada.modo === "llm" ? "llm" : "deterministic";
  const primarioEnv = (process.env.VEZ_PROVEDOR_PRIMARIO || "").trim().toLowerCase();
  const temOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const temGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const usaOpenAI = modo === "llm" && temOpenAI && (primarioEnv === "openai" || !temGemini);
  const usaGemini = modo === "llm" && !usaOpenAI && temGemini;
  const provedorEscolhido = usaOpenAI ? "openai" : usaGemini ? "gemini" : "ollama";
  const provedorCliente = modo === "llm"
    ? {
        provedor: provedorEscolhido,
        chave: usaOpenAI ? process.env.OPENAI_API_KEY : usaGemini ? process.env.GEMINI_API_KEY : "local",
        modelo: usaOpenAI
          ? (process.env.OPENAI_MODELO || "gpt-4o-mini")
          : usaGemini
            ? (process.env.GEMINI_MODELO || "gemini-3.5-flash-lite")
            : (process.env.OLLAMA_MODELO || "qwen2.5:1.5b"),
        orcamentoUsd: 0.25,
        precoEntradaPorMilhao: usaOpenAI ? 0.15 : usaGemini ? 0.1 : 0,
        precoSaidaPorMilhao: usaOpenAI ? 0.6 : usaGemini ? 0.4 : 0,
        maxEntradaTokens: 8000,
        maxSaidaTokens: 400,
        timeoutMs: 25000,
      }
    : null;

  const orq = new OrquestradorLab({
    modo,
    maxTurnos: 25,
    concorrencia: 1,
    provedorCliente,
    configuracaoVez: modo === "llm" ? montarConfigVez(provedorEscolhido) : null,
    avaliador: new AvaliadorLab(),
  });
  const resultado = await orq.rodarConversa(cenario);
  console.log(JSON.stringify({ ok: true, resultado }));
  process.exit(0);
}

if (entrada.acao === "chat") {
  const simulacaoInicial = presetSimulacao(entrada.presetSimulacao);
  const cenario = {
    idCenario: "SANDBOX-CLIENTE",
    perfilId: "sandbox_interativo",
    tituloPerfil: "Conversar como Cliente",
    variacaoNumero: 1,
    nomeCliente: String(entrada.nomeCliente || "Dona Cláudia Mendes").slice(0, 60),
    telefone: "5500999990001",
    convenio: entrada.convenio || "inss",
    sintetico: true,
    seed: 9999,
    simulacao: simulacaoInicial,
  };

  const ambiente = await criarAmbienteVez({
    cenario,
    modoAutonomo: true,
    configuracaoVez: montarConfigVez(entrada.modoIa),
  });

  try {
    const historico = Array.isArray(entrada.historico) ? entrada.historico : [];
    let ultimoRegistro = null;
    for (let i = 0; i < historico.length; i++) {
      const h = historico[i];
      if (h.tipo === "injetar_simulacao") {
        ultimoRegistro = await ambiente.injetarSimulacao({
          simulacao: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001,
          mensagemConsultor: h.texto || "Opções validadas inseridas pelo consultor.",
        });
      } else {
        ultimoRegistro = await ambiente.receberTurno({
          turno: i + 1,
          mensagens: h.mensagens || [{ texto: String(h.texto || ""), tipo: h.tipo === "documento" ? "documento" : "texto", metadados: h.metadados }],
          atrasoMs: Number(h.atrasoMs) || 0,
        });
      }
    }

    const nova = entrada.novaAcao;
    if (nova?.tipo === "injetar_simulacao") {
      ultimoRegistro = await ambiente.injetarSimulacao({
        simulacao: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001,
        mensagemConsultor:
          "Cláudia, conferi duas opções validadas no Santander: Opção 1 (84 meses): parcela R$ 298,50, líquido R$ 4.200,00, taxa 1,68% a.m., CET 23,1% a.a., IOF R$ 118,40, PS R$ 950,00. Opção 2 (96 meses): parcela R$ 274,10, líquido R$ 4.850,00, taxa 1,68% a.m., CET 22,9% a.a., IOF R$ 134,20, PS R$ 1.120,00.",
      });
    } else if (nova) {
      ultimoRegistro = await ambiente.receberTurno({
        turno: historico.length + 1,
        mensagens: nova.mensagens || [{ texto: String(nova.texto || ""), tipo: nova.tipo === "documento" ? "documento" : "texto", metadados: nova.metadados }],
        atrasoMs: Number(nova.atrasoMs) || 0,
      });
    }

    const evidencias = await ambiente.obterEvidencias();
    console.log(JSON.stringify({
      ok: true,
      respostasBot: (ultimoRegistro?.respostas ?? []).map((r) => r.texto),
      etapaConversa: ultimoRegistro?.estado?.etapa ?? null,
      estagio: ultimoRegistro?.estado?.estagio ?? null,
      soVoce: ultimoRegistro?.estado?.so_voce ?? false,
      optOut: ultimoRegistro?.estado?.opt_out ?? false,
      provedorUtilizado: ultimoRegistro?.provedorUtilizado ?? "deterministico",
      modeloUtilizado: ultimoRegistro?.modeloUtilizado ?? "regras_ryan",
      tempoProcessamentoMs: ultimoRegistro?.tempoProcessamentoMs ?? 0,
      decisaoComercial: ultimoRegistro?.decisaoComercial ?? null,
      motivoHandoff: ultimoRegistro?.motivoHandoff ?? null,
      coletado: evidencias?.estado?.coletado ?? {},
    }));
  } finally {
    await ambiente.encerrar();
  }
  process.exit(0);
}

console.log(JSON.stringify({ ok: false, erro: "Ação inválida." }));
process.exit(1);
