import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/servidor";
import { normalizarTelefoneCompleto } from "@/lib/listas/importador.mjs";

export const runtime = "nodejs";

/*
  ============================================================================
  INTEGRAÇÃO BOT MASTER <-> VEZ (PRINCÍPIO DO MENOR PRIVILÉGIO)

  NÃO exige SUPABASE_SERVICE_ROLE_KEY!
  - Chamadas server-to-server usam apenas VEZ_BOT_MASTER_SECRET (timingSafeEqual)
    e gravam atomicamente em <VEZ_STATE_DIR|motor/sessao>/bot_master_abordagens.json.
  - Chamadas autenticadas via sessão cookie do painel também podem consultar/
    espelhar sob o RLS estrito do usuário autenticado (sem bypass de tenant).
  ============================================================================
*/

type RegistroAbordagem = {
  telefone: string;
  nome: string | null;
  id_lista: string | null;
  numero_whatsapp_origem: string | null;
  mensagem_enviada: string | null;
  id_mensagem_original: string | null;
  status: string;
  confirmada: boolean;
  respondeu: boolean;
  pausar_bot_master: boolean;
  enviada_em: string | null;
  atualizado_em: string;
};

function dirSessao() {
  if (process.env.VEZ_STATE_DIR) return path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR);
  const raiz = process.cwd().endsWith("painel")
    ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..")
    : process.cwd();
  return path.join(/* turbopackIgnore: true */ raiz, "motor", "sessao");
}

