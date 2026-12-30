# VEZ — MISSÃO 04.1: Auditoria e Resiliência de Provedores de IA

**Data:** 2026-12-30  
**Regra de custo respeitada:** **ZERO chamadas pagas executadas** (OpenAI não recebeu completions; apenas Gemini free-tier e OpenRouter `:free` foram acionados).  
**Base institucional injetada:** `obterManualInstitucionalCompacto()` (`VERSAO_BASE_CONHECIMENTO = "2026-12-30.1"`).

---

## 1. Inventário real de provedores testados

| Provedor / Modelo | Status | Latência observada | Erros observados | Uso recomendado |
| --- | --- | --- | --- | --- |
| **Gemini `gemini-3.5-flash-lite`** (free-tier) | Operacional com instabilidade intermitente | `548ms` (erro 503), `779ms–4257ms` (sucesso), `7006–7016ms` (timeout) | `1/11` HTTP 503 (`high demand`), `2/11` timeout em 7s | Primário gratuito com cooldown e fallback determinístico |
| **Gemini `gemini-3.1-flash-lite`** (sonda anterior) | Instável | — | HTTP 503 (`high demand`) | Não usar como primário |
| **Gemini `gemini-3.6-flash`** (sonda anterior) | Lento | `> 8000ms` | Timeout | Fora do caminho crítico |
| **OpenRouter `nvidia/nemotron-3.5-lightning:free`** | Sonda isolada HTTP 200 (`1241ms`); no fallback em lote falhou | `2190–3102ms` (3x resposta vazia) | `3/3` `resposta_vazia` (`max_tokens=180`); sonda com `max_tokens=512` sofreu timeout em `9000ms` | Fallback secundário gratuito; exige atenção a tokens de raciocínio e timeout |
| **OpenRouter `google/gemma-4-26b-a4b-it:free`** (sonda anterior) | Limitado | — | HTTP 429 | Não depender |
| **OpenAI** (`OPENAI_API_KEY`) | Chave válida apenas em `/v1/models` (HTTP 200) | — | **ZERO completions executadas** (sem autorização de custo) | Mantido fora de testes pagos |
| **Groq** (`GROQ_API_KEY`) | Inválida | — | HTTP 401 | Pendente troca ou remoção pelo Ryan |
| **Ollama local `qwen2.5:1.5b` (CPU)** | Online (`127.0.0.1:11434`) | `2334ms` | Lento sob carga no i3-3220 / 8 GB RAM | Mantido fora do caminho crítico salvo `VEZ_OLLAMA_CAMINHO_CRITICO=1` |

---

## 2. Lote real gratuito de 12 turnos (`motor/src/lab/resultados/missao_04_1_ia_real.json`)

- **Total de turnos testados:** 12 (`11` elegíveis para IA + `1` escalamento direto `ia_humano`).
- **Entregues por IA real (Gemini `gemini-3.5-flash-lite`):** **8 / 11** (`72,7%` dos turnos elegíveis).
- **Bloqueados pelo porteiro (com manual institucional injetado):** **0** (antes do manual, Gemini inventava garantia de imóvel/veículo em `m04_017`/`m04_032` e "totalmente gratuita" em `m04_004`).
- **Fallbacks determinísticos:** **4** (`ia_m04_017`, `ia_m04_032`, `ia_parcela` por falha/timeout de IA + `ia_humano` direto sem chamar IA em `0.3ms`).
- **Gemini:** `11` tentativas, `8` sucessos, `3` falhas (`1` HTTP 503 + `2` timeouts em 7s), `0` HTTP 429.
- **OpenRouter (`nvidia/nemotron-3.5-lightning:free`):** `3` tentativas de fallback, `0` sucessos (`3` respostas vazias com `max_tokens=180`).

### Achados técnicos reais (sem edição)

1. **Truncamento de saída com `maxOutputTokens=180` (e até com `finish=STOP`):**
   - Em `ia_quem_e`, Gemini retornou: `"Sou o assistente virtual do Ryan, consultor financeiro aqui da Capital Cred. Estou"` (cortado no meio).
   - Na re-sonda com `maxOutputTokens=512`, `ia_quem_e` veio completo (`"Sou o assistente virtual da Capital Cred. Estou aqui para ajudar com a análise do seu crédito consignado."`, `2336ms`), porém `ia_m04_017` retornou apenas `"Não trabalhamos com"` (`finish=STOP`, `4708ms`).
   - **Implicação operacional:** respostas curtas/incompletas da IA (terminadas em preposição/verbo ou `< 20` caracteres) devem ser descartadas pelo guarda de qualidade antes da entrega, caindo no fallback determinístico aprovado.
2. **Modelo `:free` com raciocínio interno (`nvidia/nemotron-3.5-lightning:free`):**
   - Com `max_tokens=180`, devolveu `content` vazio em `3/3` chamadas (`2190–3102ms`).
   - Com `max_tokens=512`, estourou `9000ms` (timeout).
3. **Bug real de escalonamento humano (`ia_humano`) encontrado e corrigido:**
   - No lote inicial, `"Quero falar direto com o Ryan agora"` marcou `acao: "escalar_ryan"` em `0.3ms`, mas `textoFinal` caiu no texto genérico de `explicacao_conceitual` porque `detectarObjecaoOuDuvida` não cobria `"falar direto com o ryan"`.
   - **Corrigido** em `motor/src/comercial/cerebro_comercial.js` e `motor/src/comercial/pipeline_atendimento.js`: agora retorna `"Claro, já pausei a etapa automática e sinalizei sua conversa pro Ryan te responder diretamente."` (verificado em `missao_04_1_reengenharia.test.js`).
4. **Cuidado semântico observado em `ia_rajada`:**
   - Gemini respondeu: `"Fica tranquilo, a parcela não aumenta..."` — frase um pouco absoluta sem ver o contrato. O manual e o porteiro já bloqueiam promessas numéricas e afirmações de "sua parcela vai cair/reduzir", mas variações absolutas sobre parcela devem ser monitoradas nas revisões humanas do piloto.

---

## 3. Proteções implementadas em `motor/src/ia/gestor.js` e `pipeline_atendimento.js`

- **Orçamento global de 8 segundos** por tentativa no gestor de IA.
- **Telemetria `saudeProvedores`** (`sucessos`, `falhas`, `falhas429`, `falhas503`, `latenciaMediaMs`) exposta em `status()`.
- **Cooldown curto de 20s** após 2 falhas consecutivas HTTP `429`/`503`.
- **Descarte obrigatório de resposta tardia:** se o Ryan assumiu a conversa (`so_voce === true` / `aguardando_voce`) ou se `opt_out` foi ativado ou se um turno mais novo superou `versaoTurno`, a resposta da IA é descartada (`obsoleta: true`).
- **Indisponibilidade total de IA:** objeções e intenções mapeadas usam compositor determinístico aprovado; questões complexas sem mapa escalam para `revisao_humana` (nunca inventam resposta).
- **Injeção obrigatória do manual institucional:** aplicada tanto no pipeline unificado (`pipeline_atendimento.js`) quanto no redator vivo (`redator.js`), via `obterManualInstitucionalCompacto()`.

---

## 4. Limitações conhecidas

- Nenhuma chave gratuita garantiu SLA de 100% durante o teste (`gemini-3.5-flash-lite` teve `72,7%` de sucesso; `nvidia/nemotron-3.5-lightning:free` teve `0%` como fallback com `max_tokens=180`).
- OpenAI não foi testada com geração real para respeitar a restrição de **zero gasto pago**.
- Groq permanece com chave inválida (HTTP 401).
