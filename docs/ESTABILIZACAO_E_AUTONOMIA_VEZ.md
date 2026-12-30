# Estabilização e autonomia do VEZ

A suíte completa terminou com **704 testes aprovados, zero falhas e zero ignorados**. A execução usou o módulo de mocks do Node explicitamente habilitado, PostgreSQL descartável e gateways simulados.

## Falhas da execução anterior

| Teste | Cenário | Esperado | Encontrado | Causa raiz | Correção |
| --- | --- | --- | --- | --- | --- |
| Fluxo Real: Recepção de webhook, identificação, qualificação e histórico contínuo | Primeira resposta pelo webhook e continuidade da conversa | Registrar o contato e enfileirar a resposta com deduplicação | `TypeError` durante a consulta de rascunhos | O mock só implementava gravação e atualização de rascunhos. A produção já verificava duplicidade por consulta | O mock passou a executar `select`, `eq` e `in` sobre os rascunhos gravados. As asserções de ponta a ponta e a barreira de deduplicação foram preservadas |
| nenhuma frase do bot passa de duas sentenças | Confirmação de recebimento com documento pendente | Até duas sentenças em cada variante | Duas variantes tinham três sentenças | O texto acrescentava uma pergunta ou oferta de ajuda depois de confirmar o recebimento e indicar a pendência | As variantes foram condensadas em confirmação e próximo passo |
| nenhuma frase do bot passa de 120 caracteres | A mesma confirmação documental em mensagens curtas | Até 120 caracteres no cenário de teste | Uma variante tinha 136 caracteres | A mesma confirmação acumulava justificativas dispensáveis | A mensagem mantém o documento pendente e cabe no limite |
| SIMULAÇÃO 2: Cliente Desconfiado (Objeção de golpe, CNPJ, segurança documental e biometria) | Primeira execução do cenário, com pergunta sobre a origem do contato e suspeita de golpe | Acolher o receio, identificar a CapitalCred e orientar a conferência da formalização | O caminho podia responder só sobre a origem do contato ou usar uma variante de segurança sem identificar a empresa | A pergunta sobre origem precedia o sinal de fraude no classificador e havia divergência entre variantes da resposta | A suspeita explícita de fraude ganha precedência sobre a resposta de origem. Todas as variantes de segurança identificam a CapitalCred sem exigir a divulgação de CNPJ sem conferência |
| SIMULAÇÃO 3: Cliente Chato (Reclama de 120 meses, desiste 'deixa pra lá', abandona e RETOMA) | Objeção ao prazo seguida de recusa e retomada | Diferenciar o prazo rejeitado do fim do atendimento. Acolher a recusa quando ela for expressa e permitir a retomada voluntária | A objeção virava recusa genérica. Depois, a conversa era pausada antes de o motor registrar o encerramento | A expressão de recusa ampla interceptava a objeção específica e o estado silencioso tinha precedência sobre o rascunho de encerramento | O classificador reconhece a recusa específica do prazo. A recusa geral registra um rascunho neutro antes de suspender o atendimento. O envio segue sujeito às barreiras existentes |
| Caso Real Ryan: Cliente pede simulação -> Objeções e Documentos 5 itens | Suíte de aceite, dúvidas e checklist | Todos os subtestes passam com a conferência financeira preservada | A suíte falhou pelo subteste de acordo | Resultado agregado do subteste listado abaixo | O aceite inequívoco é identificado antes da dúvida genérica. As verificações de fonte, validade da proposta e coleta gradual continuam ativas |
| 1. Detecção de acordo de fechamento em 'Certo, vamos fazer então, como funciona?' | Uma mensagem traz aceite e pergunta sobre procedimento | `acordo_fechamento` | `duvida_como_funciona` | O catálogo devolvia a primeira coincidência e só procurava acordo depois | A pergunta genérica deixa passar um acordo inequívoco. Negação, opt-out e pedido humano mantêm suas proteções |
| SIMULAÇÃO 2: Cliente Desconfiado (Objeção de golpe, CNPJ, segurança documental e biometria) | Segunda execução do mesmo teste, importado por `regressao_conversacional_completa.test.js` | Mesma resposta de segurança em qualquer variante | Falha repetida com o mesmo cenário | A suíte de regressão importa o arquivo que registra o mesmo teste e reproduz o problema de precedência e variação | A correção no motor vale para as duas execuções. Também padronizei o acolhimento à recusa de documentos em todas as variantes |

A repetição também expôs variantes intermitentes em “Só isso mesmo?” e na decisão compartilhada com a família. As respostas foram alinhadas ao comportamento esperado preservando as asserções existentes.

## Dois testes antes ignorados

- **pré-socket em PostgreSQL real, Evolution e WAHA** dependia de `VEZ_HOTFIX_TEST_DATABASE_URL`. Foi executado em um cluster descartável de loopback, com papéis próprios e gateways HTTP locais. O teste incluiu o controle negativo sem leitura e o controle positivo.
- **provedores bloqueiam se a barreira lançar exceção** exigia `--experimental-test-module-mocks` para injetar a falha usando `node:test`. A suíte foi executada com o sinalizador. Ambos os provedores mantiveram zero envios nos casos de barreira com falha.

## Homologação conversacional

