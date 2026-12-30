import type { Metadata } from "next";
import fs from "node:fs/promises";
import path from "node:path";
import { FlaskConical } from "lucide-react";
import {
  LaboratorioCliente,
  type DadosLab,
  type AvaliacaoHumanaItem,
} from "@/components/laboratorio/LaboratorioCliente";

export const metadata: Metadata = {
  title: "Vez Lab · Homologação Comportamental Multiagente",
  description: "Laboratório de testes com 100 cenários base + 30 cenários comerciais complexos, IA real e avaliação humana",
};

export const dynamic = "force-dynamic";

async function lerJson<T>(nomeArquivo: string): Promise<T | null> {
  const caminhos = [
    path.resolve(process.cwd(), `../motor/src/lab/resultados/${nomeArquivo}`),
    path.resolve(process.cwd(), `motor/src/lab/resultados/${nomeArquivo}`),
    path.resolve(process.cwd(), `src/lab/resultados/${nomeArquivo}`),
  ];

  for (const c of caminhos) {
    try {
      const conteudo = await fs.readFile(/* turbopackIgnore: true */ c, "utf8");
      return JSON.parse(conteudo) as T;
    } catch {
      // Tenta o próximo caminho
    }
  }
  return null;
}

export default async function PaginaLaboratorio() {
  const [baseline, deterministicoM4, deterministico, iaRealM4, iaReal, biblioteca] = await Promise.all([
    lerJson<DadosLab>("resultado_100_conversas.json"),
    lerJson<DadosLab>("missao_04_deterministico.json"),
    lerJson<DadosLab>("ultimo_resultado.json"),
    lerJson<DadosLab>("missao_04_ia_real.json"),
    lerJson<DadosLab>("ultimo_resultado_ia_real.json"),
    lerJson<AvaliacaoHumanaItem[]>("exemplos_revisados.json"),
  ]);

  const ehDadosLabValido = (d: DadosLab | null): d is DadosLab =>
    Boolean(d && Array.isArray(d.resultados));

  const principal = [deterministicoM4, deterministico, baseline].find(ehDadosLabValido) ?? null;
  const iaFinal = [iaRealM4, iaReal].find(ehDadosLabValido) ?? null;
  const baselineValido = ehDadosLabValido(baseline) ? baseline : null;

  return (
    <div className="w-full max-w-[1440px] px-6 py-6 sm:px-8 space-y-6 select-none">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 pb-3 border-b border-fio">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-mono uppercase tracking-wider text-jade font-semibold flex items-center gap-1.5">
              <FlaskConical className="h-3.5 w-3.5" />
              VEZ LAB · FASE 2 (INTELIGÊNCIA COMERCIAL)
            </span>
            <span className="h-1 w-1 rounded-full bg-texto3" />
            <span className="text-[11px] text-texto3">CapitalCred</span>
          </div>
          <h1 className="mt-1 text-[24px] sm:text-[28px] font-semibold tracking-tight text-texto">
            Laboratório de Clientes Sintéticos
          </h1>
          <p className="mt-0.5 text-[13px] text-texto2">
            Auditoria comportamental separando execuções determinísticas, inferência real de IA, sandbox interativo e biblioteca de revisão humana.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[12px] font-mono text-texto3 px-3 py-1 rounded-full bg-sup border border-fio">
            100 Base + 30 Complexos = 130 Cenários
          </span>
        </div>
      </div>

      {principal ? (
        <LaboratorioCliente
          dadosDeterministico={principal}
          dadosIaReal={iaFinal}
          dadosBaseline={baselineValido}
          bibliotecaInicial={Array.isArray(biblioteca) ? biblioteca : []}
        />
      ) : (
        <div className="rounded-2xl border border-fio bg-sup p-8 text-center space-y-3">
          <FlaskConical className="h-8 w-8 text-jade mx-auto" />
          <h3 className="text-[16px] font-semibold text-texto">
            Nenhuma execução de laboratório encontrada
          </h3>
          <p className="text-[13px] text-texto2 max-w-md mx-auto">
            Execute a suíte no motor para gerar os relatórios:
          </p>
          <pre className="font-mono text-[12px] p-3 rounded-xl bg-fundo border border-fio inline-block text-jade">
            npm run lab:100
          </pre>
        </div>
      )}
    </div>
  );
}
