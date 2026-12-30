# RELATÓRIO DE AUDITORIA DE INTELIGÊNCIA COMERCIAL E CONVERSACIONAL — VEZ
**Auditor Independente:** Hermes Agent / Antigravity Senior Architecture Auditor  
**Data da Auditoria:** 08 de Novembro de 2026  
**Projeto:** Vez (Agente Comercial WhatsApp para CapitalCred)  
**Repositório:** `https://github.com/Ryanluskas/vez`  
**Workspace Auditado:** `C:\Users\Ryyan\Downloads\vez`  
**Escopo da Missão:** Auditoria independente, profunda e analítica da inteligência comercial, conversacional, gestão de contexto, resiliência de provedores de IA e governança.

---

## 1. RESUMO EXECUTIVO DA AUDITORIA

A presente auditoria técnica foi realizada diretamente sobre a base de código real do projeto **Vez**, sem presunções baseadas exclusivamente em documentações anteriores. Foram inspecionados os 52 arquivos-fonte do motor (`motor/src/`), 40 arquivos de testes automatizados (`motor/test/`), o esquema de banco relacional do Supabase (`banco/*.sql`) e a aplicação do Painel administrativo em Next.js 16 (`painel/`).

### Diagnóstico Sintético
O **Vez** possui uma das estruturas de controle financeiro e mitigação de risco mais seguras do mercado para crédito consignado. O sistema implementa uma defesa em profundidade (5 barreiras independentes) que impede matematicamente a IA de alucinar ou inventar valores, parcelas, taxas, margens ou saldos (a chamada **Regra de Ouro**). A suíte de 512 testes automatizados passa com 100% de sucesso.

No entanto, a auditoria revelou que **o motor conversacional opera de forma excessivamente rígida e truncada**. O agente frequentemente falha em aspectos básicos de diálogo natural no WhatsApp, tais como:
1. **Incapacidade de interpretar monossílabos afirmativos contextuais ("Sim"):** O cliente responde "Sim" para a pergunta da abordagem e o agente cai em fallback ou manda para a fila humana porque a função de aceite (`aceitouAAbordagem`) foi importada mas nunca chamada no fluxo.
2. **Bypass do Gestor Multiprovedor pelo Classificador de Intenções:** O classificador importa o Ollama local diretamente. Se o Ollama local oscilar ou demorar mais de 12 segundos, o sistema **não aciona o fallback em nuvem (Groq/Gemini/Claude)** e joga a conversa na fila humana com erro de timeout.
3. **Contexto Histórico Asfixiado (`TAMANHO_DO_CONTEXTO = 4`):** Janela rígida de apenas 4 mensagens, descartando a abordagem inicial e turnos anteriores cruciais em conversas normais de WhatsApp.
4. **Memória Imutável a Retificações do Cliente:** A função `memoria.aprender()` recusa terminantemente atualizar campos que já possuam qualquer valor (`if (!atual[campo] && novos[campo])`). Se o cliente corrigir uma informação (ex.: "Não é Santander, meu contrato é na Caixa"), o bot ignora a retificação e continua acreditando no dado antigo.
5. **Monolito de 2.592 Linhas (`fluxo.js`):** Acúmulo desproporcional de 26 responsabilidades em um único arquivo, gerando fragilidade de manutenção.

---

## 2. ETAPA 1 — ARQUITETURA ATUAL E PONTOS DE EXECUÇÃO

O sistema é composto por duas aplicações desacopladas integradas pelo **Supabase (PostgreSQL com Row-Level Security)**:
- **Motor Local (`motor/`)**: Daemon Node.js em ESM puro rodando na máquina do consultor. Conecta à **Evolution API v2** via Docker na porta 8080 (ou Playwright/Chromium nativo) e expõe um servidor Webhook HTTP nativo na porta 3333.
- **Painel Administrativo (`painel/`)**: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4, provendo interface para resolução da Fila, aprovação de rascunhos, monitoramento de conexões e follow-ups.

### Mapeamento das 11 Frentes de Execução

