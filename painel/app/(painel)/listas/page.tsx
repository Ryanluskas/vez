import type { Metadata } from "next";
import { CabecalhoDeTela, Tela } from "@/components/ui/Tela";
import { SubirLista } from "@/components/listas/SubirLista";
import { CartaoDaLista } from "@/components/listas/CartaoDaLista";
import { DashboardListas } from "@/components/listas/DashboardListas";
import { DemonstracaoFluxoComercial } from "@/components/listas/DemonstracaoFluxoComercial";
import { OQueOBotFala } from "@/components/listas/OQueOBotFala";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Lista } from "@/lib/campos-da-lista";

export const metadata: Metadata = { title: "Listas e Campanhas" };

export default async function PaginaDeListas() {
  const supabase = await criarClienteServidor();

  // Tenta ler colunas da Migration 30; cai para o schema legado sem quebrar a página.
  let migration30Aplicada = true;
  let listas: Lista[] | null = null;
  let erroListas: { message: string } | null = null;

  const resV2 = await supabase
    .from("listas")
    .select("id, nome, arquivo, linhas, ativa, criado_em, cidade, estado, convenio, origem, id_conexao, situacao, responsavel, historico")
    .order("criado_em", { ascending: false })
    .returns<Lista[]>();

  if (!resV2.error) {
    listas = resV2.data;
  } else {
    migration30Aplicada = false;
    const resLegado = await supabase
      .from("listas")
      .select("id, nome, arquivo, linhas, ativa, criado_em")
      .order("criado_em", { ascending: false })
      .returns<Lista[]>();
    listas = resLegado.data;
    erroListas = resLegado.error;
  }

  const [{ data: prefs }, { data: conexoes }] = await Promise.all([
    supabase.from("preferencias").select("campos_da_lista, porcentagem_reducao").maybeSingle(),
    supabase.from("conexoes").select("id, nome, numero").limit(20),
  ]);

  let abordagens: Array<{ id_lista?: string | null; status: string; confirmada?: boolean; respondeu?: boolean }> = [];
  let conversas: Array<{ id_lista_origem?: string | null; estado_operacional?: string | null; opt_out?: boolean }> = [];

  if (migration30Aplicada) {
    const [resAb, resConv] = await Promise.all([
      supabase.from("bot_master_abordagens").select("id_lista, status, confirmada, respondeu").limit(5000),
      supabase.from("conversas").select("id_lista_origem, estado_operacional, opt_out").limit(5000),
    ]);
    if (!resAb.error && resAb.data) abordagens = resAb.data;
    else migration30Aplicada = false;
    if (!resConv.error && resConv.data) conversas = resConv.data;
  }

  if (erroListas) {
    return (
      <Tela>
        <CabecalhoDeTela titulo="Listas e Campanhas" linha="Falta uma parte do banco para esta tela." />
        <div className="rounded-lg border border-fio bg-sup p-5">
          <p className="text-[13px] leading-relaxed text-texto2">
            Rode <code className="num text-texto">banco/19_listas.sql</code> no SQL Editor do
            Supabase e recarregue.
          </p>
        </div>
      </Tela>
    );
  }

  const todas = listas ?? [];
  const ativas = todas.filter((l) => l.ativa);
  const clientes = ativas.reduce((soma, l) => soma + l.linhas, 0);

  return (
    <Tela>
      <CabecalhoDeTela
        titulo="Listas e Campanhas"
        linha={
          todas.length === 0
            ? "Importe planilhas CSV, TXT ou XLSX por cidade/convênio e acompanhe cada etapa até o CRM."
            : `${clientes.toLocaleString("pt-BR")} contatos em ${ativas.length} lista${
                ativas.length === 1 ? "" : "s"
              } ativa${ativas.length === 1 ? "" : "s"} (${todas.length} total).`
        }
        rotulo="Operação CapitalCred"
      />

      <SubirLista listasExistentes={todas} conexoes={conexoes ?? []} />

      <DashboardListas
        listas={todas}
        abordagens={abordagens}
        conversas={conversas}
        conexoes={conexoes ?? []}
        migration30Aplicada={migration30Aplicada}
      />

      {todas.length > 0 ? (
        <div className="mt-6 space-y-3">
          {todas.map((l) => (
            <CartaoDaLista key={l.id} lista={l} />
          ))}
        </div>
      ) : null}

      <DemonstracaoFluxoComercial />

      <OQueOBotFala
        camposLigados={prefs?.campos_da_lista ?? []}
        porcentagem={prefs?.porcentagem_reducao ?? 100}
        temLista={ativas.length > 0}
      />
    </Tela>
  );
}