function lerJson<T>(nome: string, fallback: T): T {
  try {
    const p = path.join(/* turbopackIgnore: true */ dirSessao(), nome);
    if (!fs.existsSync(/* turbopackIgnore: true */ p)) return fallback;
    return JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ p, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function gravarJsonAtomico(nome: string, dados: unknown) {
  const dir = dirSessao();
  fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  const alvo = path.join(/* turbopackIgnore: true */ dir, nome);
  const tmp = `${alvo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(/* turbopackIgnore: true */ tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(/* turbopackIgnore: true */ tmp, alvo);
}

function segredoConfigurado() {
  return (process.env.VEZ_BOT_MASTER_SECRET || "").trim();
}

function autenticarPorSegredo(req: Request): { ok: boolean; status: number; erro?: string } {
  const esperado = segredoConfigurado();
  if (!esperado) {
    return {
      ok: false,
      status: 503,
      erro: "VEZ_BOT_MASTER_SECRET não configurado no servidor.",
    };
  }
  const header =
    req.headers.get("x-vez-bot-master-secret") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

  if (!header) {
    return { ok: false, status: 401, erro: "Credencial ausente." };
  }

  const a = Buffer.from(header);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, erro: "Credencial inválida." };
  }
  return { ok: true, status: 200 };
}

/**
 * GET /api/integracoes/bot-master?telefone=5562...
 * Consulta trava anti-conflito (pausa global, pausa por cliente ou handoff do Vez).
 */
export async function GET(req: Request) {
  const authSegredo = autenticarPorSegredo(req);
  const usuarioCookie = authSegredo.ok ? null : await usuarioAtual().catch(() => null);

  if (!authSegredo.ok && !usuarioCookie) {
    return NextResponse.json(
      { erro: authSegredo.erro || "Não autenticado." },
      { status: authSegredo.status === 503 ? 503 : 401 }
    );
  }

  const url = new URL(req.url);
  const tel = normalizarTelefoneCompleto(url.searchParams.get("telefone") ?? "");
  if (!tel.valido || !tel.telefone) {
    return NextResponse.json(
      { erro: `Telefone inválido (${tel.motivo}). Informe país + DDD + número completo.` },
      { status: 400 }
    );
  }

  const pausas = lerJson<{ global?: { ativa?: boolean }; escopos?: { cliente?: Record<string, { ativa?: boolean }> } }>(
    "pausas_operacionais.json",
    {}
  );
  const registrosLocais = lerJson<RegistroAbordagem[]>("bot_master_abordagens.json", []);
  const abordagemLocal = registrosLocais.find((r) => r.telefone === tel.telefone);

  let pausarPorBanco = false;
  let motivoBanco: string | null = null;
  if (usuarioCookie) {
    const supabase = await criarClienteServidor();
    const { data: conv } = await supabase
      .from("conversas")
      .select("opt_out, so_voce, atender")
      .eq("telefone", tel.telefone)
      .limit(1)
      .maybeSingle();
    if (conv?.opt_out) {
      pausarPorBanco = true;
      motivoBanco = "opt_out_global";
    } else if (conv?.so_voce) {
      pausarPorBanco = true;
      motivoBanco = "atendimento_humano_ativo";
    } else if (conv?.atender === false) {
      pausarPorBanco = true;
      motivoBanco = "atendimento_desativado";
    }
  }

  const pausaGlobal = Boolean(pausas?.global?.ativa);
  const pausaCliente = Boolean(pausas?.escopos?.cliente?.[tel.telefone]?.ativa);
  const pausarHandoff = Boolean(
    abordagemLocal?.pausar_bot_master || abordagemLocal?.status === "pausado_pelo_vez"
  );
  const pausar = pausaGlobal || pausaCliente || pausarHandoff || pausarPorBanco;

  return NextResponse.json({
    ok: true,
    telefone: tel.telefone,
    pausar,
    motivo: pausaGlobal
      ? "pausa_manual_global"
      : pausaCliente
        ? "pausa_manual_cliente"
        : pausarHandoff
          ? "em_atendimento_vez"
          : motivoBanco || "livre",
    armazenamento: usuarioCookie ? "local_e_supabase_rls" : "local_menor_privilegio",
  });
}

/**
 * POST /api/integracoes/bot-master
 * Recebe e deduplica eventos de abordagem sem exigir SUPABASE_SERVICE_ROLE_KEY.
 */
export async function POST(req: Request) {
  const authSegredo = autenticarPorSegredo(req);
  const usuarioCookie = authSegredo.ok ? null : await usuarioAtual().catch(() => null);

  if (!authSegredo.ok && !usuarioCookie) {
    return NextResponse.json(
      { erro: authSegredo.erro || "Não autenticado." },
      { status: authSegredo.status === 503 ? 503 : 401 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ erro: "Corpo JSON inválido." }, { status: 400 });
  }

  const tel = normalizarTelefoneCompleto(body.telefone, body.ddd ?? "");
  if (!tel.valido || !tel.telefone) {
    return NextResponse.json(
      { erro: `Telefone inválido: ${tel.motivo}` },
      { status: 400 }
    );
  }

  const statusPermitidos = new Set([
    "importado",
    "selecionado",
    "abordagem_enviada",
    "abordagem_confirmada",
    "cliente_respondeu",
    "atendimento_iniciado",
    "pausado_pelo_vez",
  ]);
  const status = statusPermitidos.has(String(body.status ?? ""))
    ? String(body.status)
    : body.confirmada
      ? "abordagem_confirmada"
      : body.mensagem_enviada || body.enviada_em
        ? "abordagem_enviada"
        : "importado";

  const registro: RegistroAbordagem = {
    telefone: tel.telefone,
    nome: body.nome ? String(body.nome).slice(0, 160) : null,
    id_lista: body.id_lista ? String(body.id_lista).slice(0, 120) : null,
    numero_whatsapp_origem: body.numero_whatsapp_origem
      ? normalizarTelefoneCompleto(body.numero_whatsapp_origem).telefone
      : null,
    mensagem_enviada: body.mensagem_enviada ? String(body.mensagem_enviada).slice(0, 4000) : null,
    id_mensagem_original: body.id_mensagem_original
      ? String(body.id_mensagem_original).slice(0, 160)
      : null,
    status,
    confirmada: status === "abordagem_confirmada" || Boolean(body.confirmada),
    respondeu: status === "cliente_respondeu" || Boolean(body.respondeu),
    pausar_bot_master: Boolean(body.pausar_bot_master) || status === "pausado_pelo_vez",
    enviada_em: body.enviada_em ? String(body.enviada_em) : null,
    atualizado_em: new Date().toISOString(),
  };

  const atuais = lerJson<RegistroAbordagem[]>("bot_master_abordagens.json", []);
  const idx = registro.id_mensagem_original
    ? atuais.findIndex((a) => a.id_mensagem_original === registro.id_mensagem_original)
    : -1;

  if (idx >= 0) {
    // Atualiza trava de handoff se o mesmo evento evoluir para pausado_pelo_vez,
    // caso contrário reporta duplicata idempotente sem recriar registro.
    if (registro.pausar_bot_master && !atuais[idx].pausar_bot_master) {
      atuais[idx] = { ...atuais[idx], ...registro };
      gravarJsonAtomico("bot_master_abordagens.json", atuais);
      return NextResponse.json({
        ok: true,
        atualizado: true,
        registro: atuais[idx],
        armazenamento: "local_menor_privilegio",
      });
    }
    return NextResponse.json({
      ok: true,
      duplicado: true,
      telefone: tel.telefone,
      status: atuais[idx].status,
      armazenamento: "local_menor_privilegio",
    });
  }

  gravarJsonAtomico("bot_master_abordagens.json", [registro, ...atuais].slice(0, 5000));

  // Quando há sessão autenticada no painel, espelha também sob RLS estrito.
  let espelhadoSupabase = false;
  if (usuarioCookie) {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.from("bot_master_abordagens").insert({
      user_id: usuarioCookie.id,
      ...registro,
      id_lista: null,
    });
    if (!error) espelhadoSupabase = true;
  }

  return NextResponse.json({
    ok: true,
    duplicado: false,
    registro,
    espelhadoSupabase,
    armazenamento: espelhadoSupabase ? "local_e_supabase_rls" : "local_menor_privilegio",
  });
}