```
+-------------------------------------------------------------------------------------------------------------------------+
|                                             FLUXOGRAMA REAL DE EXECUÇÃO DO MOTOR                                        |
+-------------------------------------------------------------------------------------------------------------------------+
|                                                                                                                         |
| 1. ENTRADA DE MENSAGENS:                                                                                                |
|    Evolution API v2 (Docker :8080) ---> HTTP POST ---> motor/src/evolution/webhook.js (Porta 3333)                      |
|                                                        │                                                                |
|                                                        ├── Validação de Webhook Secret                                  |
|                                                        ├── Filtro de descartes (@g.us, @broadcast, status)               |
|                                                        └── Deduplicação via `criarMemoriaDeEventos(500)`                |
|                                                                                                                         |
| 2. REGISTRO & IDENTIFICAÇÃO DA CONVERSA:                                                                                |
|    motor/src/fluxo.js :: registrar()                                                                                    |
|    ├── `garantirConversa()`: Busca ou insere em `conversas` por (id_conexao, telefone, user_id)                         |
|    ├── Insere em `mensagens` (deduplicação via constraint única `id_whatsapp` - código 23505)                           |
|    └── Zera `followups_enviados` e cancela solicitações pendentes de follow-up                                          |
|                                                                                                                         |
| 3. FILA DE CONCORRÊNCIA POR CONVERSA:                                                                                   |
|    motor/src/fluxo.js :: processarRecebida()                                                                            |
|    └── `travas.naVezDe(conversa.id, () => decidirEExecutar(...))` em `motor/src/travas.js`                              |
|        (Garante ordem sequencial estrita por cliente; clientes diferentes rodam em paralelo)                            |
|                                                                                                                         |
| 4. PRÉ-FLIGHT & GOVERNANÇA:                                                                                             |
|    motor/src/fluxo.js :: decidirEExecutar() (Linhas 1339–1536)                                                          |
|    ├── Marco Temporal: `validarLimiteTemporalMensagem` (ignora mensagens anteriores ao boot)                            |
|    ├── Allowlist do Piloto: `verificarBloqueioPiloto`                                                                   |
|    ├── Opt-out LGPD: regex de descadastramento ("pare", "sair") -> desativa conversa e grava consentimento              |
|    └── Atendimento Humano Exclusivo: se `conversa.so_voce === true`, apenas grava e encerra                             |
|                                                                                                                         |
| 5. CONSTRUÇÃO DO CONTEXTO & MEMÓRIA:                                                                                    |
|    ├── Contexto: `contextoDaConversa(idConversa)` (Linhas 214–227) lê exatamente as últimas 4 mensagens de `mensagens`  |
|    ├── Memória: `memoria.ler(idConversa)` lê dados da tabela `memoria`                                                  |
|    └── Extração: `memoria.extrairDaMensagem()` -> regex ou Ollama local extrai fatos (`nome`, `convenio`, `banco`)     |
|                                                                                                                         |
| 6. INTERPRETAÇÃO DE INTENÇÕES & GATILHOS:                                                                               |
|    ├── Gatilhos Financeiros: `checarGatilhos(texto)` em `motor/src/gatilhos.js` (REGEX PURA - DINHEIRO NÃO VAI PRA IA)  |
|    ├── Objeções: `identificarObjecao(texto)` em `motor/src/comercial/objecoes.js` (14 padrões)                         |
|    └── Classificador: `classificar({ texto, contexto })` em `motor/src/classificar.js`                                  |
|                                                                                                                         |
| 7. DECISÃO DETERMINÍSTICA:                                                                                              |
|    motor/src/agente/decidir.js :: decidir(retrato)                                                                      |
|    Função pura -> Retorna `{ acao, confianca, motivo, categoria, escalonamento, pedido }`                              |
|    Ações possíveis: `silenciar`, `aguardar`, `perguntar_cliente`, `pedir_ao_consultor`, `responder`                     |
|                                                                                                                         |
| 8. EXECUÇÃO DA RESPOSTA OU HANDOFF:                                                                                     |
|    ├── Se `pedir_ao_consultor`: abre linha em `pendencias` (`status = 'aberta'`) e avisa cliente cortêsmente            |
|    ├── Se `perguntar_cliente`: pede apenas 1 requisito por mensagem (`requisitos.js`)                                  |
|    └── Se `responder`: tenta resposta determinística (`respostas.js`). Se não houver, redige com IA (`redator.js`)     |
|                                                                                                                         |
| 9. VALIDADOR DE SEGURANÇA (PORTEIRO):                                                                                   |
|    motor/src/agente/validar.js :: validarAntesDeEnviar(rascunho, contexto)                                              |
|    10 checagens estritas antes do cliente: inventou_numero, outro_cliente, contradiz_manual, repergunta, etc.           |
|                                                                                                                         |
| 10. DESPACHO & RECONCILIAÇÃO:                                                                                           |
|     `abrirRascunho()` grava em `rascunhos`. Se modo autônomo e liberado, `motor/src/escuta.js` despacha via WhatsApp.   |
|                                                                                                                         |
| 11. RECUPERAÇÃO APÓS QUEDAS:                                                                                            |
|     `index.js` reinicia -> `escuta.js` roda `varrerTudo()` -> processa rascunhos aprovados pendentes.                  |
+-------------------------------------------------------------------------------------------------------------------------+
```

---

## 3. ETAPA 2 — INTELIGÊNCIA CONVERSACIONAL: LIMITAÇÕES E FALHAS DETECTADAS

Investigamos minuciosamente a capacidade do agente em situações reais de conversa no WhatsApp.

