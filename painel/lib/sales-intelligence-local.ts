import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export function pastaSalesIntelligence() {
  const base = process.env.VEZ_STATE_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR)
    : path.join(
        /* turbopackIgnore: true */
        process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd(),
        "motor",
        "sessao"
      );
  const dir = path.join(/* turbopackIgnore: true */ base, "sales_intelligence");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function lerJsonLocal<T>(nomeArquivo: string, fallback: T): T {
  try {
    const p = path.join(/* turbopackIgnore: true */ pastaSalesIntelligence(), nomeArquivo);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ p, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function gravarJsonLocal(nomeArquivo: string, dados: unknown) {
  const p = path.join(/* turbopackIgnore: true */ pastaSalesIntelligence(), nomeArquivo);
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(/* turbopackIgnore: true */ tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(/* turbopackIgnore: true */ tmp, /* turbopackIgnore: true */ p);
}

export function anonimizarEstrito(texto = "") {
  return String(texto ?? "")
    .replace(/\b[\w.-]+@(?:s\.whatsapp\.net|g\.us|c\.us|lid)\b/gi, "[JID_ANON]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/gi, "[EMAIL_ANON]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF_ANON]")
    .replace(/(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}\b/g, "[TEL_ANON]")
    .replace(/R\$\s*\d[\d.,]*/gi, "[VALOR_ANON]")
    .trim();
}

export function contemSensivelBruto(texto = "") {
  const s = String(texto ?? "");
  return (
    /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(s) ||
    /(?:\+?55\s*)?\(?\d{2}\)?\s*9\d{4}[-\s]?\d{4}\b/.test(s) ||
    /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(s)
  );
}

export function novoId(prefixo: string) {
  return `${prefixo}_${crypto.randomUUID().slice(0, 8)}`;
}

export const ESTRATEGIAS_CATALOGO = [
  { id: "responder_duvida_direta", nome: "Responder dúvida diretamente", uso: "Dúvidas claras sobre segurança, banco ou funcionamento." },
  { id: "explicar_com_exemplo", nome: "Explicar com exemplo", uso: "Clientes que precisam visualizar na prática." },
  { id: "simplificar_explicacao", nome: "Simplificar explicação", uso: "Quando o cliente diz que não entendeu." },
  { id: "pergunta_esclarecimento", nome: "Pergunta de esclarecimento", uso: "Entender prioridade entre reduzir parcela ou troco." },
  { id: "comparar_condicoes", nome: "Comparar condições", uso: "Dúvidas sobre PS (40%/60%), prazo ou proposta do banco." },
  { id: "solicitar_autorizacao_simulacao", nome: "Solicitar autorização para simulação", uso: "Nunca simular sem autorização explícita." },
  { id: "apresentar_opcoes", nome: "Apresentar opções disponíveis", uso: "Somente com simulação oficial validada." },
  { id: "confirmar_entendimento", nome: "Confirmar entendimento", uso: "Família, pensar com calma ou fechamento." },
  { id: "solicitar_documentacao", nome: "Solicitar documentação necessária", uso: "Um documento por vez após aceite informado." },
  { id: "encaminhar_humano", nome: "Encaminhar para conferência humana", uso: "Pedido de Ryan, recusa documental ou caso complexo." },
  { id: "encerrar_respeitosamente", nome: "Encerrar respeitosamente", uso: "Opt-out ou recusa explícita, sem pressão." },
];
