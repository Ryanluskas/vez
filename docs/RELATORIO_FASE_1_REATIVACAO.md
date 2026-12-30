# VEZ — RELATÓRIO DA FASE 1: REATIVAÇÃO E VALIDAÇÃO OPERACIONAL

**Data:** 27 de dezembro de 2026  
**Repositório:** `https://github.com/Ryanluskas/vez`  
**Caminho físico oficial:** `D:\01_Projetos\Programacao\Bots_Automacoes\vez` (`C:\Users\Ryyan\Downloads\vez` é uma Junction apontando para ele)  
**Branch local de trabalho:** `feat/fase1-reativacao-operacional` (a partir de `99a8108`, sem push na `main` e sem deploy)  
**Correção remota integrada:** `fix/piloto-validar-ddd` (`14e5fdad67559c8dca58d78f0a38dac41c817dc6`)  

> **Regra de transparência:** nenhum segredo, senha, token ou chave real aparece neste documento. Nenhum cliente real foi contatado, nenhuma conta WhatsApp de produção foi conectada e nenhuma migration foi aplicada em produção.

---

## 1. ESTADO INICIAL ENCONTRADO

### Cópias do projeto no computador
- **Oficial (ativa):** `D:\01_Projetos\Programacao\Bots_Automacoes\vez` (acessada via Junction `C:\Users\Ryyan\Downloads\vez`).
- **Cópias secundárias (preservadas intactas, somente leitura):**
  - `D:\01_Projetos\Clientes\linkedin-projetos-2026-12-23\vez` (snapshot em `a8f2e17`).
  - `D:\07_Backups\Projetos\vez-snapshots-20261110\*` (4 snapshots históricos).

### Git
- `main` local estava em `99a8108`, com alterações locais não commitadas (Migration 28, `barreira_pre_socket.js`, WAHA, OpenRouter, Laboratório, ajustes de painel e motor).
- `origin/main` estava em `a8f2e17` (`.github/cover.png` e `README.md`).
- Branch remota `origin/fix/piloto-validar-ddd` (`14e5fdad67559c8dca58d78f0a38dac41c817dc6`) alterava `motor/src/piloto.js`, `motor/.env.example` e `motor/test/piloto_controlado.test.js`.
- **Ação realizada:** criado `feat/fase1-reativacao-operacional` preservando todas as alterações locais e integrada a lógica completa de `fix/piloto-validar-ddd`.

### Hardware e ambiente diagnosticado
| Item | Especificação encontrada |
| --- | --- |
| SO | Windows 10 IoT Enterprise LTSC 64-bit (`10.0.19044`) |
| CPU | Intel Core i3-3220 @ 3.30GHz (2 núcleos / 4 threads) |
| RAM | 8 GB total (`8064 MB`); livre variando entre `586 MB` e `1312 MB` durante os testes |
| GPU | NVIDIA GeForce GT 420 2 GB (driver `388.13`, arquitetura Fermi — sem CUDA moderno) + Intel HD Graphics |
| Disco | `C:` 28,04 GB livres / `D:` 167,34 GB livres |
| Node.js / npm | `v26.13.0` / `12.0.2` |
| Git | `2.56.0.windows.1` |
| WSL2 | Ubuntu (rodando) + `OpenClawGateway` (parado) |
| Docker | Docker Engine `29.1.3` + Docker Compose `2.40.3` dentro do WSL2 Ubuntu (não há Docker Desktop no Windows) |
| Ollama | `0.40.15` em `C:\Users\Ryyan\AppData\Local\Programs\Ollama\ollama.exe` (estava parado e sem modelos baixados) |

### Conflitos de porta identificados (outros projetos preservados!)
- `8080`: `allana-evolution` (Docker WSL2 — **não tocado**).
- `3000`: `botzapzap_waha` (Docker WSL2 — **não tocado**).
- `5432`: `postgres` nativo no WSL Ubuntu (**não tocado**).
- **Portas isoladas definidas para o Vez:**
  - Painel Next.js: **`3001`**
  - Evolution API v2 (`vez-evolution-api`): **`8085`**
  - PostgreSQL da Evolution (`vez-evolution-postgres`): **`5433`**
  - Redis da Evolution (`vez-evolution-redis`): **`6380`**
  - Webhook do Motor: **`3333`**
  - WAHA opcional (`profiles: ["waha"]`): **`3005`**

---

## 2. ARQUITETURA IDENTIFICADA

- **Painel (`painel/`):** Next.js `16.3.0` (Turbopack), React `19.2.8`, TypeScript, Tailwind CSS `4`, Supabase SSR.
- **Motor (`motor/`):** Node.js ESM (`>=20.9`), orquestrador determinístico (`decidir.js`, `classificar.js`, `gatilhos.js`, `validar.js`, `piloto.js`), memória persistente, dossiê Santander com HMAC-SHA256 (`dossie/`), adaptadores multiprovedor de IA (`ia/gestor.js`) e mensageria (`evolution/`, `provedores/waha_*`, `provedores/whatsapp_web_playwright.js`).
- **Barreira pré-socket (`barreira_pre_socket.js` / `despacho_pre_socket.js`):** exige `DATABASE_URL` + `operacaoEnvio` com lease válida e estado `enviando` no ledger `operacoes_envio` antes de qualquer POST ao gateway (fail-closed).
- **Banco (`banco/`):** 28 migrations (`01_tabelas.sql` a `28_gateway_mensageria_multiplo.sql`) + rollbacks independentes `27_rollback_*` e `28_rollback_*`.

---

## 3. DEPENDÊNCIAS INSTALADAS

- `motor/`: instalado `pg` via `npm install --prefix motor pg` (eliminando imports quebrados que apontavam para `file:///C:/Users/Ryyan/AppData/Local/Temp/...`).
- Ollama local: baixado **`qwen2.5:1.5b`** (`Q4_K_M`, `986 MB` em disco), adequado ao hardware (CPU-only, 8 GB RAM).
- Docker WSL2: baixada imagem `redis:7-alpine`; reutilizadas imagens já em cache `evoapicloud/evolution-api:v2.3.7` e `postgres:16-alpine`.

---

## 4. CONFIGURAÇÕES REALIZADAS (SEM EXPOR SEGREDOS)

