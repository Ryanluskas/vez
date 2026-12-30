import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { laboratorioLocalPermitido } from "@/lib/laboratorio-local";
import { Rail } from "@/components/painel/Rail";
import { MobileBottomBar } from "@/components/painel/MobileBottomBar";
import { Pulso } from "@/components/painel/Pulso";
import { PainelShell } from "@/components/premium/PainelShell";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { resumoDoPainel, conexoesDoUsuario } from "@/lib/dados";
import "./premium.css";

export default async function LayoutDoPainel({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");

  const [{ abertas, rascunhos, followups, bancoPronto }, { conexoes, tabelaPronta }] = await Promise.all([
    resumoDoPainel(),
    conexoesDoUsuario(),
  ]);
  const whatsapp = tabelaPronta ? conexoes.some((conexao) => conexao.ligado) : null;

  return (
    <PainelShell
      monitor={{ abertas, bancoPronto, whatsapp }}
      navegacao={<Rail abertas={abertas} rascunhos={rascunhos} followups={followups} motorLigado={whatsapp === true}
        laboratorioLocal={laboratorioLocalPermitido((await headers()).get("host"))} />}
      navegacaoMovel={<MobileBottomBar abertas={abertas} followups={followups} />}
    >
      {children}
      <Pulso />
    </PainelShell>
  );
}
