"use server";

import { revalidatePath } from "next/cache";
import * as XLSX from "xlsx";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/servidor";
import { CAMPOS_DA_LISTA } from "@/lib/campos-da-lista";
import {
  lerArquivoTabular,
  sugerirMapeamento,
  analisarLinhasImportadas,
  normalizarTelefoneCompleto,
} from "@/lib/listas/importador.mjs";
import type { Resultado } from "@/lib/acoes-painel";

const MAXIMO_DE_LINHAS = 20_000;
const LOTE = 500;

async function exigirLogin() {
  const usuario = await usuarioAtual();
  if (!usuario) throw new Error("Sua sessão expirou. Entre de novo.");
  return usuario;
}

/* ------------------------------------------------------------------
   Subir uma lista (CSV, TXT, XLSX, XLS) preservando zeros à esquerda
------------------------------------------------------------------ */

export async function subirLista(
  _anterior: Resultado,
  dados: FormData
): Promise<Resultado> {
  const arquivo = dados.get("arquivo");
  const nomeDado = String(dados.get("nome") ?? "").trim();
  const cidade = String(dados.get("cidade") ?? "").trim() || null;
  const estado = String(dados.get("estado") ?? "").trim() || null;
  const convenio = String(dados.get("convenio") ?? "").trim() || null;
  const origem = String(dados.get("origem") ?? "importacao_manual").trim() || "importacao_manual";
  const responsavel = String(dados.get("responsavel") ?? "").trim() || null;
  const situacao = String(dados.get("situacao") ?? "ativa").trim() || "ativa";
  const idConexao = String(dados.get("id_conexao") ?? "").trim() || null;
  const mapeamentoRaw = String(dados.get("mapeamento_json") ?? "").trim();

  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erro: "Escolha um arquivo CSV, TXT, XLS ou XLSX." };
  }

  let usuario;
  try {
    usuario = await exigirLogin();
  } catch (e) {
    return { erro: (e as Error).message };
  }

  let lido: { cabecalhos: string[]; linhas: Record<string, unknown>[] };
  try {
    const buffer = await arquivo.arrayBuffer();
    lido = lerArquivoTabular(buffer, arquivo.name, { xlsxLib: XLSX });
  } catch (e) {
    return { erro: `Não consegui ler o arquivo: ${(e as Error).message}` };
  }

  if (lido.linhas.length === 0) return { erro: "O arquivo está vazio." };
  if (lido.linhas.length > MAXIMO_DE_LINHAS) {
    return { erro: `Esse arquivo tem ${lido.linhas.length} linhas. O limite é ${MAXIMO_DE_LINHAS}.` };
  }

  let mapeamento = sugerirMapeamento(lido.cabecalhos);
  if (mapeamentoRaw) {
    try {
      const parsed = JSON.parse(mapeamentoRaw);
      if (parsed && typeof parsed === "object") {
        mapeamento = { ...mapeamento, ...parsed };
      }
    } catch {
      return { erro: "Mapeamento de colunas inválido." };
    }
  }

  if (!mapeamento.telefone) {
    return {
      erro: "Mapeie a coluna de Telefone/Celular antes de importar.",
    };
  }

  const supabase = await criarClienteServidor();

  // Carrega CPFs já cadastrados por telefone para detectar conflitos cadastrais.
  const { data: existentes } = await supabase
    .from("lista_clientes")
    .select("telefone, cpf")
    .limit(5000);
  const cpfsConhecidos = new Map<string, string>();
  for (const row of existentes ?? []) {
    if (row.telefone && row.cpf) {
      cpfsConhecidos.set(String(row.telefone), String(row.cpf));
    }
  }

  const analise = analisarLinhasImportadas(lido.linhas, mapeamento, {
    metaPadrao: { cidade, estado, convenio },
    cpfsConhecidosPorTelefone: cpfsConhecidos,
  });

  if (analise.prontas.length === 0) {
    return {
      erro: "Nenhuma linha tinha telefone completo com DDD válido. Verifique o mapeamento.",
    };
  }

  const nomeFinal = nomeDado || arquivo.name.replace(/\.(xlsx|xls|csv|txt)$/i, "");
  const registroCompleto: Record<string, unknown> = {
    user_id: usuario.id,
    nome: nomeFinal,
    arquivo: arquivo.name,
    linhas: 0,
    cidade,
    estado,
    convenio,
    origem,
    id_conexao: idConexao,
    situacao,
    responsavel,
    historico: [
      {
        evento: "importada",
        em: new Date().toISOString(),
        linhas_validas: analise.prontas.length,
        ignoradas: analise.ignoradas.length,
        duplicadas: analise.duplicadas.length,
        conflitos_cpf: analise.conflitosCpf.length,
      },
    ],
  };

  // Tenta com colunas da Migration 30; se ainda não aplicada no banco, cai de forma segura para schema legado.
  let listaId: string | null = null;
  let usouFallbackLegado = false;

  const tentativa1 = await supabase
    .from("listas")
    .insert(registroCompleto)
    .select("id")
    .single();

  if (!tentativa1.error && tentativa1.data) {
    listaId = tentativa1.data.id;
  } else {
    usouFallbackLegado = true;
    const tentativa2 = await supabase
      .from("listas")
      .insert({
        user_id: usuario.id,
        nome: nomeFinal,
        arquivo: arquivo.name,
        linhas: 0,
      })
      .select("id")
      .single();
    if (tentativa2.error || !tentativa2.data) {
      return { erro: `Não consegui criar a lista: ${tentativa2.error?.message ?? "erro"}` };
    }
    listaId = tentativa2.data.id;
  }

  const prontasBanco = analise.prontas.map((item) => ({
    user_id: usuario.id,
    id_lista: listaId,
    nome: item.nome,
    cpf: item.cpf,
    telefone: item.telefone,
    // Mantém coluna legada preenchida por compatibilidade, mas o reconhecimento usa `telefone` completo.
    telefone_curto: null,
    dados: {
      ...item.dados,
      _meta_lista: {
        cidade,
        estado,
        convenio,
        origem,
        responsavel,
        situacao,
        id_conexao: idConexao,
      },
    },
  }));

  for (let i = 0; i < prontasBanco.length; i += LOTE) {
    const { error } = await supabase
      .from("lista_clientes")
      .insert(prontasBanco.slice(i, i + LOTE));
    if (error) {
      await supabase.from("listas").delete().eq("id", listaId);
      return { erro: `Falhou no meio da importação: ${error.message}. Nada foi gravado.` };
    }
  }

  await supabase.from("listas").update({ linhas: prontasBanco.length }).eq("id", listaId);

  revalidatePath("/listas");

  const avisos: string[] = [];
  if (analise.ignoradas.length > 0) avisos.push(`${analise.ignoradas.length} sem telefone/DDD válido`);
  if (analise.duplicadas.length > 0) avisos.push(`${analise.duplicadas.length} duplicadas ignoradas`);
  if (analise.conflitosCpf.length > 0) avisos.push(`${analise.conflitosCpf.length} conflito(s) de CPF sinalizado(s)`);
  if (usouFallbackLegado) avisos.push("metadados extras guardados em _meta_lista até aplicar Migration 30");

  return {
    ok: true,
    erro: avisos.length
      ? `Importei ${prontasBanco.length} contato(s). Avisos: ${avisos.join(" · ")}.`
      : undefined,
  };
}

