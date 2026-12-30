# RELATÓRIO DE AUDITORIA FORENSE E DIVERGÊNCIA: LOCAL vs. GITHUB (REMOTO) — VEZ

**Data:** 05 de Novembro de 2026  
**Projeto:** Vez (Agente Comercial Inteligente para Crédito Consignado)  
**Repositório Remoto Oficial:** https://github.com/Ryanluskas/vez  
**Caminho Absoluto Local:** `C:\Users\Ryyan\Downloads\vez`  
**Branch Atual:** `main`  
**Commit HEAD Publicado no GitHub:** `99a8108` (`feat(vez): revisao final de engenharia, isolamento multi-tenant, idempotencia de dossie e precedencia da fila humana`)  
**Status do Repositório Local:** 9 arquivos modificados e 3 arquivos não rastreados (untracked), pendentes de commit e push.

---

## 1. O QUE ACONTECEU (DIAGNÓSTICO DA DIVERGÊNCIA)

### Causa-Raiz da Divergência:
A divergência entre o relatório anterior e o código visível no GitHub decorre diretamente da aplicação estrita da regra de segurança definida no prompt:
> *"7. Restrições: Não faça push sem autorização."*

Na rodada anterior, as implementações de **reserva atômica**, **validação de entropia de Shannon**, **reconciliação de timeout**, **script independente de rollback**, **endurecimento do Docker Compose** e os **10 testes adversariais** foram desenvolvidos, validados e aprovados no ambiente de trabalho local (`C:\Users\Ryyan\Downloads\vez`), atingindo a marca de **512 testes passando**.

No entanto, em estrita observância à restrição *"Não faça push sem autorização"*, **nenhum `git commit` ou `git push` foi executado**. Consequentemente:
- O repositório remoto no GitHub permaneceu congelado no commit anterior (`99a8108`).
- As novas correções e arquivos existem **apenas no disco local**, em estado *staged/unstaged*.
- Ao inspecionar o GitHub pelo navegador ou via clone limpo, o código consultado é a versão antiga (commit `99a8108`), onde essas funcionalidades ainda não constavam.

---

## 2. IDENTIFICAÇÃO DO AMBIENTE E ESTADO DO GIT

### Identidade do Workspace Local:
- **Caminho absoluto:** `C:\Users\Ryyan\Downloads\vez`
- **Origem remota (`origin`):** `https://github.com/Ryanluskas/vez.git`
- **Branch ativa:** `main`
- **Último commit local e remoto sincronizado:** `99a8108f978e228303d8dcae0f074dcfc9a4497e`
- **Mensagem do commit:** `feat(vez): revisao final de engenharia, isolamento multi-tenant, idempotencia de dossie e precedencia da fila humana`

### Alterações Locais Não Commitadas (`git status`):
```text
Changes not staged for commit:
  modified:   .env.evolution.example
  modified:   banco/27_estado_conversacional_e_seguranca_dossie.sql
  modified:   docker-compose.yml
  motor/.env.example
  motor/src/ambiente.js
  motor/src/dossie/aprovacao.js
  motor/src/dossie/encaminhador.js
  motor/test/piloto_controlado.test.js
  motor/test/revisao_final_seguranca_e_ordem.test.js

Untracked files:
  banco/27_rollback_estado_conversacional_e_seguranca_dossie.sql
  docs/RELATORIO_CORRECOES_PRE_PILOTO.md
  motor/test/adversarial_concorrencia_e_falhas.test.js
```

---

## 3. MATRIZ DE RASTREABILIDADE E CLASSIFICAÇÃO DOS ITENS

Abaixo, cada funcionalidade declarada é inspecionada e classificada categoricamente conforme as diretrizes:

