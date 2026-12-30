import { PainelOperacao } from "@/components/operacao/PainelOperacao";

export const metadata = { title: "Simulações" };

export default function Simulacoes({ searchParams }: { searchParams: Promise<{ pedido?: string; conversa?: string }> }) {
  return <PainelOperacao area="simulacoes" parametros={searchParams} />;
}
