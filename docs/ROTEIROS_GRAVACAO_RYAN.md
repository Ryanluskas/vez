# Roteiros Curtos de Gravação — Ryan | CapitalCred

**Objetivo:** Permitir que o Vez priorize a **voz real e aprovada do Ryan** no WhatsApp em momentos-chave, eliminando qualquer impressão de robô ou áudio sintético artificial.

## Dicas Rápidas de Gravação
- Grave em local silencioso, com o celular a ~15 cm da boca (evite sopro direto no microfone).
- Fale no seu ritmo natural de WhatsApp — **não leia como locutor**.
- Não cite nomes de clientes, valores em reais, taxas, prazos fechados, CPF ou nomes de banco específicos (exceto no tutorial Santander). Isso garante que o áudio possa ser reutilizado com segurança em várias conversas.
- Use o **Gravador Rápido** em `http://localhost:3001/voz` (aba **Laboratório de Qualidade**) para gravar → ouvir → regravar → aprovar como **Oficial**.

---

## Os 10 Roteiros Oficiais (curtos e naturais)

| # | Finalidade no painel | Duração | Roteiro sugerido |
|---|---|---|---|
| **1** | **Apresentação** (`apresentacao`) | ~9s | "Oi, tudo bem? Aqui é o Ryan, da Capital Cred. Tô te chamando sobre uma possibilidade de revisar os contratos que você já tem, pra ver se dá pra melhorar as condições." |
| **2** | **Explicação da operação** (`explicacao_consultoria`) | ~12s | "Funciona assim: a gente analisa o contrato que você já paga hoje e compara com as opções disponíveis no banco. Se aparecer alguma melhora de verdade, te mostro tudo certinho antes de você decidir qualquer coisa." |
| **3** | **Pedido de autorização para simulação** (`solicitacao_simulacao`) | ~9s | "Se você quiser, posso puxar uma simulação sem compromisso só pra gente ver como ficaria no seu caso. Aí você analisa com calma e me fala se faz sentido, tá bom?" |
| **4** | **Explicação de parcela** (`explicacao_parcela`) | ~10s | "Sobre a parcela, a ideia não é somar outro desconto em cima do que você já paga. A gente compara na simulação se dá pra manter ou até melhorar a parcela antes de você decidir." |
| **5** | **Explicação de prazo** (`explicacao_prazo`) | ~11s | "Sobre prazo, é sempre importante olhar o contrato inteiro: a gente te mostra as opções disponíveis e você confere antes se prefere um prazo menor ou outra condição. Nada é fechado sem você entender tudo." |
| **6** | **Dúvida sobre segurança** (`duvidas_frequentes`) | ~11s | "Entendo totalmente seu cuidado, tem que desconfiar mesmo. Aqui a gente não pede senha e não cobra nada adiantado pra simular. Tudo é conferido nos canais oficiais do banco antes de você confirmar." |
| **7** | **Solicitação de documentos** (`orientacao_documental`) | ~10s | "Vou te mandar por escrito os documentos que a gente precisa pra conferência. Tira uma foto bem legível ou manda em PDF, e se tiver dificuldade pra achar algum, me chama que te ajudo!" |
| **8** | **Acompanhamento da operação** (`acompanhamento`) | ~8s | "Passando só pra te manter informado! Assim que tiver retorno da sua análise eu já te aviso por aqui. E fica tranquilo, pode olhar tudo no seu tempo." |
| **9** | **Encaminhamento ao Ryan** (`encaminhamento_ryan`) | ~7s | "Beleza, deixei seu atendimento separado aqui pra continuar falando direto com você. Assim que eu conseguir, já te respondo por aqui mesmo, combinado?" |
| **10** | **Agradecimento / Pós-venda** (`pos_venda`) | ~9s | "Deu tudo certo por aqui! Quero te agradecer pela confiança no atendimento. Qualquer dúvida que surgir daqui pra frente, pode me chamar nesse mesmo contato que estou à disposição." |

*(Bônus já suportado na biblioteca: **Tutorial Santander** e **Confirmação de recebimento**, também disponíveis na aba Laboratório de Qualidade.)*

---

## Regras de Segurança Aplicadas pelo Motor
- Áudio **só sai** se estiver **explicitamente aprovado** (`status = "aprovado"`).
- Nunca sai áudio quando o cliente prefere texto, está em `opt_out`, sob intervenção humana, em conversa encerrada, ou em respostas sobre automação/robô/CPF/RG.
- Nunca envia áudio + texto repetindo a mesma mensagem.
- Se não existir gravação compatível para o contexto, o Vez envia texto aprovado automaticamente.