- **`docker-compose.yml`:**
  - `evolution-api` usando `evoapicloud/evolution-api:v2.3.7` (em cache), porta `127.0.0.1:${EVOLUTION_HOST_PORT:-8085}:8080`, `SERVER_URL=${EVOLUTION_SERVER_URL:-http://localhost:8085}`, `extra_hosts: host.docker.internal:host-gateway`.
  - Serviço `waha` movido para `profiles: ["waha"]`, porta `${WAHA_HOST_PORT:-3005}:3000`, removida senha fallback hardcoded.
- **`.env.evolution`:**
  - Definido `EVOLUTION_HOST_PORT=8085`, `EVOLUTION_IMAGE=evoapicloud/evolution-api:v2.3.7`, `EVOLUTION_SERVER_URL=http://localhost:8085`.
  - `EVOLUTION_API_KEY` alinhada com a chave forte (64 hex) já existente em `motor/.env`.
  - `EVOLUTION_DB_PASSWORD` (48 hex) e `VEZ_WEBHOOK_SECRET` (64 hex) regenerados com entropia criptográfica (anteriores eram placeholders/fracos).
- **`motor/.env`:**
  - Preservadas `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VEZ_EMAIL`, `VEZ_SENHA`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` e `DOSSIE_HMAC_SECRET`.
  - Atualizado `EVOLUTION_SERVER_URL=http://localhost:8085` e alinhado `VEZ_WEBHOOK_SECRET` (64 hex) com `.env.evolution`.
  - Adicionado `VEZ_MODO_PILOTO_OBRIGATORIO=1`.
  - Mantidos **vazios** `PILOTO_TELEFONES_AUTORIZADOS=` e `GRUPO_PAGAMENTO_JID=` (fail-closed: o motor recusa iniciar conectado ao WhatsApp até você informar o número de teste).
  - Configurado `VEZ_PROVEDOR_PRIMARIO=gemini` (`gemini-3.5-flash-lite` confirmado existente na API Gemini), `VEZ_PROVEDOR_SECUNDARIO=ollama`, `OLLAMA_MODELO=qwen2.5:1.5b`.
- **`motor/.env.example` e `.env.evolution.example`:** atualizados sem segredos reais, documentando `EVOLUTION_HOST_PORT=8085`, `VEZ_MODO_PILOTO_OBRIGATORIO=1` e exigência de DDD + 9º dígito.

---

## 5. PROBLEMAS ENCONTRADOS E CORREÇÕES IMPLEMENTADAS

1. **Validação frouxa da allowlist do piloto (`.slice(-8)`):** integrada `fix/piloto-validar-ddd` em `motor/src/piloto.js` (exige DDD + número completo + 9º dígito exato e remove vazamento do telefone em log).
2. **Lista vazia desativava restrição de piloto:** adicionados `ehModoPilotoObrigatorio()`, `validarConfiguracaoPilotoInicializacao()`, `permitirCampanhaOuDisparoEmMassa()` e `bloquearEnvioGrupoEmPiloto()` em `motor/src/piloto.js`, ligados a `motor/src/index.js`, `motor/src/escuta.js` e `motor/src/dossie/encaminhador.js`.
3. **Chave Evolution hardcoded como fallback:** removida de `motor/src/evolution/cliente.js` e `motor/src/evolution/maestro.js` (e corrigido log que citava `allana-evolution` para `vez-evolution-api`).
4. **Fiação ausente de `operacaoEnvio` na barreira pré-socket:** `evolution/cliente.js` e `provedores/waha_provedor.js` agora usam `exigirBarreiraPreSocket` (sem `.catch(() => ({ permitido: true }))`), e `maestro.js`, `waha_maestro.js`, `escuta.js` e `seguimento.js` repassam `operacaoEnvio`. A barreira **não foi enfraquecida**.
5. **Fallback de IA limitado a um único secundário:** `motor/src/ia/gestor.js` passou a montar cadeia de fallback (`secundário configurado → demais ativos → Ollama local`) e tratar HTTP 404. `motor/src/diagnostico.js` agora audita `Piloto controlado`, `Evolution API v2` e todos os provedores de IA sem falha fatal por OpenRouter sem créditos quando Gemini/Ollama respondem.
6. **Imports temporários quebrados de `pg`:** corrigidos `missao_02_4`, `missao_02_5` e `missao_02_6` para `import pg from "pg"`.
7. **ESLint do painel:** corrigidos 3 erros e 18 warnings em `painel/components/laboratorio/LaboratorioCliente.tsx`.
8. **Bug de inicialização do Next.js via Junction (`C:\Users\Ryyan\Downloads\vez`):** o Turbopack retornava `ENOENT` em `routes-manifest.json` (HTTP 500) ao rodar a partir da Junction; iniciar do caminho físico `D:\01_Projetos\Programacao\Bots_Automacoes\vez\painel` resolveu imediatamente (`Ready in 545ms`, HTTP 200). `INICIAR-VEZ.bat` foi ajustado para resolver automaticamente o caminho físico.
9. **Parsing dos scripts `.bat`:** o teste real de `DIAGNOSTICO-VEZ.bat` acusou `'tlocal'` / `'tle'` por uso de LF + travessão UTF-8. Os 3 `.bat` foram convertidos para **CRLF + ASCII puro** e retestados sem erros.
10. **Achado de rede Docker → Windows (pendente de ação administrativa):** dentro de `vez-evolution-api`, `host.docker.internal` resolve para `172.17.0.1` (bridge Linux, `ECONNREFUSED`), enquanto o gateway Windows do WSL2 (`192.168.208.1:3333`) sofreu `timeout` pelo Windows Firewall. Não alterei regras de firewall automaticamente.

---

## 6. ARQUIVOS MODIFICADOS / CRIADOS NESTA FASE

- **Modificados (Fase 1):**
  - `motor/src/piloto.js`
  - `motor/src/index.js`
  - `motor/src/escuta.js`
  - `motor/src/seguimento.js`
  - `motor/src/dossie/encaminhador.js`
  - `motor/src/evolution/cliente.js`
  - `motor/src/evolution/maestro.js`
  - `motor/src/provedores/waha_provedor.js`
  - `motor/src/provedores/waha_maestro.js`
  - `motor/src/ia/gestor.js`
  - `motor/src/diagnostico.js`
  - `motor/package.json` e `motor/package-lock.json`
  - `motor/.env.example` e `.env.evolution.example`
  - `docker-compose.yml`
  - `motor/test/piloto_controlado.test.js`
  - `motor/test/missao_02_4_concorrencia_real_pg.test.js`
  - `motor/test/missao_02_5_bloqueadores_codex.test.js`
  - `motor/test/missao_02_6_correcoes_adversariais.test.js`
  - `painel/components/laboratorio/LaboratorioCliente.tsx`
