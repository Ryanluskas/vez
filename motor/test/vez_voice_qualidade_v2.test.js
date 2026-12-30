import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  FINALIDADES_AUDIO,
  LISTA_FINALIDADES_AUDIO,
  ROTEIROS_ORIGINAIS_NECESSARIOS,
  ehItemExplicitamenteAprovado,
  inferirFinalidadeComercial,
  validarCompatibilidadeOriginal,
  selecionarAudioOriginalAprovado,
} from "../src/voz/biblioteca_originais.js";
import { decidirCanalEnvio } from "../src/voz/politica_canal.js";
import { criarOrquestradorVozHibrido, AVISO_AUDIO_SINTETICO } from "../src/voz/hibrido.js";
import { criarPersistenciaAudio } from "../src/voz/persistencia_audio.js";

const TEXTO_LONGO_OBJECAO =
  "Entendo totalmente seu cuidado com isso, hoje em dia é importante conferir tudo mesmo. Não cobramos nada antes e não pedimos senha em nenhum momento.";

test("Voz V2.1: todas as 10 finalidades comerciais possuem roteiro curto estruturado", () => {
  assert.equal(LISTA_FINALIDADES_AUDIO.length, 10);
  const fins = new Set(ROTEIROS_ORIGINAIS_NECESSARIOS.map((r) => r.finalidade));
  for (const f of LISTA_FINALIDADES_AUDIO) {
    assert.ok(fins.has(f), `Falta roteiro para finalidade: ${f}`);
  }
  assert.equal(FINALIDADES_AUDIO.TUTORIAL_SANTANDER, "tutorial_santander");
  assert.equal(FINALIDADES_AUDIO.POS_VENDA, "pos_venda");
});

test("Voz V2.2: exige aprovação explícita (NUNCA trata 'não rejeitado' ou 'gerado' como aprovado)", () => {
  assert.equal(ehItemExplicitamenteAprovado({ status: "gerado", avaliacao_humana: null }), false);
  assert.equal(ehItemExplicitamenteAprovado({ status: "pendente_aprovacao", avaliacao_humana: null }), false);
  assert.equal(ehItemExplicitamenteAprovado({ status: "rejeitado", avaliacao_humana: "rejeitado" }), false);
  assert.equal(ehItemExplicitamenteAprovado({ status: "aprovado", avaliacao_humana: "robotico" }), false);
  assert.equal(ehItemExplicitamenteAprovado({ status: "aprovado", avaliacao_humana: "natural" }), true);
  assert.equal(ehItemExplicitamenteAprovado({ status: "aprovado", avaliacao_humana: "excelente" }), true);
});

test("Voz V2.3: prioridade de 7 fatores — original aprovado vence no modo seletivo e respeito a preferência/contexto", () => {
  // 1. Preferência do cliente por texto vence mesmo com original aprovado
  const rPref = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: TEXTO_LONGO_OBJECAO },
    conversa: { preferencia_canal: "texto" },
    vozAtiva: true,
    modoVoz: "seletivo",
    temOriginalAprovado: true,
  });
  assert.equal(rPref.canal, "texto");
  assert.equal(rPref.motivo, "preferencia_cliente_texto");

  // 2. Contexto: opt-out, intervenção humana e conversa encerrada sempre bloqueiam áudio
  for (const [conv, motivo] of [
    [{ opt_out: true }, "contexto_opt_out"],
    [{ so_voce: true }, "contexto_intervencao_humana"],
    [{ estagio: "aguardando_voce" }, "contexto_intervencao_humana"],
    [{ etapa: "encerrado" }, "contexto_conversa_encerrada"],
    [{ atender: false }, "contexto_conversa_encerrada"],
  ]) {
    const r = decidirCanalEnvio({
      rascunho: { categoria: "objecao", texto_sugerido: TEXTO_LONGO_OBJECAO },
      conversa: conv,
      vozAtiva: true,
      modoVoz: "seletivo",
      temOriginalAprovado: true,
    });
    assert.equal(r.canal, "texto");
    assert.equal(r.motivo, motivo);
  }

  // 3. Original aprovado tem prioridade no modo `seletivo` mesmo se o serviço dinâmico estiver offline!
  const rOrig = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: "Pode ficar tranquilo sobre isso." },
    vozAtiva: true,
    modoVoz: "seletivo",
    temOriginalAprovado: true,
    servicoVozDisponivel: false,
  });
  assert.equal(rOrig.canal, "audio");
  assert.equal(rOrig.origem, "original_aprovado");

  // 4. Sem original e sintético rejeitado -> bloqueia e cai para texto
  const rRej = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: TEXTO_LONGO_OBJECAO },
    vozAtiva: true,
    modoVoz: "seletivo",
    audioSinteticoRejeitado: true,
  });
  assert.equal(rRej.canal, "texto");
  assert.equal(rRej.motivo, "sintetico_rejeitado");

  // 5. Sem original e serviço offline -> texto
  const rOff = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: TEXTO_LONGO_OBJECAO },
    vozAtiva: true,
    modoVoz: "seletivo",
    servicoVozDisponivel: false,
  });
  assert.equal(rOff.canal, "texto");
  assert.equal(rOff.motivo, "servico_voz_indisponivel");
});

