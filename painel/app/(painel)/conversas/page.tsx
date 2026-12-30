import type { Metadata } from "next";
import { CircleAlert } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { CentralAtendimento } from "@/components/conversas/CentralAtendimento";
import { EstadoVazio } from "@/components/premium/Primitivos";
import { obterMensagensDaConversa, obterFatosDaConversa } from "@/lib/dados";
import type { Conversa } from "@/lib/tipos";
import "./conversas.css";

export const metadata: Metadata = {
  title: "Conversas",
  description: "Central de atendimento WhatsApp do Vez",
};

const campos =
  "id, telefone, nome, estagio, etapa, ultima_mensagem, atualizado_em, atender, seguir, followups_enviados, ultima_direcao, so_voce, qualificacao, opt_out, opt_out_em, motivo_opt_out, origem_contato, observacoes, motivo_perda";

export default async function PaginaDeConversas({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("conversas")
    .select(campos)
    .order("atualizado_em", { ascending: false })
    .limit(100);

  if (error) {
    return (
      <div className="vez-page">
        <h1 className="mb-4 text-2xl font-semibold">Conversas</h1>
        <EstadoVazio icone={CircleAlert} titulo="Conversas indisponíveis"
          descricao="O painel não conseguiu carregar os contatos. Recarregue a página para tentar novamente." />
      </div>
    );
  }

  const conversas = (data as Conversa[]) ?? [];
  let selecionada = conversas.find((conversa) => conversa.id === id);
  if (typeof id === "string" && id && !selecionada) {
    const { data: conversa } = await supabase.from("conversas").select(campos).eq("id", id).maybeSingle();
    if (conversa) {
      selecionada = conversa as Conversa;
      conversas.unshift(selecionada);
    }
  }

  const conversaAtivaId = id ? selecionada?.id ?? null : conversas[0]?.id ?? null;
  const [mensagens, fatos] = await Promise.all([
    conversaAtivaId ? obterMensagensDaConversa(conversaAtivaId) : [],
    conversaAtivaId ? obterFatosDaConversa(conversaAtivaId) : [],
  ]);

  return (
    <CentralAtendimento
      conversas={conversas}
      conversaInicialId={conversaAtivaId}
      conversaAbertaNoCelular={Boolean(selecionada)}
      conversaIndisponivel={Boolean(id && !selecionada)}
      mensagensIniciais={mensagens}
      fatosIniciais={fatos}
    />
  );
}
