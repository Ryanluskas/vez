/*
  ============================================================================
  APRENDIZADO SUPERVISIONADO COM O RYAN & BIBLIOTECA DE CONHECIMENTO

  - Anonimização obrigatória de dados pessoais antes de salvar exemplos.
  - Versionamento completo + restauração de versões anteriores.
  - Toda melhoria nasce com status "aguardando_laboratorio" (nunca promove
    automaticamente para produção sem validação).
  ============================================================================
*/

import path from "node:path";
import { obterDiretorioEstado, lerJsonSeguro, gravarJsonAtomico } from "../operacao/recuperacao_sistema.js";

export const CATEGORIAS_CONHECIMENTO = [
  "abordagem",
  "apresentacao",
  "explicacao",
  "objecoes",
  "duvidas",
  "simulacao",
  "documentacao",
  "formalizacao",
  "pos_venda",
  "venda_perdida",
];

export const ACOES_REVISAO = [
  "boa_resposta",
  "resposta_ruim",
  "eu_responderia_assim",
  "salvar_como_exemplo",
  "criar_regra_comercial",
  "criar_cenario_teste",
  "ignorar_sugestao",
];

function arquivoBiblioteca(dir) {
  return path.join(obterDiretorioEstado(dir), "biblioteca_conhecimento.json");
}

/**
 * Remove CPF, telefones, e-mails, números bancários e substitui nomes próprios
 * conhecidos antes de reutilizar qualquer texto como exemplo comercial.
 */
export function anonimizarTextoComercial(texto, nomesConhecidos = []) {
  let out = String(texto ?? "")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF]")
    .replace(/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, "[TELEFONE]")
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[EMAIL]")
    .replace(/\b(?:ag[eê]ncia|ag\.?|conta|c\/c|pix)\s*[:#-]?\s*[0-9xX.\-/]{3,}/gi, "[DADO_BANCARIO]");

  for (const nome of nomesConhecidos) {
    const limpo = String(nome ?? "").trim();
    if (limpo.length < 3) continue;
    const rx = new RegExp(`\\b${limpo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    out = out.replace(rx, "[NOME]");
  }
  return out;
}

export function listarExemplos(dir = null) {
  const dados = lerJsonSeguro(arquivoBiblioteca(dir), []);
  return Array.isArray(dados) ? dados : [];
}

export function salvarExemploConhecimento(
  {
    categoria = "explicacao",
    acao = "salvar_como_exemplo",
    contexto = "",
    sugestaoVez = "",
    respostaRyan = "",
    resultadoPosterior = "",
    nomesParaAnonimizar = [],
    autor = "Ryan",
  },
  dir = null
) {
  const cat = CATEGORIAS_CONHECIMENTO.includes(categoria) ? categoria : "explicacao";
  const ac = ACOES_REVISAO.includes(acao) ? acao : "salvar_como_exemplo";
  const lista = listarExemplos(dir);
  const agora = new Date().toISOString();

  const registro = {
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    categoria: cat,
    acao: ac,
    contexto: anonimizarTextoComercial(contexto, nomesParaAnonimizar),
    sugestaoVez: anonimizarTextoComercial(sugestaoVez, nomesParaAnonimizar),
    respostaRyan: anonimizarTextoComercial(respostaRyan, nomesParaAnonimizar),
    resultadoPosterior: anonimizarTextoComercial(resultadoPosterior, nomesParaAnonimizar),
    statusPromocao: "aguardando_laboratorio",
    versao: 1,
    historicoVersoes: [],
    autor,
    criadoEm: agora,
    atualizadoEm: agora,
  };

  gravarJsonAtomico(arquivoBiblioteca(dir), [registro, ...lista]);
  return registro;
}

export function atualizarExemploComVersao({ id, respostaRyan, contexto, nomesParaAnonimizar = [] }, dir = null) {
  const lista = listarExemplos(dir);
  const alvo = lista.find((item) => item.id === id);
  if (!alvo) return null;

  alvo.historicoVersoes = [
    ...(alvo.historicoVersoes || []),
    {
      versao: alvo.versao,
      contexto: alvo.contexto,
      respostaRyan: alvo.respostaRyan,
      salvoEm: alvo.atualizadoEm,
    },
  ];
  alvo.versao += 1;
  if (respostaRyan !== undefined) {
    alvo.respostaRyan = anonimizarTextoComercial(respostaRyan, nomesParaAnonimizar);
  }
  if (contexto !== undefined) {
    alvo.contexto = anonimizarTextoComercial(contexto, nomesParaAnonimizar);
  }
  alvo.statusPromocao = "aguardando_laboratorio";
  alvo.atualizadoEm = new Date().toISOString();

  gravarJsonAtomico(arquivoBiblioteca(dir), lista);
  return alvo;
}

export function restaurarVersaoExemplo({ id, versao }, dir = null) {
  const lista = listarExemplos(dir);
  const alvo = lista.find((item) => item.id === id);
  if (!alvo) return null;
  const antiga = (alvo.historicoVersoes || []).find((v) => v.versao === Number(versao));
  if (!antiga) return null;

  alvo.historicoVersoes.push({
    versao: alvo.versao,
    contexto: alvo.contexto,
    respostaRyan: alvo.respostaRyan,
    salvoEm: alvo.atualizadoEm,
  });
  alvo.versao += 1;
  alvo.contexto = antiga.contexto;
  alvo.respostaRyan = antiga.respostaRyan;
  alvo.statusPromocao = "aguardando_laboratorio";
  alvo.atualizadoEm = new Date().toISOString();

  gravarJsonAtomico(arquivoBiblioteca(dir), lista);
  return alvo;
}
