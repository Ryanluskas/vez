import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { obterSegredoHmac } from "./dossie/aprovacao.js";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

dotenv.config({ path: path.join(RAIZ, ".env"), quiet: true });

/* Le e confere o .env. Se faltar alguma coisa, o erro diz exatamente qual. */
export function lerAmbiente() {
  // O Supabase renomeou a "anon key" para "publishable key": aceita os dois nomes.
  const chave =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

  const faltando = [
    ["SUPABASE_URL", process.env.SUPABASE_URL],
    ["SUPABASE_PUBLISHABLE_KEY", chave],
    ["VEZ_EMAIL", process.env.VEZ_EMAIL],
    ["VEZ_SENHA", process.env.VEZ_SENHA],
  ]
    .filter(([, valor]) => !valor)
    .map(([nome]) => nome);

  if (faltando.length > 0) {
    throw new Error(
      `Faltam variaveis no motor/.env: ${faltando.join(", ")}.\n` +
        "Copie motor/.env.example para motor/.env e preencha. " +
        "As chaves do Supabase sao as mesmas do painel; o e-mail e a senha sao os da sua conta no painel."
    );
  }

  if (chave.startsWith("sb_secret") || chave.startsWith("service_role")) {
    throw new Error(
      "Essa e a chave secreta (service_role). Ela ignora o RLS e nao pode rodar aqui. " +
        "Use a chave publishable / anon, a mesma do painel."
    );
  }

  // Gateway Evolution API: exige chave de autenticação configurada se for o gateway ativo
  if (process.env.VEZ_GATEWAY === "evolution") {
    const evoKey = (process.env.EVOLUTION_API_KEY || "").trim();
    if (!evoKey || evoKey.includes("substitua") || evoKey.includes("chave_evolution")) {
      throw new Error(
        "Configuração obrigatória ausente no motor/.env: EVOLUTION_API_KEY deve ser configurada para operar com o gateway Evolution API."
      );
    }
  }

  // Gateway WAHA: valida URL base quando configurado como ativo
  if (process.env.VEZ_GATEWAY === "waha") {
    const wahaUrl = (process.env.WAHA_SERVER_URL || "").trim();
    if (!wahaUrl) {
      throw new Error(
        "Configuração obrigatória ausente no motor/.env: WAHA_SERVER_URL deve ser configurada para operar com o gateway WAHA."
      );
    }
  }

  // Dossiê HMAC: se informado, deve ter alta entropia e não ser previsível/placeholder
  if (process.env.DOSSIE_HMAC_SECRET) {
    if (!obterSegredoHmac(process.env.DOSSIE_HMAC_SECRET)) {
      throw new Error(
        "A variável DOSSIE_HMAC_SECRET no motor/.env é inválida, curta ou previsível.\n" +
          "Gere uma chave exclusiva de 64 caracteres hexadecimais: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
      );
    }
  }

  // Grupo Santander: se informado, deve ser um grupo válido do WhatsApp e não placeholder
  if (process.env.GRUPO_PAGAMENTO_JID) {
    const grupo = String(process.env.GRUPO_PAGAMENTO_JID).trim();
    if (
      !grupo.endsWith("@g.us") ||
      grupo.includes("substitua") ||
      grupo.includes("exemplo") ||
      grupo.startsWith("120363000000000000")
    ) {
      throw new Error(
        `GRUPO_PAGAMENTO_JID no motor/.env ("${grupo}") é inválido ou placeholder. Deve ser um JID oficial (@g.us).`
      );
    }
  }

  return {
    url: process.env.SUPABASE_URL,
    chave,
    email: process.env.VEZ_EMAIL,
    senha: process.env.VEZ_SENHA,
  };
}
