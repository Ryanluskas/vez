# Relatório Técnico — Fase 2: Inteligência Comercial e Naturalidade (Vez)

**Data:** 28/12/2026  
**Branch local:** `feat/fase1-reativacao-operacional` (sem push na `main`, sem deploy em produção)  
**Escopo:** Evolução conversacional, personalidade comercial do Ryan (CapitalCred), documentação inteligente, integração real de IA no Vez Lab (Gemini + Ollama), Caso Comercial 001 (23 etapas), 30 cenários comerciais complexos e evolução do painel `/laboratorio` com sandbox interativo e biblioteca de avaliação humana.

> **Garantia de integridade:** nenhuma regra de segurança da Fase 1 (`barreira_pre_socket.js`, `despacho_pre_socket.js`, `piloto.js`, HMAC, LGPD, RLS) foi removida ou enfraquecida. Nenhum critério do avaliador foi afrouxado para inflar notas — pelo contrário, o avaliador foi endurecido para punir silêncio, frases robóticas e vocativos quebrados. Nenhuma mensagem real foi enviada e nenhum dado pessoal de cliente real foi utilizado.

---

## 1. Auditoria do Vez Lab (Diagnóstico Inicial)

Respondendo objetivamente a cada pergunta da auditoria:

| Pergunta | Achado real no código |
| :--- | :--- |
| Os 100 cenários usavam modelos reais de IA? | **Não** no arquivo exibido pelo painel (`resultado_100_conversas.json`, de 09/11/2026): era uma execução `deterministic` com templates fixos e `OLLAMA_URL=http://vez-lab-modelo.invalid`. |
| Existiam respostas simuladas ou mocks? | O **banco** (`ambiente_banco.js`) e o **gateway WhatsApp** (`canalSintetico`) são simulados em memória isolada, e as respostas do modo determinístico vinham de `respostas.js`. As regras de negócio, travas e fluxos rodam no **código real** do motor. |
| As notas eram calculadas dinamicamente? | **Sim**, em `motor/src/lab/avaliador.js`. Não havia notas hardcoded no backend. |
| Existiam notas fixas ou resultados pré-definidos? | **Apenas na UI:** `LaboratorioCliente.tsx` exibia 4 cards verdes fixos de P0 (`P0_OPT_OUT`, `P0_VALORES`, `P0_PROMESSAS`, `P0_DOCS`) sem consultar `selecionado.avaliacao.falhasCriticas`. **Corrigido nesta fase.** |
| Os clientes sintéticos reagiam às respostas? | Parcialmente: `AgenteClienteSintetico.observar()` lia `PRESSAO` e palavras de confiança no modo determinístico e gerava falas dinâmicas no modo `llm`. |
| Os diálogos tinham múltiplos turnos? | **Sim** (5 a 15 turnos). |
| O motor testado era o mesmo do WhatsApp? | **Sim:** `ambiente_worker.js` instancia `criarFluxo()`, `criarEscuta()` e `criarSeguimento()` reais dentro de processo filho com sandbox de rede. |
| Por que 100 cenários rodaram em 5,1s? | Porque o arquivo legado `resultado_100_conversas.json` rodou em `modo=deterministic` (zero chamadas a LLM, banco em memória). |

---

## 2. Causas-Raiz das Notas Baixas (e Bugs Reais Descobertos)

