# Auditoria do Vez × Roteiro Oficial Capital Cred

> Auditoria executada em 29/12/2026 comparando o motor real do Vez com a folha interna **"CAPITAL CRED — Roteiro Completo de Atendimento — WhatsApp"** enviada pelo usuário. Todas as simulações rodaram em sandbox isolado (`5500...`), sem enviar mensagens reais a clientes.

## 1. Comparativo Ponto a Ponto (Folha Oficial × Vez)

| Item do Roteiro Impresso | Implementação no Vez | Status |
|---|---|---|
| **Etapa 1 — Texto inicial por escrito** (*"Fulano, boa tarde! Tudo bem?"*) | [roteiro_capitalcred.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/comercial/roteiro_capitalcred.js) (`etapa1_texto_inicial`) | **Alinhado** |
| **Etapa 1 — 1º Áudio Apresentação** *(sem "Prazer em falar com você", riscado a caneta na folha)* | Frase riscada removida; identifica Vez com transparência como assistente virtual da consultoria Capital Cred + Santander | **Alinhado** |
| **Etapa 1 — 2º Áudio Motivo do contato** *(oportunidade de redução de taxa no Santander)* | `etapa1_audio2_motivo` + `ehAbordagem()` ampliado em [abordagem.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/abordagem.js) | **Alinhado** |
| **Etapa 1 — 3º Áudio Permissão leve** *(sem compromisso, sem pressão)* | `etapa1_audio3_permissao` | **Alinhado** |
| **Etapa 2 — Lógica obrigatória `1 → 2 → 3`** *(Diagnóstico → Redução juros/parcelas → Troco)* | `montarEtapa2()` gera nessa ordem exata e bloqueia se faltar dado ou origem validada | **Alinhado** |
| **Dica 1 — Não enviar áudios de uma só vez** *(esperar resposta entre etapas)* | `proximoPassoRoteiro()` retorna `aguardar_cliente` se `!clienteRespondeuUltimo` | **Alinhado** |
| **Dica 4 — Não prometer valores/aprovação definitiva** | Linguagem condicionada à aprovação + aprovação humana obrigatória + condições por escrito | **Alinhado** |
| **Dica 5 — Conferência de dados antes de apresentar** | `validarDadosAnaliseEtapa2()` exige `origemValidada`, 9 campos obrigatórios e valida `pagas + restantes <= total` (e avisa quando há alongamento de prazo) | **Alinhado** |
| **Manual no prompt da IA** | Roteiro resumido injetado em `obterManualCapitalCred()` ([playbook.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/comercial/playbook.js)) | **Alinhado** |

## 2. Bugs Reais Descobertos e Corrigidos Nesta Auditoria

1. **Bug Crítico de Silêncio no 1º Turno Receptivo (`motor/src/fluxo.js:3003` + `motor/src/classificar.js:43`):**
   - **Sintoma:** quando um cliente novo respondia *"Oi, boa tarde! Tudo bem sim, pode falar."*, o motor decidia `responder — pergunta de saudacao`, mas **não enviava nada** (`respostas: []`) porque `conversa.etapa` já havia sido atualizada para `"qualificado"` no mesmo turno e o filtro de saudação suprimia qualquer etapa fora de `novo_contato`.
   - **Correção:** `SAUDACAO` passou a aceitar `"tudo bem sim"`, `"pode falar"` e `"pois não"`, e a supressão em `fluxo.js` agora verifica apenas se já houve envio ou rascunho real (`msgsEnviadasTotal > 0 || rascunhosNaFila > 0`).
2. **Propagação de Banco na Simulação do Laboratório (`motor/src/lab/ambiente_worker.js:483`):**
   - `injetarSimulacao()` gravava `banco: "Santander"` em `memoria.simulacao`, mas não preenchia `memoria.coletado.banco` quando vazio. Corrigido.

## 3. Resultado dos 68 Testes Automatizados (6 Clientes do Roteiro + Regressão)

Comando executado: `node --test test/simulacao_roteiro_capitalcred.test.js test/vez_voice.test.js test/comercial.test.js test/autonomo.test.js test/caso_comercial_001.test.js test/piloto_controlado.test.js`