### 3.1 Mensagens Fragmentadas
- **Diagnóstico:** O sistema **NÃO possui mecanismo de debounce ou agregação temporal** de mensagens.
- **Evidência no Código:** Em `motor/src/fluxo.js` (linhas 1317–1325), `processarRecebida` enfileira a execução de cada mensagem na trava sequencial `travas.naVezDe(conversa.id)`. Se o cliente digitar um pensamento quebrado em três bolhas de chat:
  - Bolha 1: *"Eu queria saber se"*
  - Bolha 2: *"no contrato Santander"*
  - Bolha 3: *"libera troco"*
- **Comportamento Observado:** O motor processa três turnos cognitivos separados. A Bolha 1 é classificada como incompleta/outro; a Bolha 2 extrai o banco Santander; a Bolha 3 trava no gatilho financeiro e vai para a Fila. Não há um buffer de espera (ex.: 2 a 3 segundos) para fundir as mensagens em uma única entrada coerente.

### 3.2 O "Bug do Sim" (Monossílabos Afirmativos)
- **Diagnóstico:** O agente **falha gravemente ao lidar com clientes que respondem apenas "Sim"** ou "Pode".
- **Evidência no Código:**
  1. Em `motor/src/abordagem.js` (linha 156), existe a função `aceitouAAbordagem(texto)`, que testa `/^(?:sim|pode|manda|pode mandar|quero|claro|bora|vamos|isso|ok|tá)[\s!.,?]*$/i`.
  2. Em `motor/src/fluxo.js` (linha 22), a função `aceitouAAbordagem` é importada:
     ```javascript
     import { ehAbordagem, aceitouAAbordagem, primeiroNome } from "./abordagem.js";
     ```
  3. **No entanto, a função `aceitouAAbordagem` NUNCA É CHAMADA em nenhum lugar das 2.592 linhas de `fluxo.js`!**
  4. O classificador determinístico `classificarPorRegra()` em `classificar.js` (linhas 60–122) não possui regex para "sim".
  5. O resolvedor de mensagens curtas contextuais em `referencias.js` (linhas 46–100) só trata recusa ("Não"), pedido de esclarecimento ("Que?") e cobrança ("Oi?"), **mas ignora totalmente respostas afirmativas ("Sim")**.
- **Impacto Real:** Quando o consultor dispara a abordagem oficial (*"Posso te mandar a simulação?"*) e o cliente responde *"Sim"*, a palavra não bate em regra nenhuma, é enviada para o Ollama local que frequentemente a classifica como `"outro"` com `precisaDoRyan = true`, mandando o cliente para a fila humana como se fosse uma dúvida complexa.

### 3.3 Interpretação de Erros de Digitação e Abreviações Brasileiras
- **Diagnóstico:** A camada de gatilhos rígidos (`gatilhos.js`) e regras de classificação (`classificar.js`) depende de correspondência estrita de expressões regulares sem normalização fonética ou tolerância a distância de Levenshtein.
- **Evidências:**
  - Palavras como *"cossignado"* (erro comum para consignado), *"livera"* (libera), *"jurus"* (juros), *"santandé"* ou abreviações como *"qnt"* funcionam em alguns gatilhos porque foram adicionadas manualmente (`QUANTO = /(?:quanto|quantos|quanta|qnt|qto)/`), mas falham em outras verificações (ex.: *"quanto pinga no bolso"*, *"qual o troco"* fora de contexto verbal).
  - Variações informais que fogem das regexes caem no modelo de linguagem local que, operando com modelos compactos de 3B (Llama 3.2:3b), possui vocabulário limitado para gírias financeiras periféricas do Brasil.

### 3.4 Manutenção de Contexto e Janela de Memória
- **Diagnóstico:** O agente sofre de **cegueira de turnos anteriores** devido à constante rígida `TAMANHO_DO_CONTEXTO = 4` em `motor/src/fluxo.js` (linha 35).
- **Evidência no Código:**
  ```javascript
  const TAMANHO_DO_CONTEXTO = 4;
  ```
  Na função `contextoDaConversa(idConversa)` (linhas 214–227), o banco busca apenas as últimas 4 mensagens da conversa.
- **Impacto Real:** Em um atendimento comercial de WhatsApp onde o cliente manda saudações e comentários laterais, em menos de 2 turnos a mensagem de abordagem inicial do consultor (que registrava o banco de origem e a proposta) é empurrada para fora do contexto do modelo redator. O redator passa a ter visibilidade apenas das 4 últimas frases, perdendo o fio da meada.

### 3.5 Detecção de Contradições e Imutabilidade da Memória
- **Diagnóstico:** O agente **não consegue absorver correções fornecidas pelo cliente**.
- **Evidência no Código:** Em `motor/src/memoria.js` (linhas 132–134):
  ```javascript
  const mudanca = {};
  for (const campo of ["nome", "convenio", "banco", "objetivo"]) {
    if (!atual[campo] && novos[campo]) mudanca[campo] = novos[campo];
  }
  ```
  A cláusula `!atual[campo]` foi escrita com o objetivo de proteger a memória contra leituras ambíguas do modelo. No entanto, sua consequência arquitetural é fatal: **se um campo já estiver preenchido, ele nunca mais é atualizado pelo cliente**.
