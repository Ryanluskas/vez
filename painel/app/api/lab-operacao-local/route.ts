import { randomUUID, randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { laboratorioLocalPermitido } from "@/lib/laboratorio-local";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

type Worker = {
  receberTurno(args: { mensagens: Record<string, unknown>[]; modoRedacao?: string; esperaFilaMs?: number },
    progresso?: (etapa: unknown) => void): Promise<Registro>;
  operar(args: Record<string, unknown>): Promise<Registro>;
  encerrar(): Promise<void>;
};
type Registro = {
  respostas: { idMensagem: string; texto: string; origem?: string; categoria?: string; diagnostico?: unknown }[];
  operacao?: unknown; checklist?: string[]; estado?: unknown;
  provedorUtilizado?: string; modeloUtilizado?: string | null; chamadasIa?: unknown[];
  tempoProcessamentoMs?: number; memoriaRssBytes?: number; escritaMotor?: string | null;
  etapas?: unknown[]; motivoSemResposta?: string;
};
type Sessao = { worker: Worker; expirar: ReturnType<typeof setTimeout>; emUso: boolean; usuario: string };
const registroGlobal = globalThis as typeof globalThis & { vezLabSessoes?: Map<string, Sessao> };
const sessoes = registroGlobal.vezLabSessoes ??= new Map<string, Sessao>();
const COOKIE = "vez_lab_operacao";
const limite = 2_000_000;

function motorUrl(arquivo: string) {
  return pathToFileURL(path.resolve(process.cwd(), "../motor/src/lab", arquivo)).href;
}

function local(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const origem = req.headers.get("origin");
  return laboratorioLocalPermitido(host) && origem === `http://${host}`;
}

function manter(id: string, sessao: Sessao) {
  clearTimeout(sessao.expirar);
  sessao.expirar = setTimeout(() => {
    sessoes.delete(id);
    void sessao.worker.encerrar().catch(() => {});
  }, 35 * 60_000);
  sessao.expirar.unref();
}

function exibir(registro: Registro) {
  return {
    respostas: registro.respostas.map(({ idMensagem, texto, origem, categoria, diagnostico }) => ({ idMensagem, texto, origem, categoria, diagnostico })),
    operacao: registro.operacao, checklist: registro.checklist, estado: registro.estado,
    diagnostico: { provedor: registro.provedorUtilizado, modelo: registro.modeloUtilizado, chamadasIa: registro.chamadasIa ?? [],
      tempoMs: registro.tempoProcessamentoMs, rss: registro.memoriaRssBytes, escrita: registro.escritaMotor,
      etapas: registro.etapas, motivoSemResposta: registro.motivoSemResposta },
  };
}

export async function POST(req: NextRequest) {
  const recebidoEm = performance.now();
  if (!local(req)) return NextResponse.json({ erro: "Laboratório indisponível." }, { status: 404 });
  const usuario = process.env.NODE_ENV === "development" ? "dev-local" : (await usuarioAtual())?.id;
  if (!usuario) return NextResponse.json({ erro: "Entre no painel para abrir o laboratório." }, { status: 401 });
  const declarado = Number(req.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > limite + 32_000) return NextResponse.json({ erro: "Anexo acima de 2 MB." }, { status: 413 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ erro: "Formato de mensagem inválido." }, { status: 400 });
  const acao = String(form.get("acao") ?? "");
  const modo = String(form.get("modoRedacao") ?? "");
  if (modo && !["automatico", "ia", "deterministico", "comparacao"].includes(modo)) {
    return NextResponse.json({ erro: "Modo de redação inválido." }, { status: 400 });
  }
  const id = req.cookies.get(COOKIE)?.value ?? "";
  const existente = sessoes.get(id);
  const sessao = existente?.usuario === usuario ? existente : undefined;
  if (acao === "nova") {
    if (sessao?.emUso || (!sessao && sessoes.size >= 12)) return NextResponse.json({ erro: "Aguarde esta operação do laboratório." }, { status: 409 });
    if (sessao) {
      sessao.emUso = true;
      sessoes.delete(id);
      clearTimeout(sessao.expirar);
      await sessao.worker.encerrar().catch(() => {});
    }
    const nova = randomUUID();
    const nome = "Cliente de Teste";
    const telefone = "5500" + String(randomInt(100_000_000, 999_999_999));
    try {
      const modulo = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ motorUrl("vez_ambiente.js"));
      const worker: Worker = await modulo.criarAmbienteVez({
        redacaoLab: { modo: modo || "automatico", chaveOpenRouter: process.env.VEZ_LAB_OPENROUTER_API_KEY },
        cenario: { sintetico: true, telefone, nomeCliente: nome,
          idCenario: nova, seed: nova, instancia: "lab-painel", operacaoAutomatica: true, reterRetorno: form.has("reterRetorno") },
      });
      const item: Sessao = { worker, usuario, expirar: setTimeout(() => {}, 1), emUso: false };
      sessoes.set(nova, item);
      manter(nova, item);
      const res = NextResponse.json({ nome });
      res.cookies.set(COOKIE, nova, { httpOnly: true, sameSite: "strict", path: "/api/lab-operacao-local", maxAge: 35 * 60 });
      return res;
    } catch {
      return NextResponse.json({ erro: "O motor isolado não iniciou." }, { status: 503 });
    }
  }
  if (!sessao || sessao.emUso) return NextResponse.json({ erro: "Abra uma conversa nova ou aguarde o turno atual." }, { status: 409 });
  const texto = String(form.get("texto") ?? "").trim();
  const tipo = String(form.get("tipo") ?? "texto");
  const arquivo = form.get("arquivo");
  if (arquivo instanceof File && arquivo.size > limite) return NextResponse.json({ erro: "Anexo acima de 2 MB." }, { status: 413 });
  sessao.emUso = true;
  manter(id, sessao);
  if (acao === "mensagem") {
    let conectado = true;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const enviar = (evento: object) => {
          if (conectado) controller.enqueue(encoder.encode(JSON.stringify(evento) + "\n"));
        };
        void (async () => {
          try {
            let transcricao: string | undefined;
            if (!["texto", "audio", "documento"].includes(tipo)) throw Error("Tipo de mensagem desconhecido.");
            if (tipo === "audio") {
              if (!(arquivo instanceof File) || !arquivo.size || !/^audio\//.test(arquivo.type)) throw Error("Anexe um áudio fictício.");
              if (texto) transcricao = texto;
              else {
                enviar({ tipo: "etapa", etapa: { etapa: "transcrevendo" } });
                const audio = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ motorUrl("audio_local.js"));
                transcricao = await audio.transcreverAudioLab(Buffer.from(await arquivo.arrayBuffer()));
              }
            }
            if (tipo === "documento" && (!(arquivo instanceof File) || !arquivo.size || !["image/png", "image/jpeg", "application/pdf"].includes(arquivo.type))) {
              throw Error("Anexe um PNG, JPEG ou PDF fictício.");
            }
            const chave = String(form.get("documento") ?? "");
            const idCliente = String(form.get("idCliente") ?? "");
            const filaDeclarada = Number(form.get("esperaFilaMs"));
            const esperaFilaMs = Math.round(performance.now() - recebidoEm) +
              (Number.isFinite(filaDeclarada) ? Math.max(0, filaDeclarada) : 0);
            const registro = await sessao.worker.receberTurno({
              modoRedacao: modo || undefined, esperaFilaMs,
              mensagens: [{ tipo, texto: tipo === "documento" ? `[Documento sintético: ${chave}]` : transcricao ?? texto,
                idMensagem: /^[a-f0-9-]{36}$/i.test(idCliente) ? idCliente : undefined,
                citadaId: String(form.get("citadaId") ?? "") || undefined,
                metadados: tipo === "documento" && arquivo instanceof File ? { chave, nomeArquivo: arquivo.name.slice(0, 90) } : undefined }],
            }, (etapa: unknown) => enviar({ tipo: "etapa", etapa }));
            enviar({ tipo: "final", dados: { ...exibir(registro), transcricao } });
          } catch (erro) {
            enviar({ tipo: "erro", erro: erro instanceof Error ? erro.message : "Falha no laboratório." });
          } finally {
            sessao.emUso = false;
            if (conectado) controller.close();
          }
        })();
      },
      cancel() { conectado = false; },
    });
    const res = new NextResponse(stream, { headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform",
    } });
    res.cookies.set(COOKIE, id, { httpOnly: true, sameSite: "strict", path: "/api/lab-operacao-local", maxAge: 35 * 60 });
    return res;
  }
  try {
    let registro: Registro;
    if (acao === "ocr") {
      if (!(arquivo instanceof File) || !arquivo.size || !["image/png", "image/jpeg"].includes(arquivo.type)) throw Error("Anexe uma imagem fictícia da Allana.");
      registro = await sessao.worker.operar({ acao, imagem: Buffer.from(await arquivo.arrayBuffer()).toString("base64") });
    } else if (acao === "conferir") {
      const campos = Object.fromEntries(["rg", "nascimento", "matricula", "endereco", "agencia", "conta"].map((campo) => [campo, String(form.get(campo) ?? "").trim().slice(0, 500)]));
      const numero = String(form.get("contrato") ?? "").trim();
      const parcelaCentavos = Number(form.get("parcelaCentavos"));
      registro = await sessao.worker.operar({ acao, campos, contratos: [{ numero, parcelaCentavos }], documentosConferidos: form.getAll("conferidos") });
    } else if (acao === "aprovar" || acao === "simular_retorno") {
      registro = await sessao.worker.operar({ acao, versao: Number(form.get("versao")) });
    } else throw Error("Ação desconhecida no laboratório.");
    const res = NextResponse.json(exibir(registro));
    res.cookies.set(COOKIE, id, { httpOnly: true, sameSite: "strict", path: "/api/lab-operacao-local", maxAge: 35 * 60 });
    return res;
  } catch (erro) {
    return NextResponse.json({ erro: erro instanceof Error ? erro.message : "Falha no laboratório." }, { status: 409 });
  } finally {
    sessao.emUso = false;
  }
}
