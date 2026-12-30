import { PainelOperacao } from "@/components/operacao/PainelOperacao";

export const metadata = { title: "Documentação" };

export default function Documentacao({ searchParams }: { searchParams: Promise<{ pedido?: string }> }) {
  return <PainelOperacao area="documentos" parametros={searchParams} />;
}
