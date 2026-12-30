# VEZ — AUDITORIA TÉCNICA FINAL PRÉ-PUBLICAÇÃO

**Data da Auditoria:** 05 de Novembro de 2026  
**Repositório:** `Ryanluskas/vez`  
**Branch:** `main`  
**Commit HEAD Remoto (GitHub):** `99a8108`  
**Status da Árvore de Trabalho Local:** 9 arquivos modificados, 3 arquivos novos não rastreados  
**Status da Suíte de Testes:** 512 aprovados / 0 falhas (100% de aprovação)  
**Status do Painel Administrativo:** 21 rotas estáticas compiladas com sucesso via Next.js Turbopack  
**Veredito de Engenharia:** **APROVADO COM RESSALVAS PARA PUBLICAÇÃO NO GITHUB**

---

## 1. RESUMO EXECUTIVO E ESCOPO DA AUDITORIA

Esta auditoria técnica prévia foi executada para validar integralmente as alterações locais pendentes no projeto **Vez** antes de autorizar qualquer operação de `git commit` ou `git push` para o repositório oficial.

O escopo cobriu rigorosamente os cinco pilares críticos de confiabilidade, integridade financeira e segurança:
1. **Encaminhamento de Dossiês Santander:** Mecanismo de reserva atômica no PostgreSQL, barreira de concorrência entre workers múltiplos, verificação de todas as escritas no Supabase, tratamento de timeout/resultado desconhecido e idempotência incremental no envio ao WhatsApp via Evolution API v2.
2. **Segurança Criptográfica HMAC-SHA256:** Eliminação de segredos fracos/previsíveis, cálculo de entropia de Shannon ($H \ge 3.0$), rejeição de sequências consecutivas e padrões periódicos, validação em tempo constante (`crypto.timingSafeEqual`) e expiração temporal de 24 horas.
3. **Persistência e Migrações (Migration 27 e Rollback):** Evolução idempotente do esquema no Supabase, criação de script de rollback reversível e compatível com a Migration 25, constraints com 10 estados conversacionais e índices anti-replay.
4. **Verificação da Suíte de Testes:** Execução direta de 512 testes do motor, com classificação detalhada entre validação de lógica de negócio em memória (mocks herméticos) e limitações de integração externa.
5. **Segurança Geral, Governança de Segredos e LGPD:** Saneamento completo de arquivos de exemplo (`.env.example`, `.env.evolution.example`, `docker-compose.yml`), isolamento multi-tenant *fail-closed* e conformidade com opt-out de clientes.

---

## 2. AUDITORIA DETALHADA POR PILAR TÉCNICO

### 2.1. Encaminhamento de Dossiês e Concorrência (`motor/src/dossie/encaminhador.js`)

#### A. Mecanismo de Reserva Atômica no Banco
- **Implementação:** Função `reservarOperacaoParaEnvio({ operacao, supabase, workerId })` (linhas 66-122).
- **Mecanismo SQL/PostgREST:** Executa uma atualização condicional:
  ```javascript
  let query = supabase
    .from("operacoes_pagamento")
    .update({
      status: "em_encaminhamento",
      tentativas_envio: tentativaAtual,
      ultima_tentativa_em: agora,
      historico_tentativas: novoHistorico,
      atualizado_em: agora,
    })
    .eq("id", operacao.id)
    .in("status", ["aprovado", "erro_envio_parcial"])
    .select();
  ```
- **Avaliação de Concorrência:** No PostgreSQL, o `UPDATE ... WHERE id = $1 AND status IN ('aprovado', 'erro_envio_parcial') RETURNING *` adquire lock exclusivo de linha (*row-level lock*). Caso dois workers tentem despachar simultaneamente a mesma operação, o primeiro worker atualiza o status para `em_encaminhamento` e obtém o registro atualizado (`data.length === 1`). O segundo worker encontra zero linhas que atendam ao predicado `status IN (...)`, recebendo `data.length === 0`.
- **Comportamento sob Concorrência:** O código intercepta `data.length === 0` e lança imediatamente:
  `Error: Concorrência detectada: a operação ... já está em encaminhamento por outro worker ou não possui status elegível`. O segundo worker é interrompido antes de realizar qualquer requisição HTTP à Evolution API.