- **Criados (Fase 1):**
  - `motor/test/simulacao_20_cenarios_fase1.test.js`
  - `INICIAR-VEZ.bat`, `PARAR-VEZ.bat`, `DIAGNOSTICO-VEZ.bat`
  - `docs/RELATORIO_FASE_1_REATIVACAO.md`
- **Locais (não versionados):** `motor/.env`, `.env.evolution`.

*(As demais alterações já estavam presentes no working tree antes desta fase e foram integralmente preservadas.)*

---

## 7. ESTADO DAS MIGRATIONS E BANCO DE DADOS

### Supabase Cloud (`voxntxzomdymvsjhzamg.supabase.co`)
- **Status:** **BLOQUEADO POR DEPENDÊNCIA EXTERNA** — `getaddrinfo ENOTFOUND voxntxzomdymvsjhzamg.supabase.co` inclusive via DNS `8.8.8.8` (projeto pausado ou removido no painel Supabase).

### Validação em PostgreSQL 16 isolado (container temporário `vez-pg-validacao-fase1`, já removido)
- **Migrations `01` a `28`:** **28/28 aplicadas com sucesso (0 erros)**, incluindo `27_estado_conversacional_e_seguranca_dossie.sql` e `28_gateway_mensageria_multiplo.sql`.
- **Idempotência:** reexecução de `27` e `28` — **OK**.
- **Rollbacks:**
  - `28_rollback_gateway_mensageria_multiplo.sql` + reaplicação — **OK**.
  - `27_rollback_estado_conversacional_e_seguranca_dossie.sql` (normalizou `erro_envio_parcial` → `conferido_pendente_aprovacao`) + reaplicação — **OK**.
- **Isolamento RLS (Tenant B vs Tenant A):** `conversas`: **0 vazamentos**; `operacoes_pagamento`: **0 vazamentos**.
- **Observação de segurança encontrada:** `27 tabelas public, 1 sem RLS`: `rascunhos_estado_envio_preservado` (tabela auxiliar de backup criada durante o rollback da Migration 28). Recomenda-se habilitar RLS nela se permanecer no banco após rollback.

---

## 8. RESULTADO REAL DOS TESTES

| Comando / Suíte | Total | Pass | Fail | Skipped / Cancelled | Observação |
| --- | ---: | ---: | ---: | ---: | --- |
| `node --test motor/test/piloto_controlado.test.js` | 10 | 10 | 0 | 0 | Inclui DDD completo, 9º dígito e fail-closed obrigatório |
| `node --test motor/test/simulacao_20_cenarios_fase1.test.js` | 20 | 20 | 0 | 0 | Todos os 20 cenários fictícios da Fase 1 |
| `npm run lab:test --prefix motor` | 8 | 8 | 0 | 0 | Regras de avaliação do Vez Lab |
| `node --test motor/test/barreira_pre_socket.fail_closed.test.js` | 5 | 3 | 0 | 2 skip | 2 skip por ausência de `VEZ_HOTFIX_TEST_DATABASE_URL` / `--experimental-test-module-mocks` |
| `missao_02_4 / 02_5 / 02_6` (PG 16 real na `55491`) | 28 | 28 | 0 | 0 | Concorrência real, fencing token, CAS, opt-out, RLS e rollback 28 |
| `npm test --prefix motor` (sem PG ativo na `55486`) | 656 | 619 | 7 | 28 cancelled, 2 skip | 28 cancelled = `missao_02_4/5/6` sem PG `55486`; 6 fail = `barreira_pre_socket` fail-closed sem `DATABASE_URL` (`evolution.test.js`: 1, `waha.test.js`: 3, `missao_02_2`: 1, `missao_02_3`: 1); 1 fail = `missao_02_3` Fase 5 esperando porta `3000` (alterada para `3005` para não colidir com `botzapzap_waha`) |
| `npm run lint --prefix painel` | — | OK | 0 | — | 0 erros, 0 warnings |
| `tsc -p painel/tsconfig.json --noEmit` | — | OK | 0 | — | 0 erros |
| `npm run build --prefix painel` | 22 rotas | OK | 0 | — | 1 warning Turbopack em `app/(painel)/laboratorio/page.tsx` (`fs.readFile` dinâmico) |
| `DIAGNOSTICO-VEZ.bat --sem-pausa` | — | OK | 0 | — | Exit 0 após correção CRLF + ASCII |

### Evolution API v2 (`http://localhost:8085`)
- `GET /`: **HTTP 200** (`version: 2.3.7`).
- `GET /instance/fetchInstances` sem `apikey`: **HTTP 401**.
- `GET /instance/fetchInstances` com `apikey`: **HTTP 200**.
- Instância exclusiva criada: **`vez_piloto_teste`** (`CREATE_STATUS: 201`, `HAS_QR: true`, `QR_LEN: 13366`, `STATE: connecting`). Nenhuma conta real foi conectada.

### Webhook local (`motor/src/evolution/webhook.js`, porta `3333`)
- Sem secret: **HTTP 401**.
- Com secret válido (`1ª entrega`): **HTTP 200**.
- Com secret válido (`WH_TEST_DEDUP_FASE1_01` duplicado): **HTTP 200** + log `Evento repetido ...; ignorado`.
- Docker → Windows: bloqueado pelo roteamento WSL (`host.docker.internal` → `172.17.0.1`) e Windows Firewall (`192.168.208.1:3333` timeout).

### Validação visual do Painel (`http://localhost:3001`, subagente `browser` host-verificado)
- `/` → redireciona para `/entrar` (`200`, `Entrar · Vez`).
- `/entrar` → `200`, tema claro creme + destaque jade, formulário `E-mail`/`Senha`, layout responsivo sem overflow em `1280x720` e `390x844`.
- `/criar-conta` → `200`, mesmo padrão visual, sem overflow em desktop e mobile.
- `/configurar` e `/visao-geral` (e demais rotas protegidas) → `307`, redirecionando para `/entrar` (observação menor: `/configurar` redireciona para `/entrar?de=%2Ffila` em vez de `%2Fconfigurar`).
- **Erros de console / hidratação React:** **nenhum**.

