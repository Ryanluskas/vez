"use client";

import { AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { EstadoVazio } from "@/components/premium/Primitivos";

export default function ErroPainel({ retry, reset }: { retry?: () => void; reset?: () => void }) {
  const router = useRouter();
  return (
    <div className="vez-page">
      <EstadoVazio icone={AlertCircle} titulo="Não foi possível carregar esta página"
        descricao="Você pode tentar novamente ou abrir outra área pelo menu."
        acao={<button type="button" className="vez-button" onClick={retry ?? reset ?? (() => router.refresh())}>Tentar novamente</button>} />
    </div>
  );
}