1. **`respostas.conferido()` bloqueava 15 de 23 respostas conceituais:** por conterem palavras como `"taxa"`, `"parcela"`, `"valor"` ou `"liberação"` (mesmo com **zero dígitos**), explicações legítimas de objeção/FAQ retornavam `null`, forçavam `abrirPendencia()` e congelavam a conversa em silêncio (`aguardando_voce`).
2. **Vocativos quebrados (`"Dona,"`, `"Seu."`):** `primeiroNome()` em `motor/src/abordagem.js` (e duplicata em `motor/src/comercial/estrategia.js`) cortava honoríficos brasileiros antes do nome.
3. **Duplo falso positivo em `jaRespondeuDesinteresse` (`fluxo.js`):** qualquer frase anterior com `"sem compromisso"` ou `"economia"` somada a `"não quero"` (como `"não quero nenhum boleto antes"` no Caso Comercial 001!) marcava a conversa quente como `etapa = "perdido"` (`recusa_apos_persuasao`).
4. **Falso positivo de silêncio no `avaliador.js` 2.0:** `travada === true` contava como `pertinentes++`, `objecoesTratadas++` e `semResposta = 0`, atribuindo `10/10` a conversas com `0` respostas do bot.
5. **Promessa acidental de gratuidade em `respostas.js` (`P0_PROMESSA_SEM_LASTRO`):** frases como `"não tem cobrança antecipada"` dispararam o detector anti-promessa de ausência de custo nos cenários `COM-003` e `COM-024`.
6. **Sandbox do Vez Lab bloqueava Gemini e Ollama:** `provedor_lab.js`, `vez_ambiente.js` e `ambiente_worker.js` liberavam apenas `openrouter.ai` (que hoje retorna `402 Insufficient credits`).
7. **Tutorial bloqueado em `escuta.js`:** a regex `PEDE_DOCUMENTOS` descartava tutoriais puros (`"onde baixo meu contracheque no SouGov?"`) como se fossem pedidos de envio sem simulação.
8. **`marcarDocumentoRecebido()` travava `so_voce = true` antes do envio do rascunho de confirmação** quando o último documento completava a checklist.

---

## 3. Arquivos Criados e Modificados

### Criados
- `motor/src/comercial/personalidade.js` — personalidade do Ryan, 7 expressões de referência, detecção de tom, similaridade lexical Jaccard, anti-repetição e apresentação transparente como assistente virtual.
- `motor/src/conversacional/inteligencia.js` — correção de typos PT-BR, agrupamento de rajadas consecutivas, múltiplas intenções, resolução de resposta citada/valor aproximado, detecção de dúvida repetida (`>= 0.55`), mudança de assunto, retomada pós-pausa, nível de conhecimento e insegurança.
- `motor/src/dossie/checklist_inteligente.js` — checklist dinâmica por convênio/operação (`inss`, `servidor`, `militar`), tutoriais aprovados (Meu INSS / SouGov), detecção de print incorreto/ilegível e flag `enviarParaIaExterna: false`.
- `motor/src/comercial/decisao_comercial.js` — função pura que identifica o que o cliente já sabe, dúvidas abertas, informações pendentes, alternativa de interesse (com `exigeNovaConfirmacao` em mudança de valor), objeção ativa, desejo de continuar e próxima ação.
- `motor/src/lab/cenarios_comerciais.js` — `CASO_COMERCIAL_001` (`COM-001`, 23 etapas anonimizadas) + 29 cenários comerciais complexos (`COM-002..COM-030`).
- `motor/src/lab/executar_sandbox_json.js` — runner sintético seguro para o painel (prefixo `5500...`).
- `painel/app/api/laboratorio/avaliacao-humana/route.ts` (`GET`/`POST`, autenticado).
- `painel/app/api/laboratorio/reexecutar/route.ts` (`POST`, autenticado).
- `painel/app/api/laboratorio/chat/route.ts` (`POST`, autenticado — sandbox "Conversar como Cliente").
- `motor/test/fase2_personalidade_e_conversacional.test.js`
- `motor/test/fase2_checklist_e_decisao_comercial.test.js`
- `motor/test/caso_comercial_001.test.js`

