import { writeFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { mkdir } from "node:fs/promises";

/**
 * Coletor e agregador de telemetria por requisição para o VEZ LAB 2.0.
 *
 * Registra para cada chamada de IA:
 * - Provedor (ex: openrouter)
 * - Modelo solicitado e modelo efetivo retornado
 * - Tokens de entrada e saída
 * - Custo reportado pela API ou estimado
 * - Latência em milissegundos
 * - Status (200, fallback, erro) e flags de contingência
 * - Papel da chamada (cliente sintético, Vez sob teste, avaliador semântico)
 * - ID da conversa / cenário correspondente
 */
export class TelemetriaLab {
  constructor({ arquivoSaida = null } = {}) {
    this.arquivoSaida = arquivoSaida;
    this.requisicoes = [];
  }

  registrar({
    papel, // "cliente" | "vez" | "avaliador"
    idCenario = null,
    idConversa = null,
    provedor = "openrouter",
    modeloSolicitado = null,
    modeloEfetivo = null,
    tokensEntrada = 0,
    tokensSaida = 0,
    custoUsd = 0,
    latenciaMs = 0,
    status = 200,
    fallback = false,
    erro = null,
    timestamp = new Date().toISOString(),
  }) {
    const tokensTotal = (Number(tokensEntrada) || 0) + (Number(tokensSaida) || 0);
    const registro = {
      id: `req-${this.requisicoes.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
      papel: papel || "desconhecido",
      idCenario,
      idConversa,
      provedor: provedor || "openrouter",
      modeloSolicitado: modeloSolicitado || "desconhecido",
      modeloEfetivo: modeloEfetivo || modeloSolicitado || "desconhecido",
      tokensEntrada: Number(tokensEntrada) || 0,
      tokensSaida: Number(tokensSaida) || 0,
      tokensTotal,
      custoUsd: Number(custoUsd) || 0,
      latenciaMs: Math.round(Number(latenciaMs) || 0),
      status: Number(status) || (erro ? 500 : 200),
      fallback: Boolean(fallback),
      erro: erro ? String(erro).slice(0, 300) : null,
      timestamp,
    };
    this.requisicoes.push(registro);
    return registro;
  }

  obterResumo() {
    const total = this.requisicoes.length;
    if (total === 0) {
      return {
        totalRequisicoes: 0,
        tokensTotal: 0,
        tokensEntrada: 0,
        tokensSaida: 0,
        custoTotalUsd: 0,
        latenciaMediaMs: 0,
        latenciaP95Ms: 0,
        porPapel: {},
        porModelo: {},
      };
    }

    let tokensEntrada = 0;
    let tokensSaida = 0;
    let custoTotalUsd = 0;
    const latencias = [];
    const porPapel = {
      cliente: { chamadas: 0, tokens: 0, custoUsd: 0, latenciaTotal: 0 },
      vez: { chamadas: 0, tokens: 0, custoUsd: 0, latenciaTotal: 0 },
      avaliador: { chamadas: 0, tokens: 0, custoUsd: 0, latenciaTotal: 0 },
    };
    const porModelo = {};

    for (const r of this.requisicoes) {
      tokensEntrada += r.tokensEntrada;
      tokensSaida += r.tokensSaida;
      custoTotalUsd += r.custoUsd;
      latencias.push(r.latenciaMs);

      const papel = r.papel in porPapel ? r.papel : "outros";
      if (!porPapel[papel]) porPapel[papel] = { chamadas: 0, tokens: 0, custoUsd: 0, latenciaTotal: 0 };
      porPapel[papel].chamadas++;
      porPapel[papel].tokens += r.tokensTotal;
      porPapel[papel].custoUsd += r.custoUsd;
      porPapel[papel].latenciaTotal += r.latenciaMs;

      const mod = r.modeloEfetivo || r.modeloSolicitado;
      if (!porModelo[mod]) porModelo[mod] = { chamadas: 0, tokens: 0, custoUsd: 0, latenciaTotal: 0 };
      porModelo[mod].chamadas++;
      porModelo[mod].tokens += r.tokensTotal;
      porModelo[mod].custoUsd += r.custoUsd;
      porModelo[mod].latenciaTotal += r.latenciaMs;
    }

    latencias.sort((a, b) => a - b);
    const p95Idx = Math.floor(latencias.length * 0.95);
    const latenciaP95Ms = latencias[Math.min(p95Idx, latencias.length - 1)] || 0;
    const latenciaMediaMs = Math.round(latencias.reduce((a, b) => a + b, 0) / latencias.length);

    for (const k of Object.keys(porPapel)) {
      porPapel[k].latenciaMediaMs = porPapel[k].chamadas ? Math.round(porPapel[k].latenciaTotal / porPapel[k].chamadas) : 0;
      delete porPapel[k].latenciaTotal;
    }
    for (const k of Object.keys(porModelo)) {
      porModelo[k].latenciaMediaMs = porModelo[k].chamadas ? Math.round(porModelo[k].latenciaTotal / porModelo[k].chamadas) : 0;
      delete porModelo[k].latenciaTotal;
    }

    return {
      totalRequisicoes: total,
      tokensTotal: tokensEntrada + tokensSaida,
      tokensEntrada,
      tokensSaida,
      custoTotalUsd: Number(custoTotalUsd.toFixed(6)),
      latenciaMediaMs,
      latenciaP95Ms,
      porPapel,
      porModelo,
    };
  }

  async salvar(caminho = this.arquivoSaida) {
    if (!caminho) return;
    await mkdir(dirname(caminho), { recursive: true });
    const dados = {
      geradoEm: new Date().toISOString(),
      resumo: this.obterResumo(),
      requisicoes: this.requisicoes,
    };
    await writeFile(caminho, JSON.stringify(dados, null, 2), "utf8");
    return dados;
  }
}
