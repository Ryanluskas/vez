import { lerAmbiente } from "./ambiente.js";
import { criarClienteDoMotor, entrarNaConta } from "./supabase.js";
import {
  ollamaVivo,
  modeloDisponivel,
  aquecer,
  modeloEmUso,
  enderecoDoOllama,
} from "./ollama.js";
import { classificar } from "./classificar.js";
import { checarGatilhos } from "./gatilhos.js";

/*
  `npm run diagnostico` — confere tudo de que o motor depende e diz, em
  portugues, o que fazer com cada coisa que estiver errada.

  Existe porque descobrir problema por tentativa e erro custa caro: cada
  peca deste produto mora num lugar diferente (o banco na nuvem, a IA no
  processador, o WhatsApp no celular) e quando uma falha o sintoma aparece
  em outra. Aqui cada peca fala por si.
*/

const CHECK = "✓";
const CRUZ = "✗";
const ALERTA = "!";

let houveFalha = false;

function ok(texto) {
  console.log(`  ${CHECK} ${texto}`);
}

function falha(texto, comoResolver) {
  houveFalha = true;
  console.log(`  ${CRUZ} ${texto}`);
  if (comoResolver) console.log(`      → ${comoResolver}`);
}

function aviso(texto, comoResolver) {
  console.log(`  ${ALERTA} ${texto}`);
  if (comoResolver) console.log(`      → ${comoResolver}`);
}

function titulo(texto) {
  console.log(`\n${texto}`);
}

async function checarConfig() {
  titulo("Configuração");
  try {
    const a = lerAmbiente();
    ok(`motor/.env preenchido (${a.email})`);
    return a;
  } catch (erro) {
    falha(erro.message.split("\n")[0], "Copie motor/.env.example para motor/.env");
    return null;
  }
}

import { OpenRouterAdaptador } from "./ia/adaptadores/openrouter.js";
import { GeminiAdaptador } from "./ia/adaptadores/gemini.js";
import { GroqAdaptador } from "./ia/adaptadores/groq.js";
import {
  ehModoPilotoObrigatorio,
  estaEmModoPiloto,
  obterTelefonesAutorizados,
} from "./piloto.js";

function checarPiloto() {
  titulo("Piloto controlado");
  const obrigatorio = ehModoPilotoObrigatorio();
  const ativo = estaEmModoPiloto();
  const autorizados = obterTelefonesAutorizados();

  if (obrigatorio && autorizados.length === 0) {
    falha(
      "Modo piloto obrigatório ATIVO, mas PILOTO_TELEFONES_AUTORIZADOS está vazio ou inválido",
      "Informe pelo menos um número com DDD em motor/.env (ex.: 5562999999999) antes de iniciar o motor."
    );
    return false;
  }

  if (ativo) {
    ok(
      `Ativo (${obrigatorio ? "obrigatório fail-closed" : "allowlist"}) · ${autorizados.length} número(s) autorizado(s) com DDD`
    );
    ok("Campanhas em massa e encaminhamento para grupo real bloqueados");
  } else {
    aviso(
      "Piloto controlado desligado (sem restrição de allowlist)",
      "Para testes supervisionados, defina VEZ_MODO_PILOTO_OBRIGATORIO=1 e PILOTO_TELEFONES_AUTORIZADOS em motor/.env."
    );
  }
  return true;
}

async function checarEvolution() {
  titulo("Evolution API v2");
  const url = (process.env.EVOLUTION_SERVER_URL || "http://localhost:8085").replace(/\/+$/, "");
  const apiKey = (process.env.EVOLUTION_API_KEY || "").trim();

  if (process.env.VEZ_GATEWAY && process.env.VEZ_GATEWAY !== "evolution") {
    aviso(`Gateway configurado: ${process.env.VEZ_GATEWAY} (Evolution API ignorada)`);
    return true;
  }

  try {
    const r = await fetch(`${url}/`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) {
      falha(`Evolution API respondeu HTTP ${r.status} em ${url}`, "Verifique o container vez-evolution-api.");
      return false;
    }
    ok(`Servidor respondendo em ${url}`);
  } catch (e) {
    falha(
      `Evolution API offline em ${url} (${e.message})`,
      "Suba os containers com: docker compose --env-file .env.evolution up -d"
    );
    return false;
  }

  if (!apiKey) {
    falha("EVOLUTION_API_KEY não configurada", "Preencha EVOLUTION_API_KEY em motor/.env e .env.evolution.");
    return false;
  }

  try {
    const rAuth = await fetch(`${url}/instance/fetchInstances`, {
      headers: { apikey: apiKey },
      signal: AbortSignal.timeout(4000),
    });
    if (rAuth.ok) {
      const lista = await rAuth.json().catch(() => []);
      ok(`Autenticação apikey válida (${Array.isArray(lista) ? lista.length : 0} instância(s))`);
      return true;
    }
    falha(`Evolution API recusou apikey (HTTP ${rAuth.status})`, "Alinhe EVOLUTION_API_KEY entre motor/.env e .env.evolution.");
    return false;
  } catch (e) {
    falha(`Erro ao autenticar na Evolution API: ${e.message}`);
    return false;
  }
}