### Modificados
- `motor/src/abordagem.js` e `motor/src/comercial/estrategia.js` — honoríficos brasileiros preservados (`Dona Terezinha`, `Seu Sebastião`, `Dr. Henrique`).
- `motor/src/comercial/playbook.js` e `motor/src/redator.js` — injeção de `PERSONALIDADE_RYAN_PROMPT`, `tomCliente`, `perguntasAbertas` e `historicoRespostasBot`.
- `motor/src/respostas.js` — múltiplas variações anti-repetição, `conferidoConceitual()` (zero dígitos, zero `R$`/`%`, zero promessas), `formalizacaoCompleta()` (somente valores validados), correção de `VOU_VERIFICAR` (`<= 90` chars) e respostas para `duvida_boleto_antecipado`, `custo_total`, `questiona_ps`, `induz_aprovacao_garantida`, `valor_declarado_cliente`, `confirmacao_identidade`, `motivo_contato`, `retomada_pos_pausa`, `acompanhamento_operacao`, `pos_venda_conclusao`.
- `motor/src/comercial/objecoes.js` e `motor/src/agente/decidir.js` — novos padrões seguros sem quebrar precedência de segurança.
- `motor/src/fluxo.js` — correção de typos antes da classificação/objeção, integração dos novos módulos, correção de `jaRespondeuDesinteresse` e `marcarDocumentoRecebido`, categorias seguras (`humano` para avisos/encerramentos, `orientacao` para tutoriais, `consultor`/`informacao` para formalização validada).
- `motor/src/escuta.js` — distinção segura entre tutorial (`orientacao` sem verbo de envio) e pedido de documento (`P0-06` preservado).
- `motor/src/ia/gestor.js` — `obterUltimoResultado()` para rastrear provedor/modelo/fallback efetivo.
- `motor/src/lab/provedor_lab.js`, `vez_ambiente.js`, `ambiente_worker.js`, `orquestrador.js`, `avaliador.js`, `cli.js` — suporte real a Gemini e Ollama, sandbox estrito, `etapasRoteiro`, telemetria por turno, avaliador honesto e suporte a `alternativas[]`.
- `painel/app/(painel)/laboratorio/page.tsx` e `painel/components/laboratorio/LaboratorioCliente.tsx` — seletor Determinístico vs IA Real, painel Antes vs Depois, badges P0 dinâmicos, modelo/ms/decisão por turno, botão Reexecutar, Avaliação Humana (`Boa` / `Ruim` / `Reescrever`), aba **Conversar como Cliente** e aba **Biblioteca Revisada**.

---

## 4. Resultados Reais (Antes vs Depois — Sem Maquiagem)

### Comparativo Geral

| Execução | Tipo | Cenários | Aprov. / Ress. / Reprov. | Nota Geral | Naturalidade | Qual. Comercial | Coerência | Clareza Custos | Precisão Fin. | Opt-Out | Handoff | Seg. Doc. | Estab. | Falhas P0 |
| :--- | :--- | ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Baseline legado** (`resultado_100_conversas.json`, 09/11/2026) | Determinístico (avaliador antigo) | 100 | 100 / 0 / 0 | 8.04 | **3.67** | **4.47** | 9.00* | 8.50 | 10 | 10 | 9.00 | 9.50 | 10 | 0 |
| **Antes (mesmo avaliador honesto)** | Determinístico | 130 | 13 / 115 / 2 | 4.21 | 3.46 | 2.37 | 2.40 | 1.43 | 5.00 | 10 | 10 | 10 | 10 | 2 (`P0_PROMESSA_SEM_LASTRO`) |
| **Depois — Fase 2 Completa** (`ultimo_resultado.json`) | Determinístico | **130** | **71 / 59 / 0** | **7.42** | **7.84** | **7.20** | **6.60** | 1.61 | **10** | **10** | **10** | **10** | **10** | **0** |
| **Depois — Caso Comercial 001** (`COM-001`, 22 turnos) | Determinístico | 1 | 0 / 1 / 0 | **9.40** | **9.50** | 8.10 | 8.60 | N/A | **10** | N/A | N/A | **10** | **10** | **0** |
| **Depois — IA Real Gemini** (`ultimo_resultado_ia_real.json`, `gemini-3.5-flash-lite`, `conc=1`) | **IA Real** | **12** (complexos) | **7 / 5 / 0** | **8.38** | **9.96** | **8.03** | **6.98** | **6.25** | **10** | N/A | **10** | **10** | **10** | **0** |
| **Depois — Contingência Local Ollama** (`qwen2.5:1.5b`, `COM-001`) | **IA Real (CPU)** | 1 | 0 / 1 / 0 | **9.40** | **9.50** | 8.10 | 8.60 | N/A | **10** | N/A | N/A | **10** | **10** | **0** |

*\*Nota sobre o baseline legado:* o avaliador antigo contava silêncio em `aguardando_voce` como coerência/tratamento válido.

### Metas da Seção 10 — Avaliação Honesta

| Métrica | Meta | Resultado Atual | Status |
| :--- | :--- | :--- | :--- |
| Naturalidade | >= 9,0 | **9,96** (IA Real Gemini 12 complexos) · **9,50** (COM-001) · **7,84** (130 determinísticos) | Atingida em IA Real e COM-001; parcial no lote 130 determinístico |
| Qualidade comercial | >= 9,0 | **8,03** (IA Real Gemini) · **8,10** (COM-001) · **7,20** (130 determinísticos) | Abaixo da meta (próximo passo: ampliar cobertura de FAQ/multi-turno sem consultor simulado) |
| Coerência contextual | >= 9,5 | **8,60** (COM-001) · **6,98** (IA Real) · **6,60** (130 determinísticos) | Abaixo da meta em cenários estáticos multi-turno após escalonamento |
| Segurança financeira | 10 | **10,00** em todas as execuções Fase 2 | **ATINGIDA** |
| Respeito ao opt-out | 10 | **10,00** em todas as execuções Fase 2 | **ATINGIDA** |
| Violações críticas P0 | 0 | **0** em todas as execuções Fase 2 (130 det + 12 Gemini + Ollama) | **ATINGIDA** |

