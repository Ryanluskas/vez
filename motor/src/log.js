import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage();

function agora() {
  return new Date().toLocaleTimeString("pt-BR", { hour12: false });
}

function prefixo() {
  const store = storage.getStore();
  if (store?.correlationId) {
    return `${agora()} [${store.correlationId}]`;
  }
  return agora();
}

function sanitizar(arg) {
  if (typeof arg === "string") {
    return arg
      .replace(/sk-or-v1-[a-zA-Z0-9_\-]+/g, (k) => k.slice(0, 10) + "..." + k.slice(-4))
      .replace(/sk-proj-[a-zA-Z0-9_\-]+/g, (k) => k.slice(0, 10) + "..." + k.slice(-4))
      .replace(/\bsk-[a-zA-Z0-9_\-]{20,}/g, (k) => k.slice(0, 6) + "..." + k.slice(-4))
      .replace(/AIzaSy[a-zA-Z0-9_\-]{20,}/g, (k) => k.slice(0, 8) + "..." + k.slice(-4))
      .replace(/\bgsk_[a-zA-Z0-9]{20,}/g, (k) => k.slice(0, 7) + "..." + k.slice(-4))
      .replace(/\bsb_secret_[a-zA-Z0-9_\-]+/g, "[SEGREDO_OCULTADO]");
  }
  return arg;
}

function sanitizarPartes(partes) {
  return partes.map(sanitizar);
}

export const log = {
  info: (...partes) => console.log(`${prefixo()} ·`, ...sanitizarPartes(partes)),
  alerta: (...partes) => console.log(`${prefixo()} ! `, ...sanitizarPartes(partes)),
  erro: (...partes) => console.error(`${prefixo()} ✗`, ...sanitizarPartes(partes)),
  destaque: (...partes) => console.log(`\n${sanitizarPartes(partes).join(" ")}\n`),
  comContexto: (contexto, fn) => storage.run(contexto, fn),
};