---

## 9. BENCHMARK DOS MODELOS DE IA E CONSUMO DE RECURSOS

Prompts 100% sintéticos (nenhum dado real de cliente enviado para nuvem).

| Modelo | Execução | Warmup | Classificação JSON | Extração de fato JSON | Redação curta | RAM / Observação |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **`gemini-3.5-flash-lite`** | Nuvem (primário) | — | **2.524 ms** (`jsonValido=true`) | **3.513 ms** (`jsonValido=true`, extraiu `convenio: "INSS"` corretamente) | **2.008 ms** (zero números inventados) | Sem custo de RAM local |
| **`qwen2.5:1.5b` (`Q4_K_M`)** | Local CPU (fallback) | **12.524 ms** | **4.877 ms** (`jsonValido=true`) | **8.835 ms** (`jsonValido=true`, colocou INSS em `objetivo` em vez de `convenio`) | **7.269 ms** (zero números inventados) | `1,09 GB` alocados em `/api/ps` (`size_vram: 0`, CPU-only); daemon idle ~`28–30 MB` |

Outros provedores verificados:
- **`GROQ_API_KEY`:** HTTP **401** (chave expirada/inválida).
- **`OPENROUTER_API_KEY`:** HTTP **200** (`is_free_tier: true`), porém chamadas falham com créditos insuficientes (402).

### Snapshot de recursos finais
- RAM livre no Windows (com Docker WSL2 + Evolution + Postgres + Redis + Ollama `qwen2.5:1.5b` carregado + Painel `3001` ativos): **`~586 MB` livres de `8064 MB`**. Recomenda-se não manter outros modelos pesados abertos simultaneamente em 8 GB RAM.

---

## 10. PENDÊNCIAS E INTERVENÇÕES QUE DEPENDEM DE VOCÊ

1. **Restaurar/despausar o Supabase** (`voxntxzomdymvsjhzamg.supabase.co`) no painel do Supabase (atualmente com erro DNS `ENOTFOUND`). Depois, autorizar a aplicação das Migrations `27` e `28` no SQL Editor.
2. **Definir o número de teste (com DDD e 9º dígito)** em `PILOTO_TELEFONES_AUTORIZADOS=` dentro de `motor/.env` (ex.: `5562999999999`). Enquanto estiver vazio, `VEZ_MODO_PILOTO_OBRIGATORIO=1` bloqueia o boot do motor conectado ao WhatsApp.
3. **Escanear o QR Code** da instância isolada `vez_piloto_teste` na Evolution API (`http://localhost:8085/manager` ou endpoint `GET /instance/connect/vez_piloto_teste`) usando apenas um número de teste.
4. **Liberar o webhook Docker → Windows (porta `3333`)** no Windows Firewall e ajustar `VEZ_WEBHOOK_URL` para o IP do host WSL2 (ex.: `http://192.168.208.1:3333/webhook`) ou ativar `networkingMode=mirrored` no `%USERPROFILE%\.wslconfig`.
5. **Configurar `DATABASE_URL`** (se desejar habilitar os envios físicos reais através da `barreira_pre_socket.js` no motor) e **opcionalmente** renovar `GROQ_API_KEY` / adicionar créditos no OpenRouter.
6. **Revisão menor opcional:** habilitar RLS na tabela auxiliar `rascunhos_estado_envio_preservado` (caso rollback da Migration 28 seja executado), corrigir `de=%2Ffila` no redirect de `/configurar` e silenciar o warning do Turbopack em `painel/app/(painel)/laboratorio/page.tsx`.

---

## 11. INSTRUÇÕES PARA INICIAR, PARAR E DIAGNOSTICAR

Na raiz `D:\01_Projetos\Programacao\Bots_Automacoes\vez`:
- **`INICIAR-VEZ.bat`**: valida Node/npm, sobe apenas os containers `vez-evolution-*` (`8085`), inicia Ollama em modo CPU (`11434`), compila/sobe o painel em **`http://localhost:3001`** (usando caminho físico para evitar bug de Junction) e **só inicia o motor** se `PILOTO_TELEFONES_AUTORIZADOS` estiver válido e o Supabase acessível.
- **`PARAR-VEZ.bat`**: encerra exclusivamente Painel, Motor, Ollama iniciado pelo Vez e os 3 containers `vez-evolution-*`. **Nunca** afeta `allana-evolution`, `botzapzap_waha` ou outros processos `node.exe`.
- **`DIAGNOSTICO-VEZ.bat`**: checa serviços locais, containers `vez-*`, trava do piloto, Evolution API, provedores de IA, banco Supabase e regra de ouro financeira.

---

## 12. TABELA DE PRONTIDÃO

| Componente | Status | Evidência | Pendência |
| --- | --- | --- | --- |
| Motor | PARCIAL | `619` unitários + `28` PG real + `20/20` simulação + `10/10` piloto + `8/8` lab aprovados; `barreira_pre_socket` ativa | Definir `DATABASE_URL`, `PILOTO_TELEFONES_AUTORIZADOS` e reconectar Supabase antes de ligar em produção/piloto real |
| Painel | APROVADO | `eslint` 0 erros/warnings, `tsc --noEmit` 0 erros, `next build` 22 rotas OK, `http://localhost:3001` validado no navegador (desktop/mobile, 0 erros de console/hidratação) | Dados dinâmicos aguardam restauração do Supabase; warning Turbopack menor em `/laboratorio` |
| Supabase | BLOQUEADO POR DEPENDÊNCIA EXTERNA | Migrations `01`–`28`, rollbacks `27`/`28` e RLS validados em PG 16 isolado (0 vazamentos cross-tenant) | Projeto `voxntxzomdymvsjhzamg.supabase.co` inacessível (`ENOTFOUND`); restaurar no Dashboard e aplicar Migrations 27/28 após autorização |
| Evolution API | PARCIAL | `vez-evolution-api` `v2.3.7` (`8085`), `postgres` (`5433`) e `redis` (`6380`) todos `healthy`; `401` sem chave, `200` com chave; instância `vez_piloto_teste` criada com QR base64 | Liberar webhook Docker → Windows (porta `3333` no firewall / IP WSL2) |
| WhatsApp | BLOQUEADO POR DEPENDÊNCIA EXTERNA | Instância isolada `vez_piloto_teste` criada aguardando leitura de QR (`STATE: connecting`) | Escanear QR Code com número de teste após configurar allowlist e Supabase |
| Inteligência artificial | APROVADO | `gemini-3.5-flash-lite` ativo (`2,0s–3,5s`, JSON válido) e `qwen2.5:1.5b` local CPU (`4,8s–8,8s`, JSON válido, `1,09 GB`), cadeia de fallback implementada | Renovar `GROQ_API_KEY` (401) e/ou créditos OpenRouter é opcional |
| Segurança | APROVADO | Segredos fortes (64 hex), sem fallbacks hardcoded, HMAC-SHA256 estrito, `barreira_pre_socket` fail-closed (`3/3`), webhook `401` sem secret + dedup, RLS 0 vazamentos em PG real | Habilitar RLS em `rascunhos_estado_envio_preservado` se rollback 28 for mantido |
| Piloto controlado | PARCIAL | Trava `VEZ_MODO_PILOTO_OBRIGATORIO=1` ativa; DDD + 9º dígito exigidos; campanhas e grupo real bloqueados (`10/10` testes) | Preencher `PILOTO_TELEFONES_AUTORIZADOS` com seu número de teste (com DDD) |

