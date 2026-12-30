import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ConversaHomologacao } from "@/components/operacao/ConversaHomologacao";
import { Rail } from "@/components/painel/Rail";
import { PainelShell } from "@/components/premium/PainelShell";
import { laboratorioLocalPermitido } from "@/lib/laboratorio-local";
import { usuarioAtual } from "@/lib/supabase/servidor";
import "../../(painel)/premium.css";
import "@/components/operacao/operacao.css";

export const metadata: Metadata = { title: "Laboratório interativo" };

export default async function LaboratorioInterativo() {
  if (!laboratorioLocalPermitido((await headers()).get("host"))) notFound();
  if (!await usuarioAtual()) redirect("/entrar");

  return (
    <PainelShell
      monitor={{ abertas: 0, bancoPronto: null, whatsapp: null }}
      navegacao={<Rail abertas={0} rascunhos={0} motorLigado={false} laboratorioLocal />}
      navegacaoMovel={null}
    >
      <ConversaHomologacao />
    </PainelShell>
  );
}
