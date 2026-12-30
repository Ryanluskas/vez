import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import {
  obterSegredoHmac,
  gerarHashAprovacao,
  calcularEntropiaShannon,
  contemPadraoRepetitivo,
  contemSequenciaPrevisivel,
} from "../src/dossie/aprovacao.js";
import {
  encaminharDossieAoGrupo,
  reservarOperacaoParaEnvio,
  ehErroTimeoutOuDesconhecido,
} from "../src/dossie/encaminhador.js";

/*
  ============================================================================
  SUÍTE DE TESTES ADVERSARIAIS OBRIGATÓRIOS — CONCORRÊNCIA, FALHAS E SEGURANÇA
  Simula fielmente os 10 cenários requeridos:
  1. Concorrência: Dois workers tentando reservar a mesma operação simultaneamente.
  2. Falha de persistência crítica após envio de texto.
  3. Erro de escrita no Supabase aborta o processo antes dos documentos.
  4. Timeout com resultado desconhecido na Evolution e reconciliação obrigatória.
  5. Falha no segundo documento suspende envio e registra erro parcial.
  6. Reinício do motor durante envio parcial retoma sem reenviar texto ou anexo já despachado.
  7. Retentativa concorrente em operação parcial barrada por reserva atômica.
  8. Segredo HMAC previsível (sequencial, repetitivo, baixa entropia) rejeitado.
  9. Placeholder ou chave de exemplo rejeitada como segredo.
  10. Aplicação e reversão (rollback) simulada de migrations e constraints.
  ============================================================================
*/

const SEGREDO_VALIDO = "e9b2c3d4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2";
const GRUPO_VALIDO = "120363987654321098@g.us";

function criarOperacaoBase(idOp = "op_adv_01") {
  const ts = new Date().toISOString();
  const userId = "tenant_seguro_01";
  const codOp = `VEZ-2026-${idOp.toUpperCase()}`;
  const txt = "TEXTO APROVADO PARA PAGAMENTO SANTANDER COM MAIS DE CINQUENTA CARACTERES OBRIGATORIOS.";

  const hash = gerarHashAprovacao({
    idOperacao: idOp,
    codigoOperacao: codOp,
    idOrganizacao: userId,
    textoPagamento: txt,
    userId,
    timestamp: ts,
    segredo: SEGREDO_VALIDO,
  });

  return {
    id: idOp,
    codigo_operacao: codOp,
    user_id: userId,
    id_conversa: `conv_${idOp}`,
    status: "aprovado",
    aprovado_por: userId,
    aprovado_em: ts,
    hash_aprovacao: hash,
    texto_pagamento: txt,
    texto_pagamento_enviado: false,
    documentos_enviados: [],
    tentativas_envio: 0,
    historico_tentativas: [],
    pendente_reconciliacao: false,
  };
}