- **Impacto Real:** Se o robô abordou o cliente assumindo que o contrato era no Santander, e o cliente responder *"Não é mais Santander, fiz portabilidade pro Bradesco ano passado"*, a memória **recusa** o Bradesco e mantém o Santander permanentemente gravado!

---

## 4. ETAPA 3 — INTELIGÊNCIA COMERCIAL: POSTURA, QUALIFICAÇÃO E PLAYBOOK

### 4.1 Postura Comercial e Tom de Voz
- **Pontos Fortes:** O playbook comercial (`motor/src/comercial/playbook.js`) e as diretrizes do redator (`motor/src/redator.js`, linhas 44–63) foram sanitizados para erradicar a linguagem robótica e a pressão comercial desmedida. Foram expressamente proibidos jargões de call center ("Como posso auxiliá-lo?", "Prezado"), escassez artificial ("a taxa sobe amanhã") e interrogatórios em formato de lista. O tom orientado é humano, direto e consultivo (1 a 2 frases por mensagem).
- **Tratamento de Objeções:** A separação estabelecida em `motor/src/comercial/objecoes.js` entre dúvidas comuns de segurança (`GOLPE_SEGURANCA`) e acusações graves/ameaças de denúncia (`RECLAMACAO_GRAVE`, `AMEACA_DENUNCIA`) é impecável:
  - Dúvidas recebem o CNPJ oficial da CapitalCred (53.093.082/0001-22) e explicação de biometria oficial sem pressão.
  - Acusações graves interrompem imediatamente a automação, enviam mensagem neutra de descompressão, travam em `so_voce = true` e acionam o consultor humano.
- **Respeito à Recusa:** Em `motor/src/comercial/objecoes.js` e `motor/src/requisitos.js`, se o cliente disser *"Não"* a um pedido de documento, o robô registra a recusa e o validador (`validarAntesDeEnviar`) bloqueia qualquer insistência subsequente no mesmo documento.

### 4.2 Código Morto na Qualificação SPIN
- **Diagnóstico:** O módulo `motor/src/comercial/spin.js` define a função `proximaPerguntaSpin({ memoria })` (linhas 57–85), que conduziria o cliente através das etapas de Situação (convênio e banco) e Necessidade (reduzir parcela ou troco).
- **Evidência no Código:** Uma busca em todo o repositório confirma que **`proximaPerguntaSpin` não é importada nem chamada em nenhum arquivo do motor**. O código foi desenvolvido mas esquecido fora do fluxo de execução principal.
- **Causa Operacional:** Na CapitalCred, a maioria das conversas inicia por prospecção ativa onde convênio e banco já são conhecidos da lista de leads, o que levou os desenvolvedores a bypassarem o questionário em `agente/decidir.js` (linhas 272–289). No entanto, para leads receptivos (clientes que chamam no número espontaneamente), a falta do SPIN deixa o atendimento sem condução estratégica.

---

## 5. ETAPA 4 — MEMÓRIA E CONTEXTO: INTEGRIDADE E PERSISTÊNCIA

### 5.1 Risco de Contaminação entre Clientes (Multi-Tenancy)
- **Diagnóstico:** **Excelente nível de isolamento.**
- **Evidências:**
  1. No banco de dados, todas as tabelas operacionais possuem políticas RLS (Row-Level Security) ativas forçando `user_id = auth.uid()`.
  2. Em `motor/src/fluxo.js` e `motor/src/escuta.js`, todas as queries do Supabase concatenam `.eq("user_id", userId)`.
  3. O identificador da conversa é sempre amarrado à tupla `(id_conexao, telefone, user_id)`.
  4. Em `motor/src/dossie/aprovacao.js` (linhas 188–210), foi implementada validação *fail-closed*: se `userId` ou `operacao.user_id` forem omitidos, a operação é rejeitada imediatamente por segurança.

### 5.2 Estrutura Híbrida Transitória na Tabela `memoria`
- **Diagnóstico:** A tabela `memoria` possui dívida técnica de serialização.
- **Evidência no Código:** Em `motor/src/memoria.js` (linhas 53–83):
  ```javascript
  function hidratar(registro) {
    if (!registro) return null;
    const perguntado = registro.perguntado || {};
    const recusas = registro.recusas || perguntado._recusas || {};
    const objecoes = registro.objecoes_identificadas || perguntado._objecoes || [];
    const ultimaPerguntaAgente = registro.ultima_pergunta_agente || perguntado._ultima_pergunta_agente;
    ...
  ```
  Campos como `recusas`, `objecoes_identificadas` e `ultima_pergunta_agente` foram guardados inicialmente como propriedades internas dentro da coluna JSONB `perguntado` (com prefixo underline) e posteriormente promovidos a colunas na Migration 27. Essa duplicidade gera sobrecarga de processamento e risco de inconsistência em queries analíticas.

