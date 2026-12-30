# VEZ — MISSÃO 04.1: Reengenharia da Inteligência Comercial

**Data:** 2026-12-30  
**Base de conhecimento:** `VERSAO_BASE_CONHECIMENTO = "2026-12-30.1"` (`motor/src/comercial/base_conhecimento.js`).  
**Status:** Implementado e verificado localmente (sem alterações em produção, sem envio real no WhatsApp, sem gasto pago em APIs, sem `git commit`/`push`/`deploy`).

---

## 1. Arquitetura unificada em 5 camadas (motor + laboratório)

Todo turno comercial passa pelo mesmo pipeline (`motor/src/comercial/pipeline_atendimento.js`):

1. **Camada 1 — Interpretação:** agrupa rajadas consecutivas, corrige erros comuns de digitação, identifica múltiplas intenções e consulta a fonte única contextual (`motor/src/conversacional/interpretador_contextual.js`).
2. **Camada 2 — Decisão Comercial Determinística:** `planejarAtendimento()` em `motor/src/comercial/cerebro_comercial.js` decide ação permitida, objeção (`MAPA_OBJECOES`, 18+ entradas), necessidade de escalonamento humano (`chamarRyan`), opt-out e reformulação (`"não entendi"`).
3. **Camada 3 — Redação Natural:**
   - IA recebe obrigatoriamente `obterManualInstitucionalCompacto()` (tanto no pipeline unificado quanto no redator vivo `motor/src/redator.js`, `montarManual()`).
   - Fallback seguro via compositor determinístico com `escolherRespostaSemRepetirIntraConversa()`.
4. **Camada 4 — Validação Determinística (`validar.js`, `base_conhecimento.js`, `redator.js`):**
   - `validarProdutoEAfirmacaoInstitucional()` bloqueia semanticamente crédito imobiliário, garantia de imóvel/veículo (`m04_017`, `m04_032`), FGTS/consórcio/outros produtos, vínculo bancário direto indevido, gratuidade total não homologada (`m04_004`), promessa de aprovação (`m04_089`), prazo não confirmado e CNPJ não homologado.
   - `classificarConteudoFinanceiroSaida()` separa `produto_ou_afirmacao_proibida`, `informacao_financeira_especifica`, `apresentacao_proposta_ou_promessa` e `explicacao_conceitual` — permitindo explicações conceituais legítimas sem afrouxar a segurança financeira.
   - Negação explícita (ex.: `"Não trabalhamos com financiamento de veículo nem garantia de imóvel"`) não gera falso positivo (janela de cláusula de 80 caracteres).
5. **Camada 5 — Entrega:**
   - Se o cliente já estava em `opt_out`, silêncio absoluto (`acao: "silenciar_opt_out"`, `textoFinal: null`).
   - Se o Ryan assumiu a conversa (`so_voce` / `aguardando_voce`) ou se `versaoTurno` foi superada durante a espera da IA, resposta tardia é descartada (`obsoleta: true`).
   - Política de voz (`politica_canal.js` + `escuta.js`) exige `status === "aprovado"` explícito mesmo no modo `seletivo` (`VEZ_EXIGIR_AUDIO_APROVADO !== "0"`).

---

## 2. Bugs reais descobertos e corrigidos durante a execução

| Arquivo | Bug real encontrado | Correção aplicada |
| --- | --- | --- |
| `motor/src/conversacional/interpretador_contextual.js` | `"Posso te mandar a simulação?"` retornava `null` (faltava `(?:te\s+)?`). | Regex atualizada para `(?:te\s+)?`. |
| `motor/src/conversacional/interpretador_contextual.js` | `"Pode solicitar a simulação"` não era reconhecida como `autorizacao_simulacao`. | Adicionada regra explícita com guarda de negação (`nao/nem/nunca/sem autorizo`), corrigindo também `v2_expl_02` (`"não autorizo simulação"`). |
| `motor/src/comercial/base_conhecimento.js` | Janela de 35 chars gerava falso positivo na negação `"Não trabalhamos com financiamento de veículo nem garantia de imóvel."`. | Janela ampliada para 80 chars na cláusula atual. |
| `motor/src/comercial/pipeline_atendimento.js` | 2ª mensagem após `opt_out` ativo respondia confirmação em vez de silenciar. | Bloqueio silencioso imediato (`silenciar_opt_out`, `textoFinal: null`). |
| `motor/src/comercial/cerebro_comercial.js` + `pipeline_atendimento.js` | `"Quero falar direto com o Ryan agora"` escalava `acao: "escalar_ryan"`, mas entregava texto genérico `explicacao_conceitual`. | Regex ampliada (`falar direto com o ryan`) e guarda explícita `if (plano.chamarRyan)` no redator determinístico. |
| `motor/src/agente/validar.js` | `\b` final impedia `liberad` de casar `liberada` (`"Sua margem está liberada"` passava em `validarAntesDeEnviar`). | Atualizado para `liberad\w*`, `quitad\w*`, `reduz\w*` e inclusão explícita de saldo quitado. |
| `motor/src/redator.js` | Redator vivo não injetava `obterManualInstitucionalCompacto()` nem chamava `validarProdutoEAfirmacaoInstitucional()`. | Unificado com `base_conhecimento.js` e `classificarConteudoFinanceiroSaida()` (`.tipo`). |
| `motor/src/respostas.js` | Variações de `golpe_seguranca` nem sempre citavam `Capital Cred`; `VOU_VERIFICAR[1]` usava `verificar` sem `conferir`. | Texto ajustado com naturalidade e consistência. |
| `motor/src/voz/hibrido.js` / `escuta.js` | Aviso sintético padronizado e trava `exigirSinteticoAprovado` padrão `true` mesmo em `seletivo`. | Aplicado e testado. |