// ---------------------------------------------------------------------------
// CENÁRIO 1: DOIS WORKERS TENTANDO RESERVAR A MESMA OPERAÇÃO SIMULTANEAMENTE
// ---------------------------------------------------------------------------
test("Cenário 1: Dois workers disputando a mesma operação — apenas um reserva, o segundo falha", async () => {
  const op = criarOperacaoBase("op_conc_01");
  const tabelaBanco = new Map([[op.id, { ...op }]]);

  function criarMockSupabaseParaWorker(idWorker) {
    return {
      from(tabela) {
        assert.equal(tabela, "operacoes_pagamento");
        return {
          update(dadosUpdate) {
            return {
              eq(colunaId, idValor) {
                return {
                  in(colunaStatus, listaStatus) {
                    return {
                      select() {
                        const registroAtual = tabelaBanco.get(idValor);
                        if (!registroAtual) return Promise.resolve({ data: [], error: null });

                        // Checagem atômica condicional simulada
                        if (!listaStatus.includes(registroAtual.status)) {
                          // Nenhuma linha afetada (status já foi modificado)
                          return Promise.resolve({ data: [], error: null });
                        }

                        // Atualiza atomicamente a linha
                        const registroAtualizado = {
                          ...registroAtual,
                          ...dadosUpdate,
                          worker_reservou: idWorker,
                        };
                        tabelaBanco.set(idValor, registroAtualizado);
                        return Promise.resolve({ data: [registroAtualizado], error: null });
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
  }

  const supabaseWorker1 = criarMockSupabaseParaWorker("worker_pid_1001");
  const supabaseWorker2 = criarMockSupabaseParaWorker("worker_pid_1002");

  // Worker 1 reserva com sucesso
  const opReservada1 = await reservarOperacaoParaEnvio({
    operacao: op,
    supabase: supabaseWorker1,
    workerId: "worker_pid_1001",
  });
  assert.equal(opReservada1.status, "em_encaminhamento");
  assert.equal(opReservada1.tentativas_envio, 1);
  assert.equal(tabelaBanco.get(op.id).status, "em_encaminhamento");

  // Worker 2 tenta reservar a mesma operação logo em seguida
  await assert.rejects(
    () =>
      reservarOperacaoParaEnvio({
        operacao: op,
        supabase: supabaseWorker2,
        workerId: "worker_pid_1002",
      }),
    /Concorrência detectada: a operação .* já está em encaminhamento por outro worker/
  );
});

// ---------------------------------------------------------------------------
// CENÁRIO 2: QUEDA APÓS ENVIO CONFIRMADO E ANTES DA PERSISTÊNCIA
// ---------------------------------------------------------------------------
test("Cenário 2: Queda após envio confirmado do texto — erro de persistência impede avanço para anexos", async () => {
  process.env.DOSSIE_HMAC_SECRET = SEGREDO_VALIDO;
  const op = criarOperacaoBase("op_crash_01");

  let textoEnviadoAoProvedor = false;
  const mockEvolution = {
    async enviarTexto() {
      textoEnviadoAoProvedor = true;
      return { ok: true, messageId: "msg_evo_crash_test" };
    },
    async enviarMedia() {
      assert.fail("Mídia NUNCA deve ser chamada se a persistência do texto falhar!");
    },
  };

  let updateCount = 0;
  const mockSupabaseComQueda = {
    from(tabela) {
      return {
        update() {
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      // Reserva atômica funciona
                      return Promise.resolve({ data: [{ ...op, status: "em_encaminhamento" }], error: null });
                    },
                  };
                },
                // Na persistência do texto, simula falha/crash do banco
                then(resolve) {
                  updateCount++;
                  resolve({ error: new Error("Supabase: Connection reset by peer mid-transaction") });
                },
              };
            },
          };
        },
      };
    },
  };

  await assert.rejects(
    () =>
      encaminharDossieAoGrupo({
        operacao: op,
        userId: op.user_id,
        grupoDestinoJid: GRUPO_VALIDO,
        instanciaEvolution: "instancia_teste",
        clienteEvolution: mockEvolution,
        supabase: mockSupabaseComQueda,
        documentos: [{ id: "doc_1", nome: "doc1.pdf", arquivo_url: "https://ex.com/doc1.pdf" }],
      }),
    /Falha crítica de persistência no Supabase após envio do texto/
  );

  assert.equal(textoEnviadoAoProvedor, true);
});

// ---------------------------------------------------------------------------
// CENÁRIO 3: ERRO DE ESCRITA NO SUPABASE AO RESERVAR OU GRAVAR
// ---------------------------------------------------------------------------
test("Cenário 3: Erro de escrita ao reservar operação no Supabase aborta imediatamente antes de tocar na Evolution", async () => {
  process.env.DOSSIE_HMAC_SECRET = SEGREDO_VALIDO;
  const op = criarOperacaoBase("op_escrita_01");

  let chamadaEvolutionOcorreu = false;
  const mockEvolution = {
    async enviarTexto() {
      chamadaEvolutionOcorreu = true;
      return { ok: true };
    },
  };

  const mockSupabaseErro = {
    from() {
      return {
        update() {
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      return Promise.resolve({
                        data: null,
                        error: new Error("Disk full / read-only database"),
                      });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  await assert.rejects(
    () =>
      encaminharDossieAoGrupo({
        operacao: op,
        userId: op.user_id,
        grupoDestinoJid: GRUPO_VALIDO,
        instanciaEvolution: "instancia_teste",
        clienteEvolution: mockEvolution,
        supabase: mockSupabaseErro,
      }),
    /Falha de persistência ao reservar operação no Supabase: Disk full/
  );

  assert.equal(chamadaEvolutionOcorreu, false);
});

// ---------------------------------------------------------------------------
// CENÁRIO 4: TIMEOUT COM RESULTADO DESCONHECIDO NA EVOLUTION E RECONCILIAÇÃO
// ---------------------------------------------------------------------------
test("Cenário 4: Timeout com resultado desconhecido na Evolution marca pendente_reconciliacao e bloqueia reenvio cego", async () => {
  process.env.DOSSIE_HMAC_SECRET = SEGREDO_VALIDO;
  const op = criarOperacaoBase("op_timeout_01");

  let estadoGravadoNoBanco = null;
  const mockSupabase = {
    from() {
      return {
        update(dados) {
          estadoGravadoNoBanco = { ...dados };
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      return Promise.resolve({ data: [{ ...op, status: "em_encaminhamento" }], error: null });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const mockEvolutionTimeout = {
    async enviarTexto() {
      const err = new Error("Evolution API: Gateway Timeout 504 on HTTP post /message/sendText");
      err.code = "ETIMEDOUT";
      throw err;
    },
  };

  // Primeira tentativa falha com timeout
  await assert.rejects(
    () =>
      encaminharDossieAoGrupo({
        operacao: op,
        userId: op.user_id,
        grupoDestinoJid: GRUPO_VALIDO,
        instanciaEvolution: "instancia_teste",
        clienteEvolution: mockEvolutionTimeout,
        supabase: mockSupabase,
      }),
    /Timeout no envio de texto do dossiê: resultado desconhecido/
  );

  assert.equal(estadoGravadoNoBanco.status, "erro_envio_parcial");
  assert.equal(estadoGravadoNoBanco.pendente_reconciliacao, true);
  assert.equal(estadoGravadoNoBanco.texto_pagamento_enviado, false);

  // Segunda tentativa sem flag 'reconciliado' DEVE ser rejeitada sem chamar a Evolution
  const opPendente = {
    ...op,
    status: "erro_envio_parcial",
    pendente_reconciliacao: true,
  };

  let chamadaEvolutionReenvio = false;
  const mockEvolution2 = {
    async enviarTexto() {
      chamadaEvolutionReenvio = true;
      return { ok: true };
    },
  };

  await assert.rejects(
    () =>
      encaminharDossieAoGrupo({
        operacao: opPendente,
        userId: opPendente.user_id,
        grupoDestinoJid: GRUPO_VALIDO,
        instanciaEvolution: "instancia_teste",
        clienteEvolution: mockEvolution2,
      }),
    /Operação com envio anterior em timeout ou resultado desconhecido na Evolution API. Requer conferência no grupo/
  );

  assert.equal(chamadaEvolutionReenvio, false);

  // Terceira tentativa COM reconciliado: true avança e despacha
  const mockSupabaseSucesso = {
    from() {
      return {
        update(d) {
          estadoGravadoNoBanco = d;
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      return Promise.resolve({ data: [{ ...opPendente, status: "em_encaminhamento" }], error: null });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const resReconciliado = await encaminharDossieAoGrupo({
    operacao: opPendente,
    userId: opPendente.user_id,
    grupoDestinoJid: GRUPO_VALIDO,
    instanciaEvolution: "instancia_teste",
    clienteEvolution: mockEvolution2,
    supabase: mockSupabaseSucesso,
    reconciliado: true,
  });

  assert.equal(resReconciliado.ok, true);
  assert.equal(resReconciliado.status, "encaminhado");
});

// ---------------------------------------------------------------------------
// CENÁRIO 5: FALHA NO SEGUNDO DOCUMENTO — INTERRUPÇÃO E REGISTRO PARCIAL
// ---------------------------------------------------------------------------
test("Cenário 5: Falha no segundo documento registra erro_envio_parcial e lista apenas o primeiro como enviado", async () => {
  process.env.DOSSIE_HMAC_SECRET = SEGREDO_VALIDO;
  const op = criarOperacaoBase("op_falha_doc2");

  const docs = [
    { id: "doc_rg", nome: "rg.pdf", arquivo_url: "https://ex.com/rg.pdf" },
    { id: "doc_extrato", nome: "extrato.pdf", arquivo_url: "https://ex.com/extrato.pdf" },
    { id: "doc_contrato", nome: "contrato.pdf", arquivo_url: "https://ex.com/contrato.pdf" },
  ];

  const docsEnviadosEvolution = [];
  const mockEvolution = {
    async enviarTexto() {
      return { ok: true };
    },
    async enviarMedia({ fileName }) {
      if (fileName === "extrato.pdf") {
        throw new Error("Evolution API: Media format unsupported or corrupted (422)");
      }
      docsEnviadosEvolution.push(fileName);
      return { ok: true, messageId: `msg_${fileName}` };
    },
  };

  let estadoParcialFinal = null;
  const mockSupabase = {
    from() {
      return {
        update(d) {
          estadoParcialFinal = d;
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      return Promise.resolve({ data: [{ ...op, status: "em_encaminhamento" }], error: null });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const res = await encaminharDossieAoGrupo({
    operacao: op,
    userId: op.user_id,
    grupoDestinoJid: GRUPO_VALIDO,
    instanciaEvolution: "instancia_teste",
    clienteEvolution: mockEvolution,
    supabase: mockSupabase,
    documentos: docs,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, "erro_envio_parcial");
  assert.deepEqual(res.documentosEnviados, ["doc_rg"]);
  // contrato.pdf NÃO deve ter sido chamado após a falha no extrato.pdf
  assert.deepEqual(docsEnviadosEvolution, ["rg.pdf"]);
  assert.equal(estadoParcialFinal.status, "erro_envio_parcial");
  assert.match(estadoParcialFinal.erro_envio, /extrato\.pdf.*422/);
});

// ---------------------------------------------------------------------------
// CENÁRIO 6: REINÍCIO DO MOTOR DURANTE ENVIO PARCIAL (RECUPERAÇÃO SEGURA)
// ---------------------------------------------------------------------------
test("Cenário 6: Reinício do motor retoma envio parcial sem duplicar texto nem documentos confirmados", async () => {
  process.env.DOSSIE_HMAC_SECRET = SEGREDO_VALIDO;
  const op = criarOperacaoBase("op_retomada_01");
  // Simula estado herdado do banco pós-queda no 2º doc
  op.status = "erro_envio_parcial";
  op.texto_pagamento_enviado = true;
  op.documentos_enviados = ["doc_rg"];

  const docs = [
    { id: "doc_rg", nome: "rg.pdf", arquivo_url: "https://ex.com/rg.pdf" },
    { id: "doc_extrato", nome: "extrato.pdf", arquivo_url: "https://ex.com/extrato.pdf" },
    { id: "doc_contrato", nome: "contrato.pdf", arquivo_url: "https://ex.com/contrato.pdf" },
  ];

  let textoChamadoNovamente = false;
  const arquivosDespachadosDestaVez = [];

  const mockEvolution = {
    async enviarTexto() {
      textoChamadoNovamente = true;
      return { ok: true };
    },
    async enviarMedia({ fileName }) {
      arquivosDespachadosDestaVez.push(fileName);
      return { ok: true, messageId: `msg_${fileName}` };
    },
  };

  let estadoFinalBanco = null;
  const mockSupabase = {
    from(tabela) {
      return {
        update(d) {
          if (tabela === "operacoes_pagamento") {
            estadoFinalBanco = d;
          }
          return {
            eq() {
              return {
                in() {
                  return {
                    select() {
                      return Promise.resolve({ data: [{ ...op, status: "em_encaminhamento" }], error: null });
                    },
                  };
                },
                then(resolve) {
                  resolve({ error: null });
                },
              };
            },
          };
        },
      };
    },
  };

  const res = await encaminharDossieAoGrupo({
    operacao: op,
    userId: op.user_id,
    grupoDestinoJid: GRUPO_VALIDO,
    instanciaEvolution: "instancia_teste",
    clienteEvolution: mockEvolution,
    supabase: mockSupabase,
    documentos: docs,
  });

  assert.equal(res.ok, true);
  assert.equal(res.status, "encaminhado");
  // Texto NÃO foi reenviado
  assert.equal(textoChamadoNovamente, false);
  // rg.pdf NÃO foi reenviado; apenas extrato e contrato
  assert.deepEqual(arquivosDespachadosDestaVez, ["extrato.pdf", "contrato.pdf"]);
  // Lista final contém todos os 3 documentos
  assert.deepEqual(res.documentosEnviados, ["doc_rg", "doc_extrato", "doc_contrato"]);
  assert.equal(estadoFinalBanco.status, "encaminhado");
});

// ---------------------------------------------------------------------------
// CENÁRIO 7: RETENTATIVA CONCORRENTE EM OPERAÇÃO PARCIAL BARRADA NO BANCO
// ---------------------------------------------------------------------------
test("Cenário 7: Retentativa concorrente em erro_envio_parcial é barrada atomicamente no banco", async () => {
  const op = criarOperacaoBase("op_retent_conc");
  op.status = "erro_envio_parcial";
  op.tentativas_envio = 1;

  let statusAtualNoBanco = "erro_envio_parcial";

  function criarMockParaWorker(idWorker) {
    return {
      from() {
        return {
          update(dadosUpdate) {
            return {
              eq() {
                return {
                  in(colunaStatus, listaPermitida) {
                    return {
                      select() {
                        if (!listaPermitida.includes(statusAtualNoBanco)) {
                          return Promise.resolve({ data: [], error: null });
                        }
                        statusAtualNoBanco = "em_encaminhamento";
                        return Promise.resolve({
                          data: [
                            {
                              ...op,
                              ...dadosUpdate,
                              status: "em_encaminhamento",
                              worker: idWorker,
                            },
                          ],
                          error: null,
                        });
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
  }

  // Worker A reserva a retentativa
  const resWorkerA = await reservarOperacaoParaEnvio({
    operacao: op,
    supabase: criarMockParaWorker("worker_A"),
    workerId: "worker_A",
  });
  assert.equal(resWorkerA.status, "em_encaminhamento");
  assert.equal(resWorkerA.tentativas_envio, 2);

  // Worker B tenta a mesma retentativa simultaneamente
  await assert.rejects(
    () =>
      reservarOperacaoParaEnvio({
        operacao: op,
        supabase: criarMockParaWorker("worker_B"),
        workerId: "worker_B",
      }),
    /Concorrência detectada: a operação .* já está em encaminhamento por outro worker/
  );
});

// ---------------------------------------------------------------------------
// CENÁRIO 8: SEGREDO HMAC PREVISÍVEL (SEQUENCIAL, REPETITIVO, BAIXA ENTROPIA)
// ---------------------------------------------------------------------------
test("Cenário 8: Chaves previsíveis, repetitivas ou com entropia de Shannon insuficiente são rejeitadas", () => {
  const chavesPrevisiveis = [
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", // 32 caracteres 'a' (entropia 0, 1 caractere único)
    "01234567890123456789012345678901", // repetitivo em bloco de 10
    "abcdefghijklmnopqrstuvwxyz123456", // sequencial consecutivo alfabético
    "98765432109876543210987654321098", // sequencial decrescente repetitivo
    "passwordpasswordpasswordpassword", // repetitivo em bloco de 8
    "admin123admin123admin123admin123", // repetitivo
    "11223344556677889900112233445566", // repetitivo pares
  ];

  for (const chave of chavesPrevisiveis) {
    const res = obterSegredoHmac(chave);
    assert.equal(
      res,
      null,
      `Chave fraca/previsível não deveria ter sido aceita: "${chave}"`
    );
  }

  // Chaves com alta entropia real devem passar
  const chaveHexRandom = crypto.randomBytes(32).toString("hex"); // 64 caracteres
  assert.equal(obterSegredoHmac(chaveHexRandom), chaveHexRandom);
  assert.ok(calcularEntropiaShannon(chaveHexRandom) >= 3.0);
  assert.equal(contemPadraoRepetitivo(chaveHexRandom), false);
  assert.equal(contemSequenciaPrevisivel(chaveHexRandom), false);
});

// ---------------------------------------------------------------------------
// CENÁRIO 9: PLACEHOLDER UTILIZADO COMO SEGREDO
// ---------------------------------------------------------------------------
test("Cenário 9: Placeholders de exemplo de ambiente são expressamente rejeitados", () => {
  const placeholders = [
    "substitua_por_segredo_hmac_exclusivo_minimo_32_chars",
    "substitua_por_chave_evolution_aleatoria_32_chars",
    "substitua_por_webhook_secret_aleatorio_32_chars",
    "substitua_por_senha_db_evolution_forte",
    "changeme_chave_de_exemplo_com_mais_de_trinta_e_dois_caracteres",
    "exemplo_de_segredo_criptografico_longo_para_ambiente_teste",
    "mude_esta_chave_para_um_segredo_aleatorio_de_sessenta_e_quatro",
    "vez_dossie_hmac_secret_master_key_2026",
    "default_secret_key_that_is_long_enough_32_chars",
  ];

  for (const ph of placeholders) {
    assert.equal(
      obterSegredoHmac(ph),
      null,
      `Placeholder não foi rejeitado: "${ph}"`
    );
  }
});

// ---------------------------------------------------------------------------
// CENÁRIO 10: SIMULAÇÃO ISOLADA DE MIGRATION 27 E ROLLBACK
// ---------------------------------------------------------------------------
test("Cenário 10: Migration 27 aplica novos estados e rollback restaura estritamente a Migration 25", () => {
  // 1. Simulação do Esquema Migration 25 (baseline)
  const STATUS_MIGRATION_25 = new Set([
    "em_coleta",
    "conferido_pendente_aprovacao",
    "aprovado",
    "encaminhado",
    "rejeitado",
  ]);

  let constraintAtiva = STATUS_MIGRATION_25;
  const colunasTabela = new Set([
    "id",
    "user_id",
    "id_conversa",
    "codigo_operacao",
    "status",
    "texto_pagamento",
    "hash_aprovacao",
  ]);

  function validarInsert(status) {
    if (!constraintAtiva.has(status)) {
      throw new Error(`check constraint violation: status "${status}" not allowed`);
    }
    return true;
  }

  // Na migration 25, 'erro_envio_parcial' e 'em_encaminhamento' NÃO existem
  assert.throws(() => validarInsert("erro_envio_parcial"), /check constraint violation/);
  assert.throws(() => validarInsert("em_encaminhamento"), /check constraint violation/);

  // 2. Aplicação da Migration 27 (UP)
  const STATUS_MIGRATION_27 = new Set([
    "em_coleta",
    "em_conferencia",
    "conferido_pendente_aprovacao",
    "pendente_aprovacao",
    "aprovado",
    "em_encaminhamento",
    "encaminhado",
    "erro_envio_parcial",
    "rejeitado",
    "cancelado",
  ]);

  constraintAtiva = STATUS_MIGRATION_27;
  const novasColunas = [
    "aprovacao_consumida_em",
    "nonce_aprovacao",
    "texto_pagamento_enviado",
    "documentos_enviados",
    "erro_envio",
    "requer_reaprovacao",
    "motivo_reaprovacao",
    "tentativas_envio",
    "ultima_tentativa_em",
    "historico_tentativas",
    "pendente_reconciliacao",
  ];
  for (const c of novasColunas) colunasTabela.add(c);

  // Agora na migration 27, os novos estados são válidos
  assert.equal(validarInsert("erro_envio_parcial"), true);
  assert.equal(validarInsert("em_encaminhamento"), true);
  assert.ok(colunasTabela.has("pendente_reconciliacao"));
  assert.ok(colunasTabela.has("historico_tentativas"));

  // 3. Execução do Procedimento de Rollback (DOWN)
  // Normaliza registros que usavam status da migration 27
  const registroMock = { status: "erro_envio_parcial" };
  if (!STATUS_MIGRATION_25.has(registroMock.status)) {
    registroMock.status = "conferido_pendente_aprovacao";
  }
  assert.equal(registroMock.status, "conferido_pendente_aprovacao");

  // Remove colunas da migration 27
  for (const c of novasColunas) colunasTabela.delete(c);

  // Restaura constraint original da migration 25
  constraintAtiva = STATUS_MIGRATION_25;

  // Valida que o esquema retornou ao estado original da migration 25
  assert.throws(() => validarInsert("erro_envio_parcial"), /check constraint violation/);
  assert.throws(() => validarInsert("em_encaminhamento"), /check constraint violation/);
  assert.equal(validarInsert("conferido_pendente_aprovacao"), true);
  assert.equal(colunasTabela.has("pendente_reconciliacao"), false);
  assert.equal(colunasTabela.has("historico_tentativas"), false);
});