async function checarIa() {
  titulo("Inteligência artificial");

  let algumAtivo = false;

  // 1. Gemini
  const adaptadorGemini = new GeminiAdaptador();
  if (adaptadorGemini.estaConfigurado()) {
    const onlineGemini = await adaptadorGemini.estaOnline();
    if (onlineGemini) {
      algumAtivo = true;
      ok(`Gemini ativo (modelo: ${adaptadorGemini.modeloPadrao})`);
    } else {
      aviso("Gemini configurado, mas não respondeu ao teste de conectividade");
    }
  } else {
    aviso("Gemini não configurado (GEMINI_API_KEY ausente)");
  }

  // 2. Groq
  const adaptadorGroq = new GroqAdaptador();
  if (adaptadorGroq.estaConfigurado()) {
    const onlineGroq = await adaptadorGroq.estaOnline();
    if (onlineGroq) {
      algumAtivo = true;
      ok(`Groq ativo (modelo: ${adaptadorGroq.modeloPadrao})`);
    } else {
      aviso("Groq configurado, mas chave foi recusada ou indisponível", "Verifique/renove GROQ_API_KEY em motor/.env.");
    }
  }

  // 3. OpenRouter
  const adaptadorOpenRouter = new OpenRouterAdaptador();
  if (adaptadorOpenRouter.estaConfigurado()) {
    const diag = await adaptadorOpenRouter.diagnosticar();
    if (diag.ok) {
      algumAtivo = true;
      ok(`OpenRouter conectado (modelo: ${diag.modeloEfetivo}, latência: ${diag.latenciaMs}ms)`);
    } else if (diag.motivo === "saldo_esgotado" || diag.motivo === "saldo_insuficiente") {
      aviso("OpenRouter sem créditos pagos (mantido como opcional)", diag.detalhe);
    } else if (diag.motivo === "autenticacao_invalida") {
      aviso("OpenRouter: chave inválida ou não autorizada", diag.detalhe);
    } else {
      aviso(`OpenRouter: Alerta (${diag.motivo})`, diag.detalhe);
    }
  }

  // 4. Fallback Local Independente: Ollama
  const ollamaOnline = await ollamaVivo();
  if (!ollamaOnline) {
    if (algumAtivo) {
      aviso(
        `Ollama local não responde em ${enderecoDoOllama} (Contingência offline inativa; nuvem ativa)`,
        "Inicie o Ollama se desejar contingência local independente."
      );
    } else {
      falha(
        `Nenhum provedor de IA operacional (Ollama offline em ${enderecoDoOllama})`,
        "Inicie o Ollama ou configure GEMINI_API_KEY / GROQ_API_KEY. Sem IA, tudo vai para a Fila."
      );
      return false;
    }
  } else {
    ok(`Ollama local pronto em ${enderecoDoOllama}`);
    if (await modeloDisponivel()) {
      algumAtivo = true;
      ok(`Modelo local ${modeloEmUso} pronto`);
    } else {
      aviso(`Modelo local ${modeloEmUso} não foi baixado`, `Rode: ollama pull ${modeloEmUso}`);
    }
  }

  return algumAtivo;
}

