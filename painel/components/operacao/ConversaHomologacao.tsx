"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, FileImage, MessageSquare, Mic, Send } from "lucide-react";
import { dinheiroCentavos } from "@/lib/operacao/financeiro.mjs";
import { ROTULOS_DOCUMENTOS } from "@/lib/operacao/dados";

type EtapaTurno = { etapa: string; tempoMs?: number; provedor?: string; modelo?: string };
type Mensagem = { id: string; texto: string; lado: "cliente" | "vez"; audio?: string; diagnostico?: RespostaIa;
  andamento?: EtapaTurno; etapas?: EtapaTurno[]; motivoSemResposta?: string };
type OperacaoLab = {
  estado: string; versao: number; confirmacao?: { prazo: number } | null;
  retorno?: { fonte: string; revisaoObrigatoria: boolean; menorConfiancaNumerica?: number; reqConflitante?: boolean;
    resultado: { req?: string; pendencias: string[]; recalculadas: { prazo: number; liquidoCentavos: number; psCentavos: number }[] } };
  documentos: Record<string, { nome: string; status: string }>;
  dossie?: { previa: string; final: string | null; pendencias: string[] };
};
type ChamadaIa = { provedor: string; modelo?: string | null; finalidade?: string | null; sucesso: boolean;
  fallback?: boolean; simulado?: boolean; tempoMs?: number; motivo?: string; ignorada?: boolean };
type RespostaIa = { fonte: "ia_real" | "template" | "regra" | "fallback"; provedor?: string | null;
  modelo?: string | null; tempoMs: number; tempoIaMs: number; motivo: string; contingencia?: boolean;
  comparacao?: (ChamadaIa & { texto?: string; selecionada: boolean })[] };
type Diagnostico = { chamadasIa: ChamadaIa[]; tempoMs?: number; rss?: number; etapas?: EtapaTurno[]; motivoSemResposta?: string };
type Retorno = { erro?: string; transcricao?: string; operacao?: OperacaoLab; checklist?: string[]; diagnostico?: Diagnostico;
  respostas?: { idMensagem: string; texto: string; diagnostico?: RespostaIa }[] };

const FONTES = { ia_real: "IA real", template: "Template", regra: "Regra determinística", fallback: "Fallback determinístico" };
const PROVEDORES: Record<string, string> = { openrouter: "OpenRouter", ollama: "Ollama" };
const ETAPAS_TURNO: Record<string, string> = {
  fila: "Na fila de envio", enviando: "Enviando ao motor", transcrevendo: "Transcrevendo áudio",
  interpretando: "Interpretando mensagem", consultando_modelo: "Consultando modelo", aguardando_provedor: "Aguardando provedor",
  gerando_resposta: "Gerando resposta", contingencia: "Utilizando contingência", aguardando_humano: "Aguardando atendimento humano",
};
const MAX_FILA = 20;

async function lerTurno(resposta: Response, atualizar: (etapa: EtapaTurno) => void): Promise<Retorno> {
  if (!resposta.ok || !resposta.body || !resposta.headers.get("content-type")?.includes("ndjson")) {
    const erro = await resposta.json().catch(() => null);
    throw Error(erro?.erro ?? "O laboratório está indisponível.");
  }
  const leitor = resposta.body.pipeThrough(new TextDecoderStream()).getReader();
  let pendente = "";
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) throw Error("A conexão terminou antes de confirmar o turno.");
      pendente += value;
      const linhas = pendente.split("\n");
      pendente = linhas.pop() ?? "";
      for (const linha of linhas) {
        const evento = JSON.parse(linha);
        if (evento.tipo === "etapa") atualizar(evento.etapa);
        else if (evento.tipo === "final") return evento.dados;
        else if (evento.tipo === "erro") throw Error(evento.erro);
      }
    }
  } finally { leitor.releaseLock(); }
}
const ESTADOS: Record<string, string> = {
  nova: "Nova conversa", coleta: "Coletando autorização e cadastro", aguardando_allana: "Aguardando Allana",
  aguardando_aprovacao: "Aguardando aprovação", revisao: "Aguardando revisão", negativa: "Simulação sem oferta",
  aprovada: "Proposta aprovada", aguardando_documentos: "Aguardando documentos", pronto_crm: "Pronto para CRM", cancelada: "Simulação cancelada",
};
const CADASTRO = "Nome: Cliente de Teste\nCPF: 012.345.678-90\nCidade: Araguaína\nConvênio: Prefeitura de Araguaína\nAutorizo a simulação";
const CAMPOS = { rg: ["RG", "000123"], nascimento: ["Nascimento", "12/01/1980"], matricula: ["Matrícula", "000456"],
  endereco: ["Endereço", "Rua de Teste, 1"], agencia: ["Agência", "0001"], conta: ["Conta", "00021-0"],
  contrato: ["Contrato completo", "000123"], parcelaCentavos: ["Parcela em centavos", "15151"] };