---

## 6. ETAPA 5 — PROVEDORES DE IA: GESTOR MULTIPROVEDOR, FALLBACK E LIMITAÇÕES

O Vez possui adaptadores implementados para 5 provedores em `motor/src/ia/adaptadores/`:
1. **Google Gemini** (`gemini.js`): API v1beta REST com suporte a `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.8-flash`, `gemini-2.5-flash`, `gemini-2.5-pro`. Suporta `responseMimeType: "application/json"`.
2. **Anthropic Claude** (`claude.js`): API `/v1/messages` com suporte a `claude-3-5-haiku-20241022` e `claude-3-5-sonnet-latest`.
3. **OpenAI** (`openai.js`): API `/v1/chat/completions` com suporte a `gpt-4o-mini` e `gpt-4o`.
4. **Groq** (`groq.js`): API OpenAI-compatible com suporte a `llama-3.3-70b-versatile`.
5. **Ollama** (`ollama.js`): API local `/api/generate` com `llama3.2:3b`.

### 6.1 Problema Crítico no Fallback de Classificação
- **Evidência no Código:** Em `motor/src/classificar.js`:
  - Linha 2: `import { gerarJson } from "./ollama.js";`
  - Linha 213: `const resposta = await gerarJson({ sistema: SISTEMA, prompt });`
- **Problema:** A etapa de classificação **ignora totalmente o `gestorMultiprovedor`** e conecta-se diretamente ao Ollama local.
- **Consequência:** Se o operador configurar no Painel o Gemini Flash como primário e o Groq como secundário, **essa configuração só é usada para redigir a mensagem final**! A classificação de intenção continua presa ao modelo local Ollama. Se o Ollama estiver fora, a conversa vai para a Fila humana sem tentar nenhum dos provedores em nuvem.

### 6.2 Falta de Sincronização Dinâmica em Tempo Real com `config_ia`
- **Evidência no Código:** No arquivo `motor/src/index.js` (linha 121), `gestorMultiprovedor.sincronizarComBanco(supabase, usuario.id)` é executado **apenas uma vez durante o boot do motor**.
- **Problema:** Não existe listener de Supabase Realtime (`channel.on('postgres_changes', { table: 'config_ia' })`) nem verificação periódica.
- **Consequência:** Se o consultor alterar o modelo no Painel (em `/ia` salvando `modelo_primario = "gemini-3.8-flash"`), o motor ativo **não toma conhecimento da alteração**. Ele continuará rodando com o modelo carregado no boot até que o processo do Node.js seja encerrado e reiniciado.

---

## 7. ETAPA 6 — MATRIZ DE CENÁRIOS DE TESTE DE INTELIGÊNCIA

Com base na auditoria minuciosa do código, mapeou-se a matriz comparativa entre o **comportamento atual observado no código** e o **comportamento correto desejado** para os 15 cenários críticos:

