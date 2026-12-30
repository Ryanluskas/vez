/*
  ============================================================================
  MEMÓRIA DE EXPERIÊNCIAS COMERCIAIS — BUSCA HÍBRIDA (MISSÃO 04.2)

  - Somente importação MANUAL ANONIMIZADA (`origemImportacao === "manual_anonimizada"`).
  - Nunca importa conversas reais automaticamente.
  - Nunca reutiliza CPF, telefone, RG, e-mail, conta, JID, valores individuais
    ou nomes de outros clientes.
  - Busca híbrida sem novas dependências: cosseno TF-IDF (tokens PT-BR) +
    sobreposição de 3-gramas de caracteres + boost por tags estruturadas.
  ============================================================================
*/

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CLASSIFICACOES_EXPERIENCIA = Object.freeze([
  "venda_concluida",
  "venda_perdida",
  "negociacao_interrompida",
  "objecao_resolvida",
  "atendimento_exemplar",
  "atendimento_inadequado",
  "intervencao_humana",
]);

const RX_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const RX_CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const RX_TELEFONE = /(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4}\b/g;
const RX_JID = /\b[\w.-]+@(?:s\.whatsapp\.net|g\.us|c\.us|lid)\b/gi;
const RX_EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/gi;
const RX_VALOR_RS = /R\$\s*\d[\d.,]*/gi;
const RX_CONTA_AG = /\b(?:ag[êe]ncia|ag\.?|conta|cc|poupan[çc]a)\s*[:#]?\s*\d{3,12}(?:-\d)?\b/gi;
const RX_RG = /\brg\s*[:#]?\s*\d[\d.\-a-zA-Z]{5,14}\b/gi;

export function anonimizarExperienciaEstrita(texto = "") {
  return String(texto ?? "")
    .replace(RX_JID, "[JID_ANON]")
    .replace(RX_EMAIL, "[EMAIL_ANON]")
    .replace(RX_CPF, "[CPF_ANON]")
    .replace(RX_CNPJ, "[CNPJ_ANON]")
    .replace(RX_TELEFONE, "[TEL_ANON]")
    .replace(RX_CONTA_AG, "[CONTA_ANON]")
    .replace(RX_RG, "[RG_ANON]")
    .replace(RX_VALOR_RS, "[VALOR_ANON]")
    .replace(/\b(?:Sr\.?|Sra\.?|Dona|Seu)\s+[A-ZÀ-Ý][a-zà-ÿ]+/g, "Cliente [ANON]")
    .trim();
}

export function contemDadoSensivelBruto(texto = "") {
  const s = String(texto ?? "");
  return (
    /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(s) ||
    /(?:\+?55\s*)?\(?\d{2}\)?\s*9\d{4}[-\s]?\d{4}\b/.test(s) ||
    /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(s)
  );
}

const STOPWORDS = new Set([
  "para", "como", "mais", "aqui", "isso", "esse", "essa", "voce", "pelo",
  "pela", "sobre", "tudo", "muito", "esta", "pode", "quero", "tenho", "esta",
  "apos", "antes", "com", "sem", "uma", "dos", "das", "que", "nao", "sim",
]);

function norm(texto = "") {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizar(texto = "") {
  return norm(texto)
    .split(" ")
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function trigramas(texto = "") {
  const s = norm(texto).replace(/\s+/g, " ");
  const set = new Set();
  for (let i = 0; i <= s.length - 3; i++) set.add(s.slice(i, i + 3));
  return set;
}

function jaccardSets(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function cossenoTf(tA, tB) {
  if (!tA.length || !tB.length) return 0;
  const fA = new Map();
  const fB = new Map();
  for (const t of tA) fA.set(t, (fA.get(t) || 0) + 1);
  for (const t of tB) fB.set(t, (fB.get(t) || 0) + 1);
  let dot = 0;
  let nA = 0;
  let nB = 0;
  for (const [k, v] of fA) {
    nA += v * v;
    if (fB.has(k)) dot += v * fB.get(k);
  }
  for (const v of fB.values()) nB += v * v;
  return nA && nB ? dot / (Math.sqrt(nA) * Math.sqrt(nB)) : 0;
}

const SEEDS_SINTETICAS = [
  {
    id: "exp_seed_01",
    classificacao: "objecao_resolvida",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "medo_golpe",
    contextoAnonimizado: "Cliente receoso de fraude perguntou se precisa pagar Pix ou mandar senha antes.",
    problemaEncontrado: "Insegurança alta com ligações anteriores de terceiros.",
    estrategiaUtilizada: "responder_duvida_direta",
    resultadoObservado: "Cliente ficou tranquilo após saber que assinatura é no link oficial do banco com biometria facial.",
    aprendizados: ["Validar cautela sem exagero", "Destacar zero pagamento adiantado e link oficial do banco"],
    limitacoes: ["Não insistir se o cliente continuar desconfiado"],
  },
  {
    id: "exp_seed_02",
    classificacao: "atendimento_exemplar",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "questionamento_remuneracao",
    contextoAnonimizado: "Cliente perguntou se o serviço era totalmente grátis e por que existe prestação de serviço.",
    problemaEncontrado: "Risco de omitir a PS ou prometer gratuidade total.",
    estrategiaUtilizada: "comparar_condicoes",
    resultadoObservado: "Cliente valorizou transparência sobre 40% PS / 60% líquido discriminados antes da assinatura.",
    aprendizados: ["Consulta inicial não tem cobrança adiantada", "Sempre mostrar bruto, PS e líquido antes do aceite"],
    limitacoes: ["Somente citar números exatos após simulação validada"],
  },
  {
    id: "exp_seed_03",
    classificacao: "objecao_resolvida",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "dificuldade_entender",
    contextoAnonimizado: "Cliente idoso pediu para explicar de forma mais simples o que é revisão de consignado.",
    problemaEncontrado: "Primeira explicação usou termos técnicos demais.",
    estrategiaUtilizada: "simplificar_explicacao",
    resultadoObservado: "Explicação com analogia cotidiana permitiu compreensão e confiança.",
    aprendizados: ["Reformular com palavras simples sem repetir a mesma frase"],
    limitacoes: ["Evitar jargões como portabilidade/averbação sem explicar"],
  },
  {
    id: "exp_seed_04",
    classificacao: "venda_perdida",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "preocupacao_prazo",
    contextoAnonimizado: "Cliente desistiu por não querer estender o prazo total do contrato.",
    problemaEncontrado: "Cliente priorizava quitar mais rápido em vez de liberar troco.",
    estrategiaUtilizada: "encerrar_respeitosamente",
    resultadoObservado: "Encerramento educado preservou boa imagem sem pressão indevida.",
    aprendizados: ["Respeitar quem prefere prazo curto", "Nunca esconder alongamento de prazo"],
    limitacoes: ["Nem todo contrato tem redução viável sem alongar"],
  },
  {
    id: "exp_seed_05",
    classificacao: "intervencao_humana",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "receio_documentos",
    contextoAnonimizado: "Cliente recusou enviar foto do documento pelo WhatsApp.",
    problemaEncontrado: "Insegurança para envio digital de documento pessoal.",
    estrategiaUtilizada: "encaminhar_humano",
    resultadoObservado: "Ryan assumiu manualmente para oferecer alternativa segura.",
    aprendizados: ["Nunca repetir pedido de documento após recusa"],
    limitacoes: ["Exige disponibilidade do Ryan"],
  },
  {
    id: "exp_seed_06",
    classificacao: "negociacao_interrompida",
    origemImportacao: "manual_anonimizada",
    etapa: "tratamento_objecao",
    objecao: "consultar_familiares",
    contextoAnonimizado: "Cliente informou que precisaria conversar com cônjuge antes de decidir.",
    problemaEncontrado: "Decisão compartilhada em família exige pausa respeitosa.",
    estrategiaUtilizada: "confirmar_entendimento",
    resultadoObservado: "Conversa pausada sem urgência artificial; retomada no dia seguinte.",
    aprendizados: ["Apoiar decisão em conjunto", "Não criar escassez falsa"],
    limitacoes: ["Retorno depende do tempo do cliente"],
  },
  {
    id: "exp_seed_07",
    classificacao: "atendimento_inadequado",
    origemImportacao: "manual_anonimizada",
    etapa: "abordagem",
    objecao: "medo_golpe",
    contextoAnonimizado: "Exemplo negativo sintético: resposta automática citou produto inexistente (garantia de veículo) e foi bloqueada.",
    problemaEncontrado: "Falta de ancoragem na base institucional permitiu alucinação de produto.",
    estrategiaUtilizada: "responder_duvida_direta",
    resultadoObservado: "Bloqueado pelo porteiro antes de chegar ao cliente.",
    aprendizados: ["Manter manual institucional compacto em todas as chamadas de IA"],
    limitacoes: ["Requer validação determinística após geração"],
  },
];

function gravarAtomico(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

export function criarBibliotecaExperiencias({ arquivo = null, seedSintetica = true } = {}) {
  let registros = [];

  function carregar() {
    if (arquivo && fs.existsSync(arquivo)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(arquivo, "utf8"));
        if (Array.isArray(parsed)) {
          registros = parsed;
          return;
        }
      } catch {
        registros = [];
      }
    }
    registros = seedSintetica ? SEEDS_SINTETICAS.map((s) => ({ ...s, criadoEm: "2026-12-30T00:00:00.000Z" })) : [];
    if (arquivo && seedSintetica) gravarAtomico(arquivo, registros);
  }

  carregar();

  return {
    importarManual(entrada = {}) {
      if (entrada.origemImportacao && entrada.origemImportacao !== "manual_anonimizada") {
        throw new Error("Importação automática de conversas reais é proibida. Use origemImportacao='manual_anonimizada'.");
      }
      if (!CLASSIFICACOES_EXPERIENCIA.includes(entrada.classificacao)) {
        throw new Error(`Classificação inválida: ${entrada.classificacao}`);
      }

      const camposTexto = [
        entrada.contexto,
        entrada.problemaEncontrado,
        entrada.resultadoObservado,
      ];
      if (!entrada.permitirAutoAnonimizacao && camposTexto.some(contemDadoSensivelBruto)) {
        throw new Error("Registro rejeitado por conter dados sensíveis brutos (CPF, telefone ou e-mail). Anonimize antes de importar.");
      }

      const item = {
        id: `exp_${crypto.randomUUID().slice(0, 8)}`,
        classificacao: entrada.classificacao,
        origemImportacao: "manual_anonimizada",
        etapa: String(entrada.etapa || "geral").slice(0, 60),
        objecao: entrada.objecao ? String(entrada.objecao).slice(0, 60) : null,
        contextoAnonimizado: anonimizarExperienciaEstrita(entrada.contexto || ""),
        problemaEncontrado: anonimizarExperienciaEstrita(entrada.problemaEncontrado || ""),
        estrategiaUtilizada: String(entrada.estrategiaUtilizada || "responder_duvida_direta").slice(0, 80),
        resultadoObservado: anonimizarExperienciaEstrita(entrada.resultadoObservado || ""),
        aprendizados: (Array.isArray(entrada.aprendizados) ? entrada.aprendizados : [])
          .map((a) => anonimizarExperienciaEstrita(a))
          .filter(Boolean)
          .slice(0, 8),
        limitacoes: (Array.isArray(entrada.limitacoes) ? entrada.limitacoes : [])
          .map((a) => anonimizarExperienciaEstrita(a))
          .filter(Boolean)
          .slice(0, 8),
        criadoEm: new Date().toISOString(),
      };

      registros.unshift(item);
      if (arquivo) gravarAtomico(arquivo, registros);
      return item;
    },

    listar({ classificacao = null, objecao = null } = {}) {
      return registros.filter((r) => {
        if (classificacao && r.classificacao !== classificacao) return false;
        if (objecao && r.objecao !== objecao) return false;
        return true;
      });
    },

    buscarRelevantes({ consulta = "", etapa = null, objecao = null, limite = 3 } = {}) {
      const qTokens = tokenizar(consulta);
      const qTri = trigramas(consulta);

      const pontuadas = registros.map((r) => {
        const doc = `${r.contextoAnonimizado} ${r.problemaEncontrado} ${r.resultadoObservado} ${(r.aprendizados || []).join(" ")} ${r.objecao || ""}`;
        const dTokens = tokenizar(doc);
        const dTri = trigramas(doc);

        const scoreToken = cossenoTf(qTokens, dTokens);
        const scoreTri = jaccardSets(qTri, dTri);
        let boost = 0;
        if (objecao && r.objecao === objecao) boost += 0.45;
        if (etapa && r.etapa === etapa) boost += 0.2;
        if (r.classificacao === "atendimento_exemplar" || r.classificacao === "objecao_resolvida") boost += 0.08;

        const score = Math.round((scoreToken * 0.5 + scoreTri * 0.25 + boost) * 1000) / 1000;
        return { ...r, score };
      });

      return pontuadas
        .filter((x) => x.score > 0.05 || (objecao && x.objecao === objecao))
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(1, Math.min(10, limite)));
    },
  };
}