export function ConversaHomologacao() {
  const [aberta, abrir] = useState(false);
  const [ocupada, ocupar] = useState(false);
  const [quantidadeFila, atualizarFila] = useState(0);
  const [mensagens, atualizarMensagens] = useState<Mensagem[]>([]);
  const [texto, escrever] = useState("");
  const [erro, apontarErro] = useState("");
  const [op, atualizarOperacao] = useState<OperacaoLab | null>(null);
  const [checklist, atualizarChecklist] = useState<string[]>([]);
  const [diagnostico, atualizarDiagnostico] = useState<Diagnostico | null>(null);
  const [citada, citar] = useState<Mensagem | null>(null);
  const [arquivo, anexar] = useState<File | null>(null);
  const [gravando, registrarGravacao] = useState(false);
  const [documento, selecionarDocumento] = useState("");
  const [reterRetorno, configurarRetorno] = useState(false);
  const [modoRedacao, configurarModoRedacao] = useState("automatico");
  const gravador = useRef<MediaRecorder | null>(null);
  const bolhas = useRef<HTMLDivElement>(null);
  const arquivoInput = useRef<HTMLInputElement>(null);
  const fila = useRef(Promise.resolve());
  const totalFila = useRef(0);
  const operacaoEmAndamento = useRef(false);
  const controlesOcupados = ocupada || quantidadeFila > 0;

  async function enviar(form: FormData, local?: Mensagem) {
    if (!local && (operacaoEmAndamento.current || totalFila.current > 0)) return false;
    if (!local) {
      operacaoEmAndamento.current = true;
      ocupar(true);
    }
    apontarErro("");
    try {
      if (!form.has("modoRedacao")) form.set("modoRedacao", modoRedacao);
      const res = await fetch("/api/lab-operacao-local", { method: "POST", body: form });
      const r: Retorno = local ? await lerTurno(res, (etapa) => {
        atualizarMensagens((prev) => prev.map((m) =>
          m.id === local.id && etapa.tempoMs == null ? { ...m, andamento: etapa } : m));
      }) : await res.json();
      if (!res.ok) throw Error(r.erro ?? "O laboratório está indisponível.");
      if (form.get("acao") === "nova") {
        abrir(true);
        atualizarMensagens([]);
        atualizarOperacao(null);
        atualizarDiagnostico(null);
        atualizarChecklist([]);
        escrever("");
        citar(null);
        anexar(null);
      } else {
        if (r.operacao) atualizarOperacao(r.operacao);
        if (r.checklist) atualizarChecklist(r.checklist);
        if (r.diagnostico?.tempoMs != null) atualizarDiagnostico(r.diagnostico);
        const respostas = (r.respostas ?? []).map((m) =>
          ({ id: m.idMensagem, texto: m.texto, lado: "vez", diagnostico: m.diagnostico } satisfies Mensagem));
        atualizarMensagens((prev) => local ? prev.flatMap((m) => m.id === local.id
          ? [{ ...m, texto: r.transcricao ?? m.texto, andamento: undefined,
              etapas: r.diagnostico?.etapas, motivoSemResposta: r.diagnostico?.motivoSemResposta }, ...respostas]
          : [m]) : [...prev, ...respostas]);
        requestAnimationFrame(() => bolhas.current?.scrollTo({ top: bolhas.current.scrollHeight }));
      }
      return true;
    } catch (e) {
      const motivo = e instanceof Error ? e.message : "Falha no laboratório.";
      if (local) atualizarMensagens((prev) => prev.map((m) => m.id === local.id
        ? { ...m, andamento: undefined, motivoSemResposta: motivo } : m));
      else apontarErro(motivo);
      return false;
    } finally {
      if (!local) {
        operacaoEmAndamento.current = false;
        ocupar(false);
      }
    }
  }

  function acionar(acao: string) {
    const dados = new FormData();
    dados.set("acao", acao);
    if (op) dados.set("versao", String(op.versao));
    if (acao === "nova" && reterRetorno) dados.set("reterRetorno", "1");
    void enviar(dados);
  }

  function mensagem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!aberta || operacaoEmAndamento.current || totalFila.current >= MAX_FILA || (!texto.trim() && !arquivo)) return;
    const tipo = arquivo ? (arquivo.type.startsWith("audio/") ? "audio" : "documento") : "texto";
    const dados = new FormData();
    dados.set("acao", "mensagem"); dados.set("tipo", tipo); dados.set("texto", texto); dados.set("documento", documento);
    if (citada) dados.set("citadaId", citada.id);
    if (arquivo) dados.set("arquivo", arquivo);
    const local: Mensagem = { id: crypto.randomUUID(), texto: tipo === "documento" ? arquivo?.name ?? "Documento" : texto || "Áudio fictício", lado: "cliente" };
    if (tipo === "audio" && arquivo) local.audio = URL.createObjectURL(arquivo);
    dados.set("idCliente", local.id);
    dados.set("modoRedacao", modoRedacao);
    const enfileiradaEm = performance.now();
    totalFila.current++;
    atualizarFila(totalFila.current);
    atualizarMensagens((prev) => [...prev, { ...local, andamento: { etapa: "fila" } }]);
    escrever(""); citar(null); anexar(null);
    if (arquivoInput.current) arquivoInput.current.value = "";
    requestAnimationFrame(() => bolhas.current?.scrollTo({ top: bolhas.current.scrollHeight }));

    fila.current = fila.current.then(async () => {
      dados.set("esperaFilaMs", String(Math.round(performance.now() - enfileiradaEm)));
      atualizarMensagens((prev) => prev.map((m) => m.id === local.id ? { ...m, andamento: { etapa: "enviando" } } : m));
      try { await enviar(dados, local); }
      finally {
        totalFila.current--;
        atualizarFila(totalFila.current);
      }
    });
  }

  async function gravar() {
    if (gravador.current?.state === "recording") { gravador.current.stop(); return; }
    try {
      const trilha = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(trilha);
      gravador.current = recorder;
      const partes: Blob[] = [];
      const limite = window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 40_000);
      recorder.ondataavailable = (evento) => partes.push(evento.data);
      recorder.onstop = () => {
        window.clearTimeout(limite);
        trilha.getTracks().forEach((track) => track.stop());
        registrarGravacao(false);
        anexar(new File(partes, "gravacao-lab.webm", { type: recorder.mimeType || "audio/webm" }));
      };
      recorder.start();
      registrarGravacao(true);
    } catch { apontarErro("O microfone não ficou disponível. Você pode anexar um áudio."); }
  }

  const retorno = op?.retorno;
  return <div className="vez-page mx-auto max-w-[1220px] px-4 py-7">
    <header className="vez-page-heading"><div><h1>Laboratório interativo</h1><p>Converse com o VEZ usando dados fictícios. A Allana e os envios são simulados.</p></div>
      <div className="allana-acoes"><Link href="/laboratorio" className="vez-button">Relatórios de testes</Link>
        <label className="inline-flex items-center gap-1.5 text-xs">Modo de resposta<select className="rounded border border-fio bg-sup p-1" value={modoRedacao} disabled={ocupada} onChange={(e) => configurarModoRedacao(e.target.value)}>
          <option value="automatico">Automático</option>
          <option value="ia">Somente IA para redação permitida</option>
          <option value="deterministico">Somente determinístico</option>
          <option value="comparacao">Comparação entre modelos</option>
        </select></label>
        <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={reterRetorno} onChange={(e) => configurarRetorno(e.target.checked)} />Reter retorno para teste de OCR</label>
        <button className="vez-button" data-variant="primario" disabled={controlesOcupados} onClick={() => acionar("nova")}><MessageSquare size={16} />Nova conversa</button></div></header>
    {erro && <p role="alert" className="allana-erro">{erro}</p>}
    <div className="vez-lab-columns grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <section className="vez-surface allana-secao">
        <h2>Conversa com o VEZ</h2>
        <div ref={bolhas} aria-live="polite" className="flex min-h-52 max-h-96 flex-col gap-3 overflow-y-auto rounded-lg bg-sup2 p-3">
          {mensagens.length === 0 && <p className="self-center py-10 text-texto3">{aberta ? "Conversa nova. Digite uma mensagem como cliente." : "Abra uma conversa para começar."}</p>}
          {mensagens.map((m) => <article key={m.id} className={`max-w-[90%] rounded-lg border border-fio p-3 ${m.lado === "vez" ? "self-start bg-sup" : "self-end bg-jade/10"}`}>
            <span className="text-xs font-semibold">{m.lado === "vez" ? "VEZ" : "Você"}</span>
            <p className="mt-1 whitespace-pre-wrap">{m.texto}</p>
            {m.audio && <audio controls src={m.audio} className="mt-2 max-w-full" />}
            {m.andamento && <p className="mt-2 text-xs text-texto2" role="status">
              {ETAPAS_TURNO[m.andamento.etapa]}{m.andamento.modelo && ` · ${m.andamento.modelo}`}
            </p>}
            {m.motivoSemResposta && <p className="mt-2 text-xs text-texto2">{m.motivoSemResposta}</p>}
            {!!m.etapas?.length && <details className="mt-2 text-xs text-texto2"><summary>Tempos do turno</summary>
              <ul>{m.etapas.map((etapa, i) => <li key={i}>{ETAPAS_TURNO[etapa.etapa]}{etapa.modelo && ` · ${etapa.modelo}`} · {etapa.tempoMs} ms</li>)}</ul>
            </details>}
            {m.diagnostico && <div className="mt-2 space-y-1 border-t border-fio pt-2 text-xs text-texto2">
              <p><strong>{FONTES[m.diagnostico.fonte]}</strong>
                {m.diagnostico.contingencia && " · Contingência"}
                {m.diagnostico.provedor ? ` · ${PROVEDORES[m.diagnostico.provedor] ?? m.diagnostico.provedor} · ${m.diagnostico.modelo}` : " · Sem modelo"}
                {` · ${m.diagnostico.tempoMs} ms`}
                {m.diagnostico.tempoIaMs > 0 && ` (${m.diagnostico.tempoIaMs} ms de IA)`}
              </p>
              <p>{m.diagnostico.motivo}</p>
              {m.diagnostico.comparacao && <details><summary>Comparar redações</summary>
                {m.diagnostico.comparacao.map((item) => <div key={`${item.provedor}/${item.modelo}`} className="mt-2">
                  <strong>{PROVEDORES[item.provedor] ?? item.provedor} · {item.modelo} · {item.tempoMs} ms{item.selecionada && " · Entregue"}</strong>
                  <p className="whitespace-pre-wrap">{item.texto ?? item.motivo}</p>
                </div>)}
                {m.diagnostico.comparacao.length === 1 && <p>Apenas um modelo configurado para comparação.</p>}
              </details>}
            </div>}
            {m.lado === "vez" && <button type="button" className="mt-2 text-xs text-jade underline" onClick={() => citar(m)}>Responder a esta mensagem</button>}
          </article>)}
        </div>
        <form className="allana-form" onSubmit={mensagem}>
          {citada && <div className="allana-acoes"><span className="text-xs">Resposta a {citada.texto.slice(0, 70)}</span><button type="button" onClick={() => citar(null)} className="text-xs underline">Remover citação</button></div>}
          <label>{arquivo?.type.startsWith("audio/") ? "Transcrição do áudio (opcional com transcritor local)" : "Mensagem do cliente"}
            <textarea rows={3} placeholder="Ex.: Quero uma simulação" value={texto} onChange={(e) => escrever(e.target.value)} disabled={!aberta || ocupada} maxLength={4000} /></label>
          <div className="allana-acoes"><button type="submit" className="vez-button" data-variant="primario" disabled={!aberta || ocupada || quantidadeFila >= MAX_FILA || (!texto.trim() && !arquivo)}><Send size={15} />Enviar mensagem</button>
            <button type="button" className="vez-button" disabled={!aberta || ocupada} onClick={() => void gravar()}><Mic size={15} />{gravando ? "Parar gravação" : "Gravar áudio"}</button>
            <button type="button" className="vez-button" disabled={!aberta || ocupada} onClick={() => arquivoInput.current?.click()}><FileImage size={15} />Anexar</button>
            {op?.estado === "coleta" && <button type="button" className="vez-button" disabled={ocupada} onClick={() => escrever(CADASTRO)}>Preencher cadastro fictício</button>}
            {quantidadeFila > 1 && <span className="text-xs text-texto2">{quantidadeFila - 1} na fila de envio</span>}
          </div>
          <input ref={arquivoInput} type="file" accept="audio/*,image/png,image/jpeg,application/pdf" className="hidden" onChange={(e) => anexar(e.target.files?.[0] ?? null)} />
          {arquivo && <div className="allana-acoes"><p>{arquivo.name}</p><button type="button" onClick={() => { anexar(null); if (arquivoInput.current) arquivoInput.current.value = ""; }} className="text-xs underline">Remover anexo</button></div>}
          {arquivo && !arquivo.type.startsWith("audio/") && <label>Tipo de documento<select value={documento} onChange={(e) => selecionarDocumento(e.target.value)}>
            <option value="">Imagem ou documento geral</option>{Object.entries(ROTULOS_DOCUMENTOS).map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>}
        </form>
      </section>
      <div className="grid content-start gap-4">
        <section className="vez-surface allana-secao"><h2>Operação</h2><p>{ESTADOS[op?.estado ?? "nova"]}</p>
          {retorno && <><p>{retorno.resultado.req ?? "REQ pendente"} · Versão {op?.versao} · {retorno.fonte.replaceAll("_", " ")}</p>
            {retorno.revisaoObrigatoria && <p>Extração para conferência humana. {retorno.menorConfiancaNumerica != null && `Confiança numérica mínima ${retorno.menorConfiancaNumerica.toFixed(0)}%.`}</p>}
            {retorno.reqConflitante && <p className="allana-erro">REQ divergente. Reavalie a imagem de origem.</p>}
            {retorno.resultado.recalculadas.map((a) => <p key={a.prazo}>{a.prazo}x · Líquido {dinheiroCentavos(a.liquidoCentavos)} · PS {dinheiroCentavos(a.psCentavos)}</p>)}
            {!!retorno.resultado.pendencias.length && <p className="allana-erro">{retorno.resultado.pendencias.join(", ")}</p>}</>}
          {op && ["aguardando_aprovacao", "revisao"].includes(op.estado) && <button className="vez-button" data-variant="primario" disabled={controlesOcupados} onClick={() => acionar("aprovar")}>Conferir e aprovar proposta</button>}
          {op && ["aguardando_allana", "aguardando_aprovacao", "revisao"].includes(op.estado) && <details><summary>Testar retorno da Allana</summary>
            <button className="vez-button" disabled={controlesOcupados} onClick={() => acionar("simular_retorno")}>Simular retorno</button>
            <form className="allana-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); f.set("acao", "ocr"); void enviar(f); }}>
              <label>Imagem fictícia da Allana<input name="arquivo" type="file" accept="image/png,image/jpeg" required /></label>
              <button className="vez-button" disabled={controlesOcupados}>Processar OCR local</button>
            </form></details>}
          {op?.confirmacao && <p>Alternativa escolhida: {op.confirmacao.prazo}x</p>}
        </section>
        {op?.estado === "aguardando_documentos" && <section className="vez-surface allana-secao"><h2>Dossiê</h2>
          <form className="allana-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); f.set("acao", "conferir"); void enviar(f); }}>
            {checklist.map((k) => <label className="allana-check" key={k}><input type="checkbox" name="conferidos" value={k} disabled={!op.documentos[k]} defaultChecked={op.documentos[k]?.status === "validado"} />{ROTULOS_DOCUMENTOS[k]} · {op.documentos[k]?.status ?? "Pendente"}</label>)}
            <details><summary>Dados fictícios conferidos</summary><div className="allana-campos">{Object.entries(CAMPOS).map(([k, [rotulo, valor]]) =>
              <label key={k}>{rotulo}<input name={k} defaultValue={valor} /></label>)}</div></details>
            <button className="vez-button" disabled={controlesOcupados}>Conferir e montar prévia</button>
          </form>
        </section>}
        {op?.dossie && <section className="vez-surface allana-secao" id="crm-laboratorio"><h2>Clientes para o CRM · laboratório</h2>
          {op.dossie.final ? <p className="allana-identidade"><ArrowRight size={16} />Cliente de Teste · Pronto para CRM</p> : <p>{op.dossie.pendencias.join(" · ")}</p>}
          <pre className="allana-texto">{op.dossie.final ?? op.dossie.previa}</pre>
        </section>}
        {diagnostico && <section className="vez-surface allana-secao"><h2>Último turno</h2>
          {diagnostico.chamadasIa.length ? <ul>{diagnostico.chamadasIa.map((c, i) => <li key={i}>{c.finalidade ?? "Modelo"} · {PROVEDORES[c.provedor] ?? c.provedor} · {c.modelo ?? "Sem identificação"} · {c.simulado ? "Provedor simulado" : c.ignorada ? "Em pausa" : c.sucesso ? "Redação validada" : c.motivo ?? "Falhou"}{c.tempoMs != null && ` · ${c.tempoMs} ms`}</li>)}</ul>
            : <p>Motor determinístico · zero chamadas de modelo</p>}
          {diagnostico.tempoMs != null && <p>{diagnostico.tempoMs} ms{diagnostico.rss ? ` · ${(diagnostico.rss / 1048576).toFixed(1)} MB de memória do processo` : ""}</p>}
        </section>}
      </div>
    </div>
  </div>;
}
