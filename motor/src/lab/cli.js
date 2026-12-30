#!/usr/bin/env node
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { OrquestradorLab } from "./orquestrador.js";
import { RelatoriosLab, versaoMotor } from "./relatorios.js";
import { gerarCenarios, PERFIS_CATALOGO } from "./perfis.js";
import { CASO_COMERCIAL_001, gerar30CenariosComerciais } from "./cenarios_comerciais.js";
import { TelemetriaLab } from "./telemetria.js";

const RAIZ_LAB = fileURLToPath(new URL(".", import.meta.url));
const DIR_RESULTADOS = join(RAIZ_LAB, "resultados");
const ARQUIVO_TELEMETRIA = join(DIR_RESULTADOS, "telemetria_requisicoes.json");

const ESQUEMA = Object.fromEntries([
  ...[
    "cenarios", "turnos", "seed", "concorrencia", "variacoes", "modo", "perfil",
    "saida", "porta", "rotulo", "execucao", "reproduzir", "modelo", "provedor",
    "suite", "modelo-cliente", "modelo-vez", "modelo-avaliador", "lote",
    "orcamento-usd", "entrada-por-milhao", "saida-por-milhao", "limite-tokens",
    "max-entrada-tokens", "max-saida-tokens"
  ].map((nome) => [nome, { type: "string" }]),
  ...["painel", "permitir-api", "ajuda", "incluir-complexos"].map((nome) => [nome, { type: "boolean" }]),
]);

function numero(args, nome, padrao, min, max, inteiro = true) {
  const bruto = args[nome];
  const valor = bruto === undefined ? padrao : Number(bruto);
  if (bruto?.trim() === "" || !Number.isFinite(valor) || (inteiro && !Number.isInteger(valor)) || valor < min || valor > max) {
    throw new Error("--" + nome + " deve estar entre " + min + " e " + max + ".");
  }
  return valor;
}

function configurar(args) {
  const modo = args.modo ?? "deterministic";
  if (!["deterministic", "llm"].includes(modo)) throw new Error("Use --modo=deterministic ou --modo=llm.");
  const suite = args.suite || (args["incluir-complexos"] ? "completa" : "100");
  if (!["100", "complexos", "completa", "caso001"].includes(suite)) {
    throw new Error("Use --suite=100, complexos, completa ou caso001.");
  }

  let totalSolicitado = args.cenarios === undefined ? null : numero(args, "cenarios", 100, 1, 2000);
  let variacoes = numero(args, "variacoes", 5, 1, 100);

  const lote = String(args.lote || "").toUpperCase();
  if (lote === "A") {
    totalSolicitado = 5;
    variacoes = 1;
  } else if (lote === "B") {
    totalSolicitado = 20;
    variacoes = 1;
  } else if (lote === "C") {
    totalSolicitado = 100;
    variacoes = 5;
  }

  return {
    modo,
    suite,
    lote: lote || null,
    seed: numero(args, "seed", 42, 0, 2147483647),
    maxTurnos: numero(args, "turnos", 15, 1, 60),
    concorrencia: numero(args, "concorrencia", 4, 1, 16),
    variacoes,
    totalSolicitado,
    perfil: args.perfil ?? null,
    provedorSolicitado: args.provedor ?? null,
  };
}

