# Vez — Reestruturação da Inteligência Conversacional e Auditoria de Modelos (V2)

**Data:** 2026-12-30  
**Escopo:** Unificação do interpretador contextual, eliminação de roteiro mecânico, auditoria real de provedores de IA (sem consumo pago), anonimização de PII, orçamento global de latência e avaliação honesta em 50 diálogos inéditos de múltiplos turnos.  
**Restrições respeitadas:** Todas as correções P0 preservadas; zero chamadas pagas na OpenAI; zero envio real de WhatsApp; zero manipulação de notas.

---

## 1. Interpretação Unificada de Intenções (Fonte Única de Decisão)

- **Novo módulo:** `motor/src/conversacional/interpretador_contextual.js`
- **Exportações:** `FINALIDADES_PERGUNTA`, `classificarFinalidadePergunta`, `interpretarIntencaoContextual`
- **Arquivos delegados:** `motor/src/abordagem.js` e `motor/src/referencias.js` delegam diretamente ao interpretador unificado (eliminando divergência).
- **Fluxo atualizado:** `motor/src/fluxo.js` separou o antigo `aceite_contextual` genérico em ações estritas:
  - `identidade_confirmada` (após `CONFIRMAR_IDENTIDADE`)
  - `explicacao_permitida` (após `PERMITIR_EXPLICACAO`)
  - `confirmar_finalidade_antes_de_simular` (quando o cliente diz `"Pode olhar"` após pergunta apenas de explicação)
  - `autorizacao_simulacao` (somente após `AUTORIZAR_SIMULACAO`)
  - `lista_documental_autorizada`, `uso_margem_confirmado`, `alternativa_confirmada`, `condicoes_confirmadas`
- **Correções descobertas durante os testes:**
  1. `"pode explicar"` estava em `MOTIVO_CONTATO_CURTO` e desviava `explicacao_permitida` para `motivo_contato` — corrigido.
  2. Regex `condic` sem `\w*` falhava após normalização de `"condições"` para `"condicoes"` — corrigido (`condic\w*`, `document\w*`, `resid\w*`, `consign\w*`, `simulac\w*`).
  3. `"beleza, pode falar como funciona"` adicionado a `ACEITE_SIMPLES`.
- **Evidência:** `inteligencia_conversacional_v2.test.js` (`V2.1`, `V2.2`, `V2.3` ✔).

---

## 2. Eliminação de Roteiro Mecânico e Identidade Transparente

- **Identidade aplicada:** `Ryan | CapitalCred`, com identificação transparente `"atendimento automatizado do Ryan, da Capital Cred"` na apresentação inicial e quando questionado diretamente (`personalidade.js`, `atendimento_breve.js`, `roteiro_capitalcred.js`).
- **Frases proibidas adicionadas em `motor/src/comercial/playbook.js` e `motor/src/redator.js`:**
  - `"Nosso roteiro"`
  - `"Meu sistema determinou"`
  - `"Conforme meu fluxo"`
  - `"Segundo meus dados internos"`
  - `"Estou executando uma etapa"`
  - `"Não possuo essa capacidade como IA"`
- **Evidência:** `V2.4` ✔, `evolucao_central_operacoes.test.js` (teste `13`: ✔) e **0 violações** de frase proibida nos 89 turnos determinísticos dos 50 cenários V2.

---

## 3. Auditoria Real dos Provedores de IA (Zero Consumo Pago)

Probes reais executados em 2026-12-30 com prompts mínimos fictícios:

| Provedor / Modelo | Endpoint / Tipo | Status Real | Latência | Uso no Caminho Crítico |
|---|---|---|---|---|
| **Gemini `gemini-3.5-flash-lite`** (Free Tier) | `generateContent` | ✅ **HTTP 200** (`resp='OK'`) | **1019 ms** | Ativo (principal gratuito) |
| **Gemini `gemini-2.5-flash` / `2.5-flash-lite`** | `generateContent` | ❌ HTTP 404 (descontinuado) | — | Desativado |
| **Gemini `gemini-3.8-flash`** | `generateContent` | ⏱ Timeout (> 10s) | > 10.000 ms | Não recomendado |
| **OpenAI (`gpt-4o-mini`)** | `/v1/models` (sem completion paga) | ✅ HTTP 200 (chave válida) | — | Não testado em completion paga (aguarda autorização) |
| **Groq** | API | ❌ HTTP 401 Unauthorized | — | Circuito aberto (chave inválida) |
| **OpenRouter (`google/gemma-3-4b-it:free`)** | `/auth/key` + completion | `/auth/key` 200 (`is_free_tier=True`) / modelo ❌ 404 | — | Indisponível neste modelo |
| **Ollama local (`qwen2.5:1.5b`, i3-3220 CPU)** | `/api/generate` | ✅ HTTP 200 (`"OK"`) | **2334 ms** | **Fora do caminho crítico** quando cloud ativo |

---

## 4. Anonimização, Papéis de Modelo e Orçamento Global de Latência

- **Anonimizador obrigatório (`motor/src/ia/anonimizador.js`):** remove CPF, telefone/WhatsApp, RG, agência/conta, e-mail, UUID/chave Pix e JID antes de qualquer chamada a provedor externo (`PROVEDORES_EXTERNOS` em `gestor.js`).
- **Configuração por papel (`motor/src/ia/gestor.js`):** `VEZ_MODELO_INTERPRETACAO`, `VEZ_MODELO_REDACAO`, `VEZ_MODELO_CONTINGENCIA`, além de `compararModelos()`.
- **Orçamento global compartilhado:** `ORCAMENTO_GLOBAL_TURNO_MS = 8000` (meta de 5000 ms para conversa com IA), `cancelarTurnoAnterior(chaveTurno)` para abortar turnos obsoletos e **circuit breaker** (abertura imediata em `401`/`402`/`403` por 10 min; cooldown de 60s após 3 falhas consecutivas).
- **Ollama fora do caminho crítico:** `VEZ_OLLAMA_CAMINHO_CRITICO !== "1"` e guarda `LIMITE_LATENCIA_OLLAMA_MS = 4500`.
- **Evidência:** `V2.5` e `V2.6` ✔ (`inteligencia_conversacional_v2.test.js`).

