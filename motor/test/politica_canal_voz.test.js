import test from "node:test";
import assert from "node:assert/strict";
import {
  decidirCanalEnvio,
  atualizarEstadoCanal,
  normalizarModoVoz,
} from "../src/voz/politica_canal.js";

test("normalizarModoVoz reconhece desligado, somente_originais e seletivo", () => {
  assert.equal(normalizarModoVoz("desligado"), "desligado");
  assert.equal(normalizarModoVoz("OFF"), "desligado");
  assert.equal(normalizarModoVoz("texto"), "desligado");
  assert.equal(normalizarModoVoz("somente_originais"), "somente_originais");
  assert.equal(normalizarModoVoz("originais"), "somente_originais");
  assert.equal(normalizarModoVoz("seletivo"), "seletivo");
  assert.equal(normalizarModoVoz(""), "seletivo");
});

test("voz desligada sempre retorna texto", () => {
  const r = decidirCanalEnvio({
    rascunho: {
      categoria: "objecao",
      texto_sugerido:
        "Entendo totalmente sua preocupação. Aqui trabalhamos sem cobrança adiantada e tudo passa direto pelo canal oficial do banco.",
    },
    vozAtiva: false,
    modoVoz: "seletivo",
  });
  assert.equal(r.canal, "texto");
  assert.equal(r.motivo, "voz_desligada");

  const r2 = decidirCanalEnvio({
    rascunho: {
      categoria: "objecao",
      texto_sugerido:
        "Entendo totalmente sua preocupação. Aqui trabalhamos sem cobrança adiantada e tudo passa direto pelo canal oficial do banco.",
    },
    vozAtiva: true,
    modoVoz: "desligado",
  });
  assert.equal(r2.canal, "texto");
  assert.equal(r2.motivo, "voz_desligada");
});

test("modo somente_originais bloqueia áudio sintético sem gravação real do consultor", () => {
  const texto =
    "Super entendo o receio, tá cheio de ligação estranha mesmo. Sem cobrança antes e sem pedir senha, tudo passa pelo banco.";

  const semOriginal = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: texto },
    vozAtiva: true,
    modoVoz: "somente_originais",
    temOriginalConsultor: false,
  });
  assert.equal(semOriginal.canal, "texto");
  assert.equal(semOriginal.motivo, "sem_original_consultor");

  const comOriginal = decidirCanalEnvio({
    rascunho: { categoria: "objecao", texto_sugerido: texto },
    vozAtiva: true,
    modoVoz: "somente_originais",
    temOriginalConsultor: true,
  });
  assert.equal(comOriginal.canal, "audio");
});

test("bloqueia áudio em respostas de identidade/robô, documentos, opt-out, informação e textos curtos", () => {
  const casos = [
    {
      rascunho: {
        categoria: "objecao",
        texto_sugerido:
          "Aqui é do atendimento do Ryan na Capital Cred. Se preferir falar direto com o Ryan agora, é só me avisar que eu chamo ele aqui!",
      },
      motivo: "resposta_identidade_automacao",
    },
    {
      rascunho: {
        categoria: "opt_out",
        texto_sugerido:
          "Tudo bem, já removi seu contato da nossa lista para você não receber mais mensagens por aqui.",
      },
      motivo: "categoria_opt_out",
    },
    {
      rascunho: {
        categoria: "documentos",
        texto_sugerido:
          "Pra seguir com a análise, vou precisar da foto do seu RG e do último contracheque pelo canal seguro.",
      },
      motivo: "categoria_documentos",
    },
    {
      rascunho: {
        categoria: "informacao",
        texto_sugerido:
          "Me fala uma coisa, você é aposentado ou pensionista do INSS, ou servidor público estadual/municipal?",
      },
      motivo: "categoria_informacao",
    },
    {
      rascunho: {
        categoria: "explicacao",
        texto_sugerido:
          "Pra confirmar o seu contrato no sistema, pode me informar apenas o seu CPF e confirmar o convênio?",
      },
      motivo: "conteudo_documental_ou_sensivel",
    },
    {
      rascunho: {
        categoria: "objecao",
        texto_sugerido: "Beleza, sem problema! Quer que eu veja a simulação?",
      },
      motivo: "texto_curto",
    },
  ];

  for (const caso of casos) {
    const r = decidirCanalEnvio({
      rascunho: caso.rascunho,
      vozAtiva: true,
      modoVoz: "seletivo",
    });
    assert.equal(r.canal, "texto", `Esperado texto para ${caso.motivo}`);
    assert.equal(r.motivo, caso.motivo);
  }
});

test("nunca envia dois áudios seguidos e respeita cooldown mínimo de 2 turnos de texto", () => {
  const rascunhoElegivel = {
    categoria: "objecao",
    texto_sugerido:
      "Super entendo o receio, tá cheio de ligação estranha mesmo. Sem cobrança antes e sem pedir senha: tudo passa pelo canal oficial do banco.",
  };

  // Turno 1: elegível -> áudio
  const d1 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: null, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d1.canal, "audio");
  let estado = atualizarEstadoCanal(null, "audio", "h1");

  // Turno 2 imediato: bloqueado (cooldown_audio)
  const d2 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: estado, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d2.canal, "texto");
  assert.equal(d2.motivo, "cooldown_audio");
  estado = atualizarEstadoCanal(estado, "texto");

  // Turno 3 (apenas 1 texto após áudio): ainda bloqueado
  const d3 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: estado, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d3.canal, "texto");
  assert.equal(d3.motivo, "cooldown_audio");
  estado = atualizarEstadoCanal(estado, "texto");

  // Turno 4 (2 textos após áudio): libera novamente
  const d4 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: estado, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d4.canal, "audio");
  estado = atualizarEstadoCanal(estado, "audio", "h2");

  // Após 2 áudios enviados na conversa, exige 4 turnos de texto antes de liberar o 3º áudio
  estado = atualizarEstadoCanal(estado, "texto");
  estado = atualizarEstadoCanal(estado, "texto");
  const d5 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: estado, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d5.canal, "texto");
  assert.equal(d5.motivo, "limite_frequencia_audio");

  estado = atualizarEstadoCanal(estado, "texto");
  estado = atualizarEstadoCanal(estado, "texto");
  const d6 = decidirCanalEnvio({ rascunho: rascunhoElegivel, estadoCanal: estado, vozAtiva: true, modoVoz: "seletivo" });
  assert.equal(d6.canal, "audio");
});