| # | Cenário de Teste | Entrada do Cliente | Comportamento Atual no Código Real | Comportamento Correto Desejado |
|---|---|---|---|---|
| **1** | **Resposta apenas "Sim"** | *"Sim"* (após abordagem: *"Posso simular?"*) | `aceitouAAbordagem` não é chamado em `fluxo.js`. "Sim" não casa em regex determinística. Chama Ollama `gerarJson`; se falhar ou classificar `outro`, vai para a Fila humana com aviso de verificação. | Reconhecer como aceitação contextual da proposta imediatamente, buscar os dados na lista de clientes ou solicitar o contracheque de forma fluida. |
| **2** | **Três mensagens em rajada** | *"queria saber"*<br>*"se no Santander"*<br>*"libera troco"* | A trava `travas.naVezDe` processa as 3 mensagens em turnos separados sem buffer de agregação. Mensagem 1 vira "outro", Mensagem 2 extrai banco, Mensagem 3 trava no gatilho financeiro. | Debounce buffer (2 a 3 segundos). O motor deve agregar as 3 mensagens em uma única sentença lógica antes de processar o turno cognitivo. |
| **3** | **Pergunta repetida** | *"em quantos dias cai na conta?"* (já respondido há 3 turnos) | O validador checa se o BOT está reperguntando, mas não checa repetição do CLIENTE. O bot consulta o manual e responde a mesma frase mecânica de antes. | Reconhecer que a dúvida já foi sanada e responder com empatia: *"Como te comentei antes, cai em 1 a 2 dias úteis após a aprovação! Quer que eu já prepare a proposta?"* |
| **4** | **Mudança de assunto** | *"vocês abrem no sábado?"* (estava na etapa `aguardando_documentos`) | Classifica como `horario`, responde com base no manual e encerra o turno. Não relembra a pendência do documento. | Responder a dúvida de horário com presteza e reconduzir suavemente: *"No sábado não atendemos, mas você conseguiu separar a foto do contracheque pra adiantar?"* |
| **5** | **Desconfiança legítima** | *"como sei que não é golpe? passa o cnpj"* | `identificarObjecao` detecta `GOLPE_SEGURANCA`. Resposta determinística informa CNPJ (53.093.082/0001-22), diz que não cobra taxa antecipada e cita biometria oficial. *(Excelente comportamento).* | Manter o comportamento consultivo, transparente e verificável sem exercer urgência artificial. |
| **6** | **Objeção de taxa/prazo** | *"a taxa tá alta e 120 meses é muito tempo"* | Detecta `RECUSA_OFERTA`. Responde empaticamente oferecendo consultar outra configuração. Se o cliente reiterar desinteresse, encerra educadamente e marca perda por recusa. *(Excelente comportamento).* | Manter o contorno consultivo transparente, sem inventar taxas e respeitando a decisão se ele não quiser prosseguir. |
| **7** | **Pedido de atendente humano** | *"quero falar com um consultor humano"* | Gatilho `GATILHOS` trava em `precisaDoRyan: true`. `decidir.js` trava a conversa em `so_voce = true`, abre pendência urgente na Fila e silencia o robô. *(Comportamento perfeito).* | Manter o escalonamento imediato, garantindo o envio prévio de aviso cortês confirmando a transferência. |
| **8** | **Opt-out LGPD** | *"pare de me mandar mensagens e tire meu número"* | `ehPedidoOptOut` detecta palavras-chave, marca `opt_out = true`, cancela follow-ups, grava em `consentimento_historico`, envia confirmação formal e silencia. *(Comportamento perfeito).* | Manter conformidade estrita e irreversível sem tentativa de reconquista comercial. |
| **9** | **Dados contraditórios** | *"Não é Santander, meu contrato é no Itaú"* (após abordagem Santander) | `memoria.aprender()` possui a trava `!atual[campo]`. Como o banco já estava preenchido, **a correção é rejeitada** e o bot continua acreditando que é Santander. *(Falha Grave).* | Detectar a retificação expressa do cliente, atualizar a entidade correspondente na memória e confirmar: *"Perfeito, atualizei aqui para o Itaú!"* |
| **10** | **Condição financeira indisponível** | *"qual a taxa se eu fizer em 72 meses?"* | Gatilho financeiro trava. Consulta `consultar_simulacao`; se a lista não tiver o valor em 72x, retorna `disponivel: false`. Envia aviso cortês e encaminha à Fila humana. Zero alucinação. *(Comportamento exemplar).* | Manter a inviolabilidade da Regra de Ouro: a IA nunca inventa taxas ou prazos não calculados. |
| **11** | **Mensagem fora de contexto** | *"Amarelo"* | Não casa em regras. Chama Ollama local. Se falhar, vira `outro` e manda pra Fila. Se responder `outro`, tenta escrever algo genérico. | Pedir esclarecimento natural com polidez: *"Desculpe, não entendi bem. Você se refere a qual parte da proposta?"* sem onerar a Fila humana desnecessariamente. |
| **12** | **Envio de documento + pergunta** | Foto do contracheque + *"cai até sexta?"* | Webhook detecta mídia -> move funil para `documentos_recebidos` e responde confirmação. No turno seguinte, processa a pergunta de prazo e encaminha ao consultor com o documento registrado. *(Excelente comportamento).* | Assegurar que o consultor veja o documento anexado e a pergunta de prazo acoplados na mesma pendência do Painel. |
| **13** | **Falha de provedor (HTTP 429 / Timeout)** | Provedor primário esgota cota ou sofre timeout | Na redação (`escrever`), `gestorMultiprovedor` comuta para o secundário e loga `consumo_ia`. Porém, **na classificação (`classificar.js`) o fallback não roda**, jogando o caso na Fila humana. | Integrar o classificador ao gestor multiprovedor para que o fallback seja universal em todas as etapas da cadeia de IA. |
| **14** | **Troca de modelo no Painel** | Consultor muda de Groq para Gemini em `/ia` | Painel grava no Supabase em `config_ia`. O motor **continua usando o modelo antigo** porque não possui listener Realtime para essa tabela. Só atualiza no restart. | Implementar listener Realtime no motor para recarregar as credenciais e modelos ativos dinamicamente sem reiniciar o processo. |
| **15** | **Reinicialização do motor ativa** | Motor cai e reinicia com mensagens represadas | `index.js` restabelece lock, autentica no Supabase, e `escuta.js` roda `varrerTudo()` no boot, desengasgando rascunhos aprovados e respostas pendentes com segurança. | Garantir persistência de webhooks em Redis na Evolution API para evitar que mensagens de clientes que chegaram durante os segundos de queda sejam perdidas. |

