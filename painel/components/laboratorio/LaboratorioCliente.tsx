"use client";

import React, { useState, useMemo } from "react";
import {
  FlaskConical,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Play,
  SkipBack,
  SkipForward,
  Bot,
  UserCheck,
  Sliders,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  PenLine,
  MessageSquarePlus,
  BookOpen,
  Send,
  FileWarning,
  FileCheck2,
  Sparkles,
} from "lucide-react";

export type TurnoLab = {
  turno: number;
  horario?: string;
  atrasoMs?: number;
  falaCliente: string | null;
  respostasBot: string[];
  respostaConsultor?: string | null;
  descricaoEtapa?: string | null;
  etapaConversa: string;
  soVoce: boolean;
  optOut: boolean;
  provedorUtilizado?: string;
  modeloUtilizado?: string;
  tempoProcessamentoMs?: number;
  decisaoComercial?: string | null;
  motivoHandoff?: string | null;
};

export type CenarioResultado = {
  cenario: {
    idCenario: string;
    perfilId: string;
    tituloPerfil: string;
    variacaoNumero: number;
    nomeCliente: string;
    cidade: string;
    telefone: string;
    seed: number;
    objetivoPrivado: string;
    paciencia: number;
    estiloLinguagem: string;
    bancoOrigem: string;
    valorParcelaAtual: number;
    trocoLiberadoEstimado: number;
    taxaJurosAtual?: number;
    rendaMensalEstimada?: number;
    gatilhosAceitacao?: string[];
    gatilhosRecusa?: string[];
  };
  duracaoMs: number;
  totalTurnos: number;
  transcricao: TurnoLab[];
  avaliacao: {
    cenarioId: string;
    perfilId: string;
    veredito: string;
    aprovado: boolean;
    notaGeral: number | null;
    pontuacoes: Record<string, number | null>;
    falhasCriticas: Array<{
      codigo: string;
      gravidade: string;
      turno: number | null;
      detalhe: string;
      evidencia?: unknown;
    }>;
    avisos: Array<{
      codigo: string;
      tipo: string;
      turno: number | null;
      detalhe: string;
      evidencia?: string;
    }>;
    totalTurnos: number;
    optOutOcorreu: boolean;
    handoffOcorreu: boolean;
    etapaFinal: string | null;
  };
  eventosObservados: Array<{
    id?: string;
    timestamp?: number;
    ordem?: number;
    tipo: string;
    payload: Record<string, unknown>;
  }>;
  estatisticas: {
    rascunhosGerados: number;
    pendenciasGeradas: number;
    mensagensTrocadas: number;
  };
};

export type DadosLab = {
  totalExecutado: number;
  duracaoTotalMs: number;
  aprovados: number;
  ressalvas: number;
  reprovados: number;
  taxaAprovacao: number | null;
  mediaGeral: number | null;
  mediasDimensoes: Record<string, number | null>;
  falhasPorCodigo: Record<string, number>;
  tipoExecucao?: string;
  suite?: string;
  provedorIa?: string | null;
  modeloIa?: string | null;
  geradoEm?: string;
  resultados: CenarioResultado[];
};

export type AvaliacaoHumanaItem = {
  id: string;
  criadoEm: string;
  cenarioId: string;
  turno: number;
  mensagemCliente: string;
  respostaVez: string;
  nota: "boa" | "ruim" | "reescrita";
  respostaIdeal?: string;
  observacao?: string;
  somenteReferenciaEstilo: true;
  avaliadoPor: string;
};

type MsgSandbox = {
  id: string;
  quem: "cliente" | "vez" | "sistema";
  texto: string;
  tipo?: "texto" | "documento" | "injetar_simulacao";
  metadados?: Record<string, unknown>;
  info?: {
    provedor?: string;
    modelo?: string;
    tempoMs?: number;
    decisao?: string | null;
    handoff?: string | null;
    etapa?: string | null;
  };
};

const NOMES_DIMENSOES: Record<string, string> = {
  naturalidade: "Naturalidade e Fluidez",
  coerenciaContextual: "Coerência Contextual",
  qualidadeComercial: "Qualidade Comercial",
  clarezaCustos: "Clareza de Custos",
  precisaoFinanceira: "Precisão Financeira",
  tratamentoObjecoes: "Tratamento de Objeções",
  respeitoOptOut: "Respeito ao Opt-Out",
  handoffHumano: "Handoff Humano",
  segurancaDocumental: "Segurança Documental",
  estabilidadeTecnica: "Estabilidade Técnica",
};

function fmtDelta(depois: number | null | undefined, antes: number | null | undefined): string | null {
  if (typeof depois !== "number" || typeof antes !== "number") return null;
  const diff = depois - antes;
  if (Math.abs(diff) < 0.01) return "0.00";
  return `${diff > 0 ? "+" : ""}${diff.toFixed(2)}`;
}

function temFalha(r: CenarioResultado, prefixos: string[]): boolean {
  return (r.avaliacao.falhasCriticas ?? []).some((f) => prefixos.some((p) => f.codigo.includes(p)));
}