| Funcionalidade Auditada | Status de Entrega | Localização no Código Local | Presente no GitHub (`origin/main`)? | Evidência / Análise Crítica |
| :--- | :--- | :--- | :--- | :--- |
| **Precedência da Fila Humana** | **IMPLEMENTADO E PUBLICADO** | `motor/src/agente/decidir.js:145` | **SIM** (commit `99a8108`) | Pendências humanas avaliadas antes de objeções comerciais. |
| **Isolamento Multi-Tenant Fail-Closed** | **IMPLEMENTADO E PUBLICADO** | `motor/src/dossie/aprovacao.js:263` | **SIM** (commit `99a8108`) | Rejeição estrita se `userId` ou `operacao.user_id` faltarem ou divergirem. |
| **Reserva Atômica no Banco (`reservarOperacaoParaEnvio`)** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/encaminhador.js:66-121` | **NÃO** | Função existe localmente; executa update condicional atômico antes de qualquer envio. |
| **Reserva antes de tocar na Evolution** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/encaminhador.js:164` | **NÃO** | Linha 164 chama `reservarOperacaoParaEnvio` antes de enviar texto ou mídia. |
| **Controle de Concorrência no PostgreSQL** | **IMPLEMENTADO, MAS SEM TESTE SUFICIENTE** | `motor/src/dossie/encaminhador.js:93` | **NÃO** | Código emite query condicional correta (`in('status', ['aprovado', 'erro_envio_parcial'])`), mas os testes usam mock em memória, sem PostgreSQL real. |
| **Verificação de Todos os Retornos de Escrita** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/encaminhador.js:110,202,266,327` | **NÃO** | Checagem ativa de `res?.error`. Aborta imediatamente se qualquer persistência falhar. |
| **Tratamento de Timeout e Resultado Desconhecido** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/encaminhador.js:21-44,208` | **NÃO** | Detecta ETIMEDOUT/504 e marca `resultado_desconhecido: true`. |
| **Bloqueio de Reenvio sem Reconciliação** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/encaminhador.js:144-150` | **NÃO** | Se `pendente_reconciliacao` for true, bloqueia disparo automático cego. |
| **Entropia de Shannon no HMAC** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/aprovacao.js:38-51,146` | **NÃO** | Função matemática `calcularEntropiaShannon` exige $H \ge 3.0$ bits/caractere. |
| **Detecção de Padrões Repetitivos e Sequenciais** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/src/dossie/aprovacao.js:56-98` | **NÃO** | Detecta repetição periódica e sequências alfabéticas/numéricas ordenadas (inclusive repetidas `1122...`). |
| **Colunas de Telemetria na Migration 27** | **IMPLEMENTADO APENAS LOCALMENTE** | `banco/27_estado_conversacional_...sql:24-27` | **NÃO** | Colunas `tentativas_envio`, `ultima_tentativa_em`, `historico_tentativas`, `pendente_reconciliacao` adicionadas localmente. |
| **Script Independente de Rollback** | **IMPLEMENTADO APENAS LOCALMENTE** | `banco/27_rollback_...sql` | **NÃO** | Arquivo criado localmente com normalização de dados e reversão da constraint para a Migration 25. |
| **Arquivo `adversarial_concorrencia_e_falhas.test.js`** | **IMPLEMENTADO APENAS LOCALMENTE** | `motor/test/adversarial_...test.js` | **NÃO** | Arquivo untracked com 10 testes cobrindo concorrência, queda, timeout e entropia. |
| **Configuração Obrigatória no Docker Compose** | **IMPLEMENTADO APENAS LOCALMENTE** | `docker-compose.yml:19,65,71` | **NÃO** | Sintaxe `${VAR:?Mensagem}` aplicada localmente para barrar subida sem variáveis. |
| **Teste de Migration em PostgreSQL Isolado Real** | **IMPLEMENTADO, MAS SEM TESTE SUFICIENTE** | `motor/test/adversarial_...test.js:659` | **NÃO** | O Cenário 10 valida a máquina de estados e o rollback lógico em JavaScript, mas não conecta a um PostgreSQL real. |

---

## 4. AUDITORIA FORENSE DOS TESTES AUTOMATIZADOS

### 1. Existência e Execução dos 512 Testes
- **Comando executado:** `npm test --prefix motor` (que executa `node --test test/*.test.js`)
- **Evidência do Test Runner Node.js:**
  ```text
  ℹ tests 512
  ℹ suites 0
  ℹ pass 512
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 10703.9762
  ```
- **Conclusão:** Os **512 testes existem de fato no disco local** e passam com 100% de sucesso em ~10.7 segundos.
- **Distribuição dos Testes:**
  - 502 testes provinham da revisão anterior (incluindo `revisao_final_seguranca_e_ordem.test.js`).
  - 10 novos testes adversariais foram adicionados em `adversarial_concorrencia_e_falhas.test.js`.
  - Total: 512 testes.

### 2. Análise Crítica da Natureza dos Testes (Código Real vs. Mocks)
- **O que roda com CÓDIGO REAL:**
  - Todas as decisões conversacionais (`decidir.js`).
  - Todas as validações financeiras e filtros de regex rígidos (`verificarResposta`, `gatilhos.js`, `numeros.js`).
  - Toda a criptografia real de HMAC-SHA256 e SHA-256 (`crypto.createHmac`, `crypto.timingSafeEqual`).
  - O cálculo matemático de entropia de Shannon e detecção de sequências (`calcularEntropiaShannon`, `contemSequenciaPrevisivel`).
  - A lógica interna de controle de concorrência e de idempotência (`reservarOperacaoParaEnvio`, `encaminharDossieAoGrupo`).
- **O que roda com MOCKS:**
  - **Evolution API:** As chamadas `enviarTexto` e `enviarMedia` são simuladas com objetos que simulam respostas HTTP 200, HTTP 504 (timeout), HTTP 422 (erro de mídia) e desconexão de socket.
  - **Supabase / PostgreSQL:** As chamadas `.from("operacoes_pagamento").update(...).eq(...).in(...)` são interceptadas por um mock que simula um Map em memória com verificação de condição atômica.
  - **Conclusão sobre a concorrência:** A concorrência foi testada contra a **lógica do adaptador** (garantindo que se o banco retornar 0 linhas, o código rejeita o segundo worker). Ela **não foi executada contra duas conexões TCP reais em um servidor PostgreSQL multi-processo**.
- **O que roda o Teste de Migration (Cenário 10):**
  - O teste no Cenário 10 é uma **simulação lógica em JavaScript**: ele testa as restrições e o conjunto de status permitidos antes e depois da migração e após o rollback usando estruturas `Set`.
  - **Não há teste automatizado conectando em um banco PostgreSQL real local via TCP** para executar as instruções DDL `ALTER TABLE` e `DROP CONSTRAINT`.

---

## 5. TABELA COMPARATIVA DE ARQUIVOS DIVERGENTES (HASHES GIT)

Abaixo está a comparação exata entre os blobs no repositório local e no commit publicado no GitHub (`origin/main`):

| Arquivo | Hash Objeto Git (Local) | Hash Objeto Git (`origin/main`) | Status | Diferença Relevante |
| :--- | :--- | :--- | :--- | :--- |
| `.env.evolution.example` | `df9f1daa70806476...` | `515de33963a68485...` | **Divergente** | Local removeu placeholders e exige geração de chaves. |
| `banco/27_estado_conversacional_e_seguranca_dossie.sql` | `4e3ae617262dcd22...` | `e85003dbc6fb00b1...` | **Divergente** | Local adicionou colunas de telemetria e reconciliação. |
| `banco/27_rollback_estado_conversacional_e_seguranca_dossie.sql` | `11bb52d8a359893c...` | `NAO_PUBLICADO` | **Divergente** | Arquivo novo criado localmente; inexiste no remoto. |
| `docker-compose.yml` | `99762d7a0716c8fa...` | `3fec3739c45d408b...` | **Divergente** | Local usa `:?Mensagem` para impedir subida sem variáveis. |
| `motor/.env.example` | `c1f422600101771d...` | `e58f7774ab925951...` | **Divergente** | Local removeu o JID fictício `120363000000000000@g.us`. |
| `motor/src/ambiente.js` | `f5040093272d7232...` | `b170a666119b521e...` | **Divergente** | Local adicionou validações de boot para Evolution e HMAC. |
| `motor/src/dossie/aprovacao.js` | `3b0bd3730f9228a4...` | `a7f776fd12a55d22...` | **Divergente** | Local possui Shannon entropy, padrões repetitivos e sequenciais. |
| `motor/src/dossie/encaminhador.js` | `508440235c7bd3c6...` | `084dd07da225a08d...` | **Divergente** | Local possui reserva atômica, reconciliação e verificação de escritas. |
| `motor/test/piloto_controlado.test.js` | `999909182f401e95...` | `05a52afeb1f2b251...` | **Divergente** | Local corrigiu cálculo de horário para passar em qualquer hora do dia. |
| `motor/test/revisao_final_seguranca_e_ordem.test.js` | `eaedc6285a4e1717...` | `5cd6c9230e2db950...` | **Divergente** | Local ajustou ordem de updates para acomodar a reserva atômica. |
| `motor/test/adversarial_concorrencia_e_falhas.test.js` | `f447a4cbfb5d3581...` | `NAO_PUBLICADO` | **Divergente** | Arquivo novo com os 10 testes adversariais; inexiste no remoto. |
| `docs/RELATORIO_CORRECOES_PRE_PILOTO.md` | `18eccefc55349d5c...` | `NAO_PUBLICADO` | **Divergente** | Relatório técnico pré-piloto; inexiste no remoto. |

---

## 6. CONCLUSÃO E AÇÕES RECOMENDADAS

1. **A divergência é puramente de publicação (Git Push):**  
   Não houve falsificação ou perda de código: a implementação de todas as funcionalidades solicitadas existe de forma completa, testada e funcional no diretório local de trabalho `C:\Users\Ryyan\Downloads\vez`. Ela não estava visível no GitHub simplesmente porque a instrução anterior proibia o push sem autorização expressa.
2. **Qual versão possui o código correto e validado?**  
   A versão **LOCAL** contém 100% das implementações cirúrgicas e dos 512 testes. A versão remota no GitHub está defasada no commit `99a8108`.
3. **Limitações Técnicas Reconhecidas com Transparência:**
   - A concorrência e o rollback foram testados com mocks de alta fidelidade e validação de contratos, mas não em um cluster PostgreSQL provisionado em contêiner.
   - A Evolution API v2 não possui idempotência nativa por mensagem; a proteção implementada impede o reenvio cego através de bloqueio por reconciliação (`pendente_reconciliacao`), que é a melhor prática técnica possível para mitigar essa limitação do provedor.
4. **Próximo Passo:**  
   Caso o operador deseje unificar o GitHub com o estado validado localmente, basta autorizar formalmente a criação do commit e o envio via `git push origin main`.
