# Integração Allana e VEZ

1. A central de simulações registra a conversa de origem, o CPF validado, cidade, convênio e a mensagem de autorização. A fila recusa outro pedido ativo para o mesmo CPF ou telefone, inclusive quando o cliente está em outra conexão.
2. O pedido usa três linhas. No piloto, o consultor copia o pedido e controla o envio. O webhook associa a mensagem enviada apenas quando grupo, texto e instância de origem correspondem ao pedido persistido.
3. As quatro conexões escutam o mesmo grupo. Somente um remetente autorizado e a citação do ID original podem alimentar o pedido. O REQ fica vinculado ao grupo e à solicitação. Colisões bloqueiam aprovação.
4. O Postgres serializa o registro por conta. Cópias com IDs de provedor distintos convergem pelo pedido citado, REQ e conteúdo. O motor reserva a resposta e conclui o processamento com o token da reserva. Uma reserva abandonada vence após dois minutos.
5. O retorno registra os dados originais e a versão recalculada. Novo retorno associado suspende aprovação e confirmação anteriores assim que é persistido. A próxima versão exige revisão.

## Configuração após homologação

Aplicar `banco/29_operacao_allana.sql` após a migração 28. Provisionar uma linha em `allana_configuracao` com `user_id`, `grupo_jid`, `remetentes` e `conexoes`. `conexoes` recebe os quatro UUIDs das conexões ativas e `remetentes` recebe os JIDs de telefone canônicos (`@s.whatsapp.net`) e LIDs comprovados da Allana. O grupo fica vazio até provisionamento privado.

`janela_resposta_minutos` aplica a validade de fila aprovada na homologação. A validade da proposta é informada separadamente na conferência do consultor.

No motor, configurar o gateway Evolution ou WAHA, `VEZ_WEBHOOK_SECRET` e `VEZ_ALLANA_ATIVA=1`. O gateway precisa enviar o cabeçalho `x-webhook-secret` no webhook do VEZ. A configuração padrão de novas sessões WAHA deve ser conferida durante a homologação. Em `VEZ_WHATSAPP_IDENTIDADES_INTERNAS`, cadastrar aliases LID das próprias sessões. Os telefones das conexões também entram na verificação de identidade interna.

O motor mantém a trava do piloto para mensagens individuais e o bloqueio de encaminhamento de documentos a grupos. A integração não usa o token de agente remoto da Allana. A comunicação com o CoreSys ocorre pelo fluxo manual do consultor.

A fila restringe o atendimento automático do cliente à conexão da simulação ativa. Fora de simulação ativa, uma reserva por telefone evita atendimento simultâneo por conexões diferentes. O pré-envio verifica opt-out também nas conversas do mesmo telefone nas demais conexões do consultor.