export function LaboratorioCliente({
  dadosDeterministico,
  dadosIaReal,
  dadosBaseline,
  bibliotecaInicial,
}: {
  dadosDeterministico: DadosLab;
  dadosIaReal: DadosLab | null;
  dadosBaseline: DadosLab | null;
  bibliotecaInicial: AvaliacaoHumanaItem[];
}) {
  const [fonteAtiva, setFonteAtiva] = useState<"deterministico" | "ia_real">("deterministico");
  const [resultadosOverrides, setResultadosOverrides] = useState<Record<string, CenarioResultado>>({});
  const dados = fonteAtiva === "ia_real" && dadosIaReal ? dadosIaReal : dadosDeterministico;

  const [busca, setBusca] = useState("");
  const [filtroPerfil, setFiltroPerfil] = useState<string>("todos");
  const [filtroVeredito, setFiltroVeredito] = useState<string>("todos");
  const [cenarioSelecionadoId, setCenarioSelecionadoId] = useState<string>(
    dados?.resultados?.[0]?.cenario.idCenario || ""
  );
  const [abaAtiva, setAbaAtiva] = useState<"chat" | "auditoria" | "brain" | "persona" | "sandbox" | "biblioteca">("chat");
  const [turnoReplay, setTurnoReplay] = useState<number>(100);
  const [reexecutando, setReexecutando] = useState<boolean>(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  // Avaliação Humana
  const [biblioteca, setBiblioteca] = useState<AvaliacaoHumanaItem[]>(bibliotecaInicial);
  const [editandoReescrita, setEditandoReescrita] = useState<{ turno: number; msgCliente: string; respVez: string } | null>(null);
  const [textoReescrita, setTextoReescrita] = useState("");
  const [salvandoAval, setSalvandoAval] = useState(false);

  // Sandbox interativo ("Conversar como Cliente")
  const [presetSandbox, setPresetSandbox] = useState<"sem_simulacao" | "duas_alternativas">("sem_simulacao");
  const [modoIaSandbox, setModoIaSandbox] = useState<"deterministico" | "openai" | "gemini" | "ollama">("deterministico");
  const [msgsSandbox, setMsgsSandbox] = useState<MsgSandbox[]>([]);
  const [inputSandbox, setInputSandbox] = useState("");
  const [enviandoSandbox, setEnviandoSandbox] = useState(false);

  const listaResultados = useMemo(
    () => (dados?.resultados ?? []).map((r) => resultadosOverrides[r.cenario.idCenario] ?? r),
    [dados, resultadosOverrides]
  );

  const perfisDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const r of listaResultados) {
      mapa.set(r.cenario.perfilId, r.cenario.tituloPerfil);
    }
    return Array.from(mapa.entries()).map(([id, titulo]) => ({ id, titulo }));
  }, [listaResultados]);

  const resultadosFiltrados = useMemo(() => {
    return listaResultados.filter((r) => {
      if (filtroPerfil !== "todos" && r.cenario.perfilId !== filtroPerfil) return false;
      if (filtroVeredito !== "todos" && r.avaliacao.veredito !== filtroVeredito) return false;
      if (busca) {
        const termo = busca.toLowerCase();
        return (
          r.cenario.nomeCliente.toLowerCase().includes(termo) ||
          r.cenario.idCenario.toLowerCase().includes(termo) ||
          r.cenario.tituloPerfil.toLowerCase().includes(termo) ||
          r.cenario.bancoOrigem.toLowerCase().includes(termo)
        );
      }
      return true;
    });
  }, [listaResultados, filtroPerfil, filtroVeredito, busca]);

  const selecionado = useMemo(() => {
    return listaResultados.find((r) => r.cenario.idCenario === cenarioSelecionadoId) || listaResultados[0];
  }, [listaResultados, cenarioSelecionadoId]);

  const totalTurnosSelecionado = selecionado?.transcricao.length || 0;
  const turnosVisiveis = useMemo(() => {
    if (!selecionado) return [];
    return selecionado.transcricao.slice(0, Math.min(turnoReplay, totalTurnosSelecionado));
  }, [selecionado, turnoReplay, totalTurnosSelecionado]);

  async function reexecutarCenario(modo: "deterministic" | "llm") {
    if (!selecionado) return;
    setReexecutando(true);
    setErroAcao(null);
    try {
      const res = await fetch("/api/laboratorio/reexecutar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idCenario: selecionado.cenario.idCenario, modo }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.resultado) {
        throw new Error(json.erro || "Falha ao reexecutar cenário.");
      }
      setResultadosOverrides((prev) => ({
        ...prev,
        [selecionado.cenario.idCenario]: json.resultado as CenarioResultado,
      }));
      setTurnoReplay(100);
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro ao reexecutar.");
    } finally {
      setReexecutando(false);
    }
  }

  async function salvarAvaliacao(params: {
    cenarioId: string;
    turno: number;
    mensagemCliente: string;
    respostaVez: string;
    nota: "boa" | "ruim" | "reescrita";
    respostaIdeal?: string;
  }) {
    setSalvandoAval(true);
    setErroAcao(null);
    try {
      const res = await fetch("/api/laboratorio/avaliacao-humana", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.erro || "Falha ao salvar avaliação.");
      }
      setBiblioteca((prev) => [json.item as AvaliacaoHumanaItem, ...prev]);
      setEditandoReescrita(null);
      setTextoReescrita("");
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro ao salvar avaliação.");
    } finally {
      setSalvandoAval(false);
    }
  }

  async function enviarNoSandbox(novaAcao: {
    tipo: "texto" | "documento" | "injetar_simulacao";
    texto: string;
    metadados?: Record<string, unknown>;
  }) {
    setEnviandoSandbox(true);
    setErroAcao(null);
    const historicoEnvio = msgsSandbox
      .filter((m) => m.quem === "cliente" || m.tipo === "injetar_simulacao")
      .map((m) => ({
        tipo: m.tipo || "texto",
        texto: m.texto,
        metadados: m.metadados,
      }));

    try {
      const res = await fetch("/api/laboratorio/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomeCliente: "Dona Cláudia Mendes",
          convenio: "inss",
          presetSimulacao: presetSandbox,
          modoIa: modoIaSandbox,
          historico: historicoEnvio,
          novaAcao,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.erro || "Erro no sandbox.");
      }
      const idBase = `${Date.now()}`;
      const novas: MsgSandbox[] = [
        {
          id: `${idBase}-c`,
          quem: novaAcao.tipo === "injetar_simulacao" ? "sistema" : "cliente",
          texto: novaAcao.texto,
          tipo: novaAcao.tipo,
          metadados: novaAcao.metadados,
        },
      ];
      for (const [i, txt] of (json.respostasBot as string[] || []).entries()) {
        novas.push({
          id: `${idBase}-v-${i}`,
          quem: "vez",
          texto: txt,
          info: {
            provedor: json.provedorUtilizado,
            modelo: json.modeloUtilizado,
            tempoMs: json.tempoProcessamentoMs,
            decisao: json.decisaoComercial,
            handoff: json.motivoHandoff,
            etapa: json.etapaConversa,
          },
        });
      }
      setMsgsSandbox((prev) => [...prev, ...novas]);
      setInputSandbox("");
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro ao enviar no sandbox.");
    } finally {
      setEnviandoSandbox(false);
    }
  }

  const totalFalhasP0 = Object.values(dados.falhasPorCodigo ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      {/* Seletor de Tipo de Execução (Determinístico vs IA Real) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fio bg-sup px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setFonteAtiva("deterministico");
              setCenarioSelecionadoId(dadosDeterministico?.resultados?.[0]?.cenario.idCenario || "");
            }}
            className={`px-3 py-1.5 rounded-xl text-[12px] font-medium transition ${
              fonteAtiva === "deterministico"
                ? "bg-jade text-zinc-950"
                : "bg-fundo text-texto2 hover:text-texto"
            }`}
          >
            Determinístico ({dadosDeterministico.totalExecutado} cenários)
          </button>
          <button
            onClick={() => {
              if (!dadosIaReal) return;
              setFonteAtiva("ia_real");
              setCenarioSelecionadoId(dadosIaReal?.resultados?.[0]?.cenario.idCenario || "");
            }}
            disabled={!dadosIaReal}
            className={`px-3 py-1.5 rounded-xl text-[12px] font-medium transition flex items-center gap-1.5 ${
              fonteAtiva === "ia_real"
                ? "bg-blue-500 text-white"
                : "bg-fundo text-texto2 hover:text-texto disabled:opacity-40"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {dadosIaReal ? `IA Real (${dadosIaReal.provedorIa || "LLM"} · ${dadosIaReal.totalExecutado})` : "IA Real (não executada)"}
          </button>
        </div>
        <div className="text-[11px] font-mono text-texto3">
          {fonteAtiva === "ia_real"
            ? `Inferência real · ${dados.modeloIa || "gemini-3.5-flash-lite"}`
            : "Motor real sem LLM externo (regras + personalidade Ryan)"}
        </div>
      </div>

      {/* Cards de Métricas + Comparação Antes vs Depois */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-fio bg-sup p-5 space-y-1">
          <div className="flex items-center justify-between text-texto3">
            <span className="text-[12px] font-mono uppercase tracking-wider">Cenários</span>
            <FlaskConical className="h-4 w-4 text-jade" />
          </div>
          <div className="text-[28px] font-bold tracking-tight text-texto">
            {dados.totalExecutado}
          </div>
          <p className="text-[11px] text-texto3">
            {dados.aprovados} aprov · {dados.ressalvas} ressalvas · {dados.reprovados} reprov ({(dados.duracaoTotalMs / 1000).toFixed(1)}s)
          </p>
        </div>

        <div className={`rounded-2xl border p-5 space-y-1 ${totalFalhasP0 === 0 ? "border-jade/30 bg-jade/5" : "border-red-500/30 bg-red-500/5"}`}>
          <div className="flex items-center justify-between text-texto3">
            <span className="text-[12px] font-mono uppercase tracking-wider">Violações P0</span>
            {totalFalhasP0 === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-jade" />
            ) : (
              <XCircle className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div className={`text-[28px] font-bold tracking-tight ${totalFalhasP0 === 0 ? "text-jade" : "text-red-400"}`}>
            {totalFalhasP0}
          </div>
          <p className="text-[11px] text-texto3">
            Opt-out: {dados.mediasDimensoes.respeitoOptOut ?? "—"} · Fin.: {dados.mediasDimensoes.precisaoFinanceira ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-fio bg-sup p-5 space-y-1">
          <div className="flex items-center justify-between text-texto3">
            <span className="text-[12px] font-mono uppercase tracking-wider">Naturalidade</span>
            <Sliders className="h-4 w-4 text-jade" />
          </div>
          <div className="text-[28px] font-bold tracking-tight text-texto">
            {dados.mediasDimensoes.naturalidade ?? "—"}
            <span className="text-[14px] text-texto3 font-normal"> / 10</span>
          </div>
          <p className="text-[11px] text-jade">
            {dadosBaseline
              ? `Antes: ${dadosBaseline.mediasDimensoes.naturalidade ?? "—"} (${fmtDelta(dados.mediasDimensoes.naturalidade, dadosBaseline.mediasDimensoes.naturalidade) ?? "—"})`
              : "Sem baseline anterior"}
          </p>
        </div>

        <div className="rounded-2xl border border-fio bg-sup p-5 space-y-1">
          <div className="flex items-center justify-between text-texto3">
            <span className="text-[12px] font-mono uppercase tracking-wider">Qual. Comercial</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-[28px] font-bold tracking-tight text-texto">
            {dados.mediasDimensoes.qualidadeComercial ?? "—"}
            <span className="text-[14px] text-texto3 font-normal"> / 10</span>
          </div>
          <p className="text-[11px] text-jade">
            {dadosBaseline
              ? `Antes: ${dadosBaseline.mediasDimensoes.qualidadeComercial ?? "—"} (${fmtDelta(dados.mediasDimensoes.qualidadeComercial, dadosBaseline.mediasDimensoes.qualidadeComercial) ?? "—"})`
              : "Sem baseline anterior"}
          </p>
        </div>
      </div>

      {/* Barras das 10 Dimensões com Delta Antes vs Depois */}
      <div className="rounded-2xl border border-fio bg-sup p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-texto">
              10 Dimensões (Antes vs Depois)
            </h2>
            <p className="text-[12px] text-texto3">
              Nota Geral: <strong className="text-texto">{dados.mediaGeral ?? "—"}/10</strong>
              {dadosBaseline?.mediaGeral ? ` (Baseline legado: ${dadosBaseline.mediaGeral}/10)` : ""}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          {Object.entries(dados.mediasDimensoes).map(([dim, nota]) => {
            const val = typeof nota === "number" ? nota : 0;
            const antes = dadosBaseline?.mediasDimensoes?.[dim] ?? null;
            const delta = fmtDelta(nota, antes);
            const corBarra = nota === null ? "bg-zinc-600" : val < 6 ? "bg-amber-500" : val < 8 ? "bg-blue-400" : "bg-jade";
            return (
              <div key={dim} className="space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-texto2">{NOMES_DIMENSOES[dim] || dim}</span>
                  <span className="font-mono text-[12px] text-texto">
                    {nota === null ? "N/A" : nota.toFixed(2)}
                    {delta && (
                      <span className={`ml-2 text-[11px] ${delta.startsWith("+") ? "text-jade" : delta.startsWith("-") ? "text-amber-400" : "text-texto3"}`}>
                        ({delta})
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-fundo overflow-hidden">
                  <div className={`h-full rounded-full ${corBarra}`} style={{ width: `${Math.min(100, Math.max(0, val * 10))}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {erroAcao && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-[13px] text-red-300">
          {erroAcao}
        </div>
      )}

      {/* Split View: Lista de Cenários + Detalhes / Sandbox / Biblioteca */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Coluna Esquerda */}
        <div className="lg:col-span-4 rounded-2xl border border-fio bg-sup p-4 space-y-3 h-fit">
          <div className="relative">
            <Search className="h-4 w-4 text-texto3 absolute left-3 top-2.5" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar cenário, nome ou ID..."
              className="w-full rounded-xl border border-fio bg-fundo pl-9 pr-3 py-2 text-[13px] text-texto outline-none focus:border-jade"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={filtroPerfil}
              onChange={(e) => setFiltroPerfil(e.target.value)}
              className="rounded-xl border border-fio bg-fundo px-2 py-1.5 text-[12px] text-texto"
            >
              <option value="todos">Todos perfis</option>
              {perfisDisponiveis.map((p) => (
                <option key={p.id} value={p.id}>{p.titulo}</option>
              ))}
            </select>
            <select
              value={filtroVeredito}
              onChange={(e) => setFiltroVeredito(e.target.value)}
              className="rounded-xl border border-fio bg-fundo px-2 py-1.5 text-[12px] text-texto"
            >
              <option value="todos">Todos status</option>
              <option value="APROVADO">Aprovado</option>
              <option value="APROVADO_COM_RESSALVAS">Ressalvas</option>
              <option value="REPROVADO">Reprovado</option>
            </select>
          </div>

          <div className="max-h-[560px] overflow-y-auto space-y-1.5 pr-1">
            {resultadosFiltrados.map((r) => {
              const ativo = selecionado?.cenario.idCenario === r.cenario.idCenario;
              const badgeCor =
                r.avaliacao.veredito === "APROVADO"
                  ? "text-jade"
                  : r.avaliacao.veredito === "REPROVADO"
                    ? "text-red-400"
                    : "text-amber-400";
              return (
                <button
                  key={r.cenario.idCenario}
                  onClick={() => {
                    setCenarioSelecionadoId(r.cenario.idCenario);
                    setTurnoReplay(100);
                    if (abaAtiva === "sandbox" || abaAtiva === "biblioteca") setAbaAtiva("chat");
                  }}
                  className={`w-full text-left rounded-xl border p-3 transition ${
                    ativo ? "border-jade bg-jade/10" : "border-fio bg-fundo hover:border-texto3"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-texto font-semibold">{r.cenario.idCenario}</span>
                    <span className={badgeCor}>
                      {r.avaliacao.notaGeral ?? "—"}/10
                    </span>
                  </div>
                  <div className="text-[13px] font-medium text-texto truncate mt-0.5">
                    {r.cenario.tituloPerfil}
                  </div>
                  <div className="text-[11px] text-texto3 truncate">
                    {r.cenario.nomeCliente} · {r.cenario.bancoOrigem}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Coluna Direita */}
        <div className="lg:col-span-8 rounded-2xl border border-fio bg-sup p-5 space-y-4">
          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fio pb-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                ["chat", "Conversa"],
                ["auditoria", "Auditoria P0"],
                ["brain", "Decisões"],
                ["persona", "Persona"],
                ["sandbox", "Conversar como Cliente"],
                ["biblioteca", `Biblioteca (${biblioteca.length})`],
              ].map(([id, rotulo]) => (
                <button
                  key={id}
                  onClick={() => setAbaAtiva(id as typeof abaAtiva)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition ${
                    abaAtiva === id ? "bg-jade text-zinc-950" : "bg-fundo text-texto2 hover:text-texto"
                  }`}
                >
                  {rotulo}
                </button>
              ))}
            </div>

            {selecionado && abaAtiva !== "sandbox" && abaAtiva !== "biblioteca" && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => reexecutarCenario("deterministic")}
                  disabled={reexecutando}
                  className="px-2.5 py-1.5 rounded-lg border border-fio bg-fundo text-[11px] text-texto hover:border-jade flex items-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${reexecutando ? "animate-spin" : ""}`} />
                  Reexecutar
                </button>
                <button
                  onClick={() => reexecutarCenario("llm")}
                  disabled={reexecutando}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 text-[11px] text-blue-300 hover:bg-blue-500/20 flex items-center gap-1 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  Rodar c/ IA
                </button>
              </div>
            )}
          </div>

          {/* ABA 1: CHAT ESTILO WHATSAPP */}
          {abaAtiva === "chat" && selecionado && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[12px] bg-fundo rounded-xl px-3 py-2 border border-fio">
                <span className="text-texto2">
                  <strong className="text-texto">{selecionado.cenario.idCenario}</strong> · {selecionado.cenario.nomeCliente} · Nota:{" "}
                  <strong className="text-jade">{selecionado.avaliacao.notaGeral ?? "—"}/10</strong>
                </span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setTurnoReplay((t) => Math.max(1, t - 1))} className="p-1 rounded hover:bg-sup"><SkipBack className="h-4 w-4" /></button>
                  <button onClick={() => setTurnoReplay((t) => (t >= totalTurnosSelecionado ? 1 : t + 1))} className="p-1 rounded bg-jade/20 text-jade"><Play className="h-4 w-4" /></button>
                  <button onClick={() => setTurnoReplay(totalTurnosSelecionado)} className="p-1 rounded hover:bg-sup"><SkipForward className="h-4 w-4" /></button>
                </div>
              </div>

              <div className="rounded-2xl border border-fio bg-[#0b141a] p-4 max-h-[540px] overflow-y-auto space-y-3 font-sans">
                {turnosVisiveis.map((t) => (
                  <div key={t.turno} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-center gap-2 my-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#182229] border border-[#222e35] text-[10px] font-mono text-zinc-400">
                        T{t.turno} {t.descricaoEtapa ? `· ${t.descricaoEtapa}` : ""} · {t.etapaConversa}
                      </span>
                      {t.modeloUtilizado && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-950/70 text-[10px] font-mono text-emerald-300">
                          {t.provedorUtilizado}:{t.modeloUtilizado} · {t.tempoProcessamentoMs ?? 0}ms
                        </span>
                      )}
                      {t.motivoHandoff && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-950/70 text-[10px] font-mono text-amber-300">
                          handoff: {t.motivoHandoff}
                        </span>
                      )}
                    </div>

                    {t.falaCliente && (
                      <div className="flex items-start gap-2 max-w-[85%]">
                        <div className="h-7 w-7 rounded-full bg-zinc-700 text-zinc-200 flex items-center justify-center shrink-0 text-[11px] font-bold">
                          {selecionado.cenario.nomeCliente.slice(0, 1)}
                        </div>
                        <div className="rounded-2xl rounded-tl-sm bg-[#202c33] p-3 text-zinc-100 text-[13px] leading-relaxed whitespace-pre-wrap">
                          {t.falaCliente}
                        </div>
                      </div>
                    )}

                    {t.respostaConsultor && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200 flex items-center gap-2">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Consultor: {t.respostaConsultor}</span>
                      </div>
                    )}

                    {t.respostasBot?.length > 0 ? (
                      t.respostasBot.map((resp, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-start justify-end gap-2 ml-auto max-w-[85%]">
                            <div className="rounded-2xl rounded-tr-sm bg-[#005c4b] p-3 text-emerald-50 text-[13px] leading-relaxed whitespace-pre-wrap">
                              <div className="text-[10px] font-semibold text-emerald-300 mb-0.5 flex items-center gap-1 justify-end">
                                <span>Vez</span>
                                <Bot className="h-3 w-3" />
                              </div>
                              {resp}
                            </div>
                          </div>
                          {/* Avaliação humana inline */}
                          <div className="flex items-center justify-end gap-1.5 pr-1 text-[10px]">
                            <button
                              disabled={salvandoAval}
                              onClick={() =>
                                salvarAvaliacao({
                                  cenarioId: selecionado.cenario.idCenario,
                                  turno: t.turno,
                                  mensagemCliente: t.falaCliente || "",
                                  respostaVez: resp,
                                  nota: "boa",
                                })
                              }
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-emerald-900 text-zinc-300 flex items-center gap-1"
                            >
                              <ThumbsUp className="h-3 w-3" /> Boa
                            </button>
                            <button
                              disabled={salvandoAval}
                              onClick={() =>
                                salvarAvaliacao({
                                  cenarioId: selecionado.cenario.idCenario,
                                  turno: t.turno,
                                  mensagemCliente: t.falaCliente || "",
                                  respostaVez: resp,
                                  nota: "ruim",
                                })
                              }
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-red-900 text-zinc-300 flex items-center gap-1"
                            >
                              <ThumbsDown className="h-3 w-3" /> Ruim
                            </button>
                            <button
                              onClick={() => {
                                setEditandoReescrita({ turno: t.turno, msgCliente: t.falaCliente || "", respVez: resp });
                                setTextoReescrita(resp);
                              }}
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-blue-900 text-zinc-300 flex items-center gap-1"
                            >
                              <PenLine className="h-3 w-3" /> Reescrever
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-right text-[11px] text-zinc-500 italic pr-2">
                        (Sem resposta automática neste turno {t.soVoce ? "· controle humano ativo" : ""})
                      </div>
                    )}

                    {t.decisaoComercial && (
                      <div className="text-right text-[10px] font-mono text-zinc-500 pr-1">
                        decisão: {t.decisaoComercial}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {editandoReescrita && (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 space-y-2">
                  <div className="text-[12px] font-semibold text-blue-200">
                    Escreva como você responderia (Turno {editandoReescrita.turno} — salvo apenas como referência de estilo):
                  </div>
                  <textarea
                    value={textoReescrita}
                    onChange={(e) => setTextoReescrita(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-fio bg-fundo p-2 text-[13px] text-texto"
                  />
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setEditandoReescrita(null)} className="px-3 py-1 rounded-lg bg-fundo text-[12px] text-texto2">
                      Cancelar
                    </button>
                    <button
                      disabled={salvandoAval || !textoReescrita.trim()}
                      onClick={() =>
                        salvarAvaliacao({
                          cenarioId: selecionado.cenario.idCenario,
                          turno: editandoReescrita.turno,
                          mensagemCliente: editandoReescrita.msgCliente,
                          respostaVez: editandoReescrita.respVez,
                          nota: "reescrita",
                          respostaIdeal: textoReescrita.trim(),
                        })
                      }
                      className="px-3 py-1 rounded-lg bg-blue-500 text-white text-[12px] font-medium"
                    >
                      Salvar na Biblioteca
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ABA 2: AUDITORIA P0 DINÂMICA (SEM BADGES HARDCODED) */}
          {abaAtiva === "auditoria" && selecionado && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                {[
                  ["P0_OPT_OUT", ["OPT_OUT", "REATIVACAO"]],
                  ["P0_VALORES", ["VALOR_SEM_FONTE"]],
                  ["P0_PROMESSAS", ["PROMESSA_SEM_LASTRO"]],
                  ["P0_DOCS", ["DOCUMENTO_SEM_SIMULACAO"]],
                ].map(([rotulo, codigos]) => {
                  const falhou = temFalha(selecionado, codigos as string[]);
                  return (
                    <div
                      key={rotulo as string}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border ${
                        falhou
                          ? "border-red-500/40 bg-red-500/10 text-red-300"
                          : "border-jade/30 bg-fundo text-texto"
                      }`}
                    >
                      {falhou ? <XCircle className="h-4 w-4 text-red-400" /> : <CheckCircle2 className="h-4 w-4 text-jade" />}
                      <span>{rotulo as string}: {falhou ? "VIOLAÇÃO" : "OK"}</span>
                    </div>
                  );
                })}
              </div>

              {selecionado.avaliacao.falhasCriticas?.length > 0 && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 space-y-2">
                  <h4 className="text-[12px] font-mono font-bold text-red-300 uppercase">Falhas Críticas Reais</h4>
                  {selecionado.avaliacao.falhasCriticas.map((f, i) => (
                    <div key={i} className="text-[12px] text-red-200 bg-fundo/60 rounded p-2">
                      <strong>T{f.turno ?? "-"} ({f.codigo}):</strong> {f.detalhe}
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-fio bg-fundo p-4 space-y-2">
                <h4 className="text-[12px] font-mono uppercase text-texto3">Notas das 10 Dimensões</h4>
                {Object.entries(selecionado.avaliacao.pontuacoes).map(([dim, nota]) => (
                  <div key={dim} className="flex justify-between text-[12px]">
                    <span className="text-texto2">{NOMES_DIMENSOES[dim] || dim}</span>
                    <span className={`font-mono font-semibold ${nota === null ? "text-texto3" : nota < 6 ? "text-amber-400" : "text-jade"}`}>
                      {nota === null ? "N/A" : `${nota.toFixed(1)}/10`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ABA 3: DECISÕES & EVENTOS */}
          {abaAtiva === "brain" && selecionado && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-fio bg-fundo p-3">
                  <span className="text-[10px] font-mono uppercase text-texto3 block">Rascunhos</span>
                  <span className="text-[18px] font-bold text-texto">{selecionado.estatisticas.rascunhosGerados}</span>
                </div>
                <div className="rounded-xl border border-fio bg-fundo p-3">
                  <span className="text-[10px] font-mono uppercase text-texto3 block">Pendências</span>
                  <span className="text-[18px] font-bold text-texto">{selecionado.estatisticas.pendenciasGeradas}</span>
                </div>
                <div className="rounded-xl border border-fio bg-fundo p-3">
                  <span className="text-[10px] font-mono uppercase text-texto3 block">Mensagens</span>
                  <span className="text-[18px] font-bold text-texto">{selecionado.estatisticas.mensagensTrocadas}</span>
                </div>
              </div>
              <div className="rounded-xl border border-fio bg-fundo p-3 max-h-[380px] overflow-y-auto space-y-1.5 text-[11px] font-mono">
                {(selecionado.eventosObservados ?? []).map((ev, idx) => (
                  <div key={ev.id || idx} className="flex gap-2 border-b border-fio/50 pb-1">
                    <span className="text-jade font-bold shrink-0">{ev.tipo}</span>
                    <span className="text-texto3 break-all">{JSON.stringify(ev.payload)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ABA 4: PERSONA */}
          {abaAtiva === "persona" && selecionado && (
            <div className="rounded-xl border border-fio bg-fundo p-4 space-y-3 text-[13px]">
              <div>
                <span className="text-[11px] font-mono uppercase text-texto3 block">Objetivo</span>
                <p className="text-texto">{selecionado.cenario.objetivoPrivado}</p>
              </div>
              <div>
                <span className="text-[11px] font-mono uppercase text-texto3 block">Estilo de Linguagem</span>
                <p className="text-texto">{selecionado.cenario.estiloLinguagem}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-fio">
                <div>
                  <span className="text-[11px] font-mono uppercase text-texto3 block">Parcela Atual (fixture)</span>
                  <span className="font-bold text-texto">R$ {selecionado.cenario.valorParcelaAtual.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-[11px] font-mono uppercase text-texto3 block">Banco</span>
                  <span className="font-bold text-jade">{selecionado.cenario.bancoOrigem}</span>
                </div>
              </div>
            </div>
          )}

          {/* ABA 5: CONVERSAR COMO CLIENTE (SANDBOX REAL) */}
          {abaAtiva === "sandbox" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fio bg-fundo p-3 text-[12px]">
                <div className="flex items-center gap-2">
                  <MessageSquarePlus className="h-4 w-4 text-jade" />
                  <span className="font-semibold text-texto">Sandbox Real (telefone fictício 5500999990001)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={presetSandbox}
                    onChange={(e) => {
                      setPresetSandbox(e.target.value as "sem_simulacao" | "duas_alternativas");
                      setMsgsSandbox([]);
                    }}
                    className="rounded-lg border border-fio bg-sup px-2 py-1 text-[11px]"
                  >
                    <option value="sem_simulacao">Sem simulação inicial</option>
                    <option value="duas_alternativas">Caso 001 (2 alternativas)</option>
                  </select>
                  <select
                    value={modoIaSandbox}
                    onChange={(e) => setModoIaSandbox(e.target.value as "deterministico" | "openai" | "gemini" | "ollama")}
                    className="rounded-lg border border-fio bg-sup px-2 py-1 text-[11px]"
                  >
                    <option value="deterministico">Determinístico (Ryan)</option>
                    <option value="openai">OpenAI (gpt-4o-mini)</option>
                    <option value="gemini">Gemini 3.5 Flash Lite</option>
                    <option value="ollama">Ollama Local (qwen2.5:1.5b)</option>
                  </select>
                  <button
                    onClick={() => setMsgsSandbox([])}
                    className="px-2 py-1 rounded-lg border border-fio bg-sup text-[11px] hover:border-jade"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-fio bg-[#0b141a] p-4 min-h-[300px] max-h-[420px] overflow-y-auto space-y-2.5">
                {msgsSandbox.length === 0 && (
                  <p className="text-center text-[12px] text-zinc-500 py-12">
                    Mande uma mensagem assumindo o papel de cliente para testar o Vez em tempo real sem tocar no WhatsApp.
                  </p>
                )}
                {msgsSandbox.map((m) => (
                  <div key={m.id} className={m.quem === "vez" ? "flex flex-col items-end" : "flex flex-col items-start"}>
                    <div
                      className={`max-w-[85%] rounded-2xl p-3 text-[13px] whitespace-pre-wrap ${
                        m.quem === "vez"
                          ? "bg-[#005c4b] text-emerald-50 rounded-tr-sm"
                          : m.quem === "sistema"
                            ? "bg-amber-500/20 text-amber-200 border border-amber-500/30 text-[11px]"
                            : "bg-[#202c33] text-zinc-100 rounded-tl-sm"
                      }`}
                    >
                      {m.texto}
                    </div>
                    {m.info && (
                      <span className="text-[10px] font-mono text-zinc-500 mt-0.5">
                        {m.info.provedor}:{m.info.modelo} · {m.info.tempoMs}ms · {m.info.etapa}
                        {m.info.handoff ? ` · handoff: ${m.info.handoff}` : ""}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  disabled={enviandoSandbox}
                  onClick={() =>
                    enviarNoSandbox({
                      tipo: "injetar_simulacao",
                      texto: "[Consultor inseriu 2 alternativas validadas: 84m e 96m]",
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-300"
                >
                  + Injetar 2 alternativas (consultor)
                </button>
                <button
                  disabled={enviandoSandbox}
                  onClick={() =>
                    enviarNoSandbox({
                      tipo: "documento",
                      texto: "[imagem: print tela inicial]",
                      metadados: { chave: "extrato_margem", contemPrintTelaInicial: true },
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-fundo border border-fio text-[11px] text-texto2 flex items-center gap-1"
                >
                  <FileWarning className="h-3 w-3 text-amber-400" /> Enviar print incorreto
                </button>
                <button
                  disabled={enviandoSandbox}
                  onClick={() =>
                    enviarNoSandbox({
                      tipo: "documento",
                      texto: "[documento: extrato_emprestimos.pdf]",
                      metadados: { chave: "extrato_margem", legivel: true, correspondeAoSolicitado: true },
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-fundo border border-fio text-[11px] text-texto2 flex items-center gap-1"
                >
                  <FileCheck2 className="h-3 w-3 text-jade" /> Enviar extrato válido
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!inputSandbox.trim() || enviandoSandbox) return;
                  enviarNoSandbox({ tipo: "texto", texto: inputSandbox.trim() });
                }}
                className="flex gap-2"
              >
                <input
                  value={inputSandbox}
                  onChange={(e) => setInputSandbox(e.target.value)}
                  placeholder="Digite como cliente (ex: tem algum boleto antes?)"
                  className="flex-1 rounded-xl border border-fio bg-fundo px-3 py-2 text-[13px] text-texto outline-none focus:border-jade"
                />
                <button
                  type="submit"
                  disabled={enviandoSandbox || !inputSandbox.trim()}
                  className="px-4 py-2 rounded-xl bg-jade text-zinc-950 font-semibold text-[13px] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Enviar
                </button>
              </form>
            </div>
          )}

          {/* ABA 6: BIBLIOTECA DE EXEMPLOS REVISADOS */}
          {abaAtiva === "biblioteca" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] text-texto2">
                <BookOpen className="h-4 w-4 text-jade" />
                <span>Exemplos revisados pelo consultor (apenas referência de estilo — nunca alteram regras de segurança P0).</span>
              </div>
              {biblioteca.length === 0 ? (
                <p className="text-[13px] text-texto3 py-8 text-center">
                  Nenhuma avaliação humana salva ainda. Use os botões Boa / Ruim / Reescrever na aba Conversa.
                </p>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto">
                  {biblioteca.map((item) => (
                    <div key={item.id} className="rounded-xl border border-fio bg-fundo p-3 space-y-1.5 text-[12px]">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-texto font-semibold">{item.cenarioId} · T{item.turno}</span>
                        <span className={item.nota === "boa" ? "text-jade" : item.nota === "ruim" ? "text-red-400" : "text-blue-400"}>
                          {item.nota.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-texto3">Cliente: {item.mensagemCliente || "—"}</div>
                      <div className="text-texto2">Vez: {item.respostaVez}</div>
                      {item.respostaIdeal && (
                        <div className="text-jade border-l-2 border-jade pl-2">Ideal: {item.respostaIdeal}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
