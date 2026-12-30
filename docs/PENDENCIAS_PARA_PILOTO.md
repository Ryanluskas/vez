# Pendências para Piloto Real — Missão 04.3

## 1. Validações Humanas do Ryan (Capital Cred)
- Confirmar os **10 itens documentais** listados em [CONHECIMENTO_QUE_FALTA_DO_RYAN.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CONHECIMENTO_QUE_FALTA_DO_RYAN.md) (CNPJ oficial, endereço/site, SLA por convênio, docs específicos por convênio, elegibilidade de portabilidade, passo a passo do link oficial Santander, horário humano, política de só reduzir parcela, redação LGPD de origem do contato e exceções do 60%/40%).
- Validar em uso real a regularidade comercial e jurídica da regra **60% cliente / 40% repasse** e encaminhar dúvidas detalhadas ao gerente.
- Revisar manualmente cada operação em estado `PRONTO_PARA_CORESYS` antes de transferir ao CoreSys.

## 2. Infraestrutura e Integrações Externas (Fora do Escopo desta Missão)
- **Allana Bot:** estava offline durante os testes locais; validar retorno real no grupo de simulação somente após autorização expressa.
- **Bot Master:** confirmar sincronização real das listas de origem com `VEZ_EXIGIR_LISTA_BOT_MASTER=1`.
- **Supabase de produção:** nenhuma migration nova foi aplicada em produção nesta missão.
- **Provedor de IA gratuito (Gemini):** no benchmark anterior apresentou 29,4% de erros HTTP 429/503 no free tier — manter fallback determinístico imediato e porteiro estrito ativos.

## 3. Segurança Mantida para Piloto
- Manter `VEZ_MODO_PILOTO_OBRIGATORIO=1` e `VEZ_EXIGIR_LISTA_BOT_MASTER=1`.
- Não ativar envio automático para grupos de pagamento nem transferência automática ao CoreSys.
- Não usar documentos pessoais de clientes em treinamentos.