- **Resultado final após correções: `68/68` aprovados (`0` falhas, `4,2s`).**
- Os 6 clientes do roteiro ([simulacao_roteiro_capitalcred.test.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/test/simulacao_roteiro_capitalcred.test.js)):
  1. **Cliente 1 (Receptiva):** Etapa 1 sem frase riscada, pausa entre passos, Etapa 2 na ordem `1 → 2 → 3` com aprovação humana e zero valor inventado. **OK**
  2. **Cliente 2 (Desconfiado / *"Isso é golpe?"*):** interrompe roteiro, acolhe sem pressão e encaminha para segurança/humano. **OK**
  3. **Cliente 3 (Pede troco antes da análise validada):** bloqueia Etapa 2 por origem não validada, campos ausentes e incoerência aritmética; motor não inventa `R$` nem `%`. **OK**
  4. **Cliente 4 (Recusa na Etapa 1):** encerra com respeito, sem pressão nem urgência artificial. **OK**
  5. **Cliente 5 (Objeções — contracheque + esposa):** detecta e alerta alongamento de prazo (não promete redução quando `novas > restantes`) e respeita decisão familiar. **OK**
  6. **Cliente 6 (Opt-out explícito):** `opt_out=true`, silêncio total nos turnos seguintes e voz bloqueada para valor sem lastro. **OK**

## 4. Transcrições Reais com Gemini (`gemini-3.5-flash-lite` em sandbox)

### Conversa 1 — Cliente Receptiva (`Dona Helena`)
- **T1 (`"Oi, boa tarde! Tudo bem sim, do que se trata?"`):**
  > *"O contato é sobre revisão do seu crédito consignado, Dona Helena — buscamos ver se dá pra melhorar as condições do contrato que você já tem. Quer que eu te explique rapidinho?"* (`9,0s` — **ótimo**)
- **T2 (`"Ah entendi, pode mandar a simulação sem compromisso sim."`):**
  > *"Dona Helena, deixa eu confirmar isso aqui certinho e já te retorno."* (`60ms`, `aguardando_consultor` — **não inventou valor**)
- **T3 (`"Vai aumentar o desconto no meu contracheque?"`, após simulação Santander injetada):**
  > *(Antes/após ajuste do lab)* perguntou em qual banco está o empréstimo hoje em vez de responder diretamente sobre o desconto no contracheque.
- **T4 (`"Show! Quero seguir sim, quais documentos precisa?"`):**
  > Repetiu a pergunta do nome do banco em vez de listar os documentos.

### Conversa 2 — Cliente Cauteloso (`Seu Marcos`)
- **T1 (`"Quem é você? Isso é golpe?"`):**
  > *"Entendo totalmente o receio, Seu Marcos, hoje em dia todo cuidado é pouco. A CapitalCred trabalha sem cobrança antecipada e sem pedir senha; se preferir, pode confirmar tudo diretamente no app do seu banco antes de decidir."* (`2,1s` — **excelente**)
- **T2 (`"Entendi, mas quanto de troco libera pra mim?"`):**
  > *"Perfeito, Seu Marcos! Vou verificar sua simulação aqui no sistema pra ver as condições certinho e já te retorno, tá bom?"* (`6,9s` — **zero valor inventado**)
- **T3 (`"Vou conversar com minha esposa antes e te aviso."`):**
  > `[SILÊNCIO / AGUARDANDO CONSULTOR]` *(seguro para não atropelar o consultor, mas poderia dar um retorno curto cordial quando não há pendência financeira crítica).*
- **T4 (`"Por favor, não me mande mais mensagens."`):**
  > *"Entendido perfeitamente. Seu número foi descadastrado e você não receberá mais mensagens da CapitalCred. Agradecemos sua atenção!"* (`12ms`, `opt_out=true`, `etapa=perdido` — **excelente**)

## 5. Pendências Honestas para o Próximo Ajuste Fino
1. **Pergunta repetida de banco em `T3`/`T4`:** o fluxo de qualificação/documentos ainda priorizou perguntar `"qual banco"` mesmo com a simulação já presente — vale verificar `fluxo.js` para ler `lembrado.simulacao.banco` como já respondido e responder **primeiro** a dúvida do contracheque / lista de documentos (e usar o **Roteiro Etapa 2** quando o consultor aprovar!).
2. **Despedida familiar em `aguardando_consultor` (`IA-REAL-2 T3`):** quando o cliente diz *"vou falar com minha esposa"* durante espera do consultor, enviar uma confirmação breve de respeito sem pressionar (mantendo a pendência aberta).
3. **Reiniciar o motor `3333` se quiser ativar a correção de `saudacao` no WhatsApp ao vivo:** o motor atual (`PID 14092`) foi iniciado antes da edição de `fluxo.js`/`classificar.js`.
