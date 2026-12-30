"use client";

import { useActionState, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Upload, Table2, Bot } from "lucide-react";
import { subirLista, importarAbordagensBotMaster } from "@/lib/acoes-listas";
import {
  CAMPOS_MAPEAVEIS,
  lerArquivoTabular,
  sugerirMapeamento,
} from "@/lib/listas/importador.mjs";
import type { Resultado } from "@/lib/acoes-painel";
import type { Lista } from "@/lib/campos-da-lista";

type PreviewInfo = {
  cabecalhos: string[];
  linhas: Record<string, unknown>[];
  totalLinhas: number;
  delimitador: string;
};

export function SubirLista({
  listasExistentes = [],
  conexoes = [],
}: {
  listasExistentes?: Lista[];
  conexoes?: Array<{ id: string; nome?: string | null; numero?: string | null }>;
}) {
  const [estado, enviar, carregando] = useActionState(subirLista, {} as Resultado);
  const [estadoMaster, enviarMaster, carregandoMaster] = useActionState(
    importarAbordagensBotMaster,
    {} as Resultado
  );
  const [arquivoNome, setArquivoNome] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewInfo | null>(null);
  const [erroPreview, setErroPreview] = useState<string | null>(null);
  const [mapeamento, setMapeamento] = useState<Record<string, string>>({});
  const form = useRef<HTMLFormElement>(null);

  async function aoSelecionarArquivo(file: File | undefined) {
    setErroPreview(null);
    setPreview(null);
    setMapeamento({});
    setArquivoNome(file?.name ?? null);
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const lido = lerArquivoTabular(buffer, file.name, { xlsxLib: XLSX });
      setPreview({
        cabecalhos: lido.cabecalhos,
        linhas: lido.linhas.slice(0, 5),
        totalLinhas: lido.linhas.length,
        delimitador: lido.delimitador,
      });
      setMapeamento(sugerirMapeamento(lido.cabecalhos));
    } catch (e) {
      setErroPreview((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <form
        ref={form}
        action={enviar}
        className="rounded-2xl border border-fio bg-sup/50 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <input type="hidden" name="mapeamento_json" value={JSON.stringify(mapeamento)} />

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[220px]">
            <span className="rotulo mb-1.5 block">Arquivo (CSV, TXT, XLS, XLSX)</span>
            <input
              type="file"
              name="arquivo"
              accept=".xlsx,.xls,.csv,.txt"
              required
              onChange={(e) => aoSelecionarArquivo(e.target.files?.[0])}
              className="block w-full text-[13px] text-texto2 file:mr-3 file:cursor-pointer file:rounded-xl file:border file:border-fio file:bg-sup2 file:px-3 file:py-2 file:text-[12px] file:font-medium file:text-texto hover:file:border-fio-forte"
            />
          </label>

          <label className="flex-1 min-w-[180px]">
            <span className="rotulo mb-1.5 block">Nome da Lista</span>
            <input
              type="text"
              name="nome"
              placeholder={arquivoNome?.replace(/\.[^.]+$/, "") ?? "Ex: Araguaína — Servidor"}
              className="h-10 w-full rounded-xl border border-fio bg-sup2 px-3.5 text-[13px] text-texto placeholder:text-texto3 focus:border-jade focus:bg-sup focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={carregando || Boolean(erroPreview)}
            className="h-10 rounded-xl bg-jade px-5 text-[13px] font-medium text-jade-texto shadow-sm transition-all hover:bg-jade-forte disabled:opacity-40 cursor-pointer shrink-0 flex items-center gap-2"
          >
            <Upload className="h-4 w-4" />
            {carregando ? "Importando…" : "Confirmar e Importar"}
          </button>
        </div>

        {/* Metadados da lista/campanha */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            name="cidade"
            placeholder="Cidade (ex: Araguaína)"
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto placeholder:text-texto3 focus:border-jade focus:outline-none"
          />
          <input
            type="text"
            name="estado"
            placeholder="UF (ex: TO)"
            maxLength={2}
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto uppercase placeholder:text-texto3 focus:border-jade focus:outline-none"
          />
          <input
            type="text"
            name="convenio"
            placeholder="Convênio (ex: Servidor Estadual)"
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto placeholder:text-texto3 focus:border-jade focus:outline-none"
          />
          <input
            type="text"
            name="origem"
            defaultValue="importacao_manual"
            placeholder="Origem (ex: ArqueiroBot, Bot Master)"
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto placeholder:text-texto3 focus:border-jade focus:outline-none"
          />
          <input
            type="text"
            name="responsavel"
            defaultValue="Ryan"
            placeholder="Responsável"
            className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto placeholder:text-texto3 focus:border-jade focus:outline-none"
          />
          <select
            name="id_conexao"
            defaultValue=""
            aria-label="Número WhatsApp associado"
            className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
          >
            <option value="">WhatsApp associado (opcional)</option>
            {conexoes.map((cx) => (
              <option key={cx.id} value={cx.id}>
                {cx.nome || cx.numero || cx.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </div>

        {/* Mapeamento editável + prévia antes da importação */}
        {preview && (
          <div className="space-y-3 rounded-xl border border-fio bg-sup2/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px] font-medium text-texto">
                <Table2 className="h-4 w-4 text-jade" />
                Prévia: {preview.totalLinhas.toLocaleString("pt-BR")} linhas detectadas (zeros à esquerda preservados)
              </div>
              <span className="text-[11px] font-mono text-texto3">
                delimitador: {preview.delimitador === "\t" ? "TAB" : preview.delimitador}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {CAMPOS_MAPEAVEIS.map((campo) => (
                <label key={campo.chave} className="text-[11px] text-texto3">
                  <span className="block mb-1">
                    {campo.rotulo}
                    {campo.obrigatorio ? <strong className="text-jade ml-1">*</strong> : null}
                  </span>
                  <select
                    value={mapeamento[campo.chave] ?? ""}
                    onChange={(e) =>
                      setMapeamento((prev) => ({
                        ...prev,
                        [campo.chave]: e.target.value,
                      }))
                    }
                    className="h-8 w-full rounded-md border border-fio bg-sup px-2 text-[12px] text-texto focus:border-jade focus:outline-none"
                  >
                    <option value="">— não mapear —</option>
                    {preview.cabecalhos.map((cab) => (
                      <option key={cab} value={cab}>
                        {cab}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {preview.linhas.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-fio">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-sup text-texto3">
                    <tr>
                      {preview.cabecalhos.slice(0, 8).map((cab) => (
                        <th key={cab} className="px-2.5 py-1.5 font-medium whitespace-nowrap">
                          {cab}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fio bg-sup/40">
                    {preview.linhas.map((linha, idx) => (
                      <tr key={idx}>
                        {preview.cabecalhos.slice(0, 8).map((cab) => (
                          <td key={cab} className="px-2.5 py-1.5 text-texto2 whitespace-nowrap font-mono">
                            {String(linha[cab] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <p className="text-[12px] leading-relaxed text-texto3">
          Importar uma nova lista nunca apaga nem sobrescreve listas anteriores. Todos os telefones são validados com país + DDD completo (nunca apenas 8 dígitos), e zeros à esquerda são preservados.
        </p>

        {erroPreview ? <p className="text-[12px] text-brasa">{erroPreview}</p> : null}
        {estado.erro ? (
          <p className={`text-[12px] ${estado.ok ? "text-morno" : "text-brasa"}`}>
            {estado.erro}
          </p>
        ) : null}
        {estado.ok && !estado.erro ? (
          <p className="text-[12px] text-jade">Lista importada com sucesso.</p>
        ) : null}
      </form>

      {/* Importação manual de exportação JSON do WhatsApp Bot Master */}
      <form
        action={enviarMaster}
        className="rounded-2xl border border-fio bg-sup/40 p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex items-center gap-2 w-full text-[12px] font-medium text-texto">
          <Bot className="h-4 w-4 text-jade" />
          Sincronização manual — Abordagens do WhatsApp Bot Master (JSON)
        </div>
        <label className="flex-1 min-w-[200px]">
          <span className="rotulo mb-1 block">Exportação JSON (ex: contatos_enviados.json)</span>
          <input
            type="file"
            name="arquivo"
            accept=".json"
            required
            className="block w-full text-[12px] text-texto2 file:mr-2 file:rounded-lg file:border file:border-fio file:bg-sup2 file:px-2.5 file:py-1.5 file:text-[11px] file:text-texto"
          />
        </label>
        <label className="min-w-[180px]">
          <span className="rotulo mb-1 block">Vincular à lista</span>
          <select
            name="id_lista"
            defaultValue=""
            className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto"
          >
            <option value="">Sem vínculo específico</option>
            {listasExistentes.map((l) => (
              <option key={l.id} value={l.id}>{l.nome}</option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={carregandoMaster}
          className="h-9 rounded-lg border border-fio bg-sup2 px-3.5 text-[12px] font-medium text-texto hover:border-jade disabled:opacity-40 cursor-pointer"
        >
          {carregandoMaster ? "Sincronizando…" : "Sincronizar Abordagens"}
        </button>
        {estadoMaster.erro && (
          <p className={`w-full text-[12px] ${estadoMaster.ok ? "text-morno" : "text-brasa"}`}>
            {estadoMaster.erro}
          </p>
        )}
        {estadoMaster.ok && !estadoMaster.erro && (
          <p className="w-full text-[12px] text-jade">Abordagens sincronizadas.</p>
        )}
      </form>
    </div>
  );
}
