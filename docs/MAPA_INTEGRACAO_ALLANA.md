# Mapa da integração com a Allana

Na cópia local `whatsapp-simulacoes-bot`, `app/parser.py` lê CPF, nome e origem. `app/manager.py` registra solicitação pelo ID da mensagem e persiste o participante. `app/db.py` gera `REQ` sequencial. `app/evolution.py` usa `stanzaId` para verificar a citação, e `app/jobs.py` restaura a fila.

`app/web.py` oferece `POST /api/agent/claim`, `/stage` e `/result` para o agente que executa simulações que já estão na fila. A auditoria não encontrou uma API autenticada para um consultor criar uma solicitação diretamente. O webhook de entrada existente recebe eventos WhatsApp. A rota de consulta do painel usa sessão própria.

`app/mensagens.py` gera uma legenda curta para o card da comparação. Os números ficam na imagem. Quando a Allana usa o fallback em texto, `app/refinanciamento.py` escreve os prazos e elegibilidades, os valores na mesma linha separados por `·` e a seleção de contratos por prazo. O VEZ também aceita a legenda detalhada fornecida pelo Ryan.

O grupo configurado é a origem dos retornos deste piloto. Em WAHA ou Evolution, só eventos autenticados do grupo e das instâncias autorizadas são encaminhados ao processador. O retorno precisa citar um pedido previamente registrado. O REQ é um segundo identificador e nunca é usado para adivinhar a conversa.
