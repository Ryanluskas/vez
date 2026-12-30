import test from "node:test";
import assert from "node:assert/strict";
import {
  contemValorFinanceiro,
  validarIntegridadeFinanceiraParaAudio,
  criarOrquestradorVozHibrido,
} from "../src/voz/hibrido.js";

test("detecta valores financeiros e bloqueia síntese sem simulação validada", async () => {
  assert.equal(contemValorFinanceiro("Oi, boa tarde! Tudo bem?"), false);
  assert.equal(contemValorFinanceiro("Valor líquido de R$ 6.955,53 em 84 meses."), true);

  const bloq = validarIntegridadeFinanceiraParaAudio(
    "Seu líquido estimado é R$ 6.955,53.",
    null
  );
  assert.equal(bloq.ok, false);
  assert.equal(bloq.motivo, "simulacao_nao_validada");

  const divergente = validarIntegridadeFinanceiraParaAudio(
    "Seu líquido estimado é R$ 7.500,00.",
    { valor: "R$ 6.955,53", parcela: "R$ 298,50", prazo: "84 meses" }
  );
  assert.equal(divergente.ok, false);
  assert.equal(divergente.motivo, "valor_sem_lastro_na_simulacao");

  const ok = validarIntegridadeFinanceiraParaAudio(
    "Na opção de 84 meses, o líquido é R$ 6.955,53 e parcela R$ 298,50.",
    { valor: "R$ 6.955,53", parcela: "R$ 298,50", prazo: "84 meses" }
  );
  assert.equal(ok.ok, true);
});

test("prioriza áudio original do consultor sobre síntese", async () => {
  let chamouGerar = false;
  const orq = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        return {
          itens: [
            { id: "orig-1", categoria: "original", chave_frequente: "saudacao_inicial", status: "aprovado" },
          ],
        };
      },
      async gerarAudio() {
        chamouGerar = true;
        return {};
      },
    },
  });

  const resp = await orq.prepararRespostaVocal({
    texto: "Oi, boa tarde! Aqui é o Vez.",
    chaveFrequente: "saudacao_inicial",
  });
  assert.equal(resp.modo, "audio_original_consultor");
  assert.equal(resp.identificacaoSintetica, false);
  assert.equal(chamouGerar, false);
});

test("reaproveita cache aprovado e não regera áudio idêntico", async () => {
  let chamouGerar = false;
  const texto = "Perfeito então! Vou te mandar a listinha dos documentos.";
  const orq = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        return {
          itens: [
            { id: "freq-1", categoria: "frequente", chave_frequente: "lista_documentos", status: "aprovado", texto },
          ],
        };
      },
      async gerarAudio() {
        chamouGerar = true;
        return {};
      },
    },
  });

  const resp = await orq.prepararRespostaVocal({ texto, chaveFrequente: "lista_documentos" });
  assert.equal(resp.modo, "audio_cache_aprovado");
  assert.equal(resp.reutilizadoCache, true);
  assert.equal(resp.identificacaoSintetica, true);
  assert.equal(chamouGerar, false);
});

test("apresentação financeira exige aprovação humana e condições por escrito", async () => {
  const orq = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        return { itens: [] };
      },
      async gerarAudio() {
        return {
          cache_hit: false,
          item: { id: "g1", avaliacao_tecnica: { nota_tecnica: 8.8 } },
        };
      },
    },
  });

  const resp = await orq.prepararRespostaVocal({
    texto: "Na primeira opção, o líquido é R$ 6.955,53 e parcela R$ 298,50.",
    simulacaoValidada: { valor: "R$ 6.955,53", parcela: "R$ 298,50" },
    condicoesPorEscrito: "Opção 1: líquido R$ 6.955,53 | parcela R$ 298,50 | prazo 84 meses",
  });
  assert.equal(resp.modo, "audio_sintetico_gerado");
  assert.equal(resp.requerAprovacaoHumana, true);
  assert.equal(resp.identificacaoSintetica, true);
  assert.match(resp.avisoSintetico, /sintética/i);
  assert.ok(resp.condicoesPorEscrito.includes("6.955,53"));
});

test("degrada para modo texto quando serviço de voz está offline ou falha", async () => {
  const orqOffline = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        throw new Error("ECONNREFUSED");
      },
    },
  });
  const r1 = await orqOffline.prepararRespostaVocal({ texto: "Ah, tranquilo! Pode olhar com calma." });
  assert.equal(r1.modo, "texto");
  assert.equal(r1.fallbackTexto, true);
  assert.equal(r1.motivo, "servico_voz_offline");

  const orqBaixaQualidade = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        return { itens: [] };
      },
      async gerarAudio() {
        return { item: { id: "bad", avaliacao_tecnica: { nota_tecnica: 2.1 } } };
      },
    },
  });
  const r2 = await orqBaixaQualidade.prepararRespostaVocal({ texto: "Teste de fallback." });
  assert.equal(r2.modo, "texto");
  assert.equal(r2.fallbackTexto, true);
  assert.equal(r2.motivo, "qualidade_tecnica_insuficiente");
});