test("Voz V2.4: compatibilidade semântica (não exige texto literal) + bloqueios factuais rígidos", () => {
  const originalGenerico = {
    id: "orig_ok",
    categoria: "original",
    status: "aprovado",
    avaliacao_humana: "excelente",
    oficial: true,
    finalidade_comercial: "duvidas_frequentes",
    texto: "Entendo totalmente seu cuidado, tem que desconfiar mesmo. Aqui a gente não pede senha e não cobra nada adiantado.",
  };

  // Texto do turno diferente da transcrição, mas mesma finalidade semântica
  const match = validarCompatibilidadeOriginal(originalGenerico, {
    textoAlvo: "Fica tranquilo, não existe cobrança adiantada nem pedido de senha no nosso atendimento.",
    finalidadeAlvo: inferirFinalidadeComercial({ categoria: "objecao", texto: "não cobra adiantado" }),
    nomeCliente: "Marcos",
  });
  assert.equal(match.compativel, true);

  // Bloqueio: gravação com status "gerado" (não aprovado explicitamente)
  assert.equal(
    validarCompatibilidadeOriginal(
      { ...originalGenerico, status: "gerado", avaliacao_humana: null },
      { textoAlvo: "não cobra adiantado", finalidadeAlvo: "duvidas_frequentes" }
    ).compativel,
    false
  );

  // Bloqueio factual: nome diferente na transcrição
  assert.equal(
    validarCompatibilidadeOriginal(
      { ...originalGenerico, texto: "Oi Maria, fica tranquila que não cobramos nada adiantado." },
      { textoAlvo: "não cobra adiantado", finalidadeAlvo: "duvidas_frequentes", nomeCliente: "Carlos" }
    ).motivo,
    "vocativo_incompativel_na_transcricao"
  );

  // Bloqueio factual: valor monetário específico ausente do turno
  assert.equal(
    validarCompatibilidadeOriginal(
      { ...originalGenerico, texto: "Pode ficar tranquilo, sua taxa fica em 1,49% e libera R$ 3.500,00." },
      { textoAlvo: "não cobra adiantado", finalidadeAlvo: "duvidas_frequentes" }
    ).compativel,
    false
  );

  // Bloqueio factual: banco conflitante
  assert.equal(
    validarCompatibilidadeOriginal(
      { ...originalGenerico, texto: "No aplicativo do Bradesco você confere os contratos sem pagar nada." },
      { textoAlvo: "confira seu contrato no app", finalidadeAlvo: "duvidas_frequentes", bancoCliente: "Santander" }
    ).motivo,
    "banco_incompativel_na_transcricao"
  );

  // Ranking: oficial explicitamente aprovado vence outro aprovado comum
  const escolhido = selecionarAudioOriginalAprovado(
    [
      { ...originalGenerico, id: "comum", oficial: false, avaliacao_humana: "natural" },
      { ...originalGenerico, id: "oficial", oficial: true, avaliacao_humana: "excelente" },
      { ...originalGenerico, id: "nao_aprovado", status: "pendente_aprovacao", oficial: true },
    ],
    {
      textoAlvo: "Entendo o receio, não pedimos senha nem pagamento adiantado.",
      finalidadeAlvo: "duvidas_frequentes",
    }
  );
  assert.equal(escolhido?.id, "oficial");
});