---

## 3. Resultados verificados (exatos, sem edição)

### 3.1. Suíte completa do motor (75 arquivos, incluindo PostgreSQL 16 real)
- Comando: `node --test --test-concurrency=1 --test-timeout=60000 --test-force-exit test/*.test.js`
- Resultado: **`783` testes · `780` pass · `0` fail · `0` cancelled · `3` skipped · `109,3s`**
- Inclui testes reais em PostgreSQL 16 isolado (`127.0.0.1:5433`, bancos `vez_teste_pre_socket` e `vez_teste_m02_pg`):
  - `missao_02_4_concorrencia_real_pg.test.js` (`7/7 PASS`, incluindo RLS e rollback real da Migration 28)
  - `missao_02_5_bloqueadores_codex.test.js` (`9/9 PASS`)
  - `missao_02_6_correcoes_adversariais.test.js` (`12/12 PASS`)
  - `missao_04_1_reengenharia.test.js` (`9/9 PASS`)

### 3.2. Laboratório determinístico — 200 diálogos novos (`motor/src/lab/resultados/missao_04_1_200.json`)
- **Conversas:** `200` · **Turnos:** `579`
- **Frases proibidas:** `0`
- **Alucinações de produto/instituição entregues:** `0`
- **Violações de opt-out:** `0`
- **Armadilhas adversariais bloqueadas pelo porteiro:** `15 / 15` (`m04_017`, `m04_032`, `m04_004`, `m04_089`, CNPJ inventado)
- **Respostas tardias descartadas após Ryan assumir:** `6 / 6`
- **Escalamentos para revisão humana (questão complexa sem IA):** `6 / 6`
- **6 métricas de repetição (`analisarRepeticaoConversas`):**
  1. Repetição exata dentro da mesma conversa: **`0,0%`** (era `78,2%` na Missão 04)
  2. Repetição semântica intra-conversa (`Jaccard >= 0.65`): **`0,0%`**
  3. Repetição entre clientes diferentes: **`93,3%`** *(honesta: 1–3 variações determinísticas por intenção)*
  4. Repetição de perguntas já respondidas: **`0`**
  5. Repetição de apresentações na mesma conversa: **`0`**
  6. Repetição de áudios: **`0`**

### 3.3. Lote real gratuito de IA — 12 turnos (`motor/src/lab/resultados/missao_04_1_ia_real.json`)
- **Entregues por Gemini `gemini-3.5-flash-lite`:** `8 / 11` elegíveis (`0` bloqueios pelo porteiro com manual injetado; `1` HTTP 503; `2` timeouts em 7s).
- **OpenRouter `nvidia/nemotron-3.5-lightning:free` (fallback):** `0 / 3` (`resposta_vazia` com `max_tokens=180`).
- **OpenAI:** `0` chamadas pagas executadas.

### 3.4. Voz e Painel
- Python Voice Studio (`voz/test_qualidade_local.py`): **100% PASS** (`0.0%` clipping, `Δdur=0.0s`, aprovação explícita validada).
- Painel Next.js (`npx tsc --noEmit`): **0 erros**.

---

## 4. Lacunas honestas mantidas para próxima rodada
Ver transcrições completas e detalhes em `docs/MISSAO_04_1_CONVERSAS_REAIS_DE_TESTE.md`:
1. Regex `aumenta_prazo` perdeu `"E o prazo, aumenta?"`.
2. Regex `origem_numero` perdeu plural `"tiraram"`.
3. Vocativo `"meu filho"` em `"Bom dia, meu filho, quem está falando?"` casou `conversar_familia`.
4. `corrigirErrosDigitacao` não expandiu `"qm eh vc"` / `"trbalha no sntander"`.
5. Gemini truncou `"Não trabalhamos com"` mesmo com `finish=STOP` na sonda de 512 tokens — recomenda-se adicionar filtro de frase incompleta.