O laboratório chama `criarFluxo`, `criarEscuta` e `criarSeguimento` do motor. Cada conversa roda em um processo filho com telefone reservado para cenários sintéticos, banco simulado e canais de envio locais. O laboratório pode usar o Ollama em loopback quando selecionado. A automação operacional gera avisos determinísticos para autorização, andamento e escolha. Perguntas livres e objeções seguem pelo pipeline conversacional existente.

O pedido exige intenção de simular, autorização expressa, nome, CPF válido, cidade e convênio. O adaptador Allana simulado recebe as três linhas, responde com identificador e citação e passa os resultados pelo parser e pela regra de 60/40. A revisão humana aprova a versão antes que a fila existente entregue a proposta ao cliente simulado. A alternativa escolhida atualiza a memória, incluindo quando o cliente escolhe 144x em uma proposta com 120x e 144x.

O navegador permite texto livre, gravação ou anexo de áudio fictício, resposta citada, anexo de PNG, JPEG ou PDF, revisão de proposta e conferência do dossiê. O Faster-Whisper tiny int8 do Vez Voice Studio é usado em modo offline. A transcrição também pode ser fornecida com um áudio de teste. O checklist e os identificadores documentais são sintéticos. O registro liberado aparece no CRM do próprio laboratório.

## OCR local

A entrada estruturada tem prioridade, seguida pela legenda textual completa. Quando a imagem é a única fonte, o Tesseract local extrai texto e confiança numérica em TSV. O parser preserva o REQ, o banco, o convênio, o contrato, a parcela, o saldo e os valores por prazo. O retorno extraído fica em revisão até a aprovação humana. Um REQ conflitante bloqueia o avanço.

Um card PNG sintético reproduziu REQ000321, margem R$ 276,96, contrato 000123, parcela R$ 151,51, saldo R$ 1.013,23, prazo 120x, bruto R$ 7.403,99 e líquido original R$ 4.590,47. A menor confiança numérica foi 86,4%. A proposta recalculada permaneceu em revisão. [Referência do formato TSV do Tesseract](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html).

## Concorrência e reinício

O teste rodou 100 conversas em 25 lotes de quatro processos, com identificadores de instância distintos. Conferiu o destino e o bruto individual de cada proposta, preservou o contexto após quatro reinícios e bloqueou a segunda aprovação da mesma versão. Os testes de receptor também exercitaram citação cruzada, autores internos, outro consultor, repetição entre instâncias e REQ divergente. O teste PostgreSQL da fila persistente verificou a correlação e a deduplicação numa base compartilhada. O cenário do laboratório recupera um snapshot sintético ao reiniciar o motor.

Na execução final foram entregues 100 propostas no canal simulado, com zero chamadas de modelo. O turno de cadastro e solicitação levou 49 ms em média. O pico de memória residente observado por processo filho foi de 67 MiB. O lote completo levou 33,2 s.

## Diagnóstico de IA

| Provedor | Modelo configurado no arquivo local | Resultado da sondagem |
| --- | --- | --- |
| OpenRouter | `openrouter/auto` | Respondeu à sondagem. O modelo final por chamada depende do roteamento |
| Ollama | `qwen2.5:1.5b` | Modelo instalado e serviço de loopback acessível |
| Gemini | `gemini-3.5-flash-lite` | Respondeu à sondagem |
| Groq | `openai/gpt-oss-120b` | Sondagem falhou |
| OpenAI | `gpt-4o-mini` | Respondeu à sondagem |
| Claude | `claude-3-5-haiku-20241022` | Credencial ausente na configuração local |

Pelo arquivo local, o OpenRouter está configurado para interpretação e redação, com rota local de contingência. A sondagem de provedor mede acesso ao serviço. A atribuição de uma mensagem entregue exige telemetria da chamada e do envio da mesma execução.

O papel da conexão configurada para o motor recusou a consulta de telemetria do painel em transação somente de leitura (`42501`). Os totais e o modelo efetivamente utilizado com clientes reais permanecem sem verificação. Os resultados abaixo são da homologação.

Na amostra independente de quatro turnos sintéticos com Ollama, o Qwen interpretou um turno com sucesso em 8.513 ms e houve seis tentativas de interpretação malsucedidas. Uma saudação determinística foi entregue. Nenhuma resposta dessa amostra foi redigida e entregue pela IA e nenhuma resposta de fallback foi entregue. A média foi de 20.931 ms por turno. No controle isolado, uma saudação determinística foi entregue, o adaptador de modelo foi simulado e a média foi de 450 ms por turno. A instrumentação registra interpretação e redação, provedor, modelo, sucesso, latência e contingência também nos adaptadores legados.

## Ativação e pendências

- A conversa interativa está em `http://127.0.0.1:3338/lab-operacao-local`. O roteiro anterior continua acessível pelo botão da própria página.
- Para operação conectada, continua pendente a aprovação da migração 29 e a homologação dos quatro números, do grupo, da identidade da Allana e das imagens reais permitidas para o piloto. A automação desta entrega está limitada ao laboratório.
- Para OCR em outra máquina, disponibilizar Tesseract com o pacote `por`. A instalação de teste está isolada no WSL. O processo de voz utiliza o cache local do Faster-Whisper.
- Definir os critérios da operação real para checklist, validade, divergências e retenção conforme o procedimento interno. Registrar a configuração desejada de IA e comparar a latência em homologação antes de habilitar uma dependência em atendimento conectado.