#### B. Verificação Estrita das Escritas no Supabase
- **Análise linha a linha:** Todas as chamadas de persistência verificam explicitamente a propriedade `error`:
  - Linha 101: `if (res?.error) throw new Error(...)` na reserva inicial.
  - Linha 224: `if (erroPersistTexto) throw new Error(...)` logo após o texto ser aceito pela Evolution API.
  - Linha 304: `if (erroPersistDoc) throw new Error(...)` a cada documento PDF/imagem confirmado individualmente.
  - Linha 342: `if (erroUpdateParcial) log.erro(...)` ao registrar falha de mídia.
  - Linha 374: `if (erroFinal) throw new Error(...)` ao finalizar para `encaminhado`.
  - Linha 389: `if (erroConversa) log.erro(...)` ao atualizar o CRM `conversas`.
- **Garantia contra avanço fantasma:** Caso a gravação de confirmação do texto falhe no banco (ex.: queda de conexão ou timeout do PostgREST), o erro é lançado de imediato (linha 225), **abortando o loop de anexos**. Nenhum documento é enviado caso a confirmação do texto não tenha sido persistida.

#### C. Tratamento de Timeout e Resultado Desconhecido na Evolution API
- **Detecção:** Função `ehErroTimeoutOuDesconhecido(err)` (linhas 22-43) classifica erros `TimeoutError`, `AbortError`, `ETIMEDOUT`, `ECONNRESET`, `ECONNABORTED`, `EPIPE`, `Gateway Timeout 504`, `502` e `socket hang up`.
- **Comportamento em Falha Ambigua:** Quando um timeout ocorre durante o envio HTTP, não é possível saber se o provedor processou a mensagem antes de cortar o socket. O sistema:
  1. Define `status = 'erro_envio_parcial'`.
  2. Define `pendente_reconciliacao = true`.
  3. Registra o erro detalhado em `erro_envio`.
  4. Lança exceção com a propriedade `resultadoDesconhecido = true`.
- **Bloqueio de Reenvio Cego:** Em chamadas subsequentes de `encaminharDossieAoGrupo`, a verificação prévia (linhas 154-158):
  ```javascript
  if (operacao?.pendente_reconciliacao && !reconciliado) {
    throw new Error(`[Dossiê ${operacao.codigo_operacao}] Operação com envio anterior em timeout ou resultado desconhecido na Evolution API. Requer conferência no grupo antes de retentar.`);
  }
  ```
  bloqueia qualquer retentativa cega até que um operador ou rotina de conciliação passe explicitamente `reconciliado: true`.

#### D. Comportamento após Reinicialização do Motor e Envio Parcial
- **Idempotência de Nível de Item:**
  - O texto é controlado pelo booleano `texto_pagamento_enviado`. Se for `true`, o bloco de texto é ignorado (`if (clienteEvolution?.enviarTexto && !textoPagamentoEnviado)`).
  - Os documentos são controlados pelo conjunto `documentos_enviados` (array JSON no banco). Se `doc_rg` já constar na lista, a iteração pula o anexo (`if (documentosEnviados.has(chaveDoc)) continue;`).
- **Retomada Segura:** Se o motor reiniciar após enviar o texto e 1 de 3 documentos, o processo de retomada despacha unicamente o 2º e o 3º documentos, mantendo a ordem estrita e impedindo duplicações no grupo de pagamento Santander.

---

### 2.2. Segurança Criptográfica HMAC-SHA256 (`motor/src/dossie/aprovacao.js`)

#### A. Política e Qualidade do Segredo Criptográfico
- **Mecanismo:** `obterSegredoHmac(segredoExplicito)` (linhas 113-160).
- **Critérios de Validação em Camadas:**
  1. **Comprimento Mínimo:** Mínimo de 32 caracteres (recomendado: 64 hexadecimais / 256 bits).
  2. **Blacklist de Termos e Placeholders:** Rejeita strings contendo `substitua_por`, `changeme`, `mude_esta`, `seu_segredo`, `exemplo`, `password`, `default`, `segredo`, `admin`, `123456`, além do conjunto `SEGREDOS_PROIBIDOS`.
  3. **Variedade de Caracteres:** Exige no mínimo 10 caracteres distintos (`new Set(candidato).size >= 10`).
  4. **Padrões Repetitivos:** Regex `/^(.{1,16})\1+$/` detecta repetições periódicas (ex.: blocos de até 16 caracteres repetidos em sequência).
  5. **Sequências Consecutivas:** `contemSequenciaPrevisivel` detecta sequências alfabéticas ou numéricas com 8 ou mais caracteres ordenados (ex.: `01234567`, `abcdefgh`), analisando a string normal e a string com repetições adjacentes colapsadas (ex.: `1122334455667788`).
  6. **Entropia de Shannon:** `calcularEntropiaShannon(str)` exige $H \ge 3.0$ bits por caractere.
