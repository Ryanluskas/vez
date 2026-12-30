"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  CheckCircle2,
  Download,
  Heart,
  Layers,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Scale,
  Square,
  Star,
  Trash2,
  Upload,
  AlertTriangle,
  Cpu,
} from "lucide-react";

type ParametroModelo = {
  nome: "velocidade" | "expressividade" | "temperatura";
  rotulo: string;
  min: number;
  max: number;
  passo: number;
  padrao: number;
};

type VozModelo = { id: string; nome: string; genero: string; descricao: string };

type ModeloInfo = {
  id: string;
  nome: string;
  repositorio: string;
  suporta_ptbr: boolean;
  licenca_codigo: string;
  licenca_pesos: string;
  uso_comercial: string;
  disponivel: boolean;
  detalhe_status: string;
  carregado: boolean;
  parametros: ParametroModelo[];
  vozes: VozModelo[];
  classificacao_padrao: string;
  nota_licenca: string;
};

type PerfilMasculino = {
  id: string;
  nome: string;
  faixa_etaria: string;
  timbre: string;
  estilo: string;
  motor_preferencial: string;
  motor_efetivo: string;
  favorita: boolean;
  oficial: boolean;
  nota_sotaque?: string;
  mapeamentos: Record<string, { voz: string; velocidade?: number; expressividade?: number }>;
};

type ItemBiblioteca = {
  id: string;
  categoria: string;
  status: string;
  rotulo?: string | null;
  chave_frequente?: string | null;
  finalidade_comercial?: string | null;
  oficial?: boolean;
  texto: string;
  motor: string;
  motor_nome: string;
  licenca_codigo: string;
  licenca_pesos: string;
  uso_comercial: string;
  voz: string;
  perfil_id?: string | null;
  perfil_nome?: string | null;
  parametros?: Record<string, number>;
  duracao_seg: number;
  tempo_geracao_ms: number;
  rtf?: number;
  ram_pico_mb?: number;
  url_wav: string;
  url_ogg?: string | null;
  avaliacao_humana?: string | null;
  nota_humana_texto?: string | null;
  identificacao_sintetica?: boolean;
  avaliacao_tecnica?: {
    nota_tecnica: number | null;
    dsp?: {
      pico_dbfs?: number;
      rms_dbfs?: number;
      silencio_pct?: number;
      snr_estimado_db?: number;
      taxa_clipping_pct?: number;
      corte_inicio?: boolean;
      corte_fim?: boolean;
      variacao_timbre_cv?: number;
      waveform?: number[];
      defeitos?: string[];
    };
    stt?: {
      disponivel?: boolean;
      texto?: string;
      idioma?: string;
      wer?: number;
      correspondencia_pct?: number;
      numeros_ok?: boolean;
    } | null;
    tentativas?: Array<{
      tentativa: number;
      nota_tecnica: number;
      velocidade: number;
      expressividade?: number | null;
      defeitos: string[];
      ajuste_seguinte?: string;
    }>;
  };
};

type TextoTeste = { id: string; titulo: string; texto: string };

type SaudeVoz = {
  ok: boolean;
  offline?: boolean;
  erro?: string;
  motor_ativo?: string | null;
  motores_prontos?: string[];
  ram_processo_mb?: number;
  ram_sistema_livre_mb?: number;
  hardware?: {
    cpu_fisicos: number;
    cpu_logicos: number;
    avx: boolean;
    avx2: boolean;
    ram_total_gb: number;
    ram_livre_gb: number;
    cuda_disponivel: boolean;
    perfil_hardware: string;
    recomendacao: string;
  };
};

type Aba = "estudio" | "galeria" | "comparador" | "qualidade" | "biblioteca";

const FINALIDADES_COMERCIAIS = [
  { id: "apresentacao", titulo: "Apresentação" },
  { id: "explicacao_consultoria", titulo: "Explicação da consultoria" },
  { id: "solicitacao_simulacao", titulo: "Solicitação de simulação" },
  { id: "acompanhamento", titulo: "Acompanhamento" },
  { id: "explicacao_prazo", titulo: "Explicação de prazo" },
  { id: "duvidas_frequentes", titulo: "Dúvidas frequentes" },
  { id: "orientacao_documental", titulo: "Orientação documental" },
  { id: "tutorial_santander", titulo: "Tutorial Santander" },
  { id: "confirmacao_recebimento", titulo: "Confirmação de recebimento" },
  { id: "pos_venda", titulo: "Pós-venda" },
] as const;

type PainelQualidade = {
  resumo: {
    total_finalidades: number;
    oficiais_aprovadas: number;
    pendentes_aprovacao: number;
    faltam_gravar: number;
    sinteticos_rejeitados: number;
  };
  finalidades: Array<{
    id: string;
    titulo: string;
    descricao: string;
    status_cobertura: "oficial_aprovada" | "aprovada_sem_oficial" | "pendente_aprovacao" | "falta_gravar";
    oficial: ItemBiblioteca | null;
    originais_aprovados: number;
    originais_pendentes: number;
    originais: ItemBiblioteca[];
    sintetico_referencia: ItemBiblioteca | null;
    roteiro_sugerido: { finalidade: string; titulo: string; quando_usar: string; duracao_alvo_seg: number; roteiro: string } | null;
  }>;
  comparacao_3vias: Array<{
    finalidade: string;
    titulo: string;
    original: ItemBiblioteca | null;
    sintetico: ItemBiblioteca | null;
    whatsapp_ogg: {
      id: string | null;
      origem: string;
      url_ogg: string | null;
      metricas?: {
        delta_duracao_seg?: number;
        delta_pico_dbfs?: number;
        delta_rms_dbfs?: number;
        razao_compressao?: number;
        clipping_introduzido?: boolean;
        wav?: { pico_dbfs?: number; rms_dbfs?: number; bytes?: number; duracao_seg?: number; taxa_clipping_pct?: number };
        ogg?: { pico_dbfs?: number; rms_dbfs?: number; bytes?: number; duracao_seg?: number; taxa_clipping_pct?: number };
      } | null;
    } | null;
  }>;
  roteiros_necessarios: Array<{
    finalidade: string;
    titulo: string;
    quando_usar: string;
    duracao_alvo_seg: number;
    roteiro: string;
  }>;
};

