import type { Metadata } from "next";
import { AudioLines } from "lucide-react";
import { VoiceStudioCliente } from "@/components/voz/VoiceStudioCliente";

export const metadata: Metadata = {
  title: "Vez Voice Studio · Laboratório de Vozes pt-BR",
  description: "Síntese local, comparação A/B, perfis masculinos originais e biblioteca de áudios da CapitalCred.",
};

export const dynamic = "force-dynamic";

export default function PaginaVoz() {
  return (
    <div className="w-full max-w-[1440px] px-6 py-6 sm:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 pb-3 border-b border-fio">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-mono uppercase tracking-wider text-jade font-semibold flex items-center gap-1.5">
              <AudioLines className="h-3.5 w-3.5" />
              VEZ VOICE STUDIO · LABORATÓRIO LOCAL
            </span>
            <span className="h-1 w-1 rounded-full bg-texto3" />
            <span className="text-[11px] text-texto3">CapitalCred</span>
          </div>
          <h1 className="mt-1 text-[24px] sm:text-[28px] font-semibold tracking-tight text-texto">
            Estúdio e Laboratório de Vozes
          </h1>
          <p className="mt-0.5 text-[13px] text-texto2">
            Síntese local em português brasileiro com licenças comerciais compatíveis, comparação A/B, avaliação técnica objetiva e biblioteca híbrida.
          </p>
        </div>

        <span className="text-[11px] font-mono text-texto3 px-3 py-1 rounded-full bg-sup border border-fio self-start sm:self-auto">
          100% Local · CPU / Pronto para GPU
        </span>
      </div>

      <VoiceStudioCliente />
    </div>
  );
}