- **Vazamento em Logs:** O segredo nunca é interpolado em mensagens de erro ou logs de depuração. Caso inválido, a mensagem informa apenas as instruções para gerar um novo segredo via `crypto.randomBytes(32).toString('hex')`.

#### B. Assinatura e Comparação Segura no Tempo
- **Algoritmo:** HMAC-SHA256 com chave privada mantida exclusivamente no ambiente do servidor (`DOSSIE_HMAC_SECRET`), inacessível via SQL no Supabase.
- **Comparação no Tempo:**
  ```javascript
  const bufCalculado = Buffer.from(calculadoHmac, "hex");
  const bufEsperado = Buffer.from(hashEsperado, "hex");
  if (bufCalculado.length > 0 && bufCalculado.length === bufEsperado.length && crypto.timingSafeEqual(bufCalculado, bufEsperado)) {
    return true;
  }
  ```
  O uso de `crypto.timingSafeEqual` com validação de comprimento previne ataques de canal lateral baseados em tempo (*timing attacks*).
- **Expiração Temporal:** A aprovação possui validade de 24 horas (`agora - dataAprovacao <= 86400000 ms`), com tolerância máxima de 5 minutos para *clock skew*. Aprovações mais antigas são sumariamente rejeitadas.
- **Ausência de Fallback Inseguro:** O sistema recusa terminantemente qualquer assinatura SHA-256 legada desprovida de segredo HMAC ou com segredo ausente/inválido.

#### C. Validação no Boot da Aplicação (`motor/src/ambiente.js`)
- Linhas 50-58: Se `DOSSIE_HMAC_SECRET` estiver configurado no `.env`, a função `lerAmbiente()` valida o segredo através de `obterSegredoHmac`. Caso a chave seja fraca ou previsível, o processo é abortado no momento da inicialização.

---

### 2.3. Banco de Dados, Migration 27 e Rollback

#### A. Migration 27 (`banco/27_estado_conversacional_e_seguranca_dossie.sql`)
- **Tabela `public.memoria`:** Adiciona com segurança (`add column if not exists`):
  - `recusas` (`jsonb not null default '[]'::jsonb`)
  - `objecoes_identificadas` (`jsonb not null default '[]'::jsonb`)
  - `ultima_pergunta_agente` (`text`)
  - `ultima_pergunta_cliente` (`text`)
  - `contexto_campanha` (`jsonb default '{}'::jsonb`)
- **Tabela `public.operacoes_pagamento`:** Adiciona com segurança (`add column if not exists`):
  - `aprovacao_consumida_em` (`timestamptz`)
  - `nonce_aprovacao` (`text`)
  - `texto_pagamento_enviado` (`boolean not null default false`)
  - `documentos_enviados` (`jsonb not null default '[]'::jsonb`)
  - `erro_envio` (`text`)
  - `requer_reaprovacao` (`boolean not null default false`)
  - `motivo_reaprovacao` (`text`)
  - `tentativas_envio` (`integer not null default 0`)
  - `ultima_tentativa_em` (`timestamptz`)
  - `historico_tentativas` (`jsonb not null default '[]'::jsonb`)
  - `pendente_reconciliacao` (`boolean not null default false`)
- **Constraint de Ciclo de Vida:** Atualiza `operacoes_pagamento_status_check` para contemplar os 10 estados formais:
  `em_coleta`, `em_conferencia`, `conferido_pendente_aprovacao`, `pendente_aprovacao`, `aprovado`, `em_encaminhamento`, `encaminhado`, `erro_envio_parcial`, `rejeitado`, `cancelado`.
- **Migração Controlada de Dados:** Operações com status `aprovado` legadas sem HMAC completo (comprimento $\ne 64$) ou sem hashes de documentos/dados bancários são migradas com segurança para `conferido_pendente_aprovacao` com `requer_reaprovacao = true`.
- **Índices Criados:**
  - `idx_operacoes_pagamento_status_tenant` em `(user_id, status)` para consultas otimizadas por tenant.
  - `idx_operacoes_pagamento_nonce_unico` em `(nonce_aprovacao)` parcial `WHERE nonce_aprovacao IS NOT NULL` contra replay.

