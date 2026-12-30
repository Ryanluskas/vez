import { EvolutionProvider } from "./evolution_provedor.js";
import { WahaProvedor } from "./waha_provedor.js";
import { WhatsAppWebPlaywrightProvider } from "./whatsapp_web_playwright.js";
import { log } from "../log.js";

/*
  ============================================================================
  GESTOR MULTIPROVEDOR DE WHATSAPP
  
  Controla a criação e ciclo de vida do provedor ativo de WhatsApp,
  permitindo alternar de forma transparente entre:
  - evolution: Evolution API v2 (contêiner Docker / WSL)
  - waha: WAHA (WhatsApp HTTP API — Homologação e Transição)
  - whatsapp_web: WhatsApp Web automatizado via Playwright (local)
  ============================================================================
*/

let provedorInstanciado = null;

export function obterTipoProvedorConfigurado() {
  const configurado = process.env.WHATSAPP_PROVEDOR || process.env.VEZ_GATEWAY;
  if (!configurado || !configurado.trim()) {
    return "evolution";
  }

  const tipo = configurado.toLowerCase().trim();

  if (tipo === "evolution") {
    return "evolution";
  }
  if (tipo === "waha") {
    return "waha";
  }
  if (tipo === "playwright" || tipo === "whatsapp_web" || tipo === "wwebjs") {
    return "whatsapp_web";
  }

  throw new Error(
    `[GestorProvedor] Gateway de WhatsApp inválido configurado: "${tipo}". Valores aceitos: "evolution", "waha", "playwright" (ou "whatsapp_web").`
  );
}

/**
 * Instancia um provedor específico pelo tipo solicitado.
 *
 * @param {string} tipo - 'waha' | 'evolution' | 'whatsapp_web'
 * @param {object} [opcoes]
 * @returns {import('./provedor_base.js').ProvedorWhatsAppBase}
 */
export function criarProvedorPorTipo(tipo, opcoes = {}) {
  const t = (tipo || "evolution").toLowerCase().trim();
  if (t === "waha") {
    return new WahaProvedor({
      serverUrl: opcoes.serverUrl || process.env.WAHA_SERVER_URL,
      apiKey: opcoes.apiKey || process.env.WAHA_API_KEY,
      session: opcoes.session || process.env.WAHA_SESSION,
    });
  }
  if (t === "playwright" || t === "whatsapp_web" || t === "wwebjs") {
    return new WhatsAppWebPlaywrightProvider({
      headless: opcoes.headless ?? (process.env.WHATSAPP_WEB_HEADLESS === "true"),
      diretorioSessao: opcoes.diretorioSessao,
    });
  }
  if (t === "evolution") {
    return new EvolutionProvider({
      serverUrl: opcoes.serverUrl || process.env.EVOLUTION_SERVER_URL,
      apiKey: opcoes.apiKey || process.env.EVOLUTION_API_KEY,
      instancia: opcoes.instancia || process.env.EVOLUTION_INSTANCIA,
    });
  }
  throw new Error(
    `[GestorProvedor] Tipo de provedor inválido para instanciação: "${t}". Valores aceitos: "evolution", "waha", "playwright".`
  );
}

/**
 * Cria ou retorna o provedor ativo configurado no ambiente.
 * 
 * @param {object} [opcoes]
 * @returns {import('./provedor_base.js').ProvedorWhatsAppBase}
 */
export function obterProvedorAtivo(opcoes = {}) {
  if (provedorInstanciado) {
    return provedorInstanciado;
  }

  const tipo = obterTipoProvedorConfigurado();

  if (tipo === "waha") {
    log.destaque("Gateway de Mensageria: WAHA (WhatsApp HTTP API — Homologação)");
    provedorInstanciado = criarProvedorPorTipo("waha", opcoes);
  } else if (tipo === "whatsapp_web") {
    log.destaque("Gateway de Mensageria: WhatsApp Web via Playwright (Chromium Nativo)");
    provedorInstanciado = criarProvedorPorTipo("whatsapp_web", opcoes);
  } else {
    log.destaque("Gateway de Mensageria: Evolution API v2 (Docker/Remoto)");
    provedorInstanciado = criarProvedorPorTipo("evolution", opcoes);
  }

  return provedorInstanciado;
}

/**
 * Reinicia e troca o provedor em tempo de execução (útil para testes).
 */
export async function trocarProvedorParaTestes(novoProvedor) {
  if (provedorInstanciado) {
    try {
      await provedorInstanciado.parar();
    } catch {}
  }
  provedorInstanciado = novoProvedor;
  return provedorInstanciado;
}

/**
 * Reseta o provedor singleton.
 */
export function resetarGestorProvedor() {
  provedorInstanciado = null;
}
