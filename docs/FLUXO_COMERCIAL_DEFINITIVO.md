# Fluxo Comercial Definitivo — CapitalCred (Bot Master + Vez + Allana Bot + CoreSys)

Este documento descreve a arquitetura operacional implementada no repositório `vez` sem alterar os projetos externos (`whatsapp-bot-master`, `whatsapp-simulacoes-bot`, `arqueiro`, `capitalcred-crm`).

## 1. Divisão de responsabilidades

| Sistema | Responsabilidade | Limite |
| :--- | :--- | :--- |
| **WhatsApp Bot Master** | Importa listas e envia **apenas** a abordagem inicial autorizada (quebra-gelo de identidade). | Não conduz negociação comercial; pausa quando o Vez assume. |
| **Vez (Motor + Painel)** | Assume após a resposta do cliente, identifica origem/lista, trata dúvidas, confirma identidade, pede **autorização explícita** de simulação, integra com a Allana Bot, aplica regra **60/40**, coleta documentação, gera Texto Correntista e prepara o dossiê para conferência do Ryan. | Não duplica abordagem inicial; não inventa valores; não envia sem permissão. |
| **Allana Bot** | Recebe pedidos no formato estrito de 3 linhas (`NOME\nCPF\nCIDADE`) e retorna contratos/simulação. | Nunca acionada apenas por confirmação de identidade. |
| **Ryan (Consultor)** | Gerencia listas/campanhas, confere exceções, valida propostas, aprova dossiês (`"Nova proposta pronta para conferência."`) e encaminha ao CoreSys CRM. | Controle humano prioritário (`so_voce` / `aguardando_voce`). |
| **Gerente** | Conferência e formalização final da operação. | Fora do envio automático do Vez. |

## 2. Regra crítica: confirmação de identidade ≠ autorização de simulação

Implementado em `motor/src/abordagem.js` (`ehQuebraGeloIdentidade` e `interpretarRespostaPosAbordagem`) e protegido em `motor/src/fluxo.js`:

- Se a última mensagem enviada foi um quebra-gelo curto (ex.: *"Oi, bom dia! Tudo bem? Estou falando com a Maria mesmo?"*), respostas como **"Sim"**, **"Sou eu"**, **"Isso"** ou **"Pode falar"** são classificadas como `IDENTIDADE_CONFIRMADA` com `autorizouSimulacao: false`.
- Apenas após uma apresentação comercial propondo simulação (ex.: `ABORDAGEM_PADRAO`) um **"Sim"** é aceito como `SIMULACAO_AUTORIZADA`.
- Respostas de **"Número errado"** ou **"Não sou essa pessoa"** acionam `numero_incorreto` (`motor/src/comercial/objecoes.js` e `motor/src/respostas.js`), encerrando com pedido de desculpas sem vazar CPF, nome, banco ou valor.

## 3. Os 27 estados operacionais canônicos

Definidos em `motor/src/comercial/estados_operacionais.js`:

`IMPORTADO` · `AGUARDANDO_ABORDAGEM` · `ABORDADO` · `AGUARDANDO_RESPOSTA` · `RESPONDEU` · `IDENTIDADE_CONFIRMADA` · `APRESENTACAO_REALIZADA` · `AGUARDANDO_AUTORIZACAO` · `SIMULACAO_AUTORIZADA` · `SIMULACAO_SOLICITADA` · `AGUARDANDO_ALLANA` · `SIMULACAO_RECEBIDA` · `PROPOSTA_EM_REVISAO` · `PROPOSTA_APRESENTADA` · `NEGOCIACAO` · `INTERESSADO` · `AGUARDANDO_DOCUMENTOS` · `DOCUMENTACAO_PARCIAL` · `DOCUMENTACAO_RECEBIDA` · `PRONTO_PARA_CONFERENCIA` · `PRONTO_PARA_CRM` · `ENCAMINHADO_CRM` · `CONCLUIDO` · `SEM_INTERESSE` · `NUMERO_INCORRETO` · `NAO_CONTATAR` · `ATENDIMENTO_HUMANO`.

Todos mapeiam de forma compatível para o campo legado `conversas.etapa`. O estado `NAO_CONTATAR` é irreversível por automação (`podeTransicionarEstado`).

## 4. Protocolo de reconhecimento em 10 verificações

Implementado em `motor/src/comercial/reconhecimento_cliente.js`:

1. Cliente externo válido (país + DDD + número completo).
2. Não enviada pelo próprio número (`fromMe`).
3. Não pertence a grupo (`@g.us`) nem a outro número próprio da operação.
4. Presente em **alguma** lista autorizada (ativa ou histórica — nunca só a mais recente).
5. Registro de abordagem no Bot Master.
6. Origem principal preservada (e múltiplas origens preservadas sem duplicar atendimento).
7. Classificação da última mensagem enviada (quebra-gelo de identidade vs abordagem completa).
8. Respeito ao atendimento humano ativo (`so_voce`).
9. Bloqueio global `NAO_CONTATAR` / `opt_out` em todas as listas e números.
10. Detecção de conflito cadastral de CPF (dois CPFs diferentes no mesmo telefone → `ATENDIMENTO_HUMANO`).

## 5. Regra financeira e transparência

- Divisão determinística **60% líquido cliente / 40% Prestação de Serviço (PS)** via `calcularReducaoCapitalCred`.
- Zero margem positiva automática; zero taxa `1,40%` inventada.
- Banner de conferência no painel (`painel/components/operacao/PainelOperacao.tsx`): **"Nova proposta pronta para conferência."** quando há operação em `aguardando_conferencia` ou `pronto_crm`.
