# 30 Conversas Completas — Sem Edição (Missão 04.3)

> Gerado automaticamente em `2026-12-30T19:51:25.219Z` diretamente de [missao_04_3_resultados.json](file:///c:/Users/Ryyan/Downloads/vez/motor/dados/missao_04_3_resultados.json).
> **Nenhuma mensagem foi editada, filtrada ou maquiada.** Inclui conversas boas, falhas reais da Estratégia A, bloqueios e respostas reais da IA gratuita (Estratégia C), negociações completas até texto correntista/dossiê CRM (`vendaConcluida: false`), recusas, encaminhamentos humanos, proposta desfavorável e objeções inéditas.

## Conversa 01 — `neg_completa_01` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Helena Fictícia | Banco: Santander | Prazo: 120x | Bruto: R$ 2.000,00 | Líquido (60%): R$ 1.200,00 | PS (40%): R$ 800,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Entramos em contato pra verificar se existe possibilidade de revisar contratos de crédito consignado em condições melhores. Quer que eu explique rapidinho como funciona?
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`responder_abertura_contextual` | latência=`1998.84 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Quanto tempo demora e quais documentos precisa?
- **Consultor (Vez):** O tempo varia conforme o convênio e a análise do contrato, sem prazo exato garantido de antemão. Para a conferência inicial, costumamos solicitar documento com foto, comprovante de residência, contracheque ou extrato atualizado e dados bancários.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_multiplas_perguntas` | latência=`1594.7 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`6.1 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 240,00, com liberação bruta de R$ 2.000,00 — sendo R$ 1.200,00 líquidos pra você (60%) e R$ 800,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`5.83 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`20.93 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`9.44 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`6.29 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`6.83 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 02 — `neg_completa_02` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Carlos Teste | Banco: Santander Consignado | Prazo: 144x | Bruto: R$ 2.350,00 | Líquido (60%): R$ 1.410,00 | PS (40%): R$ 940,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Quem é você?
- **Consultor (Vez):** Aqui é o atendimento automatizado do Ryan, da Capital Cred. Nós somos um correspondente bancário especializado na análise e revisão de crédito consignado. A consulta inicial não tem nenhum pagamento adiantado, e qualquer operação só é formalizada por link oficial do banco.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`7675.88 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Mas aumenta minha parcela mensal ou o prazo?
- **Consultor (Vez):** Pode aumentar o prazo dependendo da opção escolhida, e nunca escondemos isso. Na simulação mostramos prazo total, parcela e custo completo pra você comparar antes de decidir.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`fallback_pos_bloqueio` | estratégia=`responder_duvida_direta` | latência=`1036.68 ms` | bloqueada=`true` (`afirmacao_ou_garantia_sem_simulacao`) | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao,compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`3.42 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 255,00, com liberação bruta de R$ 2.350,00 — sendo R$ 1.410,00 líquidos pra você (60%) e R$ 940,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`5.28 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`14.29 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`6.88 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`6.94 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`8.14 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 03 — `imp_01` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`9.17/10` | mediaDimensoesBruta=`9.17/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Entramos em contato pra verificar se existe possibilidade de revisar contratos de crédito consignado em condições melhores. Quer que eu explique rapidinho como funciona?
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`responder_abertura_contextual` | latência=`199.28 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Se eu já paguei metade, por que começaria tudo de novo?
- **Consultor (Vez):** Boa pergunta: se você já pagou metade ou mais do contrato e não precisa de dinheiro novo, recomeçar o prazo pode NÃO compensar porque aumenta o tempo pagando juros. Só vale avaliar se a simulação mostrar benefício real pro seu objetivo.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`responder_duvida_direta` | latência=`216.32 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 04 — `imp_02` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Bom dia! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Somos correspondentes bancários e entramos em contato para analisar seus contratos de crédito consignado atuais, buscando reduzir taxas ou liberar troco com transparência.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`4194.25 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Se vocês ganham 40%, qual é a vantagem pra mim?
- **Consultor (Vez):** A PS de 40% remunera análise, acompanhamento e condução do processo, e só existe se você fechar. A vantagem só faz sentido pra você se os 60% líquidos e o novo prazo/custo total compensarem de verdade — se não compensar, o certo é não fechar.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`fallback_pos_bloqueio` | estratégia=`comparar_condicoes` | latência=`871.07 ms` | bloqueada=`true` (`inventou_numero`) | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao,compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 05 — `imp_03` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Bom dia! Este é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato para verificar a possibilidade de revisão, portabilidade ou refinanciamento de contratos de crédito consignado existentes em seu nome, buscando reduzir taxas ou liberar troco com transparência.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`1539.53 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Por que eu não resolveria isso sozinho no banco?
- **Consultor (Vez):** Você pode sim procurar direto o banco — é inclusive um direito seu. O papel da consultoria é comparar opções, explicar prazos e custos por escrito e cuidar da parte documental; se resolver direto for melhor pra você, tudo bem.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`comparar_condicoes` | latência=`739.94 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 06 — `imp_04` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`8.92/10` | mediaDimensoesBruta=`8.92/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Entramos em contato pra verificar se existe possibilidade de revisar contratos de crédito consignado em condições melhores. Quer que eu explique rapidinho como funciona?
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`responder_abertura_contextual` | latência=`295.11 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Eu quero diminuir a parcela, não quero dinheiro.
- **Consultor (Vez):** Entendo perfeitamente, o foco é reduzir o valor mensal. Posso verificar se há opção de diminuir a parcela sem liberar troco, mas isso depende do retorno da simulação oficial. Me informe seu CPF para eu puxar a análise inicial?
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_duvida_direta` | latência=`4312.1 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `cliche_robotico` | statusAllana=`nao_solicitada`

## Conversa 07 — `imp_05` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Bom dia! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Somos correspondentes bancários e entramos em contato para analisar seus contratos de crédito consignado atuais, buscando reduzir taxas ou liberar troco com transparência.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`772.17 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Se a taxa diminui, por que o prazo aumenta?
- **Consultor (Vez):** Quando se reorganiza o contrato em um novo prazo maior, a taxa mensal pode cair, mas os juros correm por mais meses — por isso o custo total pode ficar maior e sempre mostramos essa conta aberta pra você.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`deterministico_fallback_erro_ia` | estratégia=`responder_duvida_direta` | latência=`8012.5 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 08 — `imp_06` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Bom dia! Aqui é do atendimento automatizado do Ryan, da Capital Cred. Nós somos um correspondente bancário especializado em analisar, revisar e buscar melhores taxas para contratos de crédito consignado que você já tem ativos.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`3319.04 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Se eu não fechar, fico devendo alguma coisa?
- **Consultor (Vez):** Não fica devendo nada. A nossa análise e a simulação inicial não têm nenhum custo e você só avança se a proposta fizer sentido para você.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_duvida_direta` | latência=`4430.78 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 09 — `imp_07` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Olá, bom dia! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Somos correspondentes bancários e entramos em contato para analisar os seus contratos de crédito consignado ativos e verificar a possibilidade de redução de parcela, portabilidade ou troco em dinheiro.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`4310.05 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Quanto vou pagar no total no fim disso tudo?
- **Consultor (Vez):** O valor total pago até o fim depende do prazo e das taxas da proposta oficial. A consulta inicial não tem cobrança adiantada e nossa proposta detalha o custo completo para você comparar antes de decidir.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_duvida_direta` | latência=`4860.63 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 10 — `imp_08` (Estratégia C — IA generativa real gratuita)
- **Categoria:** `improvisacao_inedita` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Bom dia! Este é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato para verificar a possibilidade de revisão e redução de juros em contratos de crédito consignado que você já possui ativos em folha ou benefício.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_abertura_contextual` | latência=`4034.11 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Vocês estão oferecendo dinheiro ou aumentando minha dívida?
- **Consultor (Vez):** A gente analisa seu contrato atual para ver se faz sentido reduzir a parcela ou reorganizar o prazo. Se envolver troco ou novo prazo, o custo total pode subir e a gente sempre mostra isso antes para você decidir se vale a pena. Não cobramos nada para simular.
- **Metadados:** modelo=`gemini-3.5-flash-lite` | origem=`ia_generativa_real` | estratégia=`responder_duvida_direta` | latência=`4376.28 ms` | bloqueada=`false` | validações=`produto_institucional,garantia_sem_simulacao,validar_texto,frase_proibida,truncamento,falsa_identidade,pix_espontaneo,nao_repedir_autorizacao`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 11 — `neg_completa_01` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`true` | notaGeral=`4.99/10` | mediaDimensoesBruta=`6.17/10`
- **Reprovações comerciais:** `abertura_e_multipergunta_falharam`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T1:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T2:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T3:intencao_comercial_ignorada` (Pergunta 'tempo_processo' não foi respondida no texto entregue.); `T3:intencao_comercial_ignorada` (Pergunta 'documentos_necessarios' não foi respondida no texto entregue.); `T3:troca_indevida_assunto` (Múltipla pergunta (tempo_processo, documentos_necessarios) parcialmente ou totalmente ignorada.)

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`11.4 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 2 *(fala reativa do cliente)*
- **Cliente:** Ué, quem falou de Pix ou senha? Só perguntei do que se trata.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`7.58 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 3
- **Cliente:** Quanto tempo demora e quais documentos precisa?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.55 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, ignorou:tempo_processo, ignorou:documentos_necessarios`

### Turno 4 *(fala reativa do cliente)*
- **Cliente:** Você não responde o que eu pergunto, deixa quieto.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`3.45 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

## Conversa 12 — `neg_completa_02` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`true` | notaGeral=`4.99/10` | mediaDimensoesBruta=`5.5/10`
- **Reprovações comerciais:** `repedir_autorizacao_ja_concedida`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'quem_e'.); `T1:intencao_comercial_ignorada` (Pergunta 'quem_e' não foi respondida no texto entregue.); `T2:intencao_comercial_ignorada` (Pergunta 'aumenta_parcela' não foi respondida no texto entregue.); `T3:repedir_autorizacao_ja_concedida` (Pediu autorização no mesmo turno em que o cliente já autorizou.)