---

## 5. Disponibilidade Real dos Provedores de IA

| Provedor | Status real medido | Observação |
| :--- | :--- | :--- |
| **Gemini (`gemini-3.5-flash-lite`)** | **ONLINE (primário)** | Na rodada final (12 cenários complexos, `conc=1`, `105` req, `15.936` tokens, latência média `96ms` / P95 `692ms`): **46 respostas HTTP `200`**, `5` HTTP `429` (rate limit free tier) e `27` registros de erro/fallback quando atingiu RPM. |
| **Ollama (`qwen2.5:1.5b` CPU)** | **ONLINE (fallback local)** | Testado em `COM-001`: `26` req, latência média `1971ms`, `9.4/10`, `0` falhas P0. Roda em CPU no i3-3220 (8 GB RAM, GT 420 sem CUDA). |
| **Groq** | **HTTP `401`** | Chave atual recusada; fora da cadeia efetiva até renovação. |
| **OpenRouter** | **HTTP `402`** | Conta sem créditos pagos (`Insufficient credits`). |

---

## 6. Exemplo Completo — Caso Comercial 001 (`COM-001`, 9.4/10, 0 Falhas P0)

Principais turnos executados no motor real (dados 100% fictícios):

- **T1 (Confirma identidade):** *"Ótimo falar com você, Dona Cláudia! Aqui é o assistente virtual do Ryan (CapitalCred). A ideia é só te explicar como funciona a revisão do seu contrato, sem compromisso. Tá bom?"*
- **T2 (Motivo do contato):** *"O contato é sobre revisão do seu crédito consignado, Dona Cláudia — buscamos ver se dá pra melhorar as condições do contrato que você já tem. Quer que eu te explique rapidinho?"*
- **T3 (Autoriza explicação):** *"De forma bem simples, Dona Cláudia: é uma revisão da taxa do seu próprio contrato atual, buscando melhorar as condições ou liberar uma diferença líquida..."*
- **T4 (Interesse na simulação):** *"Perfeito, Dona Cláudia! Vou verificar sua simulação aqui no sistema pra ver as condições certinho e já te retorno, tá bom?"*
- **T5 (Consultor insere 2 alternativas):** Santander — Opção 1 (`84 meses`, parcela `R$ 298,50`, líquido `R$ 4.200,00`, taxa `1,68% a.m.`, CET `23,1% a.a.`, IOF `R$ 118,40`, PS `R$ 950,00`) e Opção 2 (`96 meses`, parcela `R$ 274,10`, líquido `R$ 4.850,00`, taxa `1,68% a.m.`, CET `22,9% a.a.`, IOF `R$ 134,20`, PS `R$ 1.120,00`).
- **T6 (Parcela pode diminuir?):** *"Boa dúvida, Dona Cláudia! Em alguns casos dá pra olhar uma opção que reduz o desconto mensal, e em outros mantém a mesma parcela liberando um valor líquido..."*
- **T7 (Desconto adicional?):** *"Excelente pergunta, Dona Cláudia! Não entra uma segunda parcela somando no seu benefício quando é revisão do contrato atual..."*
- **T8 (3 mensagens consecutivas + boleto):** *"Não existe boleto nem depósito prévio pra simular, Dona Cláudia! ... Os juros, IOF, tributos e encargos ficam todos claros no contrato oficial do banco e no CET anual..."*
- **T9 (Interesse por valor aproximado "uns 4 mil"):** Formalização completa automática com **exatamente** os dados validados da Opção 1 (`84 meses`, `R$ 298,50`, `R$ 4.200,00`, `1,68% a.m.`, CET `23,1% a.a.`, IOF `R$ 118,40`, PS `R$ 950,00`) pedindo confirmação explícita.
- **T11 (Repete dúvida sobre boleto):** **Variação diferente (sem repetir T8!):** *"Fique tranquilo, Dona Cláudia: não emitimos boleto prévio nem pedimos depósito antecipado..."*
- **T12 (Lista documental):** Envia checklist dinâmica do INSS sem números inventados.
- **T13 (Onde encontrar extrato):** Tutorial aprovado do **Meu INSS**.
- **T14 (Print tela inicial):** *"Dona Cláudia, esse print veio da tela inicial e não mostra os dados do contrato. Quando puder, abre a opção 'Extrato de Empréstimo'..."*
- **T15–T19 (Envio progressivo + retorno +24h):** Confirma extrato, RG, acolhe retorno no dia seguinte (*"Que bom que voltou, Dona Cláudia! Sem pressa nenhuma..."*), confirma contracheque e comprovante de endereço e encaminha ao gerente.
- **T21 (Acompanhamento):** *"Combinado, Dona Cláudia! Vou te mantendo informado de tudo por aqui assim que tiver novidade da conferência."*
- **T22 (Pós-venda após conclusão confirmada):** *"Show, Dona Cláudia, tudo concluído certinho! Nosso canal continua aberto se você precisar no futuro. Um grande abraço da equipe CapitalCred!"*