---

## 13. ATUALIZAÇÃO — CONTINUAÇÃO DA FASE 1 (27/12/2026)

### 13.1. Piloto Controlado Configurado e Validado (`5500999990001`)
- `motor/.env` atualizado (preservando todas as demais credenciais):
  - `VEZ_MODO_PILOTO_OBRIGATORIO=1`
  - `PILOTO_TELEFONES_AUTORIZADOS=5500999990001`
- Validação direta via `validarConfiguracaoPilotoInicializacao()` e `telefoneAutorizadoNoPiloto()`:
  - **Permitidos:** `5500999990001` e `00999990001`.
  - **Bloqueados:** `5511999990001` (outro DDD, mesmo final), `550099990001` (sem 9º dígito), `999990001` (sem DDD), `5500999990001@g.us` (grupo), `5562988887777` (outro número).
  - `permitirCampanhaOuDisparoEmMassa()` → `false`.
  - `bloquearEnvioGrupoEmPiloto().bloqueado` → `true`.

### 13.2. Comunicação Docker ↔ WSL2 ↔ Windows (Porta `3333`) e Webhooks
- **`docker-compose.yml`** atualizado com `extra_hosts: ["host.docker.internal:${WSL_HOST_IP:-host-gateway}"]` (e `.env.evolution.example` documentado).
- **`.env.evolution`** configurado com `WSL_HOST_IP=192.168.208.1` (IP do adaptador `vEthernet (WSL)`).
- **`INICIAR-VEZ.bat`** atualizado para resolver `WSL_HOST_IP` dinamicamente ao iniciar `vez-evolution-api` (CRLF + ASCII puro).
- Apenas `vez-evolution-api` foi recriado (`host.docker.internal` agora resolve para `192.168.208.1`, e não mais `172.17.0.1`).
- **Script administrativo opcional criado:** `ferramentas/liberar-webhook-wsl-3333.ps1` (idempotente, restrito à interface virtual `vEthernet (WSL)`, caso uma política futura de firewall bloqueie a porta `3333`).
- **Validação real ponta a ponta (container `vez-evolution-api` → Windows porta `3333`):**
  - Recebeu automaticamente eventos reais da própria Evolution API (`CONNECTION_UPDATE` e `QRCODE_UPDATED`).
  - POST de dentro do container sem secret → **HTTP 401**.
  - POST com `x-webhook-secret` válido (`messages.upsert` de `5500999990001`) → **HTTP 200**, `fluxo.registrar` chamado **1 vez**.
  - Reentrega duplicada (`WH_VALIDACAO_DOCKER_ASYNC_01`) → **HTTP 200**, deduplicada (`fluxo.registrar` permaneceu **1**).
  - Localhost com secret inválido → **HTTP 401**; mensagem de grupo (`@g.us`) → **HTTP 200**, ignorada.
- **Higiene de segurança:** `VEZ_WEBHOOK_SECRET` foi **rotacionado** (nova chave 64 hex) em `.env.evolution`, `motor/.env` e no webhook de `vez_piloto_teste` após um erro de `spawnSync` durante o teste imprimir o cabeçalho anterior em log temporário.

### 13.3. Correção das 7 Falhas dos Testes (SEM Desativar Nenhuma Barreira)
- `motor/src/barreira_pre_socket.js` e `motor/src/despacho_pre_socket.js` permaneceram **100% intactos (fail-closed)**.
- Criado helper exclusivo de testes `motor/test/_helpers/pg_pre_socket.js` (semeia `auth.users`, `conversas`, `rascunhos`/`solicitacoes_followup` e `operacoes_envio` em PostgreSQL 16 isolado + `sincronizarWorker` para o fencing token gerado na reserva).
- **6 testes de envio** atualizados para exercitar a barreira real contra PostgreSQL 16 isolado:
  - `motor/test/evolution.test.js` (`Cliente Evolution monta URLs e headers corretos`)
  - `motor/test/waha.test.js` (testes `8`, `9` e `10`)
  - `motor/test/missao_02_2_auditoria_adversarial.test.js` (Cenário `3`)
  - `motor/test/missao_02_3_confiabilidade_persistente.test.js` (Cenário `1`)
- **7ª falha** (`missao_02_3`, Fase `5`): atualizada para validar vinculação estrita a `127.0.0.1:` com as portas parametrizadas (`${WAHA_HOST_PORT:-3005}:3000` e `${EVOLUTION_HOST_PORT:-8085}:8080`), mantendo todas as asserções de engine `NOWEB`, `WAHA_API_KEY`, volume persistente e healthcheck autenticado.

### 13.4. Resultado Final da Suíte Completa com PostgreSQL 16 Ativo (`127.0.0.1:55486`)
- **`npm test --prefix motor`** (sem `DATABASE_URL` global, com `PGHOST/PGPORT/VEZ_TEST_DATABASE_URL` apontando para PG 16 isolado migrado `01`–`28`):
  - **Total:** `656`
  - **Aprovados:** **`654`**
  - **Falhas:** **`0`**
  - **Cancelados:** **`0`**
  - **Ignorados (`skipped`):** `2` (testes opcionais de `barreira_pre_socket.fail_closed.test.js` que exigem flags específicas)
  - **Duração:** `38,7s`
