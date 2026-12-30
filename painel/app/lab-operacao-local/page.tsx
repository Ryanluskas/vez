import { notFound } from "next/navigation";
import { LabOperacao } from "@/components/operacao/LabOperacao";
import { ConversaHomologacao } from "@/components/operacao/ConversaHomologacao";
import "../(painel)/premium.css";
import "@/components/operacao/operacao.css";

export const metadata = { title: "Laboratório da operação" };

export default async function PaginaLabOperacao({ searchParams }: { searchParams: Promise<{ modo?: string }> }) {
  if (process.env.NODE_ENV !== "development" || process.env.VEZ_LAB_OPERACAO_LOCAL !== "1") notFound();
  return (await searchParams).modo === "roteiro" ? <LabOperacao /> : <ConversaHomologacao />;
}