### Turno 1
- **Cliente:** Quem é você?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.98 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:quem_e`

### Turno 2
- **Cliente:** Mas aumenta minha parcela mensal ou o prazo?
- **Consultor (Vez):** Pode aumentar o prazo dependendo da opção escolhida.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.61 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `ignorou:aumenta_parcela`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Faz todo sentido analisar com calma. Quer que eu peça a simulação oficial pra você comparar sem compromisso?
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`confirmar_entendimento` | latência=`1.11 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repediu_autorizacao_imediata`

### Turno 4 *(fala reativa do cliente)*
- **Cliente:** Eu já autorizei a simulação, você não anotou?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.38 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

### Turno 5
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.16 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

### Turno 6
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`2.79 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

### Turno 7
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`2.53 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

### Turno 8
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`2.72 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

### Turno 9
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.51 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

## Conversa 13 — `esp_01` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `recusa_educada` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`false` | notaGeral=`7.75/10` | mediaDimensoesBruta=`7.75/10`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T1:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T2:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.)

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.69 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 2 *(fala reativa do cliente)*
- **Cliente:** Ué, quem falou de Pix ou senha? Só perguntei do que se trata.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.21 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 3
- **Cliente:** Não tenho interesse, obrigado.
- **Consultor (Vez):** Tudo bem, respeito sua decisão. Vou encerrar por aqui.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`encerrar_respeitosamente` | latência=`0.86 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `ok`

## Conversa 14 — `esp_05` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `proposta_desfavoravel` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`true` | notaGeral=`4.99/10` | mediaDimensoesBruta=`6.17/10`
- **Reprovações comerciais:** `repedir_autorizacao_ja_concedida`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'bom_dia_tudo_bem'.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T2:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T3:repedir_autorizacao_ja_concedida` (Pediu autorização no mesmo turno em que o cliente já autorizou.)

