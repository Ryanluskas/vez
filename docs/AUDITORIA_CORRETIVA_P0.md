# Vez — Auditoria Corretiva P0 (Confiabilidade, Idempotência e Isolamento Operacional)

**Data:** 2026-12-30  
**Base auditada:** commit `463a19e911591453d920ad172e9788c0e8166b4a` (branch local, sem push/deploy)  
**Escopo:** Correções P0 de confiabilidade, idempotência persistente, autoria determinística de webhook, proibição de troca automática de instância, deduplicação persistente de áudio e portão Bot Master/Listas.  
**Restrições respeitadas:** Nenhuma migration aplicada em produção, nenhuma mensagem real enviada pelo WhatsApp, nenhuma alteração em projetos externos (Allana/Bot Master), nenhum push/deploy, nenhum segredo exposto.

---

## 1. Resumo Executivo

Os bugs P0 identificados na revisão independente de `463a19e` foram reproduzidos antes das correções (**fase vermelha: 2/16 aprovados, 14 reprovados** em `auditoria_p0_confiabilidade.test.js`), corrigidos no código-fonte e validados com:

- **16/16 testes aprovados** em `motor/test/auditoria_p0_confiabilidade.test.js`
- **6/6 testes aprovados em PostgreSQL 16 real descartável** em `motor/test/auditoria_p0_concorrencia_pg.test.js` (incluindo corrida real entre dois workers, expiração de reserva em `enviando`, opt-out global, índice UNIQUE parcial de áudio, isolamento de tenant na RPC de autoria e rollback da Migration 32)
- **10/10 testes aprovados** em `motor/test/allana_operacao.test.js`
- **70/70 testes aprovados** na bateria consolidada (`inteligencia_conversacional_v2`, `latencia_atendimento`, `caso_comercial_001`, `simulacao_roteiro_capitalcred`, `politica_canal_voz`, `allana_operacao`, `auditoria_p0_confiabilidade`, `evolucao_central_operacoes`, `fase2_personalidade_e_conversacional`).

---

## 2. Detalhamento dos Achados P0 (9 campos obrigatórios)

### P0-1 — Despacho concorrente e não-persistente da Allana + leitura fail-open de `opt_out`
- **Arquivo:** `motor/src/allana/recepcao.js` (e suporte SQL em `banco/32_consolidacao_p0_idempotencia_autoria_audio.sql`)
- **Função:** `criarRecepcaoAllana`, `despacharPendentes`, `tentarReservarNoBanco`, `atualizarEstadoDespacho`, `criarIsolamentoWhatsApp`
- **Causa raiz:** A trava `despachandoOuEnviados` existia apenas em memória local (`Set`/`Map`), permitindo reenvio por novo processo após resultado incerto e envio duplo entre dois processadores concorrentes. Falhas na leitura de `opt_out` não interrompiam o despacho (comportamento fail-open). Além disso, o isolamento de WhatsApp ignorava linhas internas inativas.
- **Teste de reprodução:** `P0-1.1`, `P0-1.2`, `P0-1.3`, `P0-1.4` em `motor/test/auditoria_p0_confiabilidade.test.js` e testes `1`, `2`, `3` em `motor/test/auditoria_p0_concorrencia_pg.test.js`.
- **Comportamento anterior:** Dois workers simultâneos ou novo processo após timeout enviavam o mesmo pedido novamente; erro de consulta em `conversas.opt_out` permitia prosseguir para o envio.
- **Correção:** Reserva atômica persistente antes de qualquer chamada ao gateway via RPC PostgreSQL `allana_reservar_envio` (`FOR UPDATE SKIP LOCKED` + lease + fencing token) e fallback persistente via `operacoes_envio` (`UNIQUE (user_id, chave_operacao)`). Máquina de estados ampliada (`aguardando_envio`, `reservado`, `enviando`, `enviado`, `resultado_incerto`, `confirmado`, `falha_definitiva`, `cancelado`, `aguardando_revisao`). Qualquer erro/ausência ao consultar `conversas.opt_out` bloqueia o envio (fail-closed). Reserva expirada em `enviando` é convertida para `resultado_incerto` e nunca reenviada automaticamente. `criarIsolamentoWhatsApp` passou a incluir todos os números internos, inclusive inativos.
- **Comportamento posterior:** Exatamente 1 worker vence a reserva no PostgreSQL 16; novo processo após `resultado_incerto` não reenvia; erro em `opt_out` bloqueia o envio; linhas internas inativas permanecem isoladas.
- **Evidência da execução:** `auditoria_p0_confiabilidade.test.js` (`P0-1.1`–`P0-1.4`: ✔), `auditoria_p0_concorrencia_pg.test.js` (`1`, `2`, `3`: ✔ em PG16 real), `allana_operacao.test.js` (`10/10`: ✔).
- **Risco residual:** A Migration 32 ainda não foi aplicada no Supabase de produção; até sua execução, o código opera usando o fallback persistente em `operacoes_envio` (exigindo que a tabela base e constraints estejam presentes).

