import type { Metadata } from "next";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { obterConfigIA } from "@/lib/dados";
import { PainelAjustesApple } from "@/components/configuracoes/PainelAjustesApple";
import { CabecalhoPagina } from "@/components/premium/Primitivos";

export const metadata: Metadata = {
  title: "Ajustes",
  description: "Aparência, conta e preferências do painel",
};

export default async function PaginaDeConfiguracoes() {
  const [usuario, configIA] = await Promise.all([usuarioAtual(), obterConfigIA()]);
  return (
    <div className="vez-page">
      <CabecalhoPagina titulo="Ajustes" descricao="Encontre suas preferências e os controles da operação." />
      <PainelAjustesApple usuarioEmail={usuario?.email ?? ""} configIA={configIA} />
    </div>
  );
}