const AVALIACOES_MANUAL: Array<{ id: string; rotulo: string; cor: string }> = [
  { id: "excelente", rotulo: "Excelente", cor: "border-jade/50 text-jade bg-jade/10" },
  { id: "natural", rotulo: "Natural", cor: "border-emerald-500/40 text-emerald-400 bg-emerald-500/10" },
  { id: "aceitavel", rotulo: "Aceitável", cor: "border-amber-500/40 text-amber-400 bg-amber-500/10" },
  { id: "robotico", rotulo: "Robótico", cor: "border-orange-500/40 text-orange-400 bg-orange-500/10" },
  { id: "rejeitado", rotulo: "Rejeitado", cor: "border-erro/40 text-erro bg-erro/10" },
];

function urlProxy(caminhoAudio: string | null | undefined) {
  if (!caminhoAudio) return "";
  return `/api/voz${caminhoAudio.startsWith("/") ? caminhoAudio : "/" + caminhoAudio}`;
}

function OndaSonora({ peaks, progresso = 0 }: { peaks?: number[]; progresso?: number }) {
  const barras = peaks && peaks.length > 0 ? peaks : Array.from({ length: 64 }, () => 0.12);
  return (
    <div className="flex h-16 items-center gap-[2px] rounded-xl border border-fio bg-fundo px-3 py-2" aria-label="Forma de onda do áudio">
      {barras.map((p, i) => {
        const pct = (i / Math.max(1, barras.length - 1)) * 100;
        const ativa = pct <= progresso;
        const h = Math.max(8, Math.round(p * 100));
        return (
          <div
            key={i}
            className={`flex-1 rounded-full transition-colors ${ativa ? "bg-jade" : "bg-texto3/35"}`}
            style={{ height: `${h}%` }}
          />
        );
      })}
    </div>
  );
}

