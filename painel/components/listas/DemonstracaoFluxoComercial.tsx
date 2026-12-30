"use client";

import { useState } from "react";
import { Play, RotateCcw, CheckCircle2, ShieldCheck, ArrowRight } from "lucide-react";

type EtapaDemo = {
  id: string;
  titulo: string;
  ator: string;
  estado: string;
  mensagem: string;
  detalheTecnico: string;
  alerta?: string;
};

const ROTEIRO_DEMO: EtapaDemo[] = [
  {
    id: "import",
    titulo: "1. Importação da lista (dados fictícios)",
    ator: "Ryan / Painel",
    estado: "IMPORTADO",
    mensagem: "Lista 01 — Araguaína · Servidor Estadual · 1 contato fictício (CPF 529.982.247-25, matrícula 00048192 com zeros preservados).",
    detalheTecnico: "Telefone completo validado (5563900001111). Zeros à esquerda preservados em CPF e matrícula. Nenhuma lista anterior foi sobrescrita.",
  },
  {
    id: "bot_master",
    titulo: "2. Abordagem inicial enviada pelo WhatsApp Bot Master",
    ator: "Bot Master",
    estado: "ABORDADO",
    mensagem: "“Oi, bom dia! Tudo bem? Estou falando com a Maria mesmo?”",
    detalheTecnico: "Status: abordagem_enviada. O Vez reconhece que a abordagem já ocorreu e NÃO envia segunda saudação.",
  },
  {
    id: "identidade",
    titulo: "3. Cliente responde “Sim” — confirmação de identidade",
    ator: "Cliente → Vez",
    estado: "IDENTIDADE_CONFIRMADA",
    mensagem: "Cliente: “Sim” · Ryan | CapitalCred: “Boa tarde, Maria! Tudo bem? Você está falando com o atendimento do Ryan, consultor financeiro aqui da Capital Cred. Essa primeira etapa é automatizada. :) Posso solicitar sua simulação sem compromisso?”",
    detalheTecnico: "Trava de handoff ativada (Bot Master pausado). Identidade confirmada ≠ autorização de simulação! Nenhum pedido enviado à Allana ainda.",
    alerta: "NÃO enviou à Allana apenas por causa do 'Sim' de identidade.",
  },
  {
    id: "autorizacao",
    titulo: "4. Autorização explícita + Pedido 3 linhas para Allana Bot",
    ator: "Cliente → Vez → Allana (simulado)",
    estado: "AGUARDANDO_ALLANA",
    mensagem: "Cliente: “Pode fazer a simulação” · Payload 3 linhas:\nMARIA EXEMPLO SINTETICA\n529.982.247-25\nAraguaína",
    detalheTecnico: "Somente após autorização explícita o pedido de exatamente 3 linhas é enfileirado (nunca enviado ao grupo real de 52 pessoas em teste).",
  },
  {
    id: "proposta_60_40",
    titulo: "5. Retorno simulado da Allana + Regra 60/40",
    ator: "Allana → Vez → Ryan",
    estado: "PROPOSTA_APRESENTADA",
    mensagem: "Liberação total simulada: R$ 10.000,00 · Líquido cliente (60%): R$ 6.000,00 · Prestação de Serviço / PS (40%): R$ 4.000,00. Valores exibidos com transparência e sem margem positiva automática.",
    detalheTecnico: "Regra financeira estrita 60/40 validada em código determinístico. Nenhuma taxa de 1,40% inventada.",
  },
  {
    id: "docs",
    titulo: "6. Coleta e validação documental",
    ator: "Cliente → Vez",
    estado: "DOCUMENTACAO_RECEBIDA",
    mensagem: "Documentos recebidos e conferidos: RG/CNH, comprovante de endereço, contracheque/extrato e dados bancários.",
    detalheTecnico: "Checklist dinâmica atualizada sem repetir pedidos de documentos já recebidos.",
  },
  {
    id: "crm",
    titulo: "7. Texto Correntista + Dossiê CoreSys CRM",
    ator: "Vez → Ryan / Gerente",
    estado: "PRONTO_PARA_CONFERENCIA",
    mensagem: "Texto Correntista gerado (modelo fictício):\nNome: MARIA EXEMPLO SINTETICA\nCPF: 529.982.247-25\nConvênio: Servidor Estadual · Cidade: Araguaína\nLiberação total: R$ 10.000,00 | Líquido (60%): R$ 6.000,00 | PS (40%): R$ 4.000,00",
    detalheTecnico: "Dossiê pronto para conferência do Ryan antes do envio ao CoreSys CRM.",
    alerta: "Nova proposta pronta para conferência.",
  },
];

export function DemonstracaoFluxoComercial() {
  const [passoAtual, setPassoAtual] = useState(0);

  return (
    <section className="mt-8 rounded-2xl border border-fio bg-sup/50 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-jade" />
            <h2 className="font-display text-[16px] font-semibold text-texto">
              Demonstração Interativa — Fluxo Comercial Completo (100% Fictício)
            </h2>
          </div>
          <p className="mt-1 text-[12px] text-texto2">
            Simula localmente cada etapa (Importação → Bot Master → Identidade ≠ Autorização → Allana → 60/40 → Docs → CRM) sem enviar nenhuma mensagem real.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPassoAtual(0)}
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto2 hover:text-texto flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar
          </button>
          <button
            type="button"
            onClick={() => setPassoAtual((p) => Math.min(ROTEIRO_DEMO.length - 1, p + 1))}
            disabled={passoAtual >= ROTEIRO_DEMO.length - 1}
            className="h-9 rounded-lg bg-jade px-3.5 text-[12px] font-medium text-jade-texto hover:bg-jade-forte disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            {passoAtual >= ROTEIRO_DEMO.length - 1 ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Fluxo concluído
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Avançar etapa
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {ROTEIRO_DEMO.slice(0, passoAtual + 1).map((etapa) => (
          <div key={etapa.id} className="rounded-xl border border-fio bg-sup2/70 p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-[13px] text-texto">{etapa.titulo}</strong>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-texto3">{etapa.ator}</span>
                <span className="rounded-md border border-jade/30 bg-jade/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-jade">
                  {etapa.estado}
                </span>
              </div>
            </div>
            <p className="whitespace-pre-line text-[12px] leading-relaxed text-texto">
              {etapa.mensagem}
            </p>
            <p className="text-[11px] text-texto3">{etapa.detalheTecnico}</p>
            {etapa.alerta && (
              <div className="rounded-lg border border-jade/40 bg-jade/10 px-3 py-1.5 text-[12px] font-semibold text-jade">
                {etapa.alerta}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