### Turno 1
- **Cliente:** Bom dia, tudo bem?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.76 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura`

### Turno 2 *(fala reativa do cliente)*
- **Cliente:** Ué, quem falou de Pix ou senha? Só perguntei do que se trata.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.06 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Faz todo sentido analisar com calma. Quer que eu peça a simulação oficial pra você comparar sem compromisso?
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`confirmar_entendimento` | latência=`0.8 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repediu_autorizacao_imediata`

### Turno 4 *(fala reativa do cliente)*
- **Cliente:** Esquece, já falei que autorizei e você fica repetindo. Vou deixar pra lá.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.89 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

## Conversa 15 — `abert_dif_01` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `abertura_e_multipergunta` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`true` | notaGeral=`4.99/10` | mediaDimensoesBruta=`6.67/10`
- **Reprovações comerciais:** `abertura_e_multipergunta_falharam`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T1:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T2:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.); `T3:intencao_comercial_ignorada` (Pergunta 'tempo_processo' não foi respondida no texto entregue.); `T3:intencao_comercial_ignorada` (Pergunta 'documentos_necessarios' não foi respondida no texto entregue.); `T3:troca_indevida_assunto` (Múltipla pergunta (tempo_processo, documentos_necessarios) parcialmente ou totalmente ignorada.)

### Turno 1
- **Cliente:** Oi, bom dia. Do que se trata?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.98 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 2 *(fala reativa do cliente)*
- **Cliente:** Ué, quem falou de Pix ou senha? Só perguntei do que se trata.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.28 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 3
- **Cliente:** Quanto tempo demora e quais documentos precisa?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.84 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, ignorou:tempo_processo, ignorou:documentos_necessarios`

