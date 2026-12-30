# Latência e naturalidade no laboratório do VEZ

## Reprodução e correção

No fluxo anterior, “Boa tarde” já tinha um texto calculado pelo motor, mas ainda passava por Nemotron, Particle e Qwen antes do envio. Na reprodução, os dois modelos remotos retornaram HTTP 429, o Ollama levou 3.472 ms e o texto original foi entregue após 4.353 ms. A sequência tinha limites independentes de 9 s, 9 s e 22 s. Em uma chamada isolada posterior, uma geração curta no Ollama levou 15.082 ms, com 8.468 ms registrados apenas para carregar o modelo. O painel agora reserva o Ollama para uso experimental e assíncrono.

“Quem é você?” não correspondia às expressões existentes de identificação. O motor classificou a pergunta como genérica, abriu uma pendência com motivo `informacao_desconhecida` e terminou sem envio. Esse caso, a identificação da empresa, os cumprimentos e agradecimentos e a explicação geral da simulação agora têm respostas locais. A solicitação direta usa o fluxo de simulação existente. As respostas consultam o histórico para variar saudações e evitar reapresentações. O filtro de nomes também rejeita os vocativos genéricos e a extração não interpreta a expressão “e o saldo” como uma apresentação pessoal.

Na porta 3001, o Chrome confirmou “Boa tarde! Tudo bem? :)” em **84 ms de motor** e a identificação completa em **14 ms de motor**, com zero chamadas de modelo. O painel exibiu os tempos de interpretação e geração. A conversa foi reiniciada após a verificação.

## Latência e disponibilidade

A janela de redação em tempo real é de **5 s por turno**, com teto de **8 s** na configuração do redator. O cálculo desconta a fila e o processamento anterior à redação. As rotas remotas dividem a janela disponível. O sinal de cancelamento interrompe a requisição e a leitura do corpo. Um resultado atrasado fica associado à tentativa expirada e é descartado. As operações financeiras, o opt-out e o atendimento humano conservam as autorizações do motor.

O circuito é compartilhado entre conversas do mesmo processo e diferencia indisponibilidade do modelo, cota de conta e autenticação. Em HTTP 429, usa `Retry-After` e os cabeçalhos de recuperação quando disponíveis. Um 429 da conta pausa também o modelo de contingência da mesma conta. Em 401 ou 403, a configuração fica suspensa. O laboratório atual foi iniciado respeitando o horário de recuperação informado na medição do OpenRouter. [Limites e cabeçalhos do OpenRouter](https://openrouter.ai/docs/api_reference/limits), [tratamento de erros](https://openrouter.ai/docs/api_reference/errors-and-debugging).

| Provedor | Observação |
| --- | --- |
| Nemotron | HTTP 429 em 417 ms na tentativa da rodada remota. A janela informada apontou recuperação em 29/12 às 00h UTC. |
| Particle | HTTP 429 em 57 ms na reprodução do fluxo anterior. O circuito evitou novas chamadas do Particle na rodada remota após identificar o limite da conta do OpenRouter. |
| Gemini | HTTP 200 em 346 ms na consulta autenticada do modelo Gemini 3.5 Flash-Lite. A geração segue fora da cadeia até confirmar a cota gratuita do projeto. [Cotas do Gemini](https://ai.google.dev/gemini-api/docs/rate-limits). |
| Groq | HTTP 401 em 312 ms na listagem autenticada. A chave atual ficou fora da cadeia. [Erros da Groq](https://console.groq.com/docs/errors). |
| Ollama | HTTP 200 em 540 ms na listagem. A geração experimental do Qwen produziu texto em 15.082 ms de ponta a ponta na chamada isolada. [Métricas da API do Ollama](https://docs.ollama.com/api/generate). |

O painel envia as próximas mensagens na ordem de chegada enquanto o motor trabalha. Cada mensagem tem acompanhamento próprio, com as etapas de interpretação, consulta, espera do provedor, geração, contingência ou atendimento humano que se aplicarem ao turno. O motivo aparece na mensagem quando nenhum envio é liberado.

## Benchmark sintético

Foram **120 interações**, com 104 no lote de regra local e 16 no lote com redação por IA habilitada. A tabela mede o motor em milissegundos, com percentis pela posição no conjunto ordenado. O IPC entre o executor e o motor teve P95 de 94 ms no lote local e 679 ms no lote com IA habilitada.

| Grupo | Interações | Média | Mediana | P95 | Máxima | Entregas por IA | Entregas por fallback |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Regras locais | 104 | 16,8 ms | 5 ms | 92 ms | 114 ms | 0/100 (0%) | 0/100 (0%) |
| Redação por IA habilitada | 16 | 81,4 ms | 19,5 ms | 675 ms | 675 ms | 0/16 (0%) | 12/16 (75%) |

As 39 saudações tiveram P95 de 92 ms e máximo de 108 ms. As 47 FAQs tiveram P95 de 94 ms e máximo de 114 ms. No lote com redação habilitada, 12 turnos eram elegíveis e quatro foram resolvidos diretamente pela regra. O 429 do Nemotron em 417 ms abriu o circuito da conta, que poupou 23 tentativas subsequentes de modelo. O percentual de IA entregue ficou em zero nessa rodada. O teste do Ollama e os testes com timeout e resposta atrasada estão separados dessas métricas.

As quatro mensagens sem resposta foram “Qual empresa?” e “Quero uma simulação” após descadastramento, e “Quem é você?” e “Quero uma simulação” enquanto o atendimento aguardava o consultor. O motor registrou os motivos que o painel exibe junto da mensagem.

A suíte completa passou com **715 testes, zero falhas e zero ignorados**, com PostgreSQL descartável e gateways simulados. São os 709 testes anteriores e seis regressões novas. A compilação local do painel passou. O executor dos lotes fica em `motor/src/lab/avaliar_latencia.js`.