async function checarBanco(ambiente) {
  titulo("Banco e conta");

  const supabase = criarClienteDoMotor(ambiente);

  let usuario;
  try {
    usuario = await entrarNaConta(supabase, ambiente);
    ok(`Login funcionando (${usuario.email})`);
  } catch (erro) {
    falha(erro.message, null);
    return null;
  }

  const tabelas = [
    "conversas",
    "mensagens",
    "pendencias",
    "rascunhos",
    "respostas_boas",
    "conexoes",
  ];

  for (const t of tabelas) {
    const { error } = await supabase.from(t).select("id").limit(1);
    if (error) {
      falha(`tabela "${t}" não responde: ${error.message}`, "Rode banco/tudo.sql no SQL Editor");
      return null;
    }
  }
  ok(`As 6 tabelas respondem`);

  // Colunas das Fases 3-5 moram no 04_fase3.sql.
  const { error: erroFase3 } = await supabase
    .from("rascunhos")
    .select("categoria, id_pendencia, enviado_em")
    .limit(1);

  if (erroFase3) {
    falha("faltam as colunas das Fases 3-5", "Rode banco/04_fase3.sql (ou tudo.sql de novo)");
    return null;
  }
  ok("Colunas das Fases 3-5 no lugar");

  /*
    O motor lê estas duas em toda mensagem recebida. Sem elas o erro que
    aparece é do PostgREST, com nome de coluna e nada mais — e quem está
    lendo o log não tem como adivinhar qual arquivo rodar.
  */
  const { error: erroHandoff } = await supabase
    .from("conversas")
    .select("escalonamentos, so_voce")
    .limit(1);

  if (erroHandoff) {
    falha("faltam as colunas do handoff", "Rode banco/16_handoff.sql no SQL Editor");
    return null;
  }
  ok("Colunas do handoff no lugar");

  /*
    O diário e o batimento. Estes NÃO derrubam o motor: sem eles o produto
    atende igual, só fica cego. Avisar e seguir é a resposta certa — parar
    de atender porque o log não grava seria trocar um problema pequeno por
    um grande.
  */
  const { error: erroDiario } = await supabase
    .from("acoes_do_agente")
    .select("tipo")
    .limit(1);

  const { error: erroMotor } = await supabase
    .from("motor_estado")
    .select("estado")
    .limit(1);

  if (erroDiario || erroMotor) {
    aviso(
      "sem observabilidade: o painel não vai mostrar a atividade nem se o motor está de pé",
      "Rode banco/18_observabilidade.sql"
    );
  } else {
    ok("Diário do agente e batimento no lugar");
  }

  return supabase;
}

/* A parte que mais importa: a regra de ouro ainda está de pé? */
async function checarRegraDeOuro(temIa) {
  titulo("Regra de ouro — dinheiro nunca passa pela IA");

  const perguntasDeDinheiro = [
    "quanto eu consigo pegar?",
    "a parcela fica em quanto?",
    "da pra pegar quanto",
    "qual meu saldo",
  ];

  let todasTravaram = true;
  for (const p of perguntasDeDinheiro) {
    const { travou, motivo } = checarGatilhos(p);
    if (!travou) {
      falha(`DEIXOU PASSAR: "${p}"`, "Isso é grave. Rode: npm test --prefix motor");
      todasTravaram = false;
    } else {
      ok(`"${p}" → fila (${motivo})`);
    }
  }

  if (!todasTravaram || !temIa) return;

  titulo("Teste real do classificador");
  const amostras = [
    { texto: "bom dia, tudo bem?", esperado: false },
    { texto: "quais documentos eu preciso levar?", esperado: false },
    { texto: "quanto libera pra mim?", esperado: true },
  ];

  for (const { texto, esperado } of amostras) {
    const inicio = Date.now();
    const r = await classificar({ texto, contexto: null });
    const seg = ((Date.now() - inicio) / 1000).toFixed(1);
    const destino = r.precisaDoRyan ? "FILA" : "bot responde";
    const certo = r.precisaDoRyan === esperado;

    const linha = `"${texto}" → ${destino} · ${r.categoria} · ${seg}s${
      r.decidiuNaRegra ? " (regra rígida)" : ""
    }`;

    if (certo) ok(linha);
    else aviso(linha, `esperava ${esperado ? "FILA" : "bot responde"} — o modelo pode variar`);
  }
}

async function principal() {
  console.log("\nvez · diagnóstico\n" + "─".repeat(40));

  const ambiente = await checarConfig();
  checarPiloto();
  await checarEvolution();
  const temIa = await checarIa();
  if (ambiente) await checarBanco(ambiente);
  await checarRegraDeOuro(temIa);

  console.log("\n" + "─".repeat(40));
  if (houveFalha) {
    console.log("Tem coisa pra resolver acima. Cada linha com ✗ diz o que fazer.\n");
    process.exit(1);
  }
  console.log("Tudo pronto. Rode: npm start --prefix motor\n");
  process.exit(0);
}

principal().catch((erro) => {
  console.error(`\n${CRUZ} diagnóstico quebrou: ${erro.message}\n`);
  process.exit(1);
});