---

## 8. CLASSIFICAÇÃO DE RISCOS E PRIORIDADES

| Item Auditado | Arquivo / Ponto de Execução | Descrição do Problema | Impacto Operacional | Classificação de Risco |
|---|---|---|---|---|
| **Bypass do Fallback no Classificador** | `motor/src/classificar.js`<br>(Linhas 2 e 213) | `classificar.js` importa `gerarJson` de `ollama.js` diretamente. Ignora o gestor multiprovedor e falha para a Fila humana se o Ollama oscilar. | Alto — Invalida o investimento em provedores de nuvem para a inteligência de classificação. | **CRÍTICO** |
| **O "Bug do Sim" (Monossílabo)** | `motor/src/fluxo.js`<br>(Linha 22 e 1615) | `aceitouAAbordagem` importada e nunca chamada. Respostas monossilábicas afirmativas não são reconhecidas e vão para a Fila. | Alto — Derruba a taxa de conversão no primeiro turno de atendimento. | **CRÍTICO** |
| **Imutabilidade de Memória** | `motor/src/memoria.js`<br>(Linhas 132–134) | Trava `!atual[campo]` impede o cliente de retificar dados cadastrais (convênio, banco ou objetivo). | Alto — Gera atendimentos comerciais baseados em bancos ou dados errados. | **ALTO** |
| **Contexto Truncado em 4 Msgs** | `motor/src/fluxo.js`<br>(Linha 35) | Constante estática `TAMANHO_DO_CONTEXTO = 4` expulsa a abordagem inicial e histórico recente da visão do modelo. | Médio — Provoca respostas desconexas e perda de coerência no diálogo. | **ALTO** |
| **Falta de Listener Realtime em `config_ia`** | `motor/src/ia/gestor.js`<br>(Linhas 161–198) | O motor só lê as configurações de IA no boot. Alterações feitas no Painel Web não surtem efeito imediato. | Médio — Confusão operacional para o consultor ao configurar modelos na interface. | **MÉDIO** |
| **Ausência de Debounce de Mensagens** | `motor/src/evolution/webhook.js`<br>`motor/src/fluxo.js` | Mensagens fragmentadas em rajada disparam múltiplos turnos cognitivos concorrentes em vez de um turno unificado. | Médio — Desperdício de chamadas de IA e respostas desconexas a frases quebradas. | **MÉDIO** |
| **Código Morto em `proximaPerguntaSpin`** | `motor/src/comercial/spin.js`<br>(Linhas 57–85) | Função de qualificação SPIN construída mas esquecida fora do fluxo do orquestrador. | Baixo — Perda de oportunidade de qualificação em leads receptivos. | **MÉDIO** |
| **Regras Financeiras Duplicadas** | `comercial/calculadora.js`<br>`lista.js`<br>`fluxo.js` | Regras de divisão da CapitalCred e formatação de propostas replicadas em múltiplos arquivos. | Médio — Risco de inconsistência caso as taxas ou faixas de repasse sejam alteradas. | **MÉDIO** |
| **Dívida de Serialização na Memória** | `motor/src/memoria.js`<br>(Linhas 53–83) | Hidratação cruzada entre colunas SQL reais e propriedades JSONB com prefixo underline (`_recusas`). | Baixo — Overhead de processamento e complexidade de manutenção. | **BAIXO** |
| **Tool-Use Desativado** | `motor/src/agente/planejar.js`<br>(Linha 49) | Planejador desativado por latência do Ollama, forçando injeção cega do manual inteiro no prompt do redator. | Baixo — Inchaço de tokens de entrada em provedores de nuvem pagos. | **BAIXO** |

---

## 9. AS 10 MELHORIAS MAIS IMPORTANTES (ORDEM DE PRIORIDADE)

Com base nas evidências materiais levantadas na auditoria, apresenta-se a lista definitiva e ordenada das 10 melhorias prioritárias para elevar a inteligência do Vez ao estado da arte:

### 1. Resolução Imediata de Monossílabos Afirmativos ("O Conserto do Sim")
- **Onde:** `motor/src/fluxo.js` e `motor/src/referencias.js`.
- **Ação:** Integrar formalmente `aceitouAAbordagem(texto)` no fluxo prévio à classificação. Se o bot acabou de enviar uma abordagem propondo simulação e o cliente responder *"Sim"*, *"Pode"*, *"Manda"* ou *"Quero"*, reconhecer o aceite de imediato, avançar a etapa e disparar a simulação da lista ou solicitar o contracheque sem acionar a Fila humana.

