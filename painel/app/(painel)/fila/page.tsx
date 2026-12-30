import type { Metadata } from "next";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { ItemDaFila } from "@/components/fila/ItemDaFila";
import { FiltrosDaFila } from "@/components/fila/FiltrosDaFila";
import { CabecalhoPagina, EstadoVazio, LinkDiscreto } from "@/components/premium/Primitivos";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Atalho } from "@/lib/tipos";

export const metadata: Metadata = {
  title: "Fila",
  description: "Pendências que aguardam o consultor",
};

type LinhaDaFila = {
  id: string;
  id_conversa: string | null;
  pergunta: string;
  contexto: string | null;
  motivo: string | null;
  categoria: string | null;
  criado_em: string;
  conversas: { nome: string | null; telefone: string } | null;
};

export default async function PaginaDaFila() {
  const supabase = await criarClienteServidor();
  const [fila, listaDeAtalhos] = await Promise.all([
    supabase.from("pendencias")
      .select("id, id_conversa, pergunta, contexto, motivo, categoria, criado_em, conversas(nome, telefone)")
      .eq("status", "aberta")
      .order("criado_em", { ascending: true })
      .returns<LinhaDaFila[]>(),
    supabase.from("atalhos").select("id, titulo, texto, ordem")
      .order("ordem").order("criado_em").returns<Atalho[]>(),
  ]);

  const pendencias = fila.data ?? [];
  const atalhos = listaDeAtalhos.data ?? [];
  const agoraServidor = new Date().toISOString();

  return (
    <div className="vez-page vez-fila-page">
      <CabecalhoPagina titulo="Fila" descricao="Resolva o que depende do consultor e acompanhe o tempo de espera."
        acoes={fila.error ? undefined : <span className="vez-count-chip"><i className="vez-dot" data-tom={pendencias.length ? "atencao" : "ok"} aria-hidden="true" />{pendencias.length ? `${pendencias.length} aguardando` : "Fila em dia"}</span>} />

      {fila.error ? (
        <EstadoVazio icone={AlertCircle} titulo="Não foi possível carregar a fila"
          descricao="A consulta de pendências falhou. Recarregue esta página para tentar novamente."
          acao={<a href="/fila" className="vez-button">Recarregar fila</a>} />
      ) : pendencias.length === 0 ? (
        <EstadoVazio icone={CheckCircle2} titulo="Nenhuma pendência aberta"
          descricao="Quando uma conversa precisar de uma resposta do consultor, a pergunta aparece aqui por ordem de chegada."
          acao={<LinkDiscreto href="/conversas">Ir para conversas</LinkDiscreto>} />
      ) : (
        <>
          {listaDeAtalhos.error && (
            <p className="vez-inline-notice" role="status">Os atalhos não carregaram. Você ainda pode responder às pendências.</p>
          )}
          <FiltrosDaFila registros={pendencias.map((p) => ({
            id: p.id,
            categoria: p.categoria ?? "outro",
            conteudo: (
              <ItemDaFila
                id={p.id}
                conversaId={p.id_conversa}
                criadoEm={p.criado_em}
                agoraServidor={agoraServidor}
                nome={p.conversas?.nome ?? "Sem nome"}
                telefone={p.conversas?.telefone ?? ""}
                pergunta={p.pergunta}
                contexto={p.contexto}
                motivo={p.motivo}
                categoria={p.categoria}
                atalhos={atalhos}
              />
            ),
          }))} />
        </>
      )}
    </div>
  );
}