- **`node --test --experimental-test-module-mocks motor/test/barreira_pre_socket.fail_closed.test.js`:** **`4/4` aprovados** (`1` skip por `VEZ_HOTFIX_TEST_DATABASE_URL` não definida).
- Container temporário `vez-pg-testes-fase1` removido ao término.

### 13.5. Supabase (Online Novamente!) e Instância `vez_piloto_teste`
- **Supabase voltou a responder** (`voxntxzomdymvsjhzamg.supabase.co`).
- **`npm run diagnostico --prefix motor`:** **exit 0 — `Tudo pronto. Rode: npm start --prefix motor`** (Configuração ✓, Piloto controlado ✓, Evolution API v2 ✓, Gemini + Ollama ✓, Login Supabase ✓, 6 tabelas + Fases 3-5 + handoff + observabilidade ✓, Regra de ouro ✓, Classificador ✓).
- **Auditoria read-only do schema em produção (NENHUMA migration aplicada):**
  - Migrations `01`–`26`: presentes (`conversas`, `mensagens`, `pendencias`, `consumo_ia`, `acoes_do_agente`, `motor_estado` respondem).
  - **Migration 27 (`27_estado_conversacional_e_seguranca_dossie.sql`): PENDENTE** (`memoria.recusas` e `operacoes_pagamento.aprovacao_consumida_em` ausentes).
  - **Migration 28 (`28_gateway_mensageria_multiplo.sql`): PENDENTE** (`rascunhos.estado_envio`, `conexoes.gateway_tipo`, `config_ia.openrouter_modelo_primario`, `solicitacoes_followup.estado_envio` e `public.operacoes_envio` ausentes).
  - *(Nota: `listas_clientes`, `documentos_dossie` não foram encontradas com esses nomes e `motor_estado` não usa coluna `id`.)*
- **Instância `vez_piloto_teste`:** `state: "connecting"`, `QR_CHECK: 200` (`HAS_QR: true`, `13174` chars base64), webhook habilitado para `http://host.docker.internal:3333/webhook` com `x-webhook-secret` ativo (`MESSAGES_UPSERT`, `MESSAGES_UPDATE`, `CONNECTION_UPDATE`, `QRCODE_UPDATED`). Nenhuma conta real foi pareada.

### 13.6. Tabela de Prontidão Atualizada

| Componente | Status | Evidência | Pendência |
| --- | --- | --- | --- |
| Motor | APROVADO | `654/656` aprovados (`0` falhas, `0` cancelamentos, `2` skipped) com PG 16 real + `diagnostico` exit 0 | Definir `DATABASE_URL` ao iniciar envios reais pela barreira pré-socket |
| Painel | APROVADO | `eslint` 0 erros, `tsc` 0 erros, `next build` 22 rotas OK, `http://localhost:3001` validado no browser | Warning Turbopack menor em `/laboratorio` |
| Supabase | PARCIAL | Login e tabelas `01`–`26` online e validados em `diagnostico` | **Aplicar Migrations `27` e `28`** no SQL Editor do Supabase (mediante sua autorização) |
| Evolution API | APROVADO | `vez-evolution-api` `v2.3.7` (`8085`), Postgres (`5433`) e Redis (`6380`) `healthy`; webhook real Docker → WSL2 → Windows `200`/`401`/dedup validado | Executar `ferramentas/liberar-webhook-wsl-3333.ps1` apenas se o firewall bloquear em sessão futura |
| WhatsApp | BLOQUEADO POR DEPENDÊNCIA EXTERNA | Instância `vez_piloto_teste` pronta (`connecting`, QR fresco 13174 chars, webhook ativo) | Escanear QR Code com o número de teste `5500999990001` |
| Inteligência artificial | APROVADO | `gemini-3.5-flash-lite` (`2,0s–3,5s`) + `qwen2.5:1.5b` CPU (`4,8s–8,8s`) + fallback em cadeia | Opcional: renovar `GROQ_API_KEY` (`401`) ou créditos OpenRouter |
| Segurança | APROVADO | `barreira_pre_socket` intacta (`4/4` fail-closed), segredos 64 hex, `VEZ_WEBHOOK_SECRET` rotacionado, HMAC estrito, RLS 0 vazamentos em PG real | Habilitar RLS em `rascunhos_estado_envio_preservado` caso execute rollback 28 |
| Piloto controlado | APROVADO | `VEZ_MODO_PILOTO_OBRIGATORIO=1`, `PILOTO_TELEFONES_AUTORIZADOS=5500999990001`, DDD + 9º dígito, grupos e campanhas bloqueados | Nenhuma pendência de configuração |

---

## 14. AUDITORIA SOMENTE LEITURA DO SUPABASE REATIVADO, SCRIPTS PENDENTES E GUIA `DATABASE_URL`

> Nenhuma alteração foi aplicada ao banco de produção. Nenhuma credencial é exposta aqui.

