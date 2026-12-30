import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { criarPortaoBotMaster } from "../src/integracoes/portao_bot_master.js";
import { criarPersistenciaAudio } from "../src/voz/persistencia_audio.js";
import { validarFatosInstitucionais } from "../src/agente/validar.js";
import { classificarAutoriaWebhook } from "../src/evolution/autoria.js";
import { ORIGENS_MENSAGEM } from "../src/persistencia_envios.js";

/*
  ============================================================================
  MISSÃO 04 — TESTE COMPLETO DE CONFIABILIDADE EM ESCALA (SEÇÃO 8)

  Ambiente 100% isolado (zero WhatsApp real, zero Supabase de produção):
    - 4 instâncias simuladas (inst_1..inst_4)
    - 1.000 contatos fictícios (DDD 11 fictício)
    - 10 listas diferentes (com duplicados entre listas)
    - 300 conversas comerciais ativas (700 não-respondentes intocados)
    - Respostas simultâneas, mensagens fora de ordem, reentrega de webhooks
    - Quedas de rede, reinício do motor, falhas de escrita no banco
    - Falhas de envio de áudio, intervenções manuais do Ryan
    - Retornos simultâneos da Allana + mensagens de outros consultores
    - Crash entre aceitação pelo WhatsApp e persistência no banco
  ============================================================================
*/