test("Voz V2.5: orquestrador híbrido bloqueia sintético rejeitado, reutiliza original aprovado e mantém aviso transparente", async () => {
  let gerou = 0;
  const orq = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() {
        return {
          itens: [
            {
              id: "orig_aprov",
              categoria: "original",
              status: "aprovado",
              avaliacao_humana: "excelente",
              oficial: true,
              finalidade_comercial: "confirmacao_recebimento",
              texto: "Perfeito, recebi certinho aqui! Já vou conferir e te retorno.",
            },
            {
              id: "sint_rej",
              categoria: "gerado",
              status: "rejeitado",
              avaliacao_humana: "robotico",
              voz: "voice_5e26whak38o9",
              texto: "Texto que o Ryan achou robótico.",
            },
          ],
        };
      },
      async gerarAudio() {
        gerou++;
        return {
          cache_hit: false,
          item: { id: "novo", status: "gerado", avaliacao_tecnica: { nota_tecnica: 9.0 } },
        };
      },
    },
  });

  const rOrig = await orq.prepararRespostaVocal({
    texto: "Recebi certinho seus arquivos aqui!",
    categoria: "confirmacao",
  });
  assert.equal(rOrig.modo, "audio_original_consultor");
  assert.equal(rOrig.item.id, "orig_aprov");
  assert.equal(rOrig.identificacaoSintetica, false);
  assert.equal(gerou, 0);

  const rRej = await orq.prepararRespostaVocal({
    texto: "Texto que o Ryan achou robótico.",
    voz: "voice_5e26whak38o9",
  });
  assert.equal(rRej.modo, "texto");
  assert.equal(rRej.motivo, "sintetico_rejeitado_pelo_consultor");
  assert.equal(gerou, 0);

  const rNovo = await orq.prepararRespostaVocal({
    texto: "Vou verificar as opções disponíveis com calma e já volto aqui.",
    voz: "voice_5e26whak38o9",
  });
  assert.equal(rNovo.modo, "audio_sintetico_gerado");
  assert.equal(rNovo.identificacaoSintetica, true);
  assert.equal(rNovo.avisoSintetico, AVISO_AUDIO_SINTETICO);
  assert.equal(gerou, 1);
});

test("Voz V2.6: controle de repetição, lock simultâneo, restart, bloqueio de texto duplicado e fallback pré-envio", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vez-voz-v2-"));
  const arq = path.join(dir, "estado_audio.json");
  try {
    const p1 = criarPersistenciaAudio({ caminhoArquivo: arq });

    // Lock síncrono impede duas gerações simultâneas para o mesmo evento
    const r1 = p1.reservarAudio({
      idConversa: "conv_1",
      idMensagemEntrada: "evt_10",
      audioId: "a1",
      texto: "Explicação inicial sobre o contrato.",
      finalidadeComercial: "explicacao_consultoria",
    });
    const r2 = p1.reservarAudio({
      idConversa: "conv_1",
      idMensagemEntrada: "evt_10",
      audioId: "a1",
      texto: "Explicação inicial sobre o contrato.",
      finalidadeComercial: "explicacao_consultoria",
    });
    assert.equal(r1.reservado, true);
    assert.equal(r2.reservado, false);
    assert.equal(r2.motivo, "geracao_simultanea_em_andamento");

    // Falha ANTES de qualquer transmissão libera reserva -> fallback seguro para texto
    p1.liberarReservaFalhaPreEnvio({
      idConversa: "conv_1",
      idMensagemEntrada: "evt_10",
      texto: "Explicação inicial sobre o contrato.",
      motivo: "http_429_sintese",
    });
    const rLiberado = p1.verificarTextoDuplicandoAudio({
      idConversa: "conv_1",
      idMensagemEntrada: "evt_10",
      texto: "Explicação inicial sobre o contrato.",
    });
    assert.equal(rLiberado.bloqueado, false);

    // Após resultado_incerto, reinício NÃO permite áudio nem texto duplicado
    p1.registrarTentativa({
      idConversa: "conv_1",
      tipo: "audio",
      idMensagemEntrada: "evt_20",
      audioId: "a2",
      texto: "Áudio com timeout de rede.",
      estadoEntrega: "resultado_incerto",
    });
    const p2 = criarPersistenciaAudio({ caminhoArquivo: arq }); // simula restart
    assert.equal(
      p2.verificarDuplicidadeAudio({ idConversa: "conv_1", idMensagemEntrada: "evt_20", texto: "Áudio com timeout de rede." }).bloqueado,
      true
    );
    assert.equal(
      p2.verificarTextoDuplicandoAudio({ idConversa: "conv_1", idMensagemEntrada: "evt_20", texto: "Áudio com timeout de rede." }).bloqueado,
      true
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
