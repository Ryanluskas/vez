# Conhecimento que Falta do Ryan — Capital Cred (Missão 04.3)

Este documento reúne **exclusivamente** as informações institucionais e operacionais que **não existem homologadas** no repositório Vez e que o motor está **proibido de inventar ou presumir**.

Enquanto o Ryan não responder oficialmente cada item abaixo, o Vez responde com transparência sobre o limite da informação ou encaminha a dúvida para atendimento humano.

> Origem estrutural no código: `LACUNAS_CONHECIMENTO_RYAN` em [base_conhecimento.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/comercial/base_conhecimento.js) (versão `2026-12-30.2`).

---

## 1. CNPJ e Razão Social (`cnpj_homologado`)
- **Pergunta objetiva:** Qual é o CNPJ oficial e a razão social da Capital Cred autorizados para divulgação ao cliente no WhatsApp?
- **Por que importa:** Evita respostas evasivas quando o cliente pede CNPJ para confirmar legitimidade da correspondente bancária.
- **Comportamento atual do Vez:** Bloqueia qualquer CNPJ não homologado no porteiro (`cnpj_nao_homologado`) e nunca inventa número.

## 2. Endereço Físico e Canais Oficiais (`endereco_e_site`)
- **Pergunta objetiva:** Qual endereço físico, site ou perfil oficial (ex.: Instagram) da Capital Cred pode ser compartilhado?
- **Por que importa:** Aumenta confiança em objeções de segurança e medo de golpe sem depender de afirmações genéricas.
- **Comportamento atual do Vez:** Indica apenas conferência no aplicativo/canal oficial do banco (Santander).

## 3. Prazo Real de Simulação e Liberação por Convênio (`sla_por_convenio`)
- **Pergunta objetiva:** Qual é a faixa real (mínima e máxima) de tempo para:
  1. Retorno da simulação (Allana Bot / equipe).
  2. Pagamento/liberação após assinatura formal no banco em cada convênio (Estadual, Municipal, Federal, INSS)?
- **Por que importa:** Hoje o Vez não pode estimar nem dias nem horas em `"Quanto tempo demora?"`.
- **Comportamento atual do Vez:** Informa honestamente que o prazo depende do retorno da análise do banco e do convênio, sem prometer data.

## 4. Documentos Obrigatórios Exatos por Convênio (`docs_por_convenio`)
- **Pergunta objetiva:** Quais documentos adicionais específicos cada convênio exige (além de identidade com foto, contracheque/extrato atualizado, comprovante de residência e dados bancários do titular)?
- **Por que importa:** Permite orientar o checklist exato (ex.: qual print específico do aplicativo do convênio ou extrato de margem) e evitar idas e vindas.
- **Comportamento atual do Vez:** Informa apenas a lista documental geral, um documento por vez.

## 5. Elegibilidade de Portabilidade e Refinanciamento (`elegibilidade_portabilidade`)
- **Pergunta objetiva:** Qual é o número mínimo de parcelas pagas, saldo mínimo ou restrição de idade/convênio para aceitar portabilidade ou refinanciamento hoje?
- **Por que importa:** Evita gerar expectativa em clientes cujos contratos não são elegíveis.
- **Comportamento atual do Vez:** Informa que a elegibilidade depende da política do banco e do convênio, aguardando a simulação oficial.

## 6. Passo a Passo do Link Oficial de Formalização Santander (`fluxo_link_formalizacao`)
- **Pergunta objetiva:** Como o link oficial chega ao cliente (SMS, e-mail, WhatsApp oficial do banco/gerente) e qual o passo a passo exato de conferência e biometria?
- **Por que importa:** Reduz insegurança na etapa final sem prometer formatos não confirmados.
- **Comportamento atual do Vez:** Informa apenas que a assinatura ocorre no link oficial do banco com biometria facial.

## 7. Horário Oficial de Atendimento Humano do Ryan (`horario_ryan`)
- **Pergunta objetiva:** Qual janela de horário deve ser comunicada quando o cliente pede para falar direto com o Ryan (considerando o Modo Escola de segunda a sexta, 07h00–12h15, `America/Sao_Paulo`)?
- **Por que importa:** Evita frustração por prometer retorno imediato quando o Ryan está indisponível.
- **Comportamento atual do Vez:** Pausa a automação e avisa que encaminhou para o Ryan, sem prometer horário exato.

## 8. Política para Quem Quer Apenas Reduzir Parcela Sem Troco (`politica_somente_reduzir_parcela`)
- **Pergunta objetiva:** A Capital Cred atende operações onde o cliente quer **exclusivamente** reduzir a parcela mensal (sem liberação de troco e sem PS)? Qual é o critério oficial?
- **Por que importa:** Necessário para responder com total precisão à objeção `"Eu quero diminuir a parcela, não quero dinheiro."` (Seção 11).
- **Comportamento atual do Vez:** Responde com honestidade que depende das opções retornadas pelo banco e que nem sempre existe operação favorável nesse formato, sinalizando confirmação com a simulação e com o Ryan.

## 9. Redação Oficial Sobre Origem do Contato — LGPD (`origem_lista_lgpd`)
- **Pergunta objetiva:** Qual formulação jurídica exata você autoriza usar quando o cliente pergunta `"De onde tiraram meu número?"` ou `"Quem te passou meu contato?"`?
- **Por que importa:** Garante consistência jurídica e transparência LGPD na abertura comercial.
- **Comportamento atual do Vez:** Informa que o contato consta em uma base/lista comercial e oferece retirada imediata caso prefira.

## 10. Faixas ou Exceções da Prestação de Serviço (PS 40% / 60%) (`excecao_ps_40_60`)
- **Pergunta objetiva:** A proporção **40% PS / 60% líquido ao cliente** vale para **todas** as operações de redução ou existem exceções por faixa de valor, convênio ou produto (ex.: portabilidade pura vs refinanciamento)?
- **Por que importa:** Impede generalização indevida em propostas fora da regra padrão.
- **Comportamento atual do Vez:** Apresenta 40% / 60% sempre como referência comercial para operações de redução, discriminada por escrito antes de qualquer assinatura.
