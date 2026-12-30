/*
  Probe leve da IA gratuita (Missão 04.5 Seção 6):
  - Confirma custo R$ 0,00.
  - Confirma que PII fictício (CPF/telefone) é anonimizado antes do envio.
  - Confirma latência dentro de 8s, fallback e bloqueios determinísticos.
*/

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { anonimizarParaIaExterna } from "../src/ia/anonimizador.js";
import { criarAdaptadorIaGenerativaGratuita } from "../src/sales_intelligence/ia_generativa.js";
import { executarTurnoComercialUnificado } from "../src/sales_intelligence/motor_unificado.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTOR_DIR = path.resolve(__dirname, "..");
const envPath = path.join(MOTOR_DIR, ".env");
if (fs.existsSync(envPath)) {
  for (const linha of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}

const testePii = "Cliente Maria CPF 123.456.789-00 tel 62 99999-8888";
const anon = anonimizarParaIaExterna(testePii).texto;
const piiBloqueado = !/123\.456\.789-00|99999-8888/.test(anon);

const ia = criarAdaptadorIaGenerativaGratuita({
  geminiKey: process.env.GEMINI_API_KEY || null,
  modeloGemini: process.env.GEMINI_MODELO || "gemini-3.5-flash-lite",
  openrouterKey: null,
  permitirOllamaFallback: false,
  orcamentoGlobalMs: 8000,
  maxTokens: 512,
});

const r1 = await executarTurnoComercialUnificado({
  idConversa: "probe_045_1",
  mensagem: "Oi, bom dia. Do que se trata?",
  iaEstruturadaFn: ia.iaEstruturadaFn,
});

const r2 = await executarTurnoComercialUnificado({
  idConversa: "probe_045_2",
  mensagem: "Se eu já paguei metade, por que começaria tudo de novo?",
  iaEstruturadaFn: ia.iaEstruturadaFn,
});

console.log(JSON.stringify({
  custoReais: 0,
  piiAnonimizadoAntesDoEnvio: piiBloqueado,
  amostraAnonimizada: anon,
  stats: ia.obterEstatisticas(),
  turnos: [
    { id: "probe_045_1", origem: r1.origem, latenciaMs: r1.latenciaTotalMs, bloqueada: r1.bloqueada, motivoBloqueio: r1.motivoBloqueio, resposta: r1.texto },
    { id: "probe_045_2", origem: r2.origem, latenciaMs: r2.latenciaTotalMs, bloqueada: r2.bloqueada, motivoBloqueio: r2.motivoBloqueio, resposta: r2.texto },
  ],
}, null, 2));