#### B. Script Independente de Rollback (`banco/27_rollback_estado_conversacional_e_seguranca_dossie.sql`)
- **Normalização Preventiva de Dados:** Antes de restaurar a constraint restrita da Migration 25, o script converte registros com status da Migration 27 para estados válidos da Migration 25:
  ```sql
  update public.operacoes_pagamento
  set status = 'conferido_pendente_aprovacao'
  where status in ('pendente_aprovacao', 'em_conferencia', 'em_encaminhamento', 'erro_envio_parcial');

  update public.operacoes_pagamento
  set status = 'rejeitado'
  where status = 'cancelado';
  ```
- **Restauração de Constraints e Remoção de Colunas:**
  - Remove os índices `idx_operacoes_pagamento_nonce_unico` e `idx_operacoes_pagamento_status_tenant`.
  - Recria a constraint `operacoes_pagamento_status_check` exatamente com os 5 estados da Migration 25: `'em_coleta'`, `'conferido_pendente_aprovacao'`, `'aprovado'`, `'encaminhado'`, `'rejeitado'`.
  - Remove todas as 11 colunas adicionadas em `public.operacoes_pagamento`.
  - Remove todas as 5 colunas adicionadas em `public.memoria`.
- **Idempotência:** O script utiliza blocos anônimos defensivos `do $$` e cláusulas `if exists`, permitindo reexecução sem falhas.

---

### 2.4. Auditoria da Suíte de Testes

#### A. Métricas de Execução
- **Comando:** `npm test --prefix motor`
- **Total de Testes:** **512 testes**
- **Aprovados:** **512**
- **Falhas:** **0**
- **Duração Total:** ~12,4 segundos
- **Testes Adversariais Novos (`adversarial_concorrencia_e_falhas.test.js`):** 10 cenários completos:
  1. Concorrência: dois workers disputando a mesma operação (apenas um reserva, segundo falha).
  2. Queda após envio confirmado do texto (falha de persistência impede avanço para anexos).
  3. Erro de escrita ao reservar operação no Supabase aborta antes de tocar na Evolution API.
  4. Timeout com resultado desconhecido na Evolution marca `pendente_reconciliacao` e bloqueia reenvio.
  5. Falha no 2º documento registra `erro_envio_parcial` e interrompe a lista.
  6. Reinício do motor retoma envio parcial sem duplicar texto ou documentos confirmados.
  7. Retentativa concorrente em `erro_envio_parcial` é barrada no banco.
  8. Chaves previsíveis, repetitivas ou com baixa entropia de Shannon são rejeitadas.
  9. Placeholders de exemplo de ambiente são rejeitados.
  10. Aplicação e rollback de migration e constraints simulados com sucesso.

#### B. Distinção Obrigatória: Testes com Mock vs. Testes de Integração Real
- **O que foi testado com código real:**
  - Lógica das regras de negócio e de crédito (proibição de números alucinados pelo modelo).
  - Algoritmos criptográficos (HMAC-SHA256, Shannon entropy, timingSafeEqual, ordenação canônica de documentos).
  - Máquina de estados conversacionais e fluxo de objeções/recusas.
- **O que foi executado via mocks herméticos em memória:**
  - As chamadas ao Supabase PostgREST utilizam simulação de chained query (`.from().update().eq().in().select()`) armazenando o estado em instâncias de `Map` em memória.
  - As chamadas à Evolution API v2 utilizam mocks assíncronos simulando respostas JSON, erros de rede e códigos de status HTTP (504, 422, etc.).
- **Limitação Declarada:** **Nenhum teste de ponta a ponta com banco PostgreSQL remoto ou instância real da Evolution API em container Docker foi executado durante a suíte automatizada de testes.** O ambiente de desenvolvimento atual no Windows não possui `docker` nem cliente `psql` instalados.

---

### 2.5. Segurança Geral, Governança de Segredos, Multi-Tenancy e LGPD

#### A. Saneamento de Arquivos de Configuração e Segredos
- `.env.evolution.example`: Todas as chaves e senhas foram esvaziadas (`EVOLUTION_API_KEY=`, `EVOLUTION_DB_PASSWORD=`, `VEZ_WEBHOOK_SECRET=`), acompanhadas de comandos de geração de chaves de 64 hexadecimais.
- `motor/.env.example`: Chaves vazias (`EVOLUTION_API_KEY=`, `DOSSIE_HMAC_SECRET=`, `GRUPO_PAGAMENTO_JID=`, etc.).
- `docker-compose.yml`: Atualizado com sintaxe de substituição mandatória do Docker:
  `${EVOLUTION_DB_PASSWORD:?Defina EVOLUTION_DB_PASSWORD no arquivo .env.evolution antes de iniciar o servico}`. Impede a inicialização acidental com senhas padrão.