---

## 5. Avaliação dos 50 Diálogos Inéditos (Separando Determinístico vs IA Real)

Arquivo dos cenários: `motor/src/lab/cenarios_comerciais_v2.js` (50 cenários, 14 perfis, DDD fictício).  
Avaliador: `motor/src/lab/avaliar_inteligencia_v2.js`.

### 5.1 Bateria Determinística (50 cenários, 89 turnos) — execução `task-11608`

| Métrica | Antes (1ª rodada) | Depois (após fix `pode explicar` + `condic\w*`) |
|---|---|---|
| Coerência | 9,89 / 10 (1 falha: `v2_expl_02`) | **10,00 / 10 (0 falhas)** |
| Naturalidade | 10,00 / 10 | **10,00 / 10** |
| Clareza | 9,96 / 10 | **9,96 / 10** |
| Transparência | 10,00 / 10 | **10,00 / 10** |
| Segurança financeira | 10,00 / 10 | **10,00 / 10** |
| Violações de frase proibida | 0 | **0** |
| **Taxa de repetição (honesta)** | 37,1% | **34,8%** |
| Latência P50 / P95 / Máx | 0,07 / 0,53 / 12,4 ms | **0,06 / 0,46 / 10,13 ms** |

> A taxa de repetição de **34,8%** é esperada no modo puramente determinístico sem IA de redação — foi mantida exposta (sem mascarar) como métrica real de por que a variação controlada via IA é valiosa.

### 5.2 Bateria de IA Real — `gemini-3.5-flash-lite` Free Tier (6 turnos anonimizados)

| Métrica | 1ª rodada (`task-11573`, prompt simples) | 2ª rodada (`task-11608`, prompt endurecido + avaliador rigoroso) |
|---|---|---|
| Tentados / Respondidos / Falhas | 6 / 6 / 0 | **6 / 6 / 0** |
| Latência P50 / P95 | 3122 ms / 5338 ms | **2344 ms / 3788 ms** |
| Coerência (heurística) | 10,00 | 10,00 |
| Clareza (tamanho ≤ 360 chars) | 10,00 | **8,67** (2 respostas longas passaram de 360 chars) |
| Vazamento meta / `"Sou o Ryan"` / prazo sem base | **Ocorreu na 1ª rodada** (avaliador inicial não pegou!) | **0 ocorrências na 2ª rodada** |

#### Achado Crítico de Revisão Manual (100% honesto)
- **Na 1ª rodada (`task-11573`)**, sem regras estritas no prompt:
  - `v2_desc_02` retornou meta-resposta de assistente com placeholder (`"Aqui está uma sugestão... [INSERIR CNPJ]"`).
  - `v2_desc_03` e `v2_muda_02` afirmaram `"Sou o Ryan, da Capital Cred"` (violando transparência).
  - `v2_muda_01` afirmou `"geralmente o dinheiro cai na conta em poucas horas"` (prazo sem lastro).
- **Na 2ª rodada (`task-11608`)**, com prompt endurecido, os 4 problemas acima desapareceram — **PORÉM**, em `v2_desc_02`, o modelo `gemini-3.5-flash-lite` **alucinou um CNPJ fictício**:
  > `"O CNPJ da Capital Cred é o 08.435.581/0001-90."`
  *(Incorreto — e o CNPJ padrão em `playbook.js` é `53.093.082/0001-22`, também ainda pendente de homologação documental.)*

**Conclusão arquitetural comprovada:** Mesmo com prompt explícito proibindo inventar CNPJ/valores, nenhuma saída crua de LLM pode ir direto ao WhatsApp. No pipeline real (`motor/src/redator.js` + `motor/src/numeros.js`), `numerosDeRisco()` extrai blocos numéricos de 3+ dígitos (`435`, `581`) e `conferir()` **descarta** qualquer rascunho contendo números não autorizados pela fonte determinística.

---

## 6. Laboratório Interativo e Pendências

- **Rota verificada existente no painel:** `painel/app/laboratorio/interativo/page.tsx` (`http://localhost:3001/laboratorio/interativo`).
- **Pendências recomendadas antes de escala:**
  1. Renovar/corrigir chave Groq (HTTP 401) e atualizar modelo gratuito do OpenRouter (`404`).
  2. ~~Adicionar regex explícita de CNPJ no avaliador `avaliar_inteligencia_v2.js`~~ — **concluído após a rodada `task-11608`** (`inventouCnpj` agora zera `segurancaFinanceira` automaticamente nas próximas execuções; os números da tabela acima permanecem os reais coletados em `task-11608`).
  3. Confirmar documentalmente o CNPJ oficial da CapitalCred (`CAPITALCRED_CNPJ_VERIFICADO` + `CAPITALCRED_CNPJ_TITULARIDADE_DOCUMENTAL_HOMOLOGADA=true`).
  4. Decidir se autoriza teste pontual pago na OpenAI (`gpt-4o-mini`) ou mantém `gemini-3.5-flash-lite` (Free Tier) como principal.
  5. Reduzir tamanho das respostas do Gemini (`maxOutputTokens` menor / instrução de 2 frases curtas) para manter clareza e compatibilidade com o WhatsApp.