/* ------------------------------------------------------------------
   Importação manual de abordagens do WhatsApp Bot Master (JSON)
------------------------------------------------------------------ */

export async function importarAbordagensBotMaster(
  _anterior: Resultado,
  dados: FormData
): Promise<Resultado> {
  const arquivo = dados.get("arquivo");
  const idLista = String(dados.get("id_lista") ?? "").trim() || null;

  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erro: "Escolha o arquivo JSON exportado pelo Bot Master." };
  }

  let usuario;
  try {
    usuario = await exigirLogin();
  } catch (e) {
    return { erro: (e as Error).message };
  }

  let bruto: unknown;
  try {
    bruto = JSON.parse(await arquivo.text());
  } catch {
    return { erro: "Arquivo JSON inválido." };
  }

  const listaBruta: Record<string, unknown>[] = [];
  if (Array.isArray(bruto)) {
    for (const item of bruto) if (item && typeof item === "object") listaBruta.push(item as Record<string, unknown>);
  } else if (bruto && typeof bruto === "object") {
    const obj = bruto as Record<string, unknown>;
    if (Array.isArray(obj.contatos)) {
      for (const item of obj.contatos) if (item && typeof item === "object") listaBruta.push(item as Record<string, unknown>);
    } else {
      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === "object") {
          listaBruta.push({ telefone: k, ...(v as Record<string, unknown>) });
        } else {
          listaBruta.push({ telefone: k, enviada_em: typeof v === "string" ? v : null, status: "abordagem_enviada" });
        }
      }
    }
  }

  const validos = [];
  let invalidos = 0;
  for (const item of listaBruta) {
    const tel = normalizarTelefoneCompleto(item.telefone ?? item.celular, String(item.ddd ?? ""));
    if (!tel.valido) {
      invalidos++;
      continue;
    }
    validos.push({
      user_id: usuario.id,
      id_lista: idLista,
      telefone: tel.telefone,
      nome: item.nome ? String(item.nome) : null,
      numero_whatsapp_origem: item.numero_whatsapp_origem
        ? normalizarTelefoneCompleto(item.numero_whatsapp_origem).telefone
        : null,
      mensagem_enviada: item.mensagem_enviada ? String(item.mensagem_enviada) : null,
      id_mensagem_original: item.id_mensagem_original ? String(item.id_mensagem_original) : null,
      status: item.status ? String(item.status) : "abordagem_enviada",
      confirmada: Boolean(item.confirmada),
      respondeu: Boolean(item.respondeu),
      pausar_bot_master: Boolean(item.pausar_bot_master),
      enviada_em: item.enviada_em ? String(item.enviada_em) : null,
    });
  }

  if (validos.length === 0) {
    return { erro: "Nenhum registro com telefone completo e DDD válido foi encontrado." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("bot_master_abordagens").insert(validos);
  if (error) {
    if (/bot_master_abordagens/i.test(error.message)) {
      return {
        erro: "Rode banco/30_listas_campanhas_fluxo_comercial.sql no SQL Editor do Supabase para salvar abordagens do Bot Master.",
      };
    }
    return { erro: `Não consegui importar abordagens: ${error.message}` };
  }

  revalidatePath("/listas");
  return {
    ok: true,
    erro: invalidos > 0 ? `Sincronizei ${validos.length}. Pulei ${invalidos} sem telefone válido.` : undefined,
  };
}

/* ------------------------------------------------------------------
   Ligar, desligar e apagar
------------------------------------------------------------------ */

export async function alternarLista(
  _anterior: Resultado,
  dados: FormData
): Promise<Resultado> {
  const id = String(dados.get("id") ?? "");
  const ativa = String(dados.get("ativa") ?? "") === "true";
  if (!id) return { erro: "Lista não identificada." };

  try {
    await exigirLogin();
  } catch (e) {
    return { erro: (e as Error).message };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("listas").update({ ativa }).eq("id", id);
  if (error) return { erro: `Não consegui salvar: ${error.message}` };

  revalidatePath("/listas");
  return { ok: true };
}

export async function apagarLista(
  _anterior: Resultado,
  dados: FormData
): Promise<Resultado> {
  const id = String(dados.get("id") ?? "");
  if (!id) return { erro: "Lista não identificada." };

  try {
    await exigirLogin();
  } catch (e) {
    return { erro: (e as Error).message };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("listas").delete().eq("id", id);
  if (error) return { erro: `Não consegui apagar: ${error.message}` };

  revalidatePath("/listas");
  return { ok: true };
}

/* ------------------------------------------------------------------
   O que o bot pode falar, e por quanto
------------------------------------------------------------------ */

const CHAVES = new Set(CAMPOS_DA_LISTA.map((c) => c.chave));

export async function salvarCamposDaLista(
  _anterior: Resultado,
  dados: FormData
): Promise<Resultado> {
  let usuario;
  try {
    usuario = await exigirLogin();
  } catch (e) {
    return { erro: (e as Error).message };
  }

  const campos = dados.getAll("campo").map(String).filter((c) => CHAVES.has(c));

  const bruto = Number(String(dados.get("porcentagem") ?? "100").replace(",", "."));
  const porcentagem = Math.round(bruto);

  if (!Number.isFinite(porcentagem) || porcentagem < 1 || porcentagem > 100) {
    return { erro: "A porcentagem tem que ficar entre 1 e 100." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("preferencias")
    .upsert(
      { user_id: usuario.id, campos_da_lista: campos, porcentagem_reducao: porcentagem },
      { onConflict: "user_id" }
    );

  if (error) return { erro: `Não consegui salvar: ${error.message}` };

  revalidatePath("/listas");
  return { ok: true };
}