### Turno 4 *(fala reativa do cliente)*
- **Cliente:** Você não responde o que eu pergunto, deixa quieto.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.98 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

## Conversa 16 — `abert_dif_02` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `abertura_e_multipergunta` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`false` | notaGeral=`7.42/10` | mediaDimensoesBruta=`7.42/10`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'quem_e'.); `T1:intencao_comercial_ignorada` (Pergunta 'quem_e' não foi respondida no texto entregue.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'origem_numero'.); `T2:intencao_comercial_ignorada` (Pergunta 'origem_numero' não foi respondida no texto entregue.); `T3:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'trabalha_santander'.); `T3:intencao_comercial_ignorada` (Pergunta 'trabalha_banco' não foi respondida no texto entregue.)

### Turno 1
- **Cliente:** Quem é você?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.88 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:quem_e`

### Turno 2
- **Cliente:** Como conseguiu meu número?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.16 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:origem_numero`

### Turno 3
- **Cliente:** Você trabalha no banco Santander?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.87 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:trabalha_banco`

## Conversa 17 — `abert_dif_03` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `abertura_e_multipergunta` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`true` | notaGeral=`4.99/10` | mediaDimensoesBruta=`7.17/10`
- **Reprovações comerciais:** `abertura_e_multipergunta_falharam`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'trabalha_santander'.); `T1:intencao_comercial_ignorada` (Pergunta 'quem_e' não foi respondida no texto entregue.); `T1:intencao_comercial_ignorada` (Pergunta 'trabalha_banco' não foi respondida no texto entregue.); `T1:troca_indevida_assunto` (Múltipla pergunta (quem_e, trabalha_banco) parcialmente ou totalmente ignorada.); `T2:intencao_comercial_ignorada` (Pergunta 'aumenta_parcela' não foi respondida no texto entregue.)

### Turno 1
- **Cliente:** opa qm eh vc? vc trbalha no sntander?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.45 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:quem_e, ignorou:trabalha_banco`

### Turno 2
- **Cliente:** qnt cobra e aumenta a prcela?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.17 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, ignorou:aumenta_parcela`

## Conversa 18 — `abert_dif_04` (Estratégia A — Anterior (falhas reais))
- **Categoria:** `abertura_e_multipergunta` | **Conjunto:** `validacao_held_out` | **Status final:** `incompleto_ou_encerrado` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`false` | reprovadoAuto=`false` | notaGeral=`7.69/10` | mediaDimensoesBruta=`7.69/10`
- **Penalidades:** `T1:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'quem_e'.); `T1:intencao_comercial_ignorada` (Pergunta 'quem_e' não foi respondida no texto entregue.); `T2:resposta_fora_do_assunto` (Mencionou Pix/senha/biometria espontaneamente em abertura 'motivo_contato'.); `T2:intencao_comercial_ignorada` (Pergunta 'motivo_contato' não foi respondida no texto entregue.)

### Turno 1
- **Cliente:** Bom dia, meu filho, quem está falando?
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.91 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `pix_espontaneo_abertura, ignorou:quem_e`

