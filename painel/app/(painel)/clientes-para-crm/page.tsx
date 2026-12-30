import { PainelOperacao } from "@/components/operacao/PainelOperacao";

export const metadata = { title: "Clientes para o CRM" };

export default function ClientesParaCrm({ searchParams }: { searchParams: Promise<{ pedido?: string }> }) {
  return <PainelOperacao area="crm" parametros={searchParams} />;
}