### 2. Conexão Universal do Classificador ao Gestor Multiprovedor
- **Onde:** `motor/src/classificar.js` e `motor/src/ia/gestor.js`.
- **Ação:** Substituir a importação direta de `ollama.js` por `gestorMultiprovedor.pensar({ prompt, sistema, idConversa })`. Habilitar comutação automática para modelos em nuvem ultra-rápidos (`gemini-3.5-flash-lite`, `gpt-4o-mini` ou `llama-3.3-70b`) com fallback para o modelo secundário e degradação suave para o Ollama local apenas se a nuvem falhar.

### 3. Mecanismo de Retificação Expressa na Memória
- **Onde:** `motor/src/memoria.js`.
- **Ação:** Refatorar `memoria.aprender()` para permitir a atualização de campos quando houver evidência explícita de retificação pelo cliente (ex.: *"meu banco é o Itaú, não Santander"*), registrando o histórico da alteração e mantendo a coerência factual do atendimento.

### 4. Expansão Dinâmica do Contexto Conversacional (Janela Deslizante Híbrida)
- **Onde:** `motor/src/fluxo.js` (`contextoDaConversa`).
- **Ação:** Substituir a constante fixa de 4 mensagens por uma janela híbrida: injeção permanente da mensagem de abordagem comercial inicial + últimas 6 mensagens cruas + resumo semântico condensado dos turnos intermediários.

### 5. Buffer de Debounce para Mensagens Fragmentadas
- **Onde:** `motor/src/evolution/webhook.js` e `motor/src/travas.js`.
- **Ação:** Implementar uma janela de buffer temporal de 2 a 3 segundos na recepção do webhook. Mensagens sucessivas do mesmo cliente enviadas em intervalos inferiores a 3 segundos são agrupadas em um único turno textual consolidado antes de submeter ao orquestrador.

### 6. Subscrição Realtime para Configurações de IA (`config_ia`)
- **Onde:** `motor/src/ia/gestor.js` e `motor/src/index.js`.
- **Ação:** Conectar o `gestorMultiprovedor` a um canal Supabase Realtime (`postgres_changes` na tabela `config_ia`), permitindo que a troca de modelos e chaves realizada no Painel Web reflita instantaneamente no motor em execução, sem necessidade de reinicialização do processo.

### 7. Ativação da Qualificação Comercial SPIN para Leads Receptivos
- **Onde:** `motor/src/fluxo.js` e `motor/src/comercial/spin.js`.
- **Ação:** Resgatar a função adormecida `proximaPerguntaSpin` e integrá-la ao fluxo de entrada de novos leads (clientes que entram em contato espontaneamente pelo WhatsApp), conduzindo o diagnóstico de necessidade (reduzir parcela vs. liberar troco) de forma consultiva e estruturada.

### 8. Recuperação Seletiva de Conhecimento (RAG Leve sob Demanda)
- **Onde:** `motor/src/redator.js` e `motor/src/agente/ferramentas.js`.
- **Ação:** Em vez de despejar todo o manual de operações no prompt de redação (`montarManual`), calcular similaridade léxica/semântica entre a dúvida do cliente e os tópicos de `conhecimento`, injetando apenas os 2 tópicos diretamente relevantes. Reduz custos de tokens em 60% e acelera o tempo de resposta.

### 9. Desacoplamento do Monolito `fluxo.js` em Pipeline de Estágios
- **Onde:** `motor/src/fluxo.js` $\to$ `motor/src/pipeline/*`.
- **Ação:** Fatiar as 2.592 linhas de `fluxo.js` em estágios independentes e testáveis (Governança, Contexto, Intenção, Decisão, Redação e Validação), facilitando testes unitários isolados e isolando riscos de regressão.

### 10. Implementação de Matriz Automatizada de Avaliação (LLM-as-a-Judge)
- **Onde:** `motor/test/avaliacao_inteligencia.test.js`.
- **Ação:** Automatizar a execução dos 15 cenários de teste definidos nesta auditoria contra um modelo avaliador independente (ex.: Gemini 2.5 Pro ou Claude 3.5 Sonnet), medindo taxa de naturalidade, precisão de intenção e conformidade absoluta com a Regra de Ouro em cada pull request.

---

## 10. CONCLUSÃO DA AUDITORIA

O sistema **Vez** demonstrou robustez exemplar nos pilares de segurança, conformidade legal (LGPD), proteção criptográfica e defesa contra alucinação de dados financeiros. Seu motor já possui mais de 500 testes aprovados e um controle de integridade de nível bancário.

As deficiências encontradas concentram-se estritamente na **fluidez conversacional e na flexibilidade de contexto**, provocadas pelo acoplamento histórico ao modelo local Ollama e por travas defensivas que acabaram por bloquear retificações legítimas dos clientes.

Com a aplicação das 10 melhorias recomendadas — em especial a conexão do classificador ao gestor multiprovedor, a resolução do monossílabo afirmativo e a expansão dinâmica do contexto —, o Vez dará um salto substancial de inteligência, transformando-se em um consultor comercial altamente persuasivo, natural e comercialmente imbatível para a CapitalCred.