function detectarProvedor(solicitado) {
  if (solicitado) return solicitado;
  const primario = (process.env.VEZ_PROVEDOR_PRIMARIO || "").trim().toLowerCase();
  if (primario === "openai" && process.env.OPENAI_API_KEY?.trim()) return "openai";
  if (primario === "gemini" && process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (primario === "ollama") return "ollama";
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  if (process.env.OPENROUTER_API_KEY?.trim()) return "openrouter";
  return "ollama";
}

function configurarApi(args) {
  const provedor = detectarProvedor(args.provedor);
  if (!["openai", "gemini", "ollama", "openrouter"].includes(provedor)) {
    throw new Error("Provedor inválido. Use --provedor=openai, gemini, ollama ou openrouter.");
  }
  const chave =
    provedor === "openai"
      ? process.env.OPENAI_API_KEY
      : provedor === "gemini"
        ? process.env.GEMINI_API_KEY
        : provedor === "ollama"
          ? "local"
          : process.env.VEZ_LAB_API_KEY || process.env.OPENROUTER_API_KEY;

  if (!args["permitir-api"]) {
    throw new Error("Modo LLM exige --permitir-api.");
  }
  if (provedor !== "ollama" && !chave) {
    throw new Error(`Modo LLM (${provedor}) exige chave configurada no motor/.env.`);
  }

  const modeloPadrao =
    provedor === "openai"
      ? process.env.OPENAI_MODELO || "gpt-4o-mini"
      : provedor === "gemini"
        ? process.env.GEMINI_MODELO || "gemini-3.5-flash-lite"
        : provedor === "ollama"
          ? process.env.OLLAMA_MODELO || "qwen2.5:1.5b"
          : process.env.OPENROUTER_MODELO || "deepseek/deepseek-chat";

  const modeloGeral = args.modelo || modeloPadrao;
  const modeloCliente = args["modelo-cliente"] || modeloGeral;
  const modeloVez = args["modelo-vez"] || modeloGeral;
  const modeloAvaliador = args["modelo-avaliador"] || modeloGeral;

  const base = {
    provedor,
    chave,
    orcamentoUsd: numero(args, "orcamento-usd", 2.0, 0.001, 100, false),
    precoEntradaPorMilhao: numero(args, "entrada-por-milhao", provedor === "ollama" ? 0 : provedor === "openai" ? 0.15 : 0.1, 0, 1000, false),
    precoSaidaPorMilhao: numero(args, "saida-por-milhao", provedor === "ollama" ? 0 : provedor === "openai" ? 0.6 : 0.4, 0, 1000, false),
    limiteTokens: numero(args, "limite-tokens", 2_000_000, 100, 20_000_000),
    maxEntradaTokens: numero(args, "max-entrada-tokens", 12_000, 1024, 100_000),
    maxSaidaTokens: numero(args, "max-saida-tokens", 500, 40, 4000),
    timeoutMs: provedor === "ollama" ? 45_000 : 25_000,
  };

  const estadoCompartilhado = {
    tokensComprometidos: 0,
    nanosComprometidos: 0,
    chamadas: 0,
    comUsoConfirmado: 0,
    bloqueado: false,
    recusas: {},
  };

  const configuracaoVez =
    provedor === "openai"
      ? { usarOpenAI: true, fallbackOllama: true, chave, modelo: modeloVez, modeloOllama: process.env.OLLAMA_MODELO || "qwen2.5:1.5b" }
      : provedor === "gemini"
        ? { usarGemini: true, fallbackOllama: true, chave, modelo: modeloVez, modeloOllama: process.env.OLLAMA_MODELO || "qwen2.5:1.5b" }
        : provedor === "ollama"
          ? { usarOllama: true, modelo: modeloVez, ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434" }
          : { usarOpenRouter: true, chave, modelo: modeloVez };

  return {
    provedor,
    cliente: { ...base, modelo: modeloCliente, estadoCompartilhado },
    vez: configuracaoVez,
    avaliador: { ...base, modelo: modeloAvaliador, estadoCompartilhado },
  };
}

function selecionarCenarios(configuracao) {
  let base = [];
  if (configuracao.suite === "caso001") {
    base = [CASO_COMERCIAL_001];
  } else if (configuracao.suite === "complexos") {
    base = gerar30CenariosComerciais();
  } else if (configuracao.suite === "completa") {
    base = [
      ...gerarCenarios(configuracao.seed, { variacoes: configuracao.variacoes }),
      ...gerar30CenariosComerciais(),
    ];
  } else {
    base = gerarCenarios(configuracao.seed, { variacoes: configuracao.variacoes });
  }

  if (configuracao.perfil) {
    base = base.filter((c) => c.perfilId === configuracao.perfil || c.idCenario === configuracao.perfil);
  }
  return base.slice(0, configuracao.totalSolicitado ?? base.length);
}

function mostrarAjuda() {
  console.log([
    "Vez Lab 2.0 — Fase 2 (100 base + 30 comerciais complexos + IA Real Gemini/Ollama/OpenRouter)",
    "",
    "Execuções:",
    "  npm run lab:100",
    "  node src/lab/cli.js --suite=completa --variacoes=5 --concorrencia=4",
    "  node src/lab/cli.js --suite=caso001",
    "  node --env-file=.env src/lab/cli.js --modo=llm --permitir-api --provedor=gemini --suite=complexos",
    "  node --env-file=.env src/lab/cli.js --modo=llm --permitir-api --provedor=ollama --suite=caso001",
  ].join("\n"));
}

function semChave(provedor) {
  if (!provedor) return null;
  const { chave, ...configuracao } = provedor;
  return configuracao;
}

async function main() {
  const { values: args } = parseArgs({ options: ESQUEMA });
  if (args.ajuda) return mostrarAjuda();
  const armazenamento = new RelatoriosLab(args.saida);
  const versao = versaoMotor();

  const reproduzir = async ({ execucaoId, cenarioId }) => {
    const anterior = await armazenamento.lerExecucao(execucaoId);
    const salvo = anterior?.resultados.find((resultado) => resultado.cenario?.idCenario === cenarioId);
    if (!salvo) throw new Error("Cenário não encontrado nesta execução.");
    const configuracao = { ...anterior.configuracao, modo: "deterministic", concorrencia: 1, provedor: null };
    const orquestrador = new OrquestradorLab(configuracao);
    const usarRoteiro = anterior.configuracao?.modo === "llm" || Boolean(anterior.replayDe?.roteiro);
    const roteiro = usarRoteiro ? salvo.transcricao : undefined;
    const dados = await orquestrador.rodarLote([salvo.cenario], undefined, { roteiro });
    const salvoReplay = await armazenamento.salvarExecucao(dados, {
      configuracao, versao, rotulo: "Replay de " + cenarioId,
      replayDe: { execucaoId, cenarioId, versao: anterior.versao, roteiro: usarRoteiro },
    });
    return { resultado: salvoReplay.relatorio.resultados[0], execucao: salvoReplay.relatorio, json: salvoReplay.json };
  };

  if (args.painel) {
    const { iniciarPainelLab } = await import("./painel/servidor.js");
    const porta = numero(args, "porta", 4315, 0, 65535);
    const { url } = await iniciarPainelLab({
      porta,
      listarExecucoes: () => armazenamento.listarExecucoes(),
      lerExecucao: (id) => armazenamento.lerExecucao(id),
      reproduzir,
    });
    console.log("Painel Vez Lab em " + url + "\nExecuções em " + armazenamento.diretorioSaida);
    return;
  }

  if (args.reproduzir || args.execucao) {
    if (!args.reproduzir || !args.execucao) throw new Error("Informe --execucao e --reproduzir juntos.");
    const { resultado, json } = await reproduzir({ execucaoId: args.execucao, cenarioId: args.reproduzir });
    console.log(resultado.avaliacao.veredito + " · " + json);
    return;
  }

  const configuracao = configurar(args);
  const configApi = configuracao.modo === "llm" ? configurarApi(args) : null;
  const telemetria = configuracao.modo === "llm" ? new TelemetriaLab({ arquivoSaida: ARQUIVO_TELEMETRIA }) : null;

  const cenarios = selecionarCenarios(configuracao);
  if (!cenarios.length) throw new Error("O filtro não produziu cenários.");

  const tipoExecucao = configuracao.modo === "llm" ? "ia_real" : "deterministico";
  console.log(`Vez Lab 2.0 (${tipoExecucao}) · suite=${configuracao.suite} · ${cenarios.length} cenários · turnos=${configuracao.maxTurnos}`);
  if (configuracao.modo === "llm") {
    console.log(`Provedor IA Real: ${configApi.provedor} · Cliente=${configApi.cliente.modelo} · Vez=${configApi.vez.modelo || configApi.cliente.modelo} · Avaliador=${configApi.avaliador.modelo}`);
  }

  const orquestrador = new OrquestradorLab({
    ...configuracao,
    provedorCliente: configApi?.cliente ?? null,
    configuracaoVez: configApi?.vez ?? null,
    provedorAvaliador: configApi?.avaliador ?? null,
    telemetria,
  });

  const dados = await orquestrador.rodarLote(cenarios, (feitos, total, resultado) => {
    if (feitos % 10 === 0 || feitos === total || total <= 10) {
      console.log(`${feitos}/${total} · ${resultado.cenario.idCenario} (${resultado.cenario.perfilId}) · ${resultado.avaliacao.veredito} (${resultado.avaliacao.notaGeral ?? "N/A"}/10)`);
    }
  });

  dados.tipoExecucao = tipoExecucao;
  dados.suite = configuracao.suite;
  dados.provedorIa = configApi?.provedor ?? null;
  dados.modeloIa = configApi?.vez?.modelo ?? configApi?.cliente?.modelo ?? null;

  const { json, markdown } = await armazenamento.salvarExecucao(dados, {
    configuracao: {
      ...configuracao,
      tipoExecucao,
      provedor: configApi ? { cliente: semChave(configApi.cliente), vez: semChave(configApi.vez), avaliador: semChave(configApi.avaliador) } : null,
    },
    versao,
    rotulo: args.rotulo || `Fase 2 (${tipoExecucao} · ${configuracao.suite})`,
  });

  // Atualiza ponteiros do Painel Vez Lab sem sobrescrever o baseline resultado_100_conversas.json
  await mkdir(DIR_RESULTADOS, { recursive: true });
  const resumoPainel = {
    ...dados,
    geradoEm: new Date().toISOString(),
    versaoMotor: versao,
    rotulo: args.rotulo || `Fase 2 (${tipoExecucao} · ${configuracao.suite})`,
    // Remove evidência pesada bruta se for muito grande, preservando transcrição + avaliação + eventos
    resultados: dados.resultados.map((r) => ({
      cenario: r.cenario,
      duracaoMs: r.duracaoMs,
      totalTurnos: r.totalTurnos,
      modoCliente: r.modoCliente,
      motivoFim: r.motivoFim,
      transcricao: (r.transcricao ?? []).map((t) => ({
        turno: t.turno,
        horario: t.horario,
        atrasoMs: t.atrasoMs,
        falaCliente: t.falaCliente,
        respostasBot: t.respostasBot,
        respostaConsultor: t.respostaConsultor ?? null,
        descricaoEtapa: t.descricaoEtapa ?? null,
        etapaConversa: t.etapaConversa,
        soVoce: t.soVoce,
        optOut: t.optOut,
        provedorUtilizado: t.provedorUtilizado ?? "deterministico",
        modeloUtilizado: t.modeloUtilizado ?? "regras_ryan",
        tempoProcessamentoMs: t.tempoProcessamentoMs ?? 0,
        decisaoComercial: t.decisaoComercial ?? null,
        motivoHandoff: t.motivoHandoff ?? null,
      })),
      avaliacao: r.avaliacao,
      eventosObservados: (r.eventosObservados ?? []).slice(0, 40),
      estatisticas: r.estatisticas,
    })),
  };

  if (tipoExecucao === "ia_real") {
    await writeFile(join(DIR_RESULTADOS, "ultimo_resultado_ia_real.json"), JSON.stringify(resumoPainel, null, 2), "utf8");
  } else if (configuracao.suite === "completa" || configuracao.suite === "100" || configuracao.suite === "complexos") {
    await writeFile(join(DIR_RESULTADOS, "ultimo_resultado.json"), JSON.stringify(resumoPainel, null, 2), "utf8");
  }

  console.log([
    "",
    `--- RESULTADO VEZ LAB 2.0 (${tipoExecucao}) ---`,
    `Concluídas ${dados.totalExecutado} conversas sintéticas em ${(dados.duracaoTotalMs / 1000).toFixed(1)}s`,
    `Aprovadas ${dados.aprovados} · com ressalvas ${dados.ressalvas} · reprovadas ${dados.reprovados}`,
    `Nota Média Geral: ${dados.mediaGeral ?? "N/A"}/10`,
    `Dimensões: ${JSON.stringify(dados.mediasDimensoes)}`,
    `Falhas por código: ${JSON.stringify(dados.falhasPorCodigo)}`,
    ...(dados.telemetria ? [
      `Telemetria IA: ${dados.telemetria.totalRequisicoes} req · ${dados.telemetria.tokensTotal} tokens · Latência média ${dados.telemetria.latenciaMediaMs}ms (P95 ${dados.telemetria.latenciaP95Ms}ms)`,
    ] : []),
    `JSON ${json}`,
    `Resumo ${markdown}`,
  ].join("\n"));
}

main().catch((erro) => {
  console.error("Vez Lab · " + erro.message);
  process.exitCode = 1;
});