function PlayerComOnda({
  item,
  onAvaliar,
  onDeletar,
  compacto = false,
}: {
  item: ItemBiblioteca;
  onAvaliar?: (id: string, av: string) => void;
  onDeletar?: (id: string) => void;
  compacto?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tocando, setTocando] = useState(false);
  const [progresso, setProgresso] = useState(0);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  return (
    <div className="rounded-xl border border-fio bg-sup p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-texto truncate">
              {item.rotulo || item.perfil_nome || item.voz}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-fio bg-sup2 text-texto2">
              {item.motor} · {item.voz}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-jade/30 bg-jade/10 text-jade">
              {item.licenca_codigo} / {item.licenca_pesos}
            </span>
            {item.avaliacao_humana && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sup2 text-texto font-medium uppercase">
                {item.avaliacao_humana}
              </span>
            )}
          </div>
          {!compacto && (
            <p className="mt-1 text-[12px] text-texto2 line-clamp-2">{item.texto}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-jade px-3 text-[12px] font-medium text-fundo hover:opacity-90 cursor-pointer"
          >
            {tocando ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
            {tocando ? "Pausar" : "Ouvir"}
          </button>
          <a
            href={urlProxy(item.url_wav)}
            download={`${item.id}.wav`}
            title="Baixar WAV"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-fio bg-sup2 text-texto2 hover:text-texto"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
          {item.url_ogg && (
            <a
              href={urlProxy(item.url_ogg)}
              download={`${item.id}.ogg`}
              title="Baixar OGG Opus (WhatsApp)"
              className="inline-flex h-8 items-center px-2 rounded-lg border border-fio bg-sup2 text-[10px] font-mono text-texto2 hover:text-texto"
            >
              OGG
            </a>
          )}
          {onDeletar && (
            <button
              type="button"
              onClick={() => onDeletar(item.id)}
              title="Remover"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-fio bg-sup2 text-texto3 hover:text-erro cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <audio
        ref={audioRef}
        src={urlProxy(item.url_wav)}
        preload="none"
        onPlay={() => setTocando(true)}
        onPause={() => setTocando(false)}
        onEnded={() => {
          setTocando(false);
          setProgresso(0);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) setProgresso((el.currentTime / el.duration) * 100);
        }}
      />

      <OndaSonora peaks={item.avaliacao_tecnica?.dsp?.waveform} progresso={progresso} />

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-texto3">
        <span>Duração: <b className="text-texto2">{item.duracao_seg}s</b></span>
        <span>Geração: <b className="text-texto2">{item.tempo_geracao_ms} ms</b></span>
        {item.rtf !== undefined && <span>RTF: <b className="text-texto2">{item.rtf}x</b></span>}
        {item.ram_pico_mb !== undefined && item.ram_pico_mb > 0 && (
          <span>RAM pico: <b className="text-texto2">{item.ram_pico_mb} MB</b></span>
        )}
        {item.avaliacao_tecnica?.nota_tecnica !== null && item.avaliacao_tecnica?.nota_tecnica !== undefined && (
          <span>Técnico (DSP+STT): <b className="text-jade">{item.avaliacao_tecnica.nota_tecnica}/10</b></span>
        )}
        {item.avaliacao_tecnica?.stt?.disponivel && (
          <span>Fidelidade STT: <b className="text-texto2">{item.avaliacao_tecnica.stt.correspondencia_pct}%</b></span>
        )}
      </div>

      {item.avaliacao_tecnica?.stt?.disponivel && item.avaliacao_tecnica.stt.texto && !compacto && (
        <div className="rounded-lg bg-fundo border border-fio px-3 py-2 text-[11px] text-texto2">
          <span className="font-mono text-texto3 mr-1.5">Transcrição STT (Whisper tiny):</span>
          &ldquo;{item.avaliacao_tecnica.stt.texto}&rdquo;
          {item.avaliacao_tecnica.stt.numeros_ok === false && (
            <span className="ml-2 text-erro font-medium">· Atenção: conferir pronúncia numérica</span>
          )}
        </div>
      )}

      {onAvaliar && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-fio/60">
          <span className="text-[11px] text-texto3 mr-1">Sua avaliação:</span>
          {AVALIACOES_MANUAL.map((av) => {
            const ativo = item.avaliacao_humana === av.id;
            return (
              <button
                key={av.id}
                type="button"
                onClick={() => onAvaliar(item.id, av.id)}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-medium transition-opacity cursor-pointer ${
                  ativo ? av.cor + " opacity-100 ring-1 ring-current" : "border-fio text-texto2 hover:text-texto opacity-80"
                }`}
              >
                {av.rotulo}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function VoiceStudioCliente() {
  const [aba, setAba] = useState<Aba>("estudio");
  const [saude, setSaude] = useState<SaudeVoz | null>(null);
  const [modelos, setModelos] = useState<ModeloInfo[]>([]);
  const [textosTeste, setTextosTeste] = useState<TextoTeste[]>([]);
  const [perfis, setPerfis] = useState<PerfilMasculino[]>([]);
  const [biblioteca, setBiblioteca] = useState<ItemBiblioteca[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  // Estúdio
  const [texto, setTexto] = useState(
    "Oi, boa tarde! Tudo bem? Aqui é o atendimento automatizado do Ryan, da Capital Cred. Queria te explicar rapidinho como funciona nossa análise dos seus contratos."
  );
  const [motorId, setMotorId] = useState("supertonic");
  const [vozId, setVozId] = useState("M1");
  const [velocidade, setVelocidade] = useState(1.03);
  const [expressividade, setExpressividade] = useState(0.7);
  const [temperatura, setTemperatura] = useState(0.7);
  const [gerando, setGerando] = useState(false);
  const [jobAtivo, setJobAtivo] = useState<string | null>(null);
  const [ultimoItem, setUltimoItem] = useState<ItemBiblioteca | null>(null);

  // Comparador
  const [textoComp, setTextoComp] = useState(
    "Ah, sim! Agora eu entendi o que você quis dizer. Pera aí que eu vou dar uma olhadinha nisso aqui pra você."
  );
  const [compA, setCompA] = useState<{ motor: string; voz: string }>({ motor: "supertonic", voz: "M1" });
  const [compB, setCompB] = useState<{ motor: string; voz: string }>({ motor: "kokoro", voz: "pm_alex" });
  const [comparando, setComparando] = useState(false);
  const [itensComp, setItensComp] = useState<ItemBiblioteca[]>([]);

  // Biblioteca e Qualidade
  const [filtroBib, setFiltroBib] = useState("todos");
  const [pregerando, setPregerando] = useState(false);
  const [uploadRotulo, setUploadRotulo] = useState("");
  const [uploadChave, setUploadChave] = useState("");
  const [uploadFinalidade, setUploadFinalidade] = useState("apresentacao");
  const [uploadAprovado, setUploadAprovado] = useState(false);
  const [uploadTexto, setUploadTexto] = useState("");
  const [painelQualidade, setPainelQualidade] = useState<PainelQualidade | null>(null);
  const [itemOggPreviewId, setItemOggPreviewId] = useState<string>("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Gravador rápido do navegador (MediaRecorder)
  const [gravFinalidade, setGravFinalidade] = useState("apresentacao");
  const [gravando, setGravando] = useState(false);
  const [gravUrl, setGravUrl] = useState<string | null>(null);
  const [gravBlob, setGravBlob] = useState<Blob | null>(null);
  const [gravTexto, setGravTexto] = useState("");
  const [gravSalvando, setGravSalvando] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const iniciarGravacao = async () => {
    setErro(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErro("Seu navegador não liberou acesso ao microfone neste endereço.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        setGravBlob(blob);
        setGravUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setGravando(true);
    } catch {
      setErro("Não foi possível acessar o microfone. Verifique a permissão no navegador.");
    }
  };

  const pararGravacao = () => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.stop();
    }
    setGravando(false);
  };

  const descartarGravacao = () => {
    if (gravUrl) URL.revokeObjectURL(gravUrl);
    setGravUrl(null);
    setGravBlob(null);
  };

  const salvarGravacaoAprovada = async () => {
    if (!gravBlob) return;
    setGravSalvando(true);
    setErro(null);
    try {
      const ext = gravBlob.type.includes("ogg") ? "ogg" : "webm";
      const file = new File([gravBlob], `ryan_${gravFinalidade}.${ext}`, { type: gravBlob.type || "audio/webm" });
      const form = new FormData();
      form.append("arquivo", file);
      form.append("rotulo", `Gravação Ryan · ${FINALIDADES_COMERCIAIS.find((f) => f.id === gravFinalidade)?.titulo ?? gravFinalidade}`);
      form.append("finalidade_comercial", gravFinalidade);
      form.append("chave_frequente", gravFinalidade);
      form.append("aprovado_explicitamente", "true");
      form.append("oficial", "true");
      form.append("texto", gravTexto);
      const res = await fetch("/api/voz/biblioteca/upload", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.detail || json.erro || "Falha ao salvar gravação.");
      }
      descartarGravacao();
      setGravTexto("");
      await carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar gravação.");
    } finally {
      setGravSalvando(false);
    }
  };

  const carregarTudo = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [rSaude, rMod, rVoz, rBib, rQual] = await Promise.all([
        fetch("/api/voz/saude").then((r) => r.json()),
        fetch("/api/voz/modelos").then((r) => r.json()),
        fetch("/api/voz/vozes").then((r) => r.json()),
        fetch("/api/voz/biblioteca?categoria=todos").then((r) => r.json()),
        fetch("/api/voz/qualidade/painel").then((r) => r.json()).catch(() => null),
      ]);
      setSaude(rSaude);
      if (rSaude?.offline) {
        setErro(rSaude.erro || "Serviço local de voz offline.");
        return;
      }
      const listaMod: ModeloInfo[] = rMod.modelos ?? [];
      setModelos(listaMod);
      setTextosTeste(rMod.textos_teste ?? []);
      setPerfis(rVoz.perfis ?? []);
      const itens: ItemBiblioteca[] = rBib.itens ?? [];
      setBiblioteca(itens);
      if (rQual?.ok) setPainelQualidade(rQual);
      if (!ultimoItem && itens.length > 0) setUltimoItem(itens[0]);
      if (!itemOggPreviewId) {
        const comOgg = itens.find((i) => i.url_ogg);
        if (comOgg) setItemOggPreviewId(comOgg.id);
      }

      const disp = listaMod.filter((m) => m.disponivel);
      if (disp.length > 0 && !disp.some((m) => m.id === motorId)) {
        setMotorId(disp[0].id);
        setVozId(disp[0].vozes[0]?.id ?? "");
      }
    } catch {
      setErro("Não foi possível consultar o serviço local Vez Voice Studio.");
    } finally {
      setCarregando(false);
    }
  }, [motorId, ultimoItem]);

  useEffect(() => {
    void carregarTudo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modeloSelecionado = useMemo(
    () => modelos.find((m) => m.id === motorId) ?? null,
    [modelos, motorId]
  );

  const modelosDisponiveis = useMemo(
    () => modelos.filter((m) => m.disponivel),
    [modelos]
  );

  const suportaParam = (nome: string) =>
    Boolean(modeloSelecionado?.parametros.some((p) => p.nome === nome));

  const gerar = async () => {
    if (!texto.trim()) return;
    setGerando(true);
    setErro(null);
    const idTemp = Math.random().toString(36).slice(2, 10);
    setJobAtivo(idTemp);
    try {
      const body: Record<string, unknown> = {
        texto,
        motor: motorId,
        voz: vozId,
        velocidade,
        usar_cache: false,
        auto_otimizar: true,
        executar_stt: true,
        converter_whatsapp: true,
      };
      if (suportaParam("expressividade")) body.expressividade = expressividade;
      if (suportaParam("temperatura")) body.temperatura = temperatura;

      const res = await fetch("/api/voz/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.detail || json.erro || "Falha ao gerar áudio.");
      }
      setUltimoItem(json.item);
      setBiblioteca((prev) => [json.item, ...prev.filter((i) => i.id !== json.item.id)]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao gerar áudio.");
    } finally {
      setGerando(false);
      setJobAtivo(null);
    }
  };

  const cancelar = async () => {
    if (!jobAtivo) return;
    await fetch(`/api/voz/cancelar/${encodeURIComponent(jobAtivo)}`, { method: "POST" }).catch(() => {});
    setGerando(false);
    setJobAtivo(null);
  };

  const avaliar = async (id: string, avaliacao: string) => {
    const res = await fetch("/api/voz/biblioteca/avaliar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, avaliacao }),
    });
    const json = await res.json();
    if (json.ok && json.item) {
      setBiblioteca((prev) => prev.map((i) => (i.id === id ? json.item : i)));
      if (ultimoItem?.id === id) setUltimoItem(json.item);
      setItensComp((prev) => prev.map((i) => (i.id === id ? json.item : i)));
    }
  };

  const deletar = async (id: string) => {
    await fetch(`/api/voz/biblioteca/${encodeURIComponent(id)}`, { method: "DELETE" });
    setBiblioteca((prev) => prev.filter((i) => i.id !== id));
    if (ultimoItem?.id === id) setUltimoItem(null);
  };

  const favoritar = async (id: string) => {
    const res = await fetch(`/api/voz/vozes/${encodeURIComponent(id)}/favoritar`, { method: "POST" });
    const json = await res.json();
    if (json.ok) {
      setPerfis((prev) => prev.map((p) => (p.id === id ? { ...p, favorita: json.favorita } : p)));
    }
  };

  const definirOficial = async (perfil: PerfilMasculino) => {
    const res = await fetch(`/api/voz/vozes/${encodeURIComponent(perfil.id)}/oficial`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ motor_id: perfil.motor_efetivo }),
    });
    const json = await res.json();
    if (json.ok) {
      setPerfis((prev) => prev.map((p) => ({ ...p, oficial: p.id === perfil.id })));
    }
  };

  const executarComparacao = async () => {
    if (!textoComp.trim()) return;
    setComparando(true);
    setErro(null);
    try {
      const res = await fetch("/api/voz/gerar/comparar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto: textoComp,
          executar_stt: true,
          opcoes: [
            { motor: compA.motor, voz: compA.voz, rotulo: `Opção A · ${compA.motor} (${compA.voz})` },
            { motor: compB.motor, voz: compB.voz, rotulo: `Opção B · ${compB.motor} (${compB.voz})` },
          ],
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.detail || json.erro || "Falha na comparação.");
      const novos = (json.resultados || []).filter((r: { ok: boolean; item?: ItemBiblioteca }) => r.ok && r.item).map((r: { item: ItemBiblioteca }) => r.item);
      setItensComp(novos);
      setBiblioteca((prev) => [...novos, ...prev]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao comparar.");
    } finally {
      setComparando(false);
    }
  };

  const pregerarFrequentes = async () => {
    setPregerando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/voz/biblioteca/pregerar?motor=${encodeURIComponent(motorId)}`, { method: "POST" });
      if (!res.ok) throw new Error("Falha ao pré-gerar mensagens frequentes.");
      await carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro na pré-geração.");
    } finally {
      setPregerando(false);
    }
  };

  const enviarOriginal = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("arquivo", file);
    form.append("rotulo", uploadRotulo || file.name);
    form.append("chave_frequente", uploadChave || uploadFinalidade);
    form.append("finalidade_comercial", uploadFinalidade);
    form.append("aprovado_explicitamente", String(uploadAprovado));
    form.append("texto", uploadTexto);
    const res = await fetch("/api/voz/biblioteca/upload", { method: "POST", body: form });
    const json = await res.json();
    if (json.ok && json.item) {
      setBiblioteca((prev) => [json.item, ...prev]);
      setUploadRotulo("");
      setUploadChave("");
      setUploadTexto("");
      setUploadAprovado(false);
      if (fileRef.current) fileRef.current.value = "";
      void carregarTudo();
    }
  };

  const marcarOriginalOficial = async (itemId: string, finalidade: string) => {
    const res = await fetch(`/api/voz/biblioteca/${encodeURIComponent(itemId)}/oficial?finalidade_comercial=${encodeURIComponent(finalidade)}`, {
      method: "POST",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setErro(json.detail || json.erro || "Somente áudios explicitamente aprovados podem virar oficiais.");
      return;
    }
    await carregarTudo();
  };

  const bibFiltrada = useMemo(() => {
    if (filtroBib === "todos") return biblioteca;
    if (filtroBib === "aprovados") return biblioteca.filter((i) => i.status === "aprovado" && ["excelente", "natural", "aceitavel"].includes(i.avaliacao_humana || ""));
    if (filtroBib === "rejeitados") return biblioteca.filter((i) => i.status === "rejeitado" || ["robotico", "rejeitado", "ruim", "descartar"].includes(i.avaliacao_humana || ""));
    if (filtroBib === "originais") return biblioteca.filter((i) => i.categoria === "original");
    if (filtroBib === "frequentes") return biblioteca.filter((i) => i.categoria === "frequente");
    return biblioteca.filter((i) => i.categoria === filtroBib);
  }, [biblioteca, filtroBib]);

  return (
    <div className="space-y-5">
      {/* Banner Hardware e Status */}
      <div className="rounded-xl border border-fio bg-sup p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${saude?.ok ? "bg-jade/15 text-jade" : "bg-erro/15 text-erro"}`}>
            <Cpu className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-texto">
              <span>{saude?.ok ? "Serviço local online (porta 8090)" : "Serviço local offline"}</span>
              {saude?.hardware && (
                <span className="text-[11px] font-mono text-texto3">
                  {saude.hardware.cpu_fisicos}C/{saude.hardware.cpu_logicos}T · AVX2: {saude.hardware.avx2 ? "Sim" : "Não"} · RAM livre: {saude.hardware.ram_livre_gb}/{saude.hardware.ram_total_gb} GB · CUDA: {saude.hardware.cuda_disponivel ? "Sim" : "Não"}
                </span>
              )}
            </div>
            {saude?.hardware?.recomendacao && (
              <p className="text-[11px] text-texto2 truncate">{saude.hardware.recomendacao}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void carregarTudo()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto2 hover:text-texto cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`} />
          Atualizar
        </button>
      </div>

      {erro && (
        <div className="rounded-xl border border-erro/40 bg-erro/10 px-4 py-3 text-[13px] text-erro flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* Abas */}
      <div className="flex flex-wrap gap-1.5 border-b border-fio pb-2">
        {([
          { id: "estudio", nome: "Estúdio", icone: Mic },
          { id: "galeria", nome: "Galeria de vozes", icone: AudioLines },
          { id: "comparador", nome: "Comparador", icone: Scale },
          { id: "qualidade", nome: "Laboratório de Qualidade", icone: CheckCircle2 },
          { id: "biblioteca", nome: "Biblioteca", icone: Layers },
        ] as const).map((t) => {
          const Icone = t.icone;
          const ativo = aba === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
                ativo ? "bg-jade text-fundo" : "text-texto2 hover:bg-sup2 hover:text-texto"
              }`}
            >
              <Icone className="h-3.5 w-3.5" />
              {t.nome}
            </button>
          );
        })}
      </div>

      {/* ABA 1: ESTÚDIO */}
      {aba === "estudio" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl border border-fio bg-sup p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-texto2">Texto para síntese (pt-BR)</label>
              <textarea
                rows={4}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                className="w-full rounded-lg border border-fio bg-fundo p-3 text-[13px] text-texto focus:outline-none focus:border-jade"
                placeholder="Digite a frase comercial ou escolha um teste abaixo..."
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {textosTeste.map((tt) => (
                  <button
                    key={tt.id}
                    type="button"
                    onClick={() => setTexto(tt.texto)}
                    className="text-[10px] font-mono px-2 py-1 rounded-md border border-fio bg-sup2 text-texto2 hover:text-jade cursor-pointer"
                  >
                    {tt.id.replace("teste_", "T")}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-texto2">Modelo local</label>
                <select
                  value={motorId}
                  onChange={(e) => {
                    const novoId = e.target.value;
                    setMotorId(novoId);
                    const m = modelos.find((x) => x.id === novoId);
                    if (m?.vozes[0]) setVozId(m.vozes[0].id);
                  }}
                  className="w-full h-9 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
                >
                  {modelosDisponiveis.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-texto2">Voz masculina</label>
                <select
                  value={vozId}
                  onChange={(e) => setVozId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
                >
                  {(modeloSelecionado?.vozes ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {modeloSelecionado && (
              <div className="text-[11px] rounded-lg border border-fio bg-fundo px-3 py-2 text-texto2">
                <span className="font-mono text-jade">{modeloSelecionado.licenca_codigo} / {modeloSelecionado.licenca_pesos}</span>
                {" — "}
                {modeloSelecionado.nota_licenca}
              </div>
            )}

            {/* Apenas parâmetros realmente suportados pelo modelo selecionado */}
            <div className="space-y-3 pt-1">
              {suportaParam("velocidade") && (
                <div>
                  <div className="flex justify-between text-[11px] text-texto2 mb-1">
                    <span>Velocidade</span>
                    <span className="font-mono">{velocidade.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.3}
                    step={0.02}
                    value={velocidade}
                    onChange={(e) => setVelocidade(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}
              {suportaParam("expressividade") && (
                <div>
                  <div className="flex justify-between text-[11px] text-texto2 mb-1">
                    <span>Expressividade</span>
                    <span className="font-mono">{Math.round(expressividade * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.0}
                    step={0.05}
                    value={expressividade}
                    onChange={(e) => setExpressividade(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}
              {suportaParam("temperatura") && (
                <div>
                  <div className="flex justify-between text-[11px] text-texto2 mb-1">
                    <span>Temperatura</span>
                    <span className="font-mono">{temperatura.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.1}
                    step={0.05}
                    value={temperatura}
                    onChange={(e) => setTemperatura(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={gerando || !modelosDisponiveis.length}
                onClick={() => void gerar()}
                className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-jade px-4 text-[13px] font-semibold text-fundo hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <AudioLines className="h-4 w-4" />}
                {gerando ? "Gerando (CPU sequencial)..." : "Gerar áudio"}
              </button>
              {gerando && (
                <button
                  type="button"
                  onClick={() => void cancelar()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-erro/50 bg-erro/10 px-3 text-[12px] font-medium text-erro cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  Cancelar
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {ultimoItem ? (
              <PlayerComOnda item={ultimoItem} onAvaliar={avaliar} onDeletar={deletar} />
            ) : (
              <div className="rounded-xl border border-dashed border-fio bg-sup p-8 text-center text-[13px] text-texto3">
                Gere um áudio ou execute o benchmark para visualizar a onda sonora e reproduzir aqui.
              </div>
            )}

            <div className="rounded-xl border border-fio bg-sup p-4 space-y-2">
              <h3 className="text-[12px] font-mono uppercase tracking-wider text-texto3">
                Matriz de modelos e licenças
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {modelos.map((m) => (
                  <div key={m.id} className="rounded-lg border border-fio bg-fundo px-3 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-texto truncate">{m.nome}</span>
                      <span className={`font-mono px-1.5 py-0.5 rounded text-[10px] shrink-0 ${
                        m.disponivel
                          ? "bg-jade/15 text-jade"
                          : m.uso_comercial.startsWith("bloqueado")
                            ? "bg-erro/15 text-erro"
                            : "bg-sup2 text-texto3"
                      }`}>
                        {m.disponivel ? "ATIVO" : m.uso_comercial.startsWith("bloqueado") ? "BLOQ. NC" : "GPU"}
                      </span>
                    </div>
                    <p className="text-texto3 mt-0.5 truncate">{m.licenca_codigo} / {m.licenca_pesos}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: GALERIA DE VOZES */}
      {aba === "galeria" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {perfis.map((p) => {
            const preview = biblioteca.find((i) => i.perfil_id === p.id);
            return (
              <div key={p.id} className={`rounded-xl border p-4 space-y-3 bg-sup ${p.oficial ? "border-jade" : "border-fio"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14px] font-semibold text-texto">{p.nome}</h3>
                      {p.oficial && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-jade/15 text-jade">
                          OFICIAL
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-texto3 mt-0.5">
                      {p.faixa_etaria} · {p.timbre}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void favoritar(p.id)}
                    title="Favoritar"
                    className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                      p.favorita ? "border-amber-500/40 bg-amber-500/10 text-amber-400" : "border-fio text-texto3 hover:text-texto"
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${p.favorita ? "fill-current" : ""}`} />
                  </button>
                </div>

                <p className="text-[12px] text-texto2">{p.estilo}</p>
                {p.nota_sotaque && (
                  <p className="text-[11px] rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
                    {p.nota_sotaque}
                  </p>
                )}

                {preview ? (
                  <PlayerComOnda item={preview} onAvaliar={avaliar} compacto />
                ) : (
                  <div className="rounded-lg border border-dashed border-fio p-3 text-[11px] text-texto3">
                    Preview ainda não gerado para este perfil.
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void definirOficial(p)}
                    className={`flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                      p.oficial ? "bg-jade text-fundo" : "border border-fio bg-sup2 text-texto hover:border-jade"
                    }`}
                  >
                    {p.oficial ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                    {p.oficial ? "Voz Oficial do Vez" : "Definir como Oficial"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mapa = p.mapeamentos[p.motor_efetivo];
                      if (mapa) {
                        setCompB({ motor: p.motor_efetivo, voz: mapa.voz });
                        setAba("comparador");
                      }
                    }}
                    className="inline-flex h-8 items-center rounded-lg border border-fio bg-sup2 px-2.5 text-[11px] text-texto2 hover:text-texto cursor-pointer"
                  >
                    Comparar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ABA 3: COMPARADOR A/B */}
      {aba === "comparador" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-fio bg-sup p-5 space-y-4">
            <textarea
              rows={2}
              value={textoComp}
              onChange={(e) => setTextoComp(e.target.value)}
              className="w-full rounded-lg border border-fio bg-fundo p-3 text-[13px] text-texto"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: "Opção A", state: compA, setter: setCompA },
                { label: "Opção B", state: compB, setter: setCompB },
              ].map(({ label, state, setter }) => {
                const m = modelosDisponiveis.find((x) => x.id === state.motor);
                return (
                  <div key={label} className="rounded-lg border border-fio bg-fundo p-3 space-y-2">
                    <span className="text-[11px] font-mono uppercase text-texto3">{label}</span>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={state.motor}
                        onChange={(e) => {
                          const nm = modelosDisponiveis.find((x) => x.id === e.target.value);
                          setter({ motor: e.target.value, voz: nm?.vozes[0]?.id ?? "" });
                        }}
                        className="h-8 rounded border border-fio bg-sup px-2 text-[12px] text-texto"
                      >
                        {modelosDisponiveis.map((x) => (
                          <option key={x.id} value={x.id}>{x.nome}</option>
                        ))}
                      </select>
                      <select
                        value={state.voz}
                        onChange={(e) => setter({ ...state, voz: e.target.value })}
                        className="h-8 rounded border border-fio bg-sup px-2 text-[12px] text-texto"
                      >
                        {(m?.vozes ?? []).map((v) => (
                          <option key={v.id} value={v.id}>{v.id}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              disabled={comparando || !modelosDisponiveis.length}
              onClick={() => void executarComparacao()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-jade px-4 text-[13px] font-semibold text-fundo cursor-pointer disabled:opacity-50"
            >
              {comparando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
              {comparando ? "Gerando A/B..." : "Gerar comparação A/B"}
            </button>
          </div>

          {itensComp.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {itensComp.map((item) => (
                <PlayerComOnda key={item.id} item={item} onAvaliar={avaliar} />
              ))}
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-[12px] font-mono uppercase tracking-wider text-texto3">
              Amostras do benchmark já prontas para ouvir ({biblioteca.filter((i) => i.id.startsWith("bm_")).length})
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {biblioteca.filter((i) => i.id.startsWith("bm_")).slice(0, 12).map((item) => (
                <PlayerComOnda key={item.id} item={item} onAvaliar={avaliar} compacto />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 4: LABORATÓRIO DE QUALIDADE (3 VIAS + OFICIAIS + ROTEIROS) */}
      {aba === "qualidade" && (
        <div className="space-y-5">
          {painelQualidade && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-fio bg-sup p-3">
                <p className="text-[11px] text-texto3">Oficiais aprovadas</p>
                <p className="text-[20px] font-semibold text-jade">{painelQualidade.resumo.oficiais_aprovadas}/{painelQualidade.resumo.total_finalidades}</p>
              </div>
              <div className="rounded-xl border border-fio bg-sup p-3">
                <p className="text-[11px] text-texto3">Originais pendentes</p>
                <p className="text-[20px] font-semibold text-amber-400">{painelQualidade.resumo.pendentes_aprovacao}</p>
              </div>
              <div className="rounded-xl border border-fio bg-sup p-3">
                <p className="text-[11px] text-texto3">Faltam gravar</p>
                <p className="text-[20px] font-semibold text-texto">{painelQualidade.resumo.faltam_gravar}</p>
              </div>
              <div className="rounded-xl border border-fio bg-sup p-3">
                <p className="text-[11px] text-texto3">Sintéticos rejeitados</p>
                <p className="text-[20px] font-semibold text-erro">{painelQualidade.resumo.sinteticos_rejeitados}</p>
              </div>
            </div>
          )}

          {/* Gravador rápido do Ryan (Gravar -> Ouvir -> Regravar -> Aprovar e Salvar) */}
          <div className="rounded-xl border border-jade/35 bg-sup p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-texto flex items-center gap-2">
                  <Mic className="h-4 w-4 text-jade" />
                  Gravador rápido do Ryan
                </h3>
                <p className="text-[12px] text-texto2">Grave direto no navegador, ouça, regrave se precisar e aprove como áudio oficial da finalidade.</p>
              </div>
              <select
                value={gravFinalidade}
                onChange={(e) => setGravFinalidade(e.target.value)}
                className="h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
              >
                {FINALIDADES_COMERCIAIS.map((f) => (
                  <option key={f.id} value={f.id}>{f.titulo}</option>
                ))}
              </select>
            </div>
            <input
              value={gravTexto}
              onChange={(e) => setGravTexto(e.target.value)}
              placeholder="Transcrição do que você falou (opcional, ajuda a validar compatibilidade factual)"
              className="w-full h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
            />
            <div className="flex flex-wrap items-center gap-2">
              {!gravando ? (
                <button
                  type="button"
                  onClick={() => void iniciarGravacao()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-jade px-3.5 text-[12px] font-semibold text-fundo cursor-pointer"
                >
                  <Mic className="h-3.5 w-3.5" />
                  {gravBlob ? "Regravar" : "Gravar"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pararGravacao}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-erro px-3.5 text-[12px] font-semibold text-white cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Parar
                </button>
              )}
              {gravUrl && (
                <>
                  <audio controls src={gravUrl} className="h-9 flex-1 min-w-[200px]" />
                  <button
                    type="button"
                    onClick={descartarGravacao}
                    className="inline-flex h-9 items-center rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto2 cursor-pointer"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    disabled={gravSalvando}
                    onClick={() => void salvarGravacaoAprovada()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-jade/50 bg-jade/15 px-3 text-[12px] font-semibold text-jade cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {gravSalvando ? "Salvando..." : "Aprovar e definir como Oficial"}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Comparação lado a lado (Original vs Sintética WAV vs WhatsApp OGG/Opus) */}
          <div className="rounded-xl border border-fio bg-sup p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-texto">Comparação lado a lado (Original · Sintética · WhatsApp OGG/Opus)</h3>
                <p className="text-[12px] text-texto2">Ouça os três arquivos e avalie como excelente, natural, aceitável, robótico ou rejeitado.</p>
              </div>
              <select
                value={itemOggPreviewId}
                onChange={(e) => setItemOggPreviewId(e.target.value)}
                className="h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto max-w-[260px]"
              >
                {biblioteca.filter((i) => i.url_ogg).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.rotulo || i.id} ({i.motor})
                  </option>
                ))}
              </select>
            </div>

            {(() => {
              const sel = biblioteca.find((i) => i.id === itemOggPreviewId) || biblioteca.find((i) => i.url_ogg) || null;
              const orig = biblioteca.find((i) => i.categoria === "original" && (!sel?.chave_frequente || i.chave_frequente === sel.chave_frequente)) || biblioteca.find((i) => i.categoria === "original") || null;
              const sint = sel && sel.categoria !== "original" ? sel : biblioteca.find((i) => i.categoria !== "original" && i.url_wav) || null;
              const alvoOgg = sel?.url_ogg ? sel : orig?.url_ogg ? orig : sint?.url_ogg ? sint : null;
              return (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-fio bg-fundo p-3 space-y-2">
                    <span className="text-[11px] font-mono uppercase text-jade">1. Gravação original</span>
                    {orig ? (
                      <>
                        <p className="text-[12px] font-medium text-texto truncate">{orig.rotulo || orig.id}</p>
                        <audio controls preload="none" src={urlProxy(orig.url_wav)} className="w-full h-9" />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {AVALIACOES_MANUAL.map((av) => (
                            <button key={av.id} type="button" onClick={() => void avaliar(orig.id, av.id)} className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${orig.avaliacao_humana === av.id ? av.cor : "border-fio text-texto2"}`}>
                              {av.rotulo}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-[12px] text-texto3 py-4">Nenhuma gravação original enviada ainda. Use a aba Biblioteca ou a lista abaixo.</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-fio bg-fundo p-3 space-y-2">
                    <span className="text-[11px] font-mono uppercase text-amber-400">2. Voz sintética (WAV)</span>
                    {sint ? (
                      <>
                        <p className="text-[12px] font-medium text-texto truncate">{sint.rotulo || `${sint.motor} · ${sint.voz}`}</p>
                        <audio controls preload="none" src={urlProxy(sint.url_wav)} className="w-full h-9" />
                        <p className="text-[10px] font-mono text-texto3">
                          Pico: {sint.avaliacao_tecnica?.dsp?.pico_dbfs ?? "?"} dBFS · Clip: {sint.avaliacao_tecnica?.dsp?.taxa_clipping_pct ?? 0}% · {sint.duracao_seg}s
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {AVALIACOES_MANUAL.map((av) => (
                            <button key={av.id} type="button" onClick={() => void avaliar(sint.id, av.id)} className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${sint.avaliacao_humana === av.id ? av.cor : "border-fio text-texto2"}`}>
                              {av.rotulo}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-[12px] text-texto3 py-4">Nenhuma amostra sintética encontrada.</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-fio bg-fundo p-3 space-y-2">
                    <span className="text-[11px] font-mono uppercase text-emerald-400">3. Convertido WhatsApp (OGG/Opus)</span>
                    {alvoOgg?.url_ogg ? (
                      <>
                        <p className="text-[12px] font-medium text-texto truncate">{alvoOgg.rotulo || alvoOgg.id} (.ogg)</p>
                        <audio controls preload="none" src={urlProxy(alvoOgg.url_ogg)} className="w-full h-9" />
                        <p className="text-[10px] font-mono text-texto3">Opus 48 kHz mono 64 kbps · single-pass sem dupla compressão</p>
                      </>
                    ) : (
                      <p className="text-[12px] text-texto3 py-4">Nenhum OGG/Opus convertido disponível.</p>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 10 finalidades + gravações oficiais + roteiros ainda necessários */}
          <div className="space-y-3">
            <h3 className="text-[13px] font-semibold text-texto">Gravações oficiais e roteiros necessários (10 finalidades)</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {(painelQualidade?.finalidades || []).map((fin) => (
                <div key={fin.id} className="rounded-xl border border-fio bg-sup p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-[13px] font-semibold text-texto">{fin.titulo}</h4>
                      <p className="text-[11px] text-texto2">{fin.descricao}</p>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 ${
                      fin.status_cobertura === "oficial_aprovada"
                        ? "bg-jade/15 text-jade"
                        : fin.status_cobertura === "pendente_aprovacao"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-sup2 text-texto3"
                    }`}>
                      {fin.status_cobertura === "oficial_aprovada"
                        ? "OFICIAL"
                        : fin.status_cobertura === "aprovada_sem_oficial"
                          ? "APROVADA"
                          : fin.status_cobertura === "pendente_aprovacao"
                            ? "PENDENTE"
                            : "FALTA GRAVAR"}
                    </span>
                  </div>

                  {fin.roteiro_sugerido && (
                    <div className="rounded-lg border border-fio bg-fundo px-3 py-2 text-[11px] text-texto2">
                      <span className="font-mono text-texto3 block mb-0.5">
                        Roteiro curto (~{fin.roteiro_sugerido.duracao_alvo_seg}s) · {fin.roteiro_sugerido.quando_usar}
                      </span>
                      &ldquo;{fin.roteiro_sugerido.roteiro}&rdquo;
                    </div>
                  )}

                  {fin.originais.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {fin.originais.map((o) => (
                        <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fio/70 px-2.5 py-1.5 text-[11px]">
                          <span className="text-texto truncate">{o.rotulo || o.id} · <span className="font-mono text-texto3">{o.status}</span></span>
                          <div className="flex items-center gap-1.5">
                            {o.status === "aprovado" && !o.oficial && (
                              <button
                                type="button"
                                onClick={() => void marcarOriginalOficial(o.id, fin.id)}
                                className="rounded border border-jade/40 bg-jade/10 px-2 py-0.5 text-[10px] text-jade cursor-pointer"
                              >
                                Definir Oficial
                              </button>
                            )}
                            {o.oficial && <span className="text-[10px] font-mono text-jade">★ Oficial</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 5: BIBLIOTECA */}
      {aba === "biblioteca" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-fio bg-sup p-4 space-y-3">
              <h3 className="text-[13px] font-semibold text-texto flex items-center gap-2">
                <Upload className="h-4 w-4 text-jade" />
                Enviar gravação original do Ryan
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={uploadRotulo}
                  onChange={(e) => setUploadRotulo(e.target.value)}
                  placeholder="Rótulo (ex: Apresentação Ryan)"
                  className="h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
                />
                <select
                  value={uploadFinalidade}
                  onChange={(e) => setUploadFinalidade(e.target.value)}
                  className="h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
                >
                  {FINALIDADES_COMERCIAIS.map((f) => (
                    <option key={f.id} value={f.id}>{f.titulo}</option>
                  ))}
                </select>
              </div>
              <input
                value={uploadTexto}
                onChange={(e) => setUploadTexto(e.target.value)}
                placeholder="Transcrição fiel do áudio (usada para checar compatibilidade)"
                className="w-full h-8 rounded-lg border border-fio bg-fundo px-2.5 text-[12px] text-texto"
              />
              <label className="flex items-center gap-2 text-[11px] text-texto2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uploadAprovado}
                  onChange={(e) => setUploadAprovado(e.target.checked)}
                />
                Aprovar explicitamente para uso imediato (se desmarcado, entra como pendente)
              </label>
              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" accept="audio/*" className="text-[11px] text-texto2 flex-1" />
                <button
                  type="button"
                  onClick={() => void enviarOriginal()}
                  className="inline-flex h-8 items-center rounded-lg bg-jade px-3 text-[12px] font-medium text-fundo cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-fio bg-sup p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-semibold text-texto">Pré-gerar mensagens comerciais frequentes</h3>
                <p className="text-[12px] text-texto2 mt-1">
                  Gera em lote sequencial (com cache SHA-256) as 5 mensagens mais usadas da CapitalCred para economizar CPU durante o atendimento real.
                </p>
              </div>
              <button
                type="button"
                disabled={pregerando || !modelosDisponiveis.length}
                onClick={() => void pregerarFrequentes()}
                className="self-start inline-flex h-9 items-center gap-2 rounded-lg border border-jade/40 bg-jade/10 px-4 text-[12px] font-semibold text-jade cursor-pointer disabled:opacity-50"
              >
                {pregerando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
                {pregerando ? "Pré-gerando..." : "Pré-gerar 5 frequentes agora"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "todos", label: "Todos" },
              { id: "gerado", label: "Gerados" },
              { id: "originais", label: "Originais do consultor" },
              { id: "aprovados", label: "Aprovados" },
              { id: "rejeitados", label: "Rejeitados" },
              { id: "frequentes", label: "Mensagens frequentes" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroBib(f.id)}
                className={`h-8 px-3 rounded-lg border text-[12px] cursor-pointer ${
                  filtroBib === f.id ? "border-jade bg-jade/10 text-jade font-medium" : "border-fio bg-sup text-texto2 hover:text-texto"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {bibFiltrada.length === 0 ? (
              <div className="rounded-xl border border-dashed border-fio p-6 text-center text-[13px] text-texto3">
                Nenhum áudio nesta categoria ainda.
              </div>
            ) : (
              bibFiltrada.map((item) => (
                <PlayerComOnda key={item.id} item={item} onAvaliar={avaliar} onDeletar={deletar} />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
