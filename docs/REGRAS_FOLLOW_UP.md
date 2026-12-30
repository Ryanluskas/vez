# Regras de Follow-up Inteligente — Missão 04.3

Implementado em [followup_inteligente.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/followup_inteligente.js).

## Regime A — Silêncio após a Proposta (`SEM_RESPOSTA`)
- Quando o cliente recebe ou visualiza a proposta e **não responde** (sem ter concordado com retorno posterior), o VEZ **NÃO inicia sequência automática de insistência**.
- Registra o estado `SEM_RESPOSTA`, preserva todo o histórico e prioriza outros atendimentos.

## Regime B — Cliente Interessado que Adiou a Decisão (`INTERESSADO_ADIOU_DECISAO`)
- Aplicado apenas quando o cliente demonstrou interesse, apresentou objeção elegível (`tempo_para_pensar`, `consultar_familiares`, `ocupado_agora`, `deixar_outro_mes`) e **concordou explicitamente** com contato posterior.
- Limite rígido: **3 tentativas** configuráveis.
- Intervalos padrão: **24h, 72h, 168h** (24h, 72h e 7 dias).
- Horário comercial obrigatório: **08h00 às 20h00** (respeitando também `dataCombinada` quando informada).
- Cada tentativa utiliza mensagem contextualizada distinta — nunca repete o mesmo texto.
- Após a 3ª tentativa sem resposta: estado alterado automaticamente para **`ARQUIVADO`** (proibido 4º disparo).

## Os 6 Eventos de Cancelamento Automático Obrigatório
1. `cliente_respondeu`
2. `cliente_recusou`
3. `pedido_interrupcao`
4. `ryan_assumiu`
5. `proposta_expirou`
6. `encaminhado_gerente`

## Garantias Técnicas
- **Persistência após reinício:** gravação atômica em disco (`.tmp` + `rename`).
- **Deduplicação:** chave única `${idConversa}:${tentativa}`.
- **Proteção contra disparos simultâneos entre instâncias:** lock exclusivo por `idConversa`.