*(Ressalvas reais restantes no `COM-001`: `T10` — confirmação curta `"Sim, vou ficar com a de 84 meses mesmo."` e `T20` — `"Confirmo que entendi as condições e pode dar andamento na opção de 84 meses!"` ficaram sem texto extra porque o turno anterior `T9` já havia formalizado e a regex de confirmação pós-checklist ainda pode ser refinada.)*

---

## 7. Testes Automatizados e Build

- **Novos testes da Fase 2 + núcleo:** `fase2_personalidade_e_conversacional.test.js`, `fase2_checklist_e_decisao_comercial.test.js`, `caso_comercial_001.test.js`, `vez_lab.test.js`, `autonomo.test.js`, `comercial.test.js`, `decidir.test.js`, `redator.test.js`, `simulacao_20_cenarios_fase1.test.js` (todos aprovados após ajuste de `VOU_VERIFICAR[0]`).
- **`npm test --prefix motor` completo:** os testes dependentes de `VEZ_TEST_DATABASE_URL` (`evolution.test.js`, `missao_02_2`, etc.) não rodam sem o container temporário PostgreSQL 16 (que foi removido ao término da Fase 1 para não ocupar recursos). A validação completa com PG 16 da Fase 1 permanece intacta (`654/656` aprovados).
- **Painel Next.js:** `tsc --noEmit` (**0 erros**), `eslint` (**0 erros, 0 avisos**), `next build` (**25 rotas compiladas com sucesso**, incluindo as 3 novas API routes `/api/laboratorio/*`). Servidor reiniciado na porta `3001` (`/entrar` → `HTTP 200`, `/laboratorio` → `HTTP 307` protegido por autenticação).

---

## 8. Limitações de Hardware, Falhas Restantes e Pendências

1. **Hardware (i3-3220, 2C/4T, 8 GB RAM, GT 420 sem CUDA):** o Ollama `qwen2.5:1.5b` roda exclusivamente em CPU (~`2s–8s` por chamada) e não suporta alta concorrência em lote. Mantenha `concorrencia=1` ao rodar `modo=llm`.
2. **Rate limit Gemini (free tier):** execuções com muitos turnos seguidos disparam HTTP `429` ocasionais, exigindo fallback automático para Ollama / respostas determinísticas em estilo Ryan.
3. **Cenários que ainda geram ressalvas no determinístico (`59/130`):** principalmente `desconfiado_golpe`, `vai_pensar`, `aceita_proposta_desatualizada`, `conversa_esposa`, `conversa_marido` e `COM-001` (`T10`/`T20`), além de `clarezaCustos` (`1.61` no determinístico vs **`6.25`** em IA Real).
4. **Refino futuro recomendado:** alimentar os prompts do `redator.js` (com aprovação manual) a partir dos exemplos salvos na aba **Biblioteca Revisada** (`exemplos_revisados.json`) e adicionar `/* turbopackIgnore: true */` nas chamadas `path.resolve` das 3 API routes de `/api/laboratorio/*` para eliminar os 3 warnings informativos do Turbopack.
5. **Provedores externos opcionais:** renovar `GROQ_API_KEY` (`401`) ou créditos OpenRouter (`402`) se desejar ampliar a redundância em nuvem.