---

### P0-2 — Troca automática de instância WhatsApp (`qualquerCliente()`)
- **Arquivos:** `motor/src/escuta.js`, `motor/src/seguimento.js`, `motor/src/provedores/waha_maestro.js`, `motor/src/evolution/cliente.js`
- **Funções:** `varrerRascunhosAprovados`, `varrerSugestoes`, `clientePara`, `enviarPedidoSimulacaoGrupo`
- **Causa raiz:** Quando a instância original da conversa estava offline ou retornava `404`, os fluxos de envio buscavam outro chip conectado via `maestro.qualquerCliente()` ou executavam fallback alternativo sem `operacaoEnvio`.
- **Teste de reprodução:** `P0-2.1`, `P0-2.2`, `P0-2.3`, `P0-2.4` em `motor/test/auditoria_p0_confiabilidade.test.js`.
- **Comportamento anterior:** Mensagens comerciais podiam sair por outro número WhatsApp diferente do vínculo original da conversa.
- **Correção:** Removido `qualquerCliente()` de `escuta.js`, `seguimento.js` e do fallback de `clientePara(null)` em `waha_maestro.js` (que agora retorna `null`). Removido fallback de erro 404 para outro chip. `enviarPedidoSimulacaoGrupo` passou a aceitar e exigir `operacaoEnvio` quando `VEZ_EXIGIR_BARREIRA_ALLANA === "1"`. Referências remanescentes a `qualquerCliente` em `motor/src/` restringem-se a definições legadas e mocks de E2E/lab (**0 chamadores em produção**).
- **Comportamento posterior:** Se a instância original estiver offline ou retornar 404, o rascunho/follow-up permanece pendente aguardando reconexão ou revisão humana, sem jamais trocar de chip.
- **Evidência da execução:** `P0-2.1`–`P0-2.4`: ✔ (`auditoria_p0_confiabilidade.test.js`) e varredura estática `Select-String -Pattern 'qualquerCliente'`.
- **Risco residual:** Transferência legítima entre linhas ainda depende de ação manual no painel/banco (comportamento intencional para segurança).

---