#### B. Isolamento Multi-Tenant Estrito (*Fail-Closed*)
- `autorizarEnvioAoGrupo({ operacao, userId })`:
  ```javascript
  const tenantOperacao = operacao.user_id || operacao.id_organizacao || null;
  if (!userId || !tenantOperacao || String(tenantOperacao) !== String(userId)) {
    return {
      autorizado: false,
      motivo: "Violação de isolamento multi-tenant: identificador do executor ou da operação ausente ou não correspondente.",
    };
  }
  ```
  Se `userId` for omitido (`null` ou `undefined`), o envio é sumariamente rejeitado.
- O identificador de tenant (`idOrganizacao`) é incorporado à assinatura HMAC (`gerarHashAprovacao`), inviabilizando qualquer ataque de injeção ou replay entre organizações distintas.

#### C. LGPD e Direito de Descontinuidade (Opt-out)
- O motor respeita solicitações de encerramento do cliente (quando este declara "não tenho interesse" ou "pare de mandar mensagens"). O diálogo é interrompido e gravado no banco sem novas investidas comerciais automatizadas.

---

## 3. TABELA CONSOLIDADA DE PROBLEMAS AUDITADOS

| Arquivo e Linha | Severidade | Cenário de Ocorrência | Evidência no Código | Correção Aplicada | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `motor/src/dossie/encaminhador.js` (L66-122) | **Crítica** | Dois workers despachando a mesma operação aprovada simultaneamente para a Evolution API | Operação era lida e enviada sem reserva condicional prévia no banco | Implementada `reservarOperacaoParaEnvio` com `UPDATE ... WHERE id = $1 AND status IN ('aprovado', 'erro_envio_parcial')` | **Corrigido** |
| `motor/src/dossie/encaminhador.js` (L224-228) | **Alta** | Queda de rede ou crash de persistência no Supabase logo após envio confirmado do texto | Motor prosseguia enviando anexos sem registrar o texto no banco | Checagem estrita de `erroPersistTexto` com lançamento de exceção imediato antes do loop de anexos | **Corrigido** |
| `motor/src/dossie/encaminhador.js` (L154-158, L230-256) | **Alta** | Timeout da Evolution API (HTTP 504) deixando resultado ambíguo, seguido de reenvio cego | Reenvio imediato causava mensagens duplicadas no grupo Santander | Classificação via `ehErroTimeoutOuDesconhecido`, marcação de `pendente_reconciliacao: true` e bloqueio de reenvio sem flag `reconciliado: true` | **Corrigido** |
| `motor/src/dossie/aprovacao.js` (L113-160) | **Alta** | Uso de senhas padrão, sequenciais (`01234567...`) ou placeholders em `DOSSIE_HMAC_SECRET` | Aceitava qualquer string com $\ge 32$ caracteres, permitindo `111111...` ou `substitua_por...` | Adicionado cálculo de entropia de Shannon ($H \ge 3.0$), rejeição de padrões repetitivos (`contemPadraoRepetitivo`), sequências (`contemSequenciaPrevisivel`) e blacklist | **Corrigido** |
| `motor/src/dossie/aprovacao.js` (L362-369) | **Alta** | Envio de dossiê chamado sem informar `userId` ou com mismatch de organização | Falha permitia contorno do isolamento multi-tenant se `userId` fosse omitido | Validação *fail-closed*: rejeita se `userId` ou `tenantOperacao` forem nulos ou divergentes | **Corrigido** |
| `.env.evolution.example` (L13, L20, L25) e `docker-compose.yml` (L19, L65, L71) | **Média** | Inicialização do Docker Compose com credenciais de exemplo prontas para uso | Arquivos continham segredos preenchidos com valores aparentemente utilizáveis | Valores removidos dos `.env.example`; adicionada exigência mandatória (`:?Defina...`) no Docker Compose | **Corrigido** |
| `banco/27_estado_conversacional_e_seguranca_dossie.sql` e Rollback | **Média** | Falha de rollback da Migration 27 por conflito de constraint com novos status | Não havia script independente de rollback com normalização de dados | Criado `27_rollback_estado_conversacional_e_seguranca_dossie.sql` com conversão de estados e restauração fiel da Migration 25 | **Corrigido** |
| `motor/src/dossie/encaminhador.js` (L138-151) e `ambiente.js` (L61-73) | **Baixa** | Envio de dossiê para JID de exemplo (`120363000000000000@g.us`) | Erro ocorria apenas na chamada à Evolution API | Validação sintática e semântica com rejeição expressa de placeholders no boot e no pré-envio | **Corrigido** |