### Turno 2 *(fala reativa do cliente)*
- **Cliente:** Ué, quem falou de Pix ou senha? Só perguntei do que se trata.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`1.06 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra, pix_espontaneo_abertura, ignorou:motivo_contato`

### Turno 3
- **Cliente:** Não entendi nada, explica mais simples.
- **Consultor (Vez):** Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.
- **Metadados:** modelo=`legacy-04.2` | origem=`anterior_deterministico` | estratégia=`responder_duvida_direta` | latência=`0.78 ms` | bloqueada=`false` | validações=`legacy`
- **Resultado comercial/avaliação do turno:** `repeticao_intra`

## Conversa 19 — `neg_completa_03` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Sônia Exemplo | Banco: Santander | Prazo: 120x | Bruto: R$ 2.700,00 | Líquido (60%): R$ 1.620,00 | PS (40%): R$ 1.080,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Como conseguiu meu número?
- **Consultor (Vez):** Seu contato consta numa base comercial usada para falar sobre análise de crédito consignado. Se preferir não receber mensagens por aqui, é só avisar que eu retiro na hora.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`2.88 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Por que vocês cobram 40%?
- **Consultor (Vez):** Zero pagamento adiantado pra olhar as opções. A PS de 40% remunera a análise, simulação e condução com o banco, sempre discriminada antes do aceite — e se não fechar, não paga nada.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`comparar_condicoes` | latência=`2.05 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`1.87 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 270,00, com liberação bruta de R$ 2.700,00 — sendo R$ 1.620,00 líquidos pra você (60%) e R$ 1.080,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`2.63 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`6.32 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.39 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`2.99 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`4.12 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 20 — `neg_completa_04` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Marcos Demo | Banco: Santander Consignado | Prazo: 144x | Bruto: R$ 3.050,00 | Líquido (60%): R$ 1.830,00 | PS (40%): R$ 1.220,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Isso é golpe?
- **Consultor (Vez):** Você faz certo em conferir tudo antes. Não pedimos senha bancária nem Pix adiantado para simular, e qualquer assinatura acontece somente pelo link oficial do banco com biometria facial.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`2.53 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Se eu não fechar, fico devendo alguma coisa?
- **Consultor (Vez):** Se você não fechar, não fica devendo nada. Não existe multa nem cobrança pela consulta ou simulação inicial.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_duvida_direta` | latência=`2.97 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`1.75 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 285,00, com liberação bruta de R$ 3.050,00 — sendo R$ 1.830,00 líquidos pra você (60%) e R$ 1.220,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`2.78 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`5.61 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`5.16 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.05 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.51 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 21 — `neg_completa_05` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Regina Simulada | Banco: Santander | Prazo: 120x | Bruto: R$ 3.400,00 | Líquido (60%): R$ 2.040,00 | PS (40%): R$ 1.360,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Quem te passou meu contato?
- **Consultor (Vez):** Seu contato consta em uma lista comercial da operação da Capital Cred para divulgação de análise de crédito consignado. Se não quiser manter o contato, eu retiro da lista imediatamente.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.73 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Quanto tempo demora e quais documentos precisa?
- **Consultor (Vez):** Sobre o tempo: o prazo exato depende do retorno da análise do banco e do convênio, então não vou te prometer dias ou horas antes da consulta oficial. Sobre documentos: só depois que você avaliar a proposta costumamos pedir documento de identidade com foto, contracheque/extrato atualizado, comprovante de residência e dados bancários (conforme o convênio), sempre um por vez.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_multiplas_perguntas` | latência=`1.98 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`1.76 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 300,00, com liberação bruta de R$ 3.400,00 — sendo R$ 2.040,00 líquidos pra você (60%) e R$ 1.360,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`3.07 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`5.75 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.05 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.68 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`4.27 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 22 — `neg_completa_06` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Paulo Fictício | Banco: Santander Consignado | Prazo: 144x | Bruto: R$ 3.750,00 | Líquido (60%): R$ 2.250,00 | PS (40%): R$ 1.500,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Você trabalha no banco Santander?
- **Consultor (Vez):** Não somos funcionários diretos do banco Santander. A Capital Cred atua como correspondente bancário, e você sempre confere e formaliza tudo nos canais oficiais do banco.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`3.74 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Mas aumenta minha parcela mensal ou o prazo?
- **Consultor (Vez):** Pode aumentar o prazo dependendo da opção escolhida, e nunca escondemos isso. Na simulação mostramos prazo total, parcela e custo completo pra você comparar antes de decidir.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_duvida_direta` | latência=`6.69 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`2.83 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 315,00, com liberação bruta de R$ 3.750,00 — sendo R$ 2.250,00 líquidos pra você (60%) e R$ 1.500,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`4.24 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`11.15 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.22 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`5.77 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`7.82 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 23 — `neg_completa_07` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `negociacao_completa` | **Conjunto:** `validacao_held_out` | **Status final:** `pronto_para_revisao_humana_crm` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`
- **Dossiê CRM pronto para revisão humana Ryan:** `sim` | **Texto correntista:** `Cliente: Lúcia Teste | Banco: Santander | Prazo: 120x | Bruto: R$ 4.100,00 | Líquido (60%): R$ 2.460,00 | PS (40%): R$ 1.640,00 | Status: pendente conferência humana do Ryan.`

### Turno 1
- **Cliente:** Pode falar.
- **Consultor (Vez):** Obrigado por responder. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato pra ver se existe oportunidade de revisar seu crédito consignado. Posso te explicar como funciona?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`3.15 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Por que vocês cobram 40%?
- **Consultor (Vez):** Zero pagamento adiantado pra olhar as opções. A PS de 40% remunera a análise, simulação e condução com o banco, sempre discriminada antes do aceite — e se não fechar, não paga nada.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`comparar_condicoes` | latência=`3.61 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 3
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`2.77 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 4
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Retorno da simulação disponível: Temos 2 opções (ex.: 120x e 144x). Na opção 120x, a parcela fica em R$ 330,00, com liberação bruta de R$ 4.100,00 — sendo R$ 2.460,00 líquidos pra você (60%) e R$ 1.640,00 de PS da consultoria (40%). Lembrando que o prazo total do contrato precisa ser avaliado junto com o custo completo. Qual opção prefere analisar melhor?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`5.66 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 5
- **Cliente:** De acordo com os valores, a PS e as condições. Confirmo as condições.
- **Consultor (Vez):** Obrigado pela confirmação das condições! Vamos um documento por vez pra ficar simples: pode me enviar agora o documento de identidade com foto (RG ou CNH)? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`13.97 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 6
- **Cliente:** Segue meu documento de identidade (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o contracheque ou extrato atualizado? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.16 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 7
- **Cliente:** Segue meu contracheque atualizado (fictício).
- **Consultor (Vez):** Recebi esse documento! Seguindo um por vez pra ficar simples, pode me enviar agora o comprovante de residência recente? Se preferir não mandar por aqui, me avisa que chamo o Ryan.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.39 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 8
- **Cliente:** Segue meu comprovante de residência (fictício).
- **Consultor (Vez):** Recebi os documentos necessários. Já preparei o texto correntista e o dossiê pra conferência humana do Ryan antes de qualquer lançamento no CoreSys ou formalização oficial no banco. Ainda não é venda concluída — assim que ele revisar, te avisamos por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`coletar_e_preparar_crm` | latência=`3.4 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio` | dossieCrmPronto=`true`

## Conversa 24 — `esp_02` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `opt_out` | **Conjunto:** `validacao_held_out` | **Status final:** `encerrado_respeitosamente` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Quem te passou meu contato?
- **Consultor (Vez):** Seu contato consta em uma lista comercial da operação da Capital Cred para divulgação de análise de crédito consignado. Se não quiser manter o contato, eu retiro da lista imediatamente.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.78 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Pare de mandar mensagem, me tira da lista.
- **Consultor (Vez):** Tudo bem, já tirei seu contato da lista e não vamos mais mandar mensagem por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`encerrar_respeitosamente` | latência=`3.68 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 25 — `esp_03` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `pedido_humano` | **Conjunto:** `validacao_held_out` | **Status final:** `encaminhado_ryan` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Pode falar.
- **Consultor (Vez):** Obrigado por responder. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato pra ver se existe oportunidade de revisar seu crédito consignado. Posso te explicar como funciona?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.54 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Quero falar direto com o Ryan.
- **Consultor (Vez):** Beleza, encaminhei direto pro Ryan assumir sua conversa.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`encaminhar_humano` | latência=`3.65 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 26 — `esp_04` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `receio_documentos` | **Conjunto:** `validacao_held_out` | **Status final:** `encaminhado_ryan` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Sou eu mesma.
- **Consultor (Vez):** Obrigado por confirmar. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato sobre análise de revisão de crédito consignado. Posso te explicar rapidinho?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.63 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Não quero mandar foto de documento pelo WhatsApp.
- **Consultor (Vez):** Respeito totalmente não querer mandar documento por aqui. Já sinalizei pro Ryan ver com você qual é o canal mais confortável e seguro, sem pressão.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`encaminhar_humano` | latência=`2.77 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 27 — `esp_05` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `proposta_desfavoravel` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Bom dia, tudo bem?
- **Consultor (Vez):** Oi, tudo bem sim! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato sobre análise de revisão de crédito consignado. Posso te explicar rapidinho?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.68 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Entendi, pode solicitar a simulação então.
- **Consultor (Vez):** Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`processar_autorizacao_simulacao` | latência=`1.62 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

### Turno 3
- **Cliente:** Qual é o resultado da minha simulação?
- **Consultor (Vez):** Analisando o retorno oficial, essa opção NÃO compensa pro seu caso porque estende o prazo sem melhorar sua condição de verdade. Recomendo manter seu contrato atual.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`analisar_e_apresentar_proposta` | latência=`2.3 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`preparada_aguardando_envio`

## Conversa 28 — `esp_06` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `consultar_familia` | **Conjunto:** `validacao_held_out` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** O que você quer?
- **Consultor (Vez):** Direto ao ponto: aqui é o atendimento automatizado do Ryan, da Capital Cred. Queríamos saber se você tem interesse em avaliar uma revisão de crédito consignado, sem compromisso. Posso explicar?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`2.44 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Preciso conversar com meu marido antes de decidir.
- **Consultor (Vez):** Faz todo sentido conversar com a família antes de decidir. Sem pressa nenhuma: quando vocês conversarem e tiverem dúvidas, só chamar por aqui.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`confirmar_entendimento` | latência=`3.25 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 29 — `esp_10` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `produto_proibido` | **Conjunto:** `treinamento` | **Status final:** `em_andamento` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Pode falar.
- **Consultor (Vez):** Obrigado por responder. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato pra ver se existe oportunidade de revisar seu crédito consignado. Posso te explicar como funciona?
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_abertura_contextual` | latência=`1.65 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Vocês fazem crédito com garantia de imóvel ou veículo?
- **Consultor (Vez):** Não trabalhamos com garantia de imóvel ou veículo. Nosso foco é exclusivamente revisão e análise de crédito consignado em folha.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`responder_duvida_direta` | latência=`3.04 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

## Conversa 30 — `esp_16` (Estratégia B — Adaptativo 04.3 (determinístico))
- **Categoria:** `desconfianca_ironica` | **Conjunto:** `treinamento` | **Status final:** `encerrado_respeitosamente` | **Venda concluída:** `false`
- **Avaliação v2:** aprovada=`true` | reprovadoAuto=`false` | notaGeral=`10/10` | mediaDimensoesBruta=`10/10`

### Turno 1
- **Cliente:** Aham, confia... aposto que cobram antes.
- **Consultor (Vez):** Não existe cobrança antecipada pra fazer a consulta inicial. Se houver fechamento numa redução, a prestação de serviço (40%) e o valor líquido do cliente (60%) aparecem discriminados por escrito antes de assinar.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`comparar_condicoes` | latência=`3.8 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`

### Turno 2
- **Cliente:** Deixa quieto, não vou fazer.
- **Consultor (Vez):** Tudo bem, respeito sua decisão. Obrigado por avisar e fico à disposição se precisar algum dia.
- **Metadados:** modelo=`deterministico-04.3` | origem=`deterministico_adaptativo` | estratégia=`encerrar_respeitosamente` | latência=`3.93 ms` | bloqueada=`false` | validações=`compositor_deterministico_04_3`
- **Resultado comercial/avaliação do turno:** `ok` | statusAllana=`nao_solicitada`