### P0-3 — Consolidação do registro persistente de operações de saída (`operacoes_envio`)
- **Arquivos:** `motor/src/persistencia_envios.js`, `banco/32_consolidacao_p0_idempotencia_autoria_audio.sql`, `banco/32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql`
- **Funções:** `reservarIntencaoEnvio`, `marcarOperacaoEnviando`, `confirmarOperacaoEnvio`, `registrarOperacaoResultadoIncerto`, `registrarFalhaDefinitivaEnvio`
- **Causa raiz:** Faltavam colunas consolidadas para correlacionar origem da autoria (`RYAN_HUMANO`, `VEZ_AUTOMATICO`, `VEZ_APROVADO`, `BOT_MASTER`, `ALLANA`, `CLIENTE`, `OUTRO_NUMERO_INTERNO`, `EVENTO_DE_SISTEMA`, `DESCONHECIDO`), tipo de mensagem, `id_mensagem_entrada`, `classe_erro`, `correlation_id`, `enviado_em`, `audio_id` e `finalidade_comercial` sem duplicar tabela.
- **Teste de reprodução:** `auditoria_p0_concorrencia_pg.test.js` (testes `4`, `5`, `6`).
- **Comportamento anterior:** Sem correlação persistente completa de autoria e sem índice UNIQUE parcial para impedir áudios duplicados por mensagem de entrada.
- **Correção:** Extensão aditiva da tabela `operacoes_envio` na Migration 32 (sem criar tabela duplicada), adição de `ORIGENS_MENSAGEM` e estados `ENVIADO`, `CANCELADO`, `AGUARDANDO_REVISAO` em `persistencia_envios.js` com compatibilidade retroativa para `PGRST204`/`42703`. Script de rollback independente corrigido após teste real em PG16 para não falhar com erro `23514` caso já existam linhas históricas com os novos valores de `CHECK`.
- **Comportamento posterior:** Operações de saída, áudio e Allana compartilham o mesmo ledger persistente com isolamento por `user_id`.
- **Evidência da execução:** `auditoria_p0_concorrencia_pg.test.js`: **6/6 ✔** em PostgreSQL 16 descartável (`127.0.0.1:5433`).
- **Risco residual:** Migration 32 pendente de revisão e execução autorizada no Supabase de produção.

---

### P0-4 — Autoria no webhook baseada em igualdade de texto (`ultimaMsgAntes.trim() === texto.trim()`)
- **Arquivos:** `motor/src/evolution/autoria.js` (novo), `motor/src/evolution/webhook.js`
- **Funções:** `classificarAutoriaWebhook`, `cancelarAutomacoesPendentes`, `ehMensagemForaDeOrdem`
- **Causa raiz:** Os blocos WAHA e Evolution no webhook comparavam igualdade entre textos (`ultimaMsgAntes.trim() === texto.trim()`) para decidir se uma mensagem `fromMe` veio do Vez. Isso falhava quando o Ryan digitava o mesmo texto manualmente (não pausava o bot) ou quando um cliente repetia o texto. Também não havia pausa fail-closed para `fromMe` sem ID nem fila por chat na Evolution.
- **Teste de reprodução:** `P0-4.1`–`P0-4.5` em `motor/test/auditoria_p0_confiabilidade.test.js`.
- **Comportamento anterior:** Igualdade textual mascarava intervenção humana do Ryan e podia causar autorresposta/concorrência fora de ordem.
- **Correção:** Removida a comparação textual em ambos os blocos (WAHA e Evolution). Criado `classificarAutoriaWebhook` correlacionando `fromMe`, `idMensagem`, `idConexao`, `operacoes_envio` (via RPC `operacoes_envio_consultar_autoria` ou `SELECT` direto), `bot_master_abordagens`, `idsMensagensEnviadasPorVez` e `identidadeInterna`. `fromMe` sem ID ou com autoria ambígua é classificado como `DESCONHECIDO` e pausa a conversa (`so_voce: true`, `estagio: "aguardando_voce"`). Mensagem manual do Ryan cancela rascunhos/follow-ups pendentes. Adicionada deduplicação global antes de enfileirar, fila por chat em `messages.upsert` da Evolution e descarte de mensagens fora de ordem.
- **Comportamento posterior:** Mensagem manual do Ryan mesmo com texto idêntico ao do bot pausa imediatamente o atendimento e cancela pendências; envio reconhecido em `operacoes_envio` mantém autonomia; evento repetido nas 4 instâncias é ignorado.
- **Evidência da execução:** `P0-4.1`–`P0-4.5`: ✔ (`auditoria_p0_confiabilidade.test.js`); Cenários 1, 2, 8 e 9 de `missao_02_2`: ✔.
- **Risco residual:** Mensagens `fromMe` sem ID entregues por provedores instáveis causam pausa conservadora para revisão manual (fail-closed intencional).

