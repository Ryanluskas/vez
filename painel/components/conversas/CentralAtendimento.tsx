"use client";

import { useEffect, useState, useTransition, useRef, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  Send,
  Phone,
  UserCheck,
  X,
  ChevronLeft,
  Bot,
  Info,
  ShieldAlert,
  Sparkles,
  Copy,
  ShieldCheck,
  UserX,
  RotateCcw,
  Pause,
  Play,
  Ban,
  Archive,
  Trash2,
  FileText,
  Zap,
  Calculator,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { AppleBadge } from "@/components/ui/apple/AppleBadge";
import { AppleButton } from "@/components/ui/apple/AppleButton";
import { AppleSearchInput } from "@/components/ui/apple/AppleSearchInput";
import { EstadoVazio } from "@/components/premium/Primitivos";
import { useFeedback } from "@/components/premium/Feedback";
import { usePreferencia } from "@/components/premium/usePreferencia";
import type { Conversa, Etapa } from "@/lib/tipos";
import type { MensagemItem, FatoMemoria } from "@/lib/dados";
import {
  enviarMensagemManual,
  alternarControleHumano,
  atualizarQualificacaoLead,
  atualizarEtapaComercial,
  registrarOptOut,
  removerOptOut,
  alternarPausaConversa,
  marcarNaoResponder,
  arquivarConversa,
  salvarObservacaoInterna,
  excluirConversaLocal,
  type Resultado,
} from "@/lib/acoes-painel";

interface CentralAtendimentoProps {
  conversas: Conversa[];
  conversaInicialId: string | null;
  conversaAbertaNoCelular: boolean;
  conversaIndisponivel: boolean;
  mensagensIniciais: MensagemItem[];
  fatosIniciais: FatoMemoria[];
}

const filtros = {
  todas: "Todas",
  aguardando: "Aguardando",
  comigo: "Comigo",
  quentes: "Quentes",
} as const;
type Filtro = keyof typeof filtros;
const opcoesFiltro = Object.keys(filtros) as Filtro[];

function normalizarBusca(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function SinalDaConversa({ conversa }: { conversa: Conversa }) {
  if (conversa.opt_out) return <AppleBadge variant="destructive">Descadastrado</AppleBadge>;
  if (conversa.so_voce) return <AppleBadge variant="info">Com você</AppleBadge>;
  if (conversa.estagio === "aguardando_voce") return <AppleBadge variant="warning" dot>Aguardando</AppleBadge>;
  if (!conversa.atender) return <AppleBadge>IA pausada</AppleBadge>;
  return <AppleBadge variant="success" dot>Vez ativo</AppleBadge>;
}

export function CentralAtendimento({
  conversas,
  conversaInicialId,
  conversaAbertaNoCelular,
  conversaIndisponivel,
  mensagensIniciais,
  fatosIniciais,
}: CentralAtendimentoProps) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = usePreferencia<Filtro>("vez:filtro-conversas", "todas", opcoesFiltro);
  const conversaAtiva = conversas.find((conversa) => conversa.id === conversaInicialId);
  const mensagens = mensagensIniciais;
  const fatos = fatosIniciais;
  const [rascunho, setRascunho] = useState({ conversa: conversaInicialId, texto: "" });
  const textoMensagem = rascunho.conversa === conversaInicialId ? rascunho.texto : "";
  const [isPending, startTransition] = useTransition();
  const [retornoModal, setRetornoModal] = useState<{ nivel: "sucesso" | "erro"; texto: string } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const historicoRef = useRef<HTMLDivElement>(null);
  const dossieRef = useRef<HTMLDialogElement>(null);
  const exclusaoRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const feedback = useFeedback();
  const [observacaoLocal, setObservacaoLocal] = useState(conversaAtiva?.observacoes ?? "");
  const [ultimaConversa, setUltimaConversa] = useState(conversaInicialId);
  if (ultimaConversa !== conversaInicialId) {
    setUltimaConversa(conversaInicialId);
    setObservacaoLocal(conversaAtiva?.observacoes ?? "");
  }

  const ultimaMensagemId = mensagens.at(-1)?.id;
  useEffect(() => {
    const historico = historicoRef.current;
    if (historico) historico.scrollTop = historico.scrollHeight;
  }, [conversaInicialId, conversaAbertaNoCelular, ultimaMensagemId]);

  function setTextoMensagem(texto: string) {
    setRascunho({ conversa: conversaInicialId, texto });
  }


  function informar(nivel: "sucesso" | "erro", texto: string) {
    if (dossieRef.current?.open || exclusaoRef.current?.open) setRetornoModal({ nivel, texto });
    else feedback(nivel, texto);
  }

  function executar(
    acao: (anterior: Resultado, dados: FormData) => Promise<Resultado>,
    campos: Record<string, string>,
    mensagem: string,
    aoConcluir?: () => void,
  ) {
    if (!conversaAtiva || isPending) return;
    setRetornoModal(null);
    const dados = new FormData();
    dados.append("id_conversa", conversaAtiva.id);
    for (const [campo, valor] of Object.entries(campos)) dados.append(campo, valor);

    startTransition(async () => {
      try {
        const resultado = await acao({}, dados);
        if (!resultado.ok) {
          informar("erro", resultado.erro ?? "A alteração não foi concluída.");
          return;
        }
        aoConcluir?.();
        informar("sucesso", mensagem);
      } catch {
        informar("erro", "O painel não conseguiu confirmar a operação. Confira o estado antes de tentar de novo.");
      }
    });
  }


  function handlePausarRetomarIa(pausar: boolean) {
    executar(alternarPausaConversa, { atender: pausar ? "false" : "true" }, pausar ? "IA pausada nesta conversa." : "IA retomada nesta conversa.");
  }

  function handleNaoResponder() {
    executar(marcarNaoResponder, {}, "Conversa marcada para não responder.");
  }

  function handleArquivar() {
    executar(arquivarConversa, {}, "Conversa arquivada.");
  }

  function handleSalvarObs() {
    executar(salvarObservacaoInterna, { observacoes: observacaoLocal }, "Anotação salva.");
  }

  function handleExcluirLocal() {
    executar(excluirConversaLocal, { confirmacao: "EXCLUIR_LOCAL" }, "Conversa excluída do histórico local.", () => {
      exclusaoRef.current?.close();
      dossieRef.current?.close();
      router.replace("/conversas");
    });
  }

  const termo = normalizarBusca(busca.trim());
  const conversasFiltradas = conversas.filter((conversa) => {
    if (termo && ![conversa.nome, conversa.telefone, conversa.ultima_mensagem]
      .some((texto) => texto && normalizarBusca(texto).includes(termo))) return false;

    if (filtro === "aguardando") return conversa.estagio === "aguardando_voce";
    if (filtro === "comigo") return Boolean(conversa.so_voce);
    if (filtro === "quentes") return conversa.qualificacao === "quente";
    return true;
  });

  function handleEnviar(evento?: FormEvent) {
    evento?.preventDefault();
    const mensagem = textoMensagem.trim();
    if (!mensagem) return;
    executar(enviarMensagemManual, { mensagem }, "Mensagem encaminhada para envio.", () => {
      setRascunho((atual) => atual.conversa === conversaInicialId && atual.texto === textoMensagem
        ? { conversa: conversaInicialId, texto: "" }
        : atual);
    });
  }

  function handleKeyDown(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === "Enter" && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      handleEnviar();
    }
  }

  function aplicarAtalhoTexto(texto: string) {
    setTextoMensagem(texto);
    inputRef.current?.focus();
  }

  async function handleCopiarTelefone(telefone: string) {
    try {
      await navigator.clipboard.writeText(telefone);
      feedback("sucesso", "Telefone copiado.");
    } catch {
      feedback("aviso", "Não foi possível copiar. Você pode selecionar o número e copiá-lo manualmente.");
    }
  }

  function handleAlternarControle(assumir: boolean) {
    executar(alternarControleHumano, { assumir: String(assumir) }, assumir ? "Conversa assumida por você." : "Conversa devolvida ao Vez.");
  }

  function handleMudarQualificacao(qualificacao: string) {
    executar(atualizarQualificacaoLead, { qualificacao }, "Qualificação atualizada.");
  }

  function handleMudarEtapa(etapa: Etapa) {
    executar(atualizarEtapaComercial, { etapa }, "Etapa atualizada.");
  }

  function handleAlternarOptOut(descadastrar: boolean) {
    if (descadastrar) {
      executar(registrarOptOut, { motivo: "solicitado_pelo_consultor" }, "Contato descadastrado.");
    } else {
      executar(removerOptOut, {}, "Contato reativado.");
    }
  }

  return (
    <div className="vez-chat" data-conversa-aberta={conversaAbertaNoCelular}>
      <section className="vez-chat-list" aria-label="Lista de conversas">
        <header className="vez-chat-list-head">
          <div className="flex items-baseline justify-between gap-2">
            <h1>Conversas</h1>
            <span className="vez-list-count" role="status">{conversasFiltradas.length} {conversasFiltradas.length === 1 ? "conversa" : "conversas"}</span>
          </div>
          {conversaIndisponivel && <p className="vez-inline-notice" role="status">O contato solicitado está indisponível. Selecione outra conversa.</p>}
          <AppleSearchInput
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar cliente, telefone ou mensagem"
            rotulo="Buscar conversas"
            onClear={() => setBusca("")}
          />
          <div className="vez-filters" role="group" aria-label="Filtrar conversas">
            {opcoesFiltro.map((opcao) => (
              <button key={opcao} type="button" aria-pressed={filtro === opcao} onClick={() => setFiltro(opcao)}>
                {filtros[opcao]}
              </button>
            ))}
          </div>
        </header>

        <div className="vez-chat-contacts">
          {conversasFiltradas.length === 0 ? (
            <EstadoVazio icone={MessageSquare}
              titulo={conversas.length ? "Nenhuma conversa encontrada" : "Suas conversas aparecem aqui"}
              descricao={conversas.length ? "Tente outro termo ou limpe os filtros." : "Assim que houver um contato registrado, você poderá acompanhar a conversa por aqui."}
              acao={conversas.length > 0 && (
                <button type="button" className="vez-button" onClick={() => { setBusca(""); setFiltro("todas"); }}>Limpar filtros</button>
              )}
            />
          ) : (
            conversasFiltradas.map((conversa) => {
              const selecionada = conversa.id === conversaInicialId;
              const nomeOuNumero = conversa.nome || conversa.telefone;
              const inicial = (nomeOuNumero[0] || "?").toUpperCase();

              return (
                <Link
                  key={conversa.id}
                  href={"/conversas?id=" + encodeURIComponent(conversa.id)}
                  prefetch={false}
                  aria-current={selecionada && conversaAbertaNoCelular ? "page" : undefined}
                  data-selecionada={selecionada}
                  className="vez-chat-contact"
                >
                  <span className="vez-avatar" aria-hidden="true">{inicial}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-display text-[14px] font-semibold text-texto truncate">
                        {nomeOuNumero}
                      </span>
                      <time className="vez-chat-time" dateTime={conversa.atualizado_em} suppressHydrationWarning>
                        {new Date(conversa.atualizado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                      </time>
                    </div>

                    <p className="text-[12px] text-texto2 truncate leading-relaxed">
                      {conversa.ultima_mensagem || "Conversa iniciada"}
                    </p>

                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      <SinalDaConversa conversa={conversa} />
                      {conversa.qualificacao === "quente" && <span className="vez-chat-quente">Quente</span>}
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </section>

      <section className="vez-chat-thread" aria-label="Conversa selecionada">
        {conversaAtiva ? (
          <>
            <header className="vez-chat-head">
              <div className="vez-chat-person">
                <Link href="/conversas" className="vez-icon-button vez-chat-back" aria-label="Voltar à lista de conversas">
                  <ChevronLeft size={18} aria-hidden="true" />
                </Link>
                <span className="vez-avatar vez-chat-avatar" aria-hidden="true">
                  {(conversaAtiva.nome?.[0] || conversaAtiva.telefone[0] || "?").toUpperCase()}
                </span>
                <div className="vez-chat-person-text">
                  <h2>{conversaAtiva.nome || conversaAtiva.telefone}</h2>
                  <div className="vez-chat-status">
                    <SinalDaConversa conversa={conversaAtiva} />
                    {(conversaAtiva.origem_contato === "prospeccao" ||
                      conversaAtiva.origem === "prospeccao") && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sup2 text-texto2 border border-fio flex items-center gap-1">
                        <Zap className="h-2.5 w-2.5" /> Botzapzap
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-[12px] text-texto3 font-mono flex items-center gap-1 num">
                      <Phone className="h-3 w-3" />
                      {conversaAtiva.telefone}
                    </p>
                    <button type="button" onClick={() => handleCopiarTelefone(conversaAtiva.telefone)}
                      title="Copiar telefone" aria-label="Copiar telefone" className="vez-chat-copy">
                      <Copy size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="vez-chat-actions">
                {conversaAtiva.so_voce ? (
                  <AppleButton
                    size="sm"
                    variant="glass"
                    onClick={() => handleAlternarControle(false)}
                    disabled={isPending}
                    icon={<Bot className="h-3.5 w-3.5 text-jade" />}
                  >
                    Devolver ao Vez
                  </AppleButton>
                ) : (
                  <AppleButton
                    size="sm"
                    variant="secondary"
                    onClick={() => handleAlternarControle(true)}
                    disabled={isPending}
                    icon={<UserCheck className="h-3.5 w-3.5 text-amber-500" />}
                  >
                    Assumir Chat
                  </AppleButton>
                )}

                <button type="button" className="vez-icon-button" onClick={() => dossieRef.current?.showModal()}
                  title="Dossiê do cliente" aria-label="Dossiê do cliente" aria-haspopup="dialog">
                  <Info size={16} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div ref={historicoRef} className="vez-chat-history" role="region" aria-label="Histórico de mensagens" tabIndex={0}>
              {mensagens.length === 0 ? (
                <EstadoVazio icone={MessageSquare} titulo="Início da conversa"
                  descricao="O histórico deste contato aparece aqui conforme as mensagens são registradas." />
              ) : (
                <ol aria-label="Mensagens">
                  {mensagens.map((mensagem) => (
                    <li key={mensagem.id} className="vez-chat-message" data-direcao={mensagem.direcao}>
                      <div className="vez-chat-bubble">{mensagem.texto}</div>
                      <div className="vez-chat-time">
                        <span className="sr-only">{mensagem.direcao === "enviada" ? "Mensagem enviada às " : "Mensagem recebida às "}</span>
                        <time dateTime={mensagem.criado_em} suppressHydrationWarning>
                          {new Date(mensagem.criado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Barra de Atalhos Rápidos para Consignado */}
            <div className="vez-chat-shortcuts">
              <span className="text-[10px] font-mono uppercase text-texto3 shrink-0 flex items-center gap-1 mr-1">
                <Sparkles className="h-3 w-3 text-jade" />
                Atalhos:
              </span>
              <Link
                href={"/simulacoes?conversa=" + conversaAtiva.id}
                className="px-2.5 py-1 rounded-lg bg-sup2 hover:bg-sup text-[11px] text-texto2 hover:text-texto border border-fio shrink-0 flex items-center gap-1"
              >
                <Calculator className="h-3 w-3" aria-hidden="true" />
                Solicitar simulação
              </Link>
              <button
                type="button"
                onClick={() =>
                  aplicarAtalhoTexto(
                    "Para formalizar a liberação no Santander com segurança e emitir seu contrato digital, vou precisar desta documentação:\n\n• Documento oficial com foto (RG ou CNH frente e verso)\n• Comprovante de endereço atualizado\n• Contracheque atualizado / Holerite\n• Extrato de margem consignável\n• Número(s) do(s) contrato(s) do Santander que vamos refinanciar\n\nVocê prefere me mandar por aqui agora ou te chamo mais tarde para você tirar com calma?"
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-sup2 hover:bg-sup text-[11px] text-texto2 hover:text-texto border border-fio transition-colors shrink-0 cursor-pointer"
              >
                Checklist de documentos
              </button>
              <button
                type="button"
                onClick={() =>
                  aplicarAtalhoTexto(
                    "Isso mesmo! Com esses 5 documentos na mão a gente confere tudo e dá entrada na sua liberação no Santander com total segurança."
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-sup2 hover:bg-sup text-[11px] text-texto2 hover:text-texto border border-fio transition-colors shrink-0 cursor-pointer"
              >
                Confirmar checklist
              </button>
              <button
                type="button"
                onClick={() =>
                  aplicarAtalhoTexto(
                    "Olá! Consigo simular as melhores opções de crédito consignado para você. Qual o seu benefício ou órgão pagador?"
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-sup2 hover:bg-sup text-[11px] text-texto2 hover:text-texto border border-fio transition-colors shrink-0 cursor-pointer"
              >
                Saudação inicial
              </button>
            </div>

            {/* Input de Envio de Mensagem */}
            <form
              onSubmit={handleEnviar}
              className="vez-chat-composer"
            >
              <textarea
                ref={inputRef}
                rows={1}
                aria-label="Escrever mensagem"
                value={textoMensagem}
                onChange={(e) => setTextoMensagem(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  conversaAtiva.so_voce
                    ? "Escreva sua mensagem…"
                    : "Escreva uma resposta ao cliente…"
                }
                className="vez-chat-input"
              />

              <AppleButton
                type="submit"
                variant="primary"
                size="md"
                disabled={!textoMensagem.trim() || isPending}
                icon={<Send className="h-4 w-4" />}
              >
                Enviar
              </AppleButton>
            </form>
          </>
        ) : (
          <EstadoVazio icone={MessageSquare} titulo="Selecione uma conversa"
            descricao="Escolha um contato da lista para acompanhar o histórico e responder." />
        )}
      </section>

      {conversaAtiva && (
        <dialog key={conversaInicialId} ref={dossieRef} className="vez-dialog vez-chat-details"
          aria-labelledby="vez-dossie-titulo" onClose={() => setRetornoModal(null)}>
          <header className="vez-chat-details-head">
            <div>
              <p>Copiloto comercial</p>
              <h2 id="vez-dossie-titulo">Dossiê do cliente</h2>
            </div>
            <button type="button" className="vez-icon-button" aria-label="Fechar dossiê" autoFocus
              onClick={() => dossieRef.current?.close()}>
              <X size={17} aria-hidden="true" />
            </button>
          </header>
          <div className="vez-chat-details-body">
            {retornoModal && <p className="vez-chat-result" data-nivel={retornoModal.nivel}
              role={retornoModal.nivel === "erro" ? "alert" : "status"}>{retornoModal.texto}</p>}
          {/* Etapa Comercial (8 Estágios CapitalCred) */}
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-texto2 flex items-center justify-between">
              <span>Etapa no Funil:</span>
              <span className="text-[11px] font-mono text-texto3 capitalize">
                {(conversaAtiva.etapa || "novo_contato").replace(/_/g, " ")}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "novo_contato", label: "1. Novo" },
                { id: "primeiro_atendimento", label: "2. 1º Atend." },
                { id: "em_qualificacao", label: "3. Qualificando" },
                { id: "qualificado", label: "4. Qualificado" },
                { id: "aguardando_consultor", label: "5. P/ Consultor" },
                { id: "em_negociacao", label: "6. Negociação" },
                { id: "convertido", label: "7. Convertido" },
                { id: "perdido", label: "8. Perdido" },
              ].map((etp) => (
                <button
                  key={etp.id}
                  type="button"
                  aria-pressed={conversaAtiva.etapa === etp.id}
                  onClick={() => handleMudarEtapa(etp.id as Etapa)}
                  className={cn(
                    "p-1.5 rounded-xl text-[11px] font-medium border text-center transition-colors cursor-pointer",
                    conversaAtiva.etapa === etp.id
                      ? "bg-sup text-texto border-jade font-semibold shadow-sm"
                      : "bg-sup2 text-texto2 border-fio hover:border-fio-forte"
                  )}
                >
                  {etp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Temperatura SPIN Selling */}
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-texto2">
              Qualificação Comercial (SPIN):
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "quente", label: "Quente", color: "hover:border-erro/40" },
                { id: "morna", label: "Morna", color: "hover:border-amber-500/40" },
                { id: "fria", label: "Fria", color: "hover:border-azul/40" },
                { id: "desqualificada", label: "Desqualif.", color: "hover:border-fio" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={conversaAtiva.qualificacao === t.id}
                  onClick={() => handleMudarQualificacao(t.id)}
                  className={cn(
                    "p-2 rounded-xl text-[12px] font-medium border text-center transition-colors cursor-pointer",
                    conversaAtiva.qualificacao === t.id
                      ? "bg-sup text-texto border-jade font-semibold shadow-sm"
                      : "bg-sup2 text-texto2 border-fio",
                    t.color
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conformidade LGPD & Gestão de Opt-Out */}
          <div className="p-3.5 rounded-2xl bg-sup2/50 border border-fio space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-texto flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-jade" />
                Privacidade & LGPD
              </span>
              {conversaAtiva.opt_out ? (
                <AppleBadge variant="destructive">Opt-Out Ativo</AppleBadge>
              ) : (
                <AppleBadge variant="success">Sem opt-out registrado</AppleBadge>
              )}
            </div>
            <p className="text-[11px] text-texto3 leading-relaxed">
              {conversaAtiva.opt_out
                ? "Este contato tem descadastramento registrado no painel."
                : "Este contato não tem descadastramento registrado no painel."}
            </p>
            {conversaAtiva.opt_out ? (
              <AppleButton
                size="sm"
                variant="secondary"
                className="w-full text-[12px]"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => handleAlternarOptOut(false)}
              >
                Reativar Contato
              </AppleButton>
            ) : (
              <AppleButton
                size="sm"
                variant="destructive"
                className="w-full text-[12px]"
                icon={<UserX className="h-3.5 w-3.5" />}
                onClick={() => handleAlternarOptOut(true)}
              >
                Descadastrar (Opt-Out)
              </AppleButton>
            )}
          </div>

          {/* Ações Rápidas de Governança */}
          <div className="p-3.5 rounded-2xl bg-sup2/50 border border-fio space-y-2.5">
            <span className="text-[12px] font-semibold text-texto flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-jade" />
              Controles do Atendente
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {conversaAtiva.atender ? (
                <AppleButton
                  size="sm"
                  variant="secondary"
                  className="text-[11px]"
                  icon={<Pause className="h-3 w-3 text-amber-500" />}
                  onClick={() => handlePausarRetomarIa(true)}
                >
                  Pausar IA
                </AppleButton>
              ) : (
                <AppleButton
                  size="sm"
                  variant="glass"
                  className="text-[11px]"
                  icon={<Play className="h-3 w-3 text-jade" />}
                  onClick={() => handlePausarRetomarIa(false)}
                >
                  Retomar IA
                </AppleButton>
              )}

              <AppleButton
                size="sm"
                variant="secondary"
                className="text-[11px]"
                icon={<Ban className="h-3 w-3 text-texto3" />}
                onClick={handleNaoResponder}
              >
                Não Responder
              </AppleButton>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <AppleButton
                size="sm"
                variant="secondary"
                className="text-[11px]"
                icon={<Archive className="h-3 w-3 text-texto3" />}
                onClick={handleArquivar}
              >
                Arquivar
              </AppleButton>

              <AppleButton
                size="sm"
                variant="destructive"
                className="text-[11px]"
                icon={<Trash2 className="h-3 w-3 text-red-400" />}
                onClick={() => { setRetornoModal(null); exclusaoRef.current?.showModal(); }}
                title="Exclui apenas do histórico local do Vez. Não apaga conversas no WhatsApp."
              >
                Excluir Local
              </AppleButton>
            </div>
          </div>

          {/* Observações Internas */}
          <div className="p-3.5 rounded-2xl bg-sup2/50 border border-fio space-y-2">
            <span className="text-[12px] font-semibold text-texto flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-texto2" />
              Observações Internas
            </span>
            <textarea
              value={observacaoLocal}
              onChange={(e) => setObservacaoLocal(e.target.value)}
              aria-label="Observações internas"
              placeholder="Anotações privadas para a equipe..."
              rows={2}
              className="w-full text-[12px] bg-sup rounded-xl border border-fio p-2 text-texto focus:border-jade outline-none resize-none"
            />
            <AppleButton
              size="sm"
              variant="secondary"
              className="w-full text-[11px]"
              onClick={handleSalvarObs}
              disabled={isPending}
            >
              Salvar anotação
            </AppleButton>
          </div>

          {/* Dados e Fatos Extraídos */}
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-texto2 flex items-center justify-between">
              <span>Dados Consignado Extraídos:</span>
              <span className="text-[11px] font-mono text-texto3">{fatos.length} itens</span>
            </p>
            <div className="space-y-2">
              {fatos.length === 0 ? (
                <div className="p-3 rounded-2xl bg-sup2/50 border border-fio text-[12px] text-texto3">
                  Nenhum dado formal (convênio, margem ou banco) consolidado ainda nesta conversa.
                </div>
              ) : (
                fatos.map((fato, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-sup2 border border-fio text-[12px]"
                  >
                    <span className="font-medium text-texto capitalize">
                      {fato.chave.replace(/_/g, " ")}:
                    </span>
                    <span className="font-mono text-jade font-semibold num">
                      {fato.valor}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Garantias Financeiras CapitalCred */}
          <div className="p-3.5 rounded-2xl bg-sup2/40 border border-fio space-y-2 text-[12px]">
            <span className="font-semibold text-texto flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-jade" />
              Barreiras CapitalCred
            </span>
            <p className="text-[11px] text-texto3 leading-relaxed">
              Confira valores, parcelas e taxas na Fila ao revisar uma proposta.
            </p>
          </div>
          </div>
        </dialog>
      )}

      <dialog ref={exclusaoRef} className="vez-dialog" aria-labelledby="vez-excluir-titulo" aria-describedby="vez-excluir-texto" onClose={() => setRetornoModal(null)}>
        <div className="vez-dialog-conteudo">
          <h2 id="vez-excluir-titulo">Excluir conversa do Vez?</h2>
          <p id="vez-excluir-texto">O registro interno e seu histórico serão removidos do Vez. As mensagens no WhatsApp continuarão disponíveis.</p>
          {retornoModal?.nivel === "erro" && <p className="vez-chat-result" data-nivel="erro" role="alert">{retornoModal.texto}</p>}
          <div className="vez-dialog-acoes">
            <button type="button" className="vez-button" autoFocus onClick={() => exclusaoRef.current?.close()}>Cancelar</button>
            <button type="button" className="vez-button" data-variant="perigo" disabled={isPending} onClick={handleExcluirLocal}>
              Excluir do Vez
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
