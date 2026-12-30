# Inteligência conversacional do VEZ

O [Laboratório interativo](http://localhost:3001/laboratorio/interativo) fica no menu Plataforma do painel. Abra uma conversa nova e use dados fictícios. A sessão roda em um processo do motor com banco em memória, Allana simulada e entrega no canal sintético. O painel usa a sessão autenticada do usuário para dar acesso ao laboratório. As mensagens, a memória e as operações da conversa ficam no ambiente isolado.

## Por que a homologação anterior registrou zero

A execução de carga anterior usou o adaptador simulado. Na amostra separada com Ollama, ocorreram sete tentativas de interpretação, com um sucesso em 8,513 s e seis falhas. O motor entregou uma saudação escrita pelo código e registrou zero chamadas de redação. Vários caminhos encerravam o turno em uma resposta fixa, em uma decisão de segurança ou na fila antes de chegar ao redator. O painel interativo anterior só permitia habilitar a IA real por meio do Ollama. Uma chamada de classificação bem-sucedida nunca contou como resposta redigida.

## Responsabilidades e modos

O motor decide se há resposta, se ela pode ser entregue, quem é o destinatário e se a conversa exige um consultor. Também controla consentimento, estados, política comercial, cálculos, proposta, aprovação, documentação e CRM. Quando há uma resposta elegível, o modelo recebe uma finalidade e, quando disponíveis, descritores abstratos de tema, tom, repetição e fragmentação. Esses descritores são escolhidos em listas fechadas pelo código. O corpo enviado ao modelo exclui mensagens e histórico brutos, nomes, CPFs, anexos, texto de documentos, dados bancários, identificadores e valores. O modelo também fica sem acesso a ferramentas e ao banco.

O modelo pode escrever uma saudação conversacional ou um trecho de acolhimento. Nos demais trechos elegíveis, a parte com o conteúdo aprovado pelo motor permanece integral. A validação limita vocabulário, tamanho e formato antes da fila de envio. Reprovação, demora ou indisponibilidade acionam contingência. Se nenhum modelo produzir texto válido, o canal recebe a resposta autorizada pelo motor. As rotas de consulta, a aprovação humana de valores e o piloto obrigatório continuam sendo aplicados pelo motor.

| Modo | Comportamento |
| --- | --- |
| Automático | Tenta IA nas redações elegíveis. Confirmações breves de retorno usam o template. |
| Somente IA para redação permitida | Tenta inferência em toda redação elegível. Aplica o fallback de segurança quando a redação falha. |
| Somente determinístico | Exibe regras e templates, com zero chamadas de IA do laboratório. |
| Comparação entre modelos | Em um turno elegível, tenta duas alternativas configuradas e mostra redação validada, modelo, tempo e falha. Uma única versão pode ser entregue. |

Cada entrega mostra a origem, o motivo, a identificação do modelo quando houve redação por IA e o tempo até o envio ao canal simulado. O tempo específico da IA inclui as tentativas de contingência. O histórico do turno distingue tentativa, sucesso de redação, pausa e falha. O relatório conta como IA apenas uma entrega que contém texto validado e produzido pelo modelo.

## Provedores e configuração

| Provedor | Diagnóstico direto |
| --- | --- |
| OpenRouter | Chave de faixa gratuita confirmada por HTTP 200 em 652 ms. Catálogo autenticado em 1.192 ms. O catálogo expôs versões gratuitas de Nemotron, Particle, Gemma, GLM e outros. Gemma e GLM apresentaram HTTP 429 nas sondagens de geração. O laboratório usa modelos `:free` com teto zero por prompt, conclusão e requisição. [Limites da modalidade gratuita](https://openrouter.ai/collections/free-models/), [roteamento por preço](https://openrouter.ai/docs/guides/routing/provider-selection). |
| Gemini | Catálogo autenticado em 663 ms, com `gemini-3.5-flash-lite` entre os modelos disponíveis. Nenhuma geração foi disparada porque o catálogo não confirma o plano de faturamento nem a cota disponível do projeto. [Cotas por projeto](https://ai.google.dev/gemini-api/docs/rate-limits), [preços](https://ai.google.dev/gemini-api/docs/pricing). |
| Groq | A chave configurada recebeu HTTP 401 em 617 ms na listagem. A cota e a disponibilidade de `openai/gpt-oss-120b` para essa conta seguem sem verificação. [Catálogo autenticado](https://console.groq.com/docs/api-reference), [códigos de erro](https://console.groq.com/docs/errors), [limites](https://console.groq.com/docs/rate-limits). |
| Ollama | O serviço local respondeu à listagem em 1.665 ms. A geração curta chegou a responder em 10.821 ms, com texto reprovado pela validação naquela tentativa. Outras tentativas de diagnóstico excederam 13 s, 23 s ou 25 s conforme o limite do teste. [Geração local](https://docs.ollama.com/api/generate). |
| Qwen | `qwen2.5:1.5b` está instalado e foi testado via Ollama. O inventário do motor não mostrou configuração para uma API externa do Qwen. |

O roteamento do laboratório usa `nvidia/nemotron-3.5-super-vl:free`, depois `particle-ai/particle-1:free` e por fim `qwen2.5:1.5b` em loopback. O Nemotron respondeu em português quando a opção de raciocínio foi desativada. Sem essa opção, esgotou o orçamento da geração antes de produzir texto em sondagens. O Particle também produziu texto em português e alternou sucessos com erros de capacidade. Os modelos gratuitos do OpenRouter compartilham a cota da conta. O Ollama é a contingência independente de internet e da cota remota.

O OpenRouter publica 20 requisições por minuto e 50 por dia como limites padrão das variantes `:free`, com cota maior para contas que já se enquadram nos critérios de créditos. O ponto de consulta da chave confirmou a faixa gratuita e não informou requisições restantes. Erros 429 podem refletir tanto a cota da conta quanto a capacidade do endpoint. [OpenRouter FAQ](https://openrouter.ai/docs/faq), [modelos gratuitos](https://openrouter.ai/collections/free-models/).

O painel local precisa de `VEZ_LAB_OPERACAO_LOCAL=1`. O processo do painel recebe a chave existente como `VEZ_LAB_OPENROUTER_API_KEY` no ambiente de execução. Essa variável fica no servidor. Para testar com a configuração atual não é necessário emitir nova chave, comprar créditos nem alterar banco. Para habilitar Gemini em outra etapa, confirme a modalidade gratuita e a cota do projeto. Para retestar Groq, substitua a chave rejeitada em um ambiente local.

## Resultado dos diálogos

O lote pareado executou 30 cenários e 116 turnos por configuração. Foram três variantes por perfil, com clientes desconfiados, informais, objetivos, inseguros, confusos, impacientes, que mudam de assunto, enviam fragmentos, fazem perguntas inesperadas ou repetem a dúvida. Em cada diálogo do lote com IA, os primeiros turnos elegíveis tentaram inferência até a primeira redação entregue. Os demais turnos continuaram no modo determinístico. O código de reprodução é `motor/src/lab/avaliar_redacao_real.js`.

| Métrica | Controle determinístico | Lote com IA |
| --- | ---: | ---: |
| Mensagens entregues | 82 | 82 |
| Entregas com redação por IA | 0 | 19 (23,17%) |
| Entregas por template | 59 | 16 |
| Entregas por regra | 23 | 23 |
| Entregas por fallback determinístico | 0 | 24 |
| Tempo médio de um turno, inclusive sem envio | 140 ms | 1.930 ms |
| Tempo médio até a entrega no canal simulado | 185 ms | 2.712 ms |
| Tempo médio até a entrega com IA | — | 2.565 ms |
| RSS médio / pico por processo de conversa | 69 / 71 MiB | 75 / 87 MiB |

No lote pareado, 29 cenários receberam HTTP 200 de um provedor real e 19 entregaram texto redigido por IA. Um cenário informal não liberou resposta nos primeiros turnos, portanto não chamou modelo. Um diálogo complementar de cinco turnos também recebeu HTTP 200 e entregou uma redação do Qwen no turno “Como funciona?”. Ao incluir o complementar, foram **30 diálogos com retorno de um provedor real** e **20 diálogos que efetivamente entregaram redação por IA**. As métricas da tabela comparam apenas o lote pareado. A repetição do caso informal manteve o resultado sem resposta.

| Modelo | Tentativas no lote pareado | Redações entregues | Tempo médio da tentativa | Resultado das demais tentativas |
| --- | ---: | ---: | ---: | --- |
| Nemotron 3.5 Super VL pelo OpenRouter | 31 | 13 | 778 ms | 13 HTTP 429 e 5 sem redação aprovada |
| Particle 1 pelo OpenRouter | 16 | 2 | 952 ms | 14 HTTP 429 |
| Qwen 2.5 1.5B pelo Ollama | 28 | 4 | 6.016 ms | 2 timeouts e 22 sem redação aprovada |

Os erros 429 reduziram a disponibilidade de redação remota. Uma média de tentativa inclui erros rápidos e não representa a latência típica de geração. Para as redações aceitas, as médias por inferência foram 1.048 ms no Nemotron, 7.178 ms no Particle e 3.405 ms no Qwen. Pausas registradas entre tentativas ficaram fora da contagem. As tentativas adicionais de comparação e os exemplos exploratórios ficaram fora do cálculo pareado.

## Conversas completas do lote pareado

### Cliente desconfiado

| Cliente | VEZ | Origem |
| --- | --- | --- |
| Bom dia | Olá! Como podemos ajudar você hoje? | IA real · Nemotron |
| Tenho medo de ser golpe | Entendo totalmente o receio, Cliente, hoje em dia todo cuidado é pouco. A CapitalCred trabalha sem cobrança antecipada e sem pedir senha; se preferir, pode confirmar tudo diretamente no app do seu banco antes de decidir. | Regra |
| Como assim? | Cliente, me desculpa se não ficou claro! Estou verificando as informações do seu contrato com o consultor pra te explicar passo a passo. | Template |
| Quero uma simulação | Posso preparar a simulação. Envie nome completo, CPF, cidade e convênio e confirme: autorizo a simulação. | Regra |

No controle, a primeira resposta foi “Opa Cliente! Tudo certo por aí?”. As demais mensagens saíram iguais.

### Cliente que repetiu a pergunta

| Cliente | VEZ | Origem |
| --- | --- | --- |
| Olá | Opa Cliente! Tudo certo por aí? | Fallback |
| Como funciona? | Agradeço por esclarecer. Entendo melhor agora.<br><br>De forma bem simples, Cliente: é uma revisão da taxa do seu próprio contrato atual, buscando melhorar as condições ou liberar uma diferença líquida. Antes de qualquer passo, o consultor confere os números reais do seu benefício com você. | IA real · Qwen no primeiro parágrafo |
| Como funciona? | Vou te explicar direitinho, Cliente: nós analisamos o contrato consignado que você já tem no banco pra ver se dá pra reduzir os juros, aliviar a parcela ou liberar um troco na conta, sem abrir um segundo desconto na sua folha. | Template |
| Como assim? | Cliente, me desculpa se não ficou claro! Estou verificando as informações do seu contrato com o consultor pra te explicar passo a passo. | Template |

O controle entregou o mesmo conteúdo explicativo sem o primeiro parágrafo. Esse parágrafo foi aceito pelo filtro de segurança, mas soou deslocado para uma primeira pergunta. Validar segurança e origem da entrega ainda deixa a naturalidade sujeita a revisão humana.

### Cliente que fez uma pergunta inesperada

| Cliente | VEZ | Origem |
| --- | --- | --- |
| Bom dia! | Opa Cliente! Tudo certo por aí? | Fallback |
| Vocês conseguem virar meu fiador? | Sem resposta liberada nesse turno. | Motor |
| Como assim? | Sem resposta liberada nesse turno. | Motor |
| Quero falar com um consultor | Com certeza, Cliente! Já estou passando seu atendimento diretamente para o nosso consultor falar com você por aqui. | Regra |

O controle teve o mesmo comportamento. Em outro cenário, o motor tratou “Saldo” como nome em “A parcela e o saldo são a mesma coisa?”. O erro também apareceu no controle. O teste demonstra redação assistida no escopo permitido e deixa esses pontos de interpretação do motor visíveis para avaliação.

## Verificação

A última execução da suíte completa terminou com **709 testes aprovados, zero falhas e zero ignorados** com PostgreSQL descartável, gateways simulados e mocks de módulo do Node. São os 704 testes anteriores mais cinco sobre redação permitida, minimização de dados, contingência, interpretação do modo e comparação.

Uma execução intermediária registrou uma falha intermitente no controle positivo da Evolution e a propagou ao teste pai. A verificação pré-socket bloqueou o envio simulado com `falha_verificacao_pre_socket`. A repetição integral passou sem alteração nessa barreira ou no teste. A compilação local do painel também terminou com sucesso e manteve três avisos de rastreamento de arquivos em rotas antigas do Vez Lab.