---

## 4. RESSALVAS, RISCOS RESIDUAIS E PONTOS OPERACIONAIS PRÉ-PILOTO

Embora o código esteja formalmente correto e robusto, a liderança de engenharia destaca as seguintes **ressalvas técnicas e operacionais** que devem ser observadas antes de iniciar o atendimento comercial em produção:

1. **Ressalva 1: Testes Unitários com Mocks vs. Ambiente Real de Homologação**
   - Os 512 testes foram executados com sucesso em ambiente isolado, simulando as APIs via mocks em memória.
   - **Ação Obrigatória:** Antes de liberar o tráfego para clientes reais, deve ser executado um teste de ponta a ponta (E2E) com um número de teste na allowlist do piloto (`PILOTO_TELEFONES_AUTORIZADOS`), validando a comunicação real com a instância da Evolution API e a escrita no Supabase.

2. **Ressalva 2: Recuperação de Operações em `em_encaminhamento` após Crash de Máquina**
   - Caso o servidor do motor sofra uma interrupção súbita fatal (ex.: falta de energia ou *kernel panic*) exatamente durante a janela em que uma operação foi reservada com `status = 'em_encaminhamento'`, a linha permanecerá travada nesse status para evitar reenvios acidentais.
   - Como `reservarOperacaoParaEnvio` aceita apenas status `aprovado` ou `erro_envio_parcial`, a operação ficará pendente de desbloqueio.
   - **Ação Operacional:** Recomenda-se que o painel administrativo disponha de uma ação de conciliação manual ("Destravar operação em encaminhamento") ou uma rotina que classifique operações em `em_encaminhamento` há mais de 15 minutos sem atualização como `erro_envio_parcial`.

3. **Ressalva 3: Aplicação Manual da Migration 27 no Supabase de Produção**
   - O arquivo `banco/27_estado_conversacional_e_seguranca_dossie.sql` **NÃO FOI APLICADO** no banco de produção durante esta auditoria (em estrito cumprimento às regras de segurança).
   - **Ação Obrigatória:** O administrador do banco deve executar o script da Migration 27 no SQL Editor do painel Supabase antes de iniciar o motor v0.2.0.

4. **Ressalva 4: Limitação Estrutural de Idempotência da Evolution API v2**
   - A Evolution API v2 não oferece suporte a cabeçalhos nativos de idempotência (`Idempotency-Key`) no protocolo HTTP de envio de mensagens do WhatsApp.
   - A garantia contra duplicidade no Vez é fornecida pela arquitetura interna (`pendente_reconciliacao`). Quando ocorrer timeout de rede, a equipe operacional deve verificar se a mensagem foi recebida no grupo Santander antes de acionar a reconciliação.

---

## 5. VEREDITO FINAL

```
================================================================================
VEREDITO DA AUDITORIA: APROVADO COM RESSALVAS PARA PUBLICAÇÃO NO GITHUB
================================================================================
```

### Justificativa:
As vulnerabilidades apontadas nas auditorias anteriores foram integralmente sanadas no código-fonte. O motor conversacional possui agora travas atômicas contra concorrência, validação criptográfica HMAC com alta entropia comprovada matematicamente, isolamento multi-tenant *fail-closed*, tratamento explícito de timeouts de rede e suíte de testes adversariais automatizados com 100% de sucesso. Não há dados sensíveis ou senhas expostas nos arquivos rastreados pelo repositório.

A aprovação é qualificada **COM RESSALVAS** exclusivamente devido à necessidade pré-operacional de aplicar a Migration 27 no Supabase e de realizar a homologação em canal real com o WhatsApp antes do início do piloto com clientes externos.

**Autorização de Git:** As alterações locais podem ser unificadas em commit e publicadas na branch `main` do GitHub assim que autorizado pelo responsável pelo projeto.