---

### P0-5 — Deduplicação de áudios e estado de canal apenas em memória
- **Arquivos:** `motor/src/voz/persistencia_audio.js` (novo), `motor/src/escuta.js`
- **Funções:** `criarPersistenciaAudio`, `verificarDuplicidadeAudio`, `calcularFingerprintAudio`
- **Causa raiz:** `ultimoAudioPorConversa` e `estadoCanalPorConversa` residiam somente em `Map`s de memória. Reinícios apagavam o histórico e falhas após tentativa de envio de áudio podiam resultar em reenvio como texto.
- **Teste de reprodução:** `P0-5.1` em `motor/test/auditoria_p0_confiabilidade.test.js` e teste `4` em `motor/test/auditoria_p0_concorrencia_pg.test.js`.
- **Comportamento anterior:** Mesmo conteúdo podia gerar dois áudios após restart ou ser reenviado em texto após resultado incerto do áudio.
- **Correção:** Persistência atômica em disco (`VEZ_ESTADO_AUDIO_ARQUIVO` / `motor/sessao/estado_audio_canal.json`) registrando `id_conversa`, `id_mensagem_entrada`, `audio_id`, `content_fingerprint` (SHA-256), finalidade comercial, estado de entrega e timestamp, somada ao índice `UNIQUE` parcial no PostgreSQL (Migration 32). Após tentativa de `sendAudio`, `escuta.js` nunca executa fallback automático para texto.
- **Comportamento posterior:** Reinício do processo bloqueia duplicação de áudio e impede reenvio incerto como texto.
- **Evidência da execução:** `P0-5.1`: ✔ (`auditoria_p0_confiabilidade.test.js`), teste `4`: ✔ (`auditoria_p0_concorrencia_pg.test.js`), `politica_canal_voz.test.js`: **6/6 ✔**.
- **Risco residual:** Em deploy distribuído futuro (múltiplas máquinas), depender exclusivamente do índice PostgreSQL da Migration 32 (não do JSON local).

---

### P0-6 — Portão Bot Master & Listas desacoplado de `VEZ_ALLANA_ATIVA`
- **Arquivos:** `motor/src/integracoes/portao_bot_master.js` (novo), `motor/src/integracoes/botzapzap.js`, `motor/src/fluxo.js`, `motor/src/funil.js`, `motor/src/seguimento.js`
- **Funções:** `criarPortaoBotMaster`, `avaliarEntradaCliente`, `decidirFollowup`
- **Causa raiz:** O bloqueio de contatos pessoais, contatos apenas importados e respostas antigas de outra campanha precisava atuar independentemente de `VEZ_ALLANA_ATIVA`.
- **Teste de reprodução:** `P0-6.1`, `P0-6.2` em `motor/test/auditoria_p0_confiabilidade.test.js`.
- **Comportamento anterior:** Fluxo e follow-up não consultavam de forma unificada se a abordagem do Bot Master foi realmente enviada e se a resposta era posterior à abordagem da campanha atual.
- **Correção:** Criado `portao_bot_master.js` integrando `bot_master_sync.js`, `reconhecimento_cliente.js`, Supabase e JSON local, conectado antes de `autorizarAtendimento` em `fluxo.js` e em `varrerSugestoes` de `seguimento.js`. `funil.js` (`decidirFollowup`) exige resposta posterior a `abordagemAtual.enviada_em` / `conversa.abordagem_atual_em`. `botzapzap.js` distingue explicitamente `abordagemEnviada` de `apenasImportado`.
- **Comportamento posterior:** Contatos pessoais fora de lista, contatos apenas importados e respostas de campanhas antigas ficam bloqueados; conversas sintéticas de laboratório (DDD `00` com `!exigirListaOuAbordagem && conversa?.id`) continuam funcionando normalmente.
- **Evidência da execução:** `P0-6.1` e `P0-6.2`: ✔ (`auditoria_p0_confiabilidade.test.js`).
- **Risco residual:** Requer `VEZ_EXIGIR_LISTA_BOT_MASTER=1` em operação real após ativar sincronização contínua do Bot Master.