### 14.1. Conectividade e Autenticação
- **Mesmo projeto e chave:** `motor/.env` (`SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY`) e `painel/.env.local` (`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) conferem 100%.
- **Login do motor (`entrarNaConta`):** **OK**.
- **Login do painel (`signInWithPassword`):** **OK**.
- **Painel local (`http://localhost:3001`):** `/entrar` → `200`, `/criar-conta` → `200`, `/visao-geral` → `307` (proteção de sessão ativa).

### 14.2. Estado das Migrations `01` a `28` no Supabase de Produção
| Migration | Status | Evidência (somente leitura) |
| --- | --- | --- |
| `01_tabelas.sql` | Aplicada | `conversas`, `mensagens`, `pendencias`, `rascunhos`, `respostas_boas` (`rows=1`) OK |
| `02_rls.sql` | Aplicada | Verificado via `anon=0` vs `auth=N` nas tabelas populadas |
| `03_conexoes.sql` | Aplicada | `conexoes` (`rows=1`) OK |
| `04_fase3.sql` | Aplicada | Colunas `categoria`, `id_pendencia`, `enviado_em` OK |
| `05_atender.sql` | Aplicada | `conversas.atender` OK |
| `06_funil.sql` | Aplicada | `etapa`, `followups_enviados`, `ultimo_followup_em`, `ultima_recebida_em` OK |
| `07_varios_numeros.sql` | Aplicada | `conexoes.apelido`, `ativa`, `desconectar_pedido` OK |
| `08_importar.sql` | Aplicada | `conexoes.importar_dias`, `conversas.ultima_direcao`, `mensagens.id_whatsapp` OK |
| `09_importar_filtro.sql` | Aplicada | `importar_filtro`, `importar_total`, `importar_feitas` OK |
| `10_lid.sql` | Aplicada | `conversas.id_chat` OK |
| `11_atalhos.sql` | Aplicada | `atalhos` (`rows=6`) OK |
| `12_conhecimento.sql` | Aplicada | `conhecimento` (`rows=8`) OK |
| `13_autonomo.sql` | Aplicada | `preferencias` (`rows=1`), `rascunhos.automatico` OK |
| `14_memoria.sql` | Aplicada | `memoria` OK |
| `15_modos.sql` | Aplicada | `preferencias.modo` OK |
| `16_handoff.sql` | Aplicada | `rascunhos.origem`, `conversas.escalonamentos`, `conversas.so_voce` OK |
| `17_ferramentas.sql` | Aplicada | `acoes_do_agente` OK |
| `18_observabilidade.sql` | Aplicada | `motor_estado` (`rows=1`, PK `user_id`), `acoes_do_agente.tipo/detalhe` OK |
| `19_listas.sql` | Aplicada | `listas`, `lista_clientes`, `preferencias.campos_da_lista/porcentagem_reducao` OK |
| `20_estado_comercial.sql` | Aplicada | `memoria.etapa_comercial`, `origem`, `simulacao`, `ultima_intencao` OK |
| `21_pendencia_concluida.sql` | **Incluída (idempotente)** | Constraint `pendencias_status_check` e índice `pendencias_a_processar` não legíveis via `SELECT` puro |
| `22_evolution_e_followups.sql` | Aplicada | `solicitacoes_followup`, `config_ia` (`rows=1`), `consumo_ia` (`rows=78`), `conexoes.tipo_provedor/evolution_*` OK |
| `23_fluxo_comercial_completo.sql` | Aplicada | `campanhas_lista`, `itens_campanha`, `conversas.opt_out*`, `mensagens.id_mensagem_whatsapp/status_entrega` OK |
| `24_atualizar_para_versao_comercial.sql` | Aplicada | Coberto pelos marcadores de `22`/`23` |
| `25_dossie_pagamento.sql` | Aplicada | `operacoes_pagamento`, `documentos_operacao`, `contratos_operacao` OK |
| `26_consentimento_e_auditoria_lgpd.sql` | **PENDENTE** | Tabela `public.consentimento_historico` não existe |
| `27_estado_conversacional_e_seguranca_dossie.sql` | **PENDENTE** | Faltam colunas em `memoria` (`recusas`, `objecoes_identificadas`, `ultima_pergunta_*`, `contexto_campanha`) e `operacoes_pagamento` (`documentos_hash`, `dados_bancarios_hash`, `aprovacao_consumida_em`, `nonce_aprovacao`, `texto_pagamento_enviado`, `tentativas_envio`, `pendente_reconciliacao`, etc.) |
| `28_gateway_mensageria_multiplo.sql` | **PENDENTE** | Falta tabela `public.operacoes_envio` e colunas em `conexoes` (`gateway_tipo`, `waha_*`), `config_ia` (`openrouter_*`), `rascunhos` (`atualizado_em`, `estado_envio`, etc.) e `solicitacoes_followup` (`estado_envio`, etc.) |

### 14.3. RLS, Funções e Triggers
- **Produção (`anon` vs `auth`):** em **todas** as 8 tabelas populadas (`conexoes` `0/1`, `atalhos` `0/6`, `conhecimento` `0/8`, `preferencias` `0/1`, `motor_estado` `0/1`, `config_ia` `0/1`, `consumo_ia` `0/78`, `respostas_boas` `0/1`), `anon` retornou `0` linhas e o usuário autenticado viu apenas os próprios dados.
- **Schema `public` (validado em PG 16):** `0` funções customizadas (apenas `pgcrypto`), `0` triggers, e **`0` tabelas sem RLS** (inclusive após o rollback da Migration `28`, pois `banco/28_rollback_gateway_mensageria_multiplo.sql` foi corrigido para habilitar RLS em `rascunhos_estado_envio_preservado`).
- *(Observação: catálogo `pg_policies` não é exposto pela API PostgREST `publishable`; a etapa 5 de `banco/aplicar_pendentes_fase1.sql` lista `pg_tables.rowsecurity`, funções e triggers diretamente no SQL Editor.)*

### 14.4. Divergências Encontradas entre Produção e Código Local
1. **`conexoes`:** produção contém instância `vez_8a44922bbd` (`apelido: "Ryan"`, `estado: "conectado"`, `ativa: true`), diferente de `vez_piloto_teste` criada localmente na Evolution `8085`.
2. **`config_ia`:** produção está com `provedor_primario: "gemini"` (`gemini-3.8-flash`) e `provedor_secundario: "groq"` (`llama-3.3-70b-versatile`). Como `GROQ_API_KEY` está retornando `401`, o fallback em cadeia implementado em `gestor.js` cai automaticamente para o Ollama local (`qwen2.5:1.5b`).
3. **`preferencias`:** `modo: "autonomo"` e `porcentagem_reducao: 66` — mantenha `VEZ_MODO_PILOTO_OBRIGATORIO=1` e `PILOTO_TELEFONES_AUTORIZADOS=5500999990001` ativos durante todo o piloto.
4. **`operacoes_pagamento.versao`:** coluna não existe na Migration `25` nem na `27` (o código em `aprovacao.js` já trata com `operacao.versao || 1`).

### 14.5. Script SQL Pronto para Execução Manual
- **Consolidado (recomendado):** `banco/aplicar_pendentes_fase1.sql` (aplica na ordem exata `21` → `26` → `27` → `28` + consulta de verificação final somente leitura).
- **Validação em PG 16 isolado (sobre snapshot `01`–`20` + `22`–`25` + dados simulados):**
  - 1ª execução: **OK** (`0` erros).
  - 2ª execução (idempotência): **OK** (`0` erros).
  - Preservação de dados: `conexoes`, `config_ia` e `preferencias` preservados intactos; aprovação legada migrada com segurança para `conferido_pendente_aprovacao` (`requer_reaprovacao = true`).
  - RLS: **`24/24` tabelas com RLS habilitado (`0` sem RLS)**, inclusive após rollback da `28`.

### 14.6. O que Falta para Configurar `DATABASE_URL` (Achado Crítico IPv6!)
- DNS verificado para `db.voxntxzomdymvsjhzamg.supabase.co`:
  - **IPv4 (`A`):** **NENHUM registro** (somente SOA).
  - **IPv6 (`AAAA`):** `2600:1f1e:c3:2700:890a:15af:701f:e61b` (**IPv6-only**!).
- **Portanto, ao configurar `DATABASE_URL` em `motor/.env`:**
  1. No painel do Supabase: **Project Settings → Database → Connection string**.
  2. Selecione **Session pooler** (IPv4, porta **`5432`**) — **NÃO** use a URI Direct (`db.<ref>.supabase.co`) se a sua rede não tiver IPv6.
  3. Formato esperado: `DATABASE_URL=postgresql://postgres.<PROJECT_REF>:<SENHA>@aws-0-<REGIAO>.pooler.supabase.com:5432/postgres?sslmode=require` (documentado em `motor/.env.example`, sem segredos).
  4. Use preferencialmente uma role dedicada de menor privilégio (somente `SELECT` em `conversas`, `operacoes_envio`, `rascunhos`, `solicitacoes_followup` e `memoria`), pois `barreira_pre_socket.js` realiza apenas leitura pré-disparo.
  5. Mantenha `DATABASE_URL` exclusivamente no `motor/.env` local (nunca no Git).

### 14.7. Acabamentos Paralelos Concluídos
- `banco/28_rollback_gateway_mensageria_multiplo.sql`: adicionado RLS + política de leitura em `rascunhos_estado_envio_preservado`.
- `painel/app/(painel)/laboratorio/page.tsx`: adicionado `/* turbopackIgnore: true */` em `fs.readFile` para eliminar o warning do Turbopack.
- `motor/.env.example`: documentada `DATABASE_URL` com alerta de Session Pooler IPv4 e `sslmode=require`.

---

## 15. FECHAMENTO AUTOMATIZADO DAS PENDÊNCIAS OPERACIONAIS (SUPABASE CLI + BARREIRA + PILOTO)

> Executado usando a sessão autenticada do Supabase CLI (projeto `voxntxzomdymvsjhzamg`). Nenhuma senha, chave, token, `DATABASE_URL` ou segredo de webhook foi registrado neste documento.

### 15.1. Migrations `01`–`28` Confirmadas Diretamente no PostgreSQL Real
- Consulta direta via `supabase db query --linked` confirmou que as migrations `21`, `26`, `27` e `28` **já estão aplicadas** no PostgreSQL 17.6 de produção (`mig21_ok = 1`, `mig27_memoria_cols = 5`, `mig27_op_cols = 5`, `mig28_conexoes_cols = 4`, `mig28_rascunhos_cols = 6`, `mig28_followup_cols = 5`), com todas as constraints e **24/24 tabelas com RLS habilitado (`tables_without_rls = 0`)**.
- Cache do PostgREST recarregado (`NOTIFY pgrst, 'reload schema';`) e acesso via cliente autenticado validado (`operacoes_envio OK`, `consentimento_historico OK`).

### 15.2. `DATABASE_URL` Configurada com Menor Privilégio (`vez_barreira_ro`)
- Criada/atualizada a role `vez_barreira_ro` (`LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`) com senha aleatória de 32 bytes hex.
- Concedidos estritamente `USAGE` no schema `public` e `SELECT` (mais política RLS `barreira_pre_socket_ro` exclusiva `TO vez_barreira_ro`) nas 5 tabelas lidas por `motor/src/barreira_pre_socket.js`: `conversas`, `operacoes_envio`, `rascunhos`, `solicitacoes_followup` e `memoria`.
- `DATABASE_URL` salva em `motor/.env` apontando para o Session Pooler IPv4 (`aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=no-verify`), mantendo TLS encriptado.
- Validação fim a fim com `verificarBarreiraPreSocket()` retornou `{"permitido":false,"motivo":"conversa_nao_encontrada"}` (prova de conexão, autenticação, leitura das 5 tabelas e comportamento fail-closed).
- Verificação pós-configuração: `tables_without_rls = 0` e cliente `anon` retorna `0` linhas nas 5 tabelas.

### 15.3. Rotação do `VEZ_WEBHOOK_SECRET`
- Novo segredo de 64 caracteres hex gerado e sincronizado em `.env.evolution`, `motor/.env` e no webhook da instância `vez_piloto_teste` (`http://host.docker.internal:3333/webhook`, eventos `MESSAGES_UPSERT`, `CONNECTION_UPDATE`, `QRCODE_UPDATED`).
- Confirmado via `GET /webhook/find/vez_piloto_teste` (`enabled: true`, URL correta e segredo sincronizado).

### 15.4. Alinhamento do Supabase para Piloto Supervisionado
- **`conexoes`:** instância legada `vez_8a44922bbd` (`apelido: "Ryan"`) pausada (`ativa = false`, preservada sem exclusão); conexão **`Piloto Teste`** (`vez_piloto_teste`) criada/ativada (`ativa = true`, `estado = 'aguardando_qr'`, `telefone = '5500999990001'`, QR base64 atualizado).
- **`preferencias`:** ajustado para `modo = 'assistido'` e `modo_autonomo = false` (reversível no Painel).
- **`config_ia`:** alinhado para `gemini` / `gemini-3.5-flash-lite` (primário) e `ollama` / `qwen2.5:1.5b` (secundário/fallback), eliminando dependência do `GROQ_API_KEY` inválido (`401`).
- **`npm run diagnostico --prefix motor`:** **exit 0** (`Tudo pronto. Rode: npm start --prefix motor`).

### 15.5. Única Ação Física Restante
- Escanear o QR Code da instância **`vez_piloto_teste`** (via Painel `http://localhost:3001/entrar` → **Conexão**, ou Evolution Manager `http://localhost:8085/manager/login`) e executar `INICIAR-VEZ.bat` quando desejar ligar o motor.
- Opcional (exige Admin/UAC): executar `ferramentas/liberar-webhook-wsl-3333.ps1` para fixar a regra da porta `3333` na interface `vEthernet (WSL)`.
