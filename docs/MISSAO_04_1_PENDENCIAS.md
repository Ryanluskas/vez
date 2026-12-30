# VEZ — MISSÃO 04.1: Pendências Operacionais para Piloto

**Data:** 2026-12-30  
**Escopo desta etapa:** somente local. Nenhuma alteração aplicada no Supabase de produção, nenhuma mensagem real enviada no WhatsApp, nenhuma chamada paga de IA executada, nenhum `git commit`, `push` ou `deploy`.

---

## 1. Pendências obrigatórias antes de liberar atendimento real

1. **Migrations pendentes no Supabase de produção (execução manual pelo Ryan):**
   - `banco/CONSOLIDADO_PENDENTE_PRODUCAO.sql` (inclui consolidados anteriores + `32_consolidacao_p0_idempotencia_autoria_audio.sql` + `33_preferencia_canal_e_memoria_comercial.sql`).
   - Testadas localmente em PostgreSQL 16 isolado (`vez_teste_pre_socket` e `vez_teste_m02_pg`), **não aplicadas em produção**.
   - Após aplicar, rodar `banco/VERIFICACAO_POS_MIGRACAO.sql`.
2. **Gravações originais de voz do Ryan:**
   - A política de voz (`politica_canal.js` + `escuta.js`) bloqueia por padrão qualquer áudio sintético sem `status === "aprovado"`, mesmo no modo `seletivo`.
   - Gravar e aprovar explicitamente no Voice Studio (`http://localhost:3001`) as 10 finalidades listadas em `docs/ROTEIROS_GRAVACAO_RYAN.md`.
3. **Configuração operacional da Allana Bot:**
   - Preencher `allana_configuracao` no banco com o JID real autorizado de simulações quando a máquina da Allana estiver ligada.
   - Não conectar ao grupo `[GRUPO_ALLANA_AUTORIZADO]@g.us` durante testes locais.
4. **Segredo e sincronização em produção do WhatsApp Bot Master:**
   - Alinhar `VEZ_BOT_MASTER_SECRET` entre o Bot Master e o Vez.
   - Confirmar `VEZ_EXIGIR_LISTA_BOT_MASTER=1` antes de qualquer disparo/atendimento real.
5. **Chaves de IA:**
   - **Groq (`GROQ_API_KEY`):** retornou HTTP 401; substituir por chave válida ou remover do `.env`.
   - **OpenRouter `:free` (`nvidia/nemotron-3.5-lightning:free`):** no fallback com `max_tokens=180` devolveu 3/3 respostas vazias e estourou 9s com `512` tokens. Avaliar outro modelo `:free` mais rápido (não-reasoning) quando sair da fila 429 ou definir plano/orçamento de IA com o Ryan.
   - **OpenAI:** chave válida em `/v1/models`, mas **não testada em geração** para evitar consumo pago sem autorização.
   - **Filtro de resposta truncada da IA:** implementar validação explícita para descartar respostas muito curtas ou terminadas em preposição/artigo/conjunção (caso observado na re-sonda Gemini `finish=STOP`: `"Não trabalhamos com"`).
6. **Variedade entre clientes diferentes (`repeticaoEntreClientesDiferentesPct`):**
   - No modo determinístico (sem IA), a repetição **dentro da mesma conversa** caiu para **`0,0%`**, mas **entre clientes diferentes** permaneceu em **`93,3%`** porque cada intenção/objeção tem 1–3 variações fixas. Ampliar o banco de variações com exemplos reais aprovados pelo Ryan reduzirá essa repetição quando a IA gratuita oscilar.
7. **Revisão humana e versionamento Git:**
   - Todas as alterações desde o commit `463a19e` estão **apenas locais**.
   - Aguardando revisão e autorização expressa do Ryan para `git commit`, `push` e eventual `deploy`.

---

## 2. Itens verificados localmente (sem impacto em produção)

- Docker WSL2: `vez-evolution-api` (`8085`), `vez-evolution-postgres` (`5433`), `vez-evolution-redis` (`6380`).
- PostgreSQL 16 isolado de testes: `vez_teste_pre_socket` e `vez_teste_m02_pg`.
- Voice Studio local (`127.0.0.1:8090`): `test_qualidade_local.py` 100% aprovado (`0.0%` clipping, `Δdur=0.0s`).
- Painel Next.js (`http://localhost:3001`): `npx tsc --noEmit` com 0 erros.
- Motor local (`3333`): reiniciado com o código da Missão 04.1.