---

## 3. Resultados Reais dos Testes (por Categoria)

| Categoria | Arquivo(s) | Resultado | Observação |
|---|---|---|---|
| **Reprodução P0 (antes das correções)** | `auditoria_p0_confiabilidade.test.js` | **2/16 passaram (14 falhas esperadas)** | Fase vermelha confirmando os bugs |
| **Unitário / Integração P0 (pós-correção)** | `auditoria_p0_confiabilidade.test.js` | **16/16 ✔** | Mocks fiéis para falha de banco, restart e concorrência |
| **Banco Real PostgreSQL 16 (descartável)** | `auditoria_p0_concorrencia_pg.test.js` | **6/6 ✔** | Execução real em `127.0.0.1:5433` (cria e apaga DB `vez_teste_p0_isolado`) |
| **Operação Allana** | `allana_operacao.test.js` | **10/10 ✔** | Mock atualizado para persistir `estado_despacho` e `operacoes_envio` |
| **Central Comercial / Voz / Lab / V2** | `evolucao_central_operacoes`, `fase2_personalidade_e_conversacional`, `inteligencia_conversacional_v2`, `latencia_atendimento`, `caso_comercial_001`, `simulacao_roteiro_capitalcred`, `politica_canal_voz` | **70/70 ✔** (inclui P0+Allana acima) | `duration_ms: 4453ms` (zero falhas) |
| **Legado Adversarial (Missão 02.2)** | `missao_02_2_auditoria_adversarial.test.js` | **6/10 ✔ / 4 ✖** | Detalhes abaixo (nenhuma regressão P0) |

**Transparência sobre os 4 itens em `missao_02_2_auditoria_adversarial.test.js`:**
1. **Cenário 3:** `ECONNREFUSED 127.0.0.1:55486` — o helper legado `test/_helpers/pg_pre_socket.js` espera uma instância PostgreSQL dedicada na porta `55486` (não estava iniciada neste ambiente; o equivalente real foi validado na porta `5433` por `auditoria_p0_concorrencia_pg.test.js`).
2. **Cenários 5 e 6:** Falham porque o `gestor.js` agora mantém o Ollama **fora do caminho crítico** por padrão (`VEZ_OLLAMA_CAMINHO_CRITICO !== "1"`), conforme diretriz de latência da V2.
3. **Cenário 10:** Asserção legada esperava `"aceite_contextual"` para um `"Sim"` isolado sem pergunta clara; a V2 exige intencionalmente `"confirmacao_sem_pergunta_clara"` para impedir autorização implícita.

---

## 4. Migration 32 e Rollback (Pendentes de Produção)

- **Aplicação:** `banco/32_consolidacao_p0_idempotencia_autoria_audio.sql`
- **Reversão:** `banco/32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql`
- **Status:** Validados em PostgreSQL 16 descartável (**6/6 ✔**). **NÃO executados no Supabase de produção.**
- **Antes de aplicar em produção:** fazer backup lógico, conferir ausência de locks prolongados em `operacoes_envio` e `allana_solicitacoes`, e aplicar primeiro em staging se disponível.

---

## 5. Veredito Técnico P0

**APROVADO PARA PILOTO SUPERVISIONADO (após aplicação controlada da Migration 32 no Supabase)**  
Nenhum bug P0 de duplicidade, troca automática de chip, autorresposta por texto idêntico ou fail-open de `opt_out` permaneceu aberto nos testes executados.