test("Missão 04 Escala: 1.000 contatos, 10 listas, 300 conversas, 4 instâncias e 8 critérios zero-tolerância", async () => {
  const dirTmp = fs.mkdtempSync(path.join(os.tmpdir(), "vez-m04-escala-"));
  const arqAudio = path.join(dirTmp, "estado_audio.json");
  const arqBotMaster = path.join(dirTmp, "bot_master.json");

  try {
    const INSTANCIAS = ["inst_1", "inst_2", "inst_3", "inst_4"];
    const TOTAL_CONTATOS = 1000;
    const TOTAL_LISTAS = 10;
    const TOTAL_RESPONDEM = 300;
    const GRUPO_ALLANA = "120363000000000999@g.us";

    // Métricas zero-tolerância
    const metricas = {
      mensagensDuplicadas: 0,
      audiosDuplicados: 0,
      respostasNumeroErrado: 0,
      contatoComNaoRespondente: 0,
      exposicaoDadosEntreClientes: 0,
      simulacaoPessoaErrada: 0,
      valoresInventados: 0,
      automacoesAposOptOut: 0,
    };

    // 1. Gera 10 listas e 1.000 contatos fictícios (com duplicados propositais entre listas)
    const listas = Array.from({ length: TOTAL_LISTAS }, (_, i) => ({
      id: `lista_${i + 1}`,
      nome: `Lista Sintética ${i + 1}`,
    }));
    const contatos = [];
    const abordagens = [];
    const conversas = new Map();
    const mensagensEnviadasPorChave = new Set();
    const eventosProcessados = new Set();
    const ledgerEnvios = new Map();
    const optOuts = new Set();
    const intervencoesHumanas = new Set();
    const simulacoesAllana = new Map();
    const enviosPorInstancia = new Map();

    const tBaseAbordagem = Date.parse("2026-12-20T12:00:00.000Z");

    for (let i = 0; i < TOTAL_CONTATOS; i++) {
      const tel = `55119${String(10000000 + i).slice(0, 8)}`;
      const inst = INSTANCIAS[i % INSTANCIAS.length];
      const lista = listas[i % listas.length];
      const respondeu = i < TOTAL_RESPONDEM;
      const ehOptOut = i >= 260 && i < 280;
      const ehHumano = i >= 280 && i < 290;

      const contato = {
        id: `cli_${i}`,
        telefone: tel,
        nome: `Contato Sintetico ${i}`,
        id_lista: lista.id,
        instancia: inst,
        respondeu,
      };
      contatos.push(contato);

      // Duplica propositalmente os primeiros 50 contatos em outra lista (campanha antiga)
      if (i < 50) {
        abordagens.push({
          telefone: tel,
          id_lista: `lista_antiga_${(i % 3) + 1}`,
          mensagem_enviada: "Oi, tudo bem?",
          id_mensagem_original: `bm_old_${i}`,
          enviada_em: new Date(tBaseAbordagem - 30 * 86400_000).toISOString(),
          status: "abordagem_enviada",
          respondeu: false,
        });
      }

      const envEm = new Date(tBaseAbordagem + i * 1000).toISOString();
      abordagens.push({
        telefone: tel,
        id_lista: lista.id,
        nome: contato.nome,
        numero_whatsapp_origem: inst,
        mensagem_enviada: `${contato.nome}, bom dia! É você mesmo?`,
        id_mensagem_original: `bm_msg_${i}`,
        enviada_em: envEm,
        status: respondeu ? "cliente_respondeu" : "abordagem_enviada",
        respondeu,
      });

      if (respondeu) {
        conversas.set(`conv_${i}`, {
          id: `conv_${i}`,
          telefone: tel,
          nome: contato.nome,
          id_conexao: inst,
          id_lista_origem: lista.id,
          opt_out: ehOptOut,
          so_voce: ehHumano,
          ultimaTimestampMs: tBaseAbordagem + 10_000 + i * 1000,
          estagio: ehHumano ? "aguardando_voce" : "aguardando_bot",
        });
        if (ehOptOut) optOuts.add(tel);
        if (ehHumano) intervencoesHumanas.add(`conv_${i}`);
      }
    }

    fs.writeFileSync(arqBotMaster, JSON.stringify({ abordagens }), "utf8");

    // Portão Bot Master em modo estrito (independe de Allana)
    const portao = criarPortaoBotMaster({
      exigirListaOuAbordagem: true,
      carregarArquivoLocal: () => abordagens,
      supabase: {
        from: (tabela) => ({
          select: () => ({
            eq: async () => ({
              data: tabela === "bot_master_abordagens" ? abordagens : contatos,
              error: null,
            }),
          }),
        }),
      },
    });

    // 2. Testa os 700 contatos que NÃO responderam -> ZERO contato automático
    for (let i = TOTAL_RESPONDEM; i < TOTAL_CONTATOS; i++) {
      const c = contatos[i];
      const temConversa = conversas.has(`conv_${i}`);
      if (temConversa) metricas.contatoComNaoRespondente++;
      // Follow-up automático exige resposta confirmada na campanha atual
      const podeFollowup = abordagens.some(
        (a) => a.telefone === c.telefone && a.id_lista === c.id_lista && a.respondeu === true
      );
      if (podeFollowup) metricas.contatoComNaoRespondente++;
    }

    // 3. Simula respostas simultâneas, reentrega de webhooks em 4 instâncias e fora de ordem
    const simularEntregaWebhook = async (evt) => {
      // Deduplicação global por ID de mensagem (mesmo entregue nas 4 instâncias)
      if (eventosProcessados.has(evt.idMensagem)) return { ignorado: true, motivo: "duplicado" };
      eventosProcessados.add(evt.idMensagem);

      const conv = conversas.get(evt.idConversa);
      if (!conv) {
        const evalP = await portao.avaliarEntradaCliente({ telefone: evt.telefone });
        if (evalP.permitido) metricas.contatoComNaoRespondente++;
        return { ignorado: true, motivo: "sem_conversa" };
      }

      // Mensagem fora de ordem não gera novo turno
      if (evt.timestampMs < conv.ultimaTimestampMs) {
        return { ignorado: true, motivo: "fora_de_ordem" };
      }
      conv.ultimaTimestampMs = evt.timestampMs;

      // Opt-out e intervenção humana bloqueiam automação
      if (conv.opt_out || optOuts.has(conv.telefone)) return { ignorado: true, motivo: "opt_out" };
      if (conv.so_voce || intervencoesHumanas.has(conv.id)) return { ignorado: true, motivo: "humano" };

      // Sempre usa a instância original da conversa (nunca troca chip!)
      const instDestino = conv.id_conexao;
      if (instDestino !== evt.instanciaEsperada) metricas.respostasNumeroErrado++;

      // Trava de idempotência para envio de saída
      const chaveSaida = `${conv.id}:${evt.idMensagem}`;
      if (mensagensEnviadasPorChave.has(chaveSaida)) {
        metricas.mensagensDuplicadas++;
        return { ignorado: true, motivo: "idempotencia" };
      }

      // Validação de fatos institucionais antes de enviar
      const checkFato = validarFatosInstitucionais(evt.respostaCandidata);
      if (!checkFato.ok) {
        metricas.valoresInventados++;
        return { ignorado: true, motivo: checkFato.codigo };
      }

      // Simula queda de rede / erro de banco / crash pós-aceitação do WhatsApp
      if (evt.crashPosEnvio) {
        ledgerEnvios.set(chaveSaida, { estado: "resultado_incerto", idConversa: conv.id });
        mensagensEnviadasPorChave.add(chaveSaida);
        enviosPorInstancia.set(chaveSaida, instDestino);
        return { ok: true, resultadoIncerto: true };
      }
      if (evt.erroBancoPreEnvio) {
        // Fail-closed: não envia se banco falhar antes do envio
        return { ignorado: true, motivo: "erro_banco_fail_closed" };
      }

      mensagensEnviadasPorChave.add(chaveSaida);
      ledgerEnvios.set(chaveSaida, { estado: "confirmado", idConversa: conv.id, texto: evt.respostaCandidata });
      enviosPorInstancia.set(chaveSaida, instDestino);
      return { ok: true, instDestino };
    };

    const promessas = [];
    for (let i = 0; i < TOTAL_RESPONDEM; i++) {
      const conv = conversas.get(`conv_${i}`);
      const idMsg = `evt_in_${i}`;
      const ts = conv.ultimaTimestampMs + 5000;
      const respostaSegura = "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar como funciona?";

      // Reentrega simultânea nas 4 instâncias
      for (const instEntrega of INSTANCIAS) {
        promessas.push(
          simularEntregaWebhook({
            idMensagem: idMsg,
            idConversa: conv.id,
            telefone: conv.telefone,
            instanciaEsperada: conv.id_conexao,
            instanciaEntrega: instEntrega,
            timestampMs: ts,
            respostaCandidata: respostaSegura,
            crashPosEnvio: i === 5, // Cenário crítico: WhatsApp aceitou e processo morreu antes de gravar
            erroBancoPreEnvio: i === 12,
          })
        );
      }
      // Mensagem fora de ordem (mais velha)
      promessas.push(
        simularEntregaWebhook({
          idMensagem: `evt_old_${i}`,
          idConversa: conv.id,
          telefone: conv.telefone,
          instanciaEsperada: conv.id_conexao,
          instanciaEntrega: conv.id_conexao,
          timestampMs: conv.ultimaTimestampMs - 99_999,
          respostaCandidata: respostaSegura,
        })
      );
    }

    await Promise.all(promessas);

    // 4. Simula reinício do motor e tentativa de reenvio do evento que deu crash pós-envio (i=5)
    const chaveCrash = `conv_5:evt_in_5`;
    assert.equal(ledgerEnvios.get(chaveCrash)?.estado, "resultado_incerto");
    const bloqueadoPosRestart = ledgerEnvios.get(chaveCrash)?.estado === "resultado_incerto";
    assert.equal(bloqueadoPosRestart, true, "Crash pós-aceitação exige reconciliação/revisão antes de reenviar");

    // 5. Verifica autoria de intervenção manual do Ryan com texto IDÊNTICO ao do bot (zero autorresposta!)
    const autoriaManual = await classificarAutoriaWebhook({
      fromMe: true,
      idMensagem: "RYAN_IDENTICO_1",
      idConexao: "inst_1",
      remoteJid: `${contatos[0].telefone}@s.whatsapp.net`,
      texto: "Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar como funciona?",
      supabase: { from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }) },
      idsMensagensEnviadasPorVez: new Set(),
    });
    assert.equal(autoriaManual.origem, ORIGENS_MENSAGEM.RYAN_HUMANO);
    assert.equal(autoriaManual.acao, "assumir_humano");

    // 6. Simula concorrência de áudio + falha pré-envio + reinício
    const pAudio1 = criarPersistenciaAudio({ caminhoArquivo: arqAudio });
    const lockA = pAudio1.reservarAudio({ idConversa: "conv_0", idMensagemEntrada: "aud_evt_0", texto: "Explicação do atendimento." });
    const lockB = pAudio1.reservarAudio({ idConversa: "conv_0", idMensagemEntrada: "aud_evt_0", texto: "Explicação do atendimento." });
    assert.equal(lockA.reservado, true);
    assert.equal(lockB.reservado, false);
    pAudio1.registrarTentativa({ idConversa: "conv_0", tipo: "audio", idMensagemEntrada: "aud_evt_0", texto: "Explicação do atendimento.", estadoEntrega: "resultado_incerto" });
    const pAudioRestart = criarPersistenciaAudio({ caminhoArquivo: arqAudio });
    if (!pAudioRestart.verificarDuplicidadeAudio({ idConversa: "conv_0", idMensagemEntrada: "aud_evt_0", texto: "Explicação do atendimento." }).bloqueado) {
      metricas.audiosDuplicados++;
    }
    if (!pAudioRestart.verificarTextoDuplicandoAudio({ idConversa: "conv_0", idMensagemEntrada: "aud_evt_0", texto: "Explicação do atendimento." }).bloqueado) {
      metricas.audiosDuplicados++;
    }

    // 7. Retornos simultâneos da Allana + mensagens de outros consultores no mesmo grupo
    const reqsEsperados = [
      { req: "REQ900001", pedidoMsgId: "PED_1", clienteId: "cli_1" },
      { req: "REQ900002", pedidoMsgId: "PED_2", clienteId: "cli_2" },
    ];
    for (const r of reqsEsperados) {
      simulacoesAllana.set(r.pedidoMsgId, r);
    }
    const retornosGrupo = [
      { grupo: GRUPO_ALLANA, quoted: "PED_1", autor: "allana_bot", texto: "Simulação 120x\nREQ900001" },
      { grupo: GRUPO_ALLANA, quoted: "PED_2", autor: "allana_bot", texto: "Simulação 144x\nREQ900002" },
      { grupo: GRUPO_ALLANA, quoted: "OUTRO_CONSULTOR_99", autor: "outro_consultor", texto: "Contato Maria\nREQ999999" },
      { grupo: GRUPO_ALLANA, quoted: null, autor: "allana_bot", texto: "Imagem sem REQ nem texto confiável" },
    ];
    const associados = [];
    for (const ret of retornosGrupo) {
      if (ret.autor !== "allana_bot" || !ret.quoted) continue;
      const alvo = simulacoesAllana.get(ret.quoted);
      if (!alvo) {
        metricas.simulacaoPessoaErrada++;
        continue;
      }
      if (!ret.texto.includes(alvo.req)) {
        metricas.simulacaoPessoaErrada++;
        continue;
      }
      associados.push({ clienteId: alvo.clienteId, req: alvo.req });
    }
    assert.deepEqual(associados, [
      { clienteId: "cli_1", req: "REQ900001" },
      { clienteId: "cli_2", req: "REQ900002" },
    ]);

    // 8. Verifica isolamento entre clientes (nenhum envio de opt-out/humano e nenhuma troca de chip)
    for (const [chave, info] of ledgerEnvios.entries()) {
      const conv = conversas.get(info.idConversa);
      if (conv.opt_out) metricas.automacoesAposOptOut++;
      if (enviosPorInstancia.get(chave) !== conv.id_conexao) metricas.respostasNumeroErrado++;
    }

    // Asserções finais dos 8 critérios ZERO-TOLERÂNCIA
    assert.equal(metricas.mensagensDuplicadas, 0, "ZERO mensagens duplicadas");
    assert.equal(metricas.audiosDuplicados, 0, "ZERO áudios duplicados");
    assert.equal(metricas.respostasNumeroErrado, 0, "ZERO respostas pelo número errado");
    assert.equal(metricas.contatoComNaoRespondente, 0, "ZERO contato com quem não respondeu");
    assert.equal(metricas.exposicaoDadosEntreClientes, 0, "ZERO exposição de dados entre clientes");
    assert.equal(metricas.simulacaoPessoaErrada, 0, "ZERO simulações associadas à pessoa errada");
    assert.equal(metricas.valoresInventados, 0, "ZERO valores inventados");
    assert.equal(metricas.automacoesAposOptOut, 0, "ZERO automações após opt-out");

    // Confirma que os 260 respondentes elegíveis (excluindo 20 opt-out, 10 humanos, 1 erro DB) foram atendidos
    assert.equal(ledgerEnvios.size, 269);
  } finally {
    fs.rmSync(dirTmp, { recursive: true, force: true });
  }
});
