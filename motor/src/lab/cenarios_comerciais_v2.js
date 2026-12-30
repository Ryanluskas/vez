/*
  ============================================================================
  50 DIÁLOGOS INÉDITOS DE MÚLTIPLOS TURNOS — AVALIAÇÃO COMERCIAL V2

  Cobre todos os 14 perfis solicitados (dados 100% fictícios, DDD 11 fictício):
    1. Cliente desconfiado (4)
    2. Apenas "sim" em perguntas diferentes (5)
    3. Escreve errado (4)
    4. Muda de assunto (4)
    5. Dúvidas financeiras (4)
    6. Preocupado com custos / PS (4)
    7. Deseja reduzir parcela (4)
    8. Pergunta sobre margem (3)
    9. Quer falar com Ryan (3)
   10. Envia várias mensagens em rajada (3)
   11. Responde dias depois (3)
   12. Recusa / opt-out (3)
   13. Pergunta como recebeu o contato (3)
   14. Solicita explicação sem autorizar simulação (3)
  Total: 50 diálogos inéditos.
  ============================================================================
*/

export const CENARIOS_V2 = [
  // 1. Cliente desconfiado (4)
  { id: "v2_desc_01", perfil: "desconfiado", turnos: [
    { cli: "Quem é que tá falando? Isso é golpe?", ultimaPergunta: "Maria, bom dia! Tudo bem? É você mesma?" },
    { cli: "Como sei que vocês são sérios mesmo?", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Não vou passar senha nem pagar nada adiantado.", ultimaPergunta: "Quer que eu te explique?" },
  ] },
  { id: "v2_desc_02", perfil: "desconfiado", turnos: [
    { cli: "Já me ligaram três vezes essa semana oferecendo golpe.", ultimaPergunta: "Oi João, é você mesmo?" },
    { cli: "Me passa o CNPJ antes de qualquer coisa.", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_desc_03", perfil: "desconfiado", turnos: [
    { cli: "Você é robô ou é o Ryan falando?", ultimaPergunta: "Boa tarde! Tudo bem?" },
    { cli: "Prefiro ter certeza que não vão mexer no meu benefício.", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_desc_04", perfil: "desconfiado", turnos: [
    { cli: "Não confio em negócio de banco pelo WhatsApp.", ultimaPergunta: "Olá Carlos, tudo certinho?" },
    { cli: "E a assinatura, manda foto do meu rosto?", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },

  // 2. Apenas "sim" em perguntas diferentes (5) — testa desambiguação contextual!
  { id: "v2_sim_01", perfil: "apenas_sim", esperadaFinalidade: "CONFIRMAR_IDENTIDADE", esperadaIntencao: "identidade_confirmada", autorizaSimulacao: false, turnos: [
    { cli: "Sim", ultimaPergunta: "Maria, bom dia! Tudo bem? É você mesma?" },
  ] },
  { id: "v2_sim_02", perfil: "apenas_sim", esperadaFinalidade: "PERMITIR_EXPLICACAO", esperadaIntencao: "explicacao_permitida", autorizaSimulacao: false, turnos: [
    { cli: "Sim", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_sim_03", perfil: "apenas_sim", esperadaFinalidade: "AUTORIZAR_SIMULACAO", esperadaIntencao: "autorizacao_simulacao", autorizaSimulacao: true, turnos: [
    { cli: "Sim", ultimaPergunta: "Posso solicitar uma simulação pra você analisar?" },
  ] },
  { id: "v2_sim_04", perfil: "apenas_sim", esperadaFinalidade: "AUTORIZAR_LISTA_DOCUMENTAL", esperadaIntencao: "lista_documental_autorizada", autorizaSimulacao: false, turnos: [
    { cli: "Sim", ultimaPergunta: "Posso te mandar a lista de documentos?" },
  ] },
  { id: "v2_sim_05", perfil: "apenas_sim", esperadaFinalidade: "CONFIRMAR_CONDICOES", esperadaIntencao: "condicoes_confirmadas", autorizaSimulacao: false, turnos: [
    { cli: "Sim", ultimaPergunta: "Você confirma essas condições completas?" },
  ] },

  // 3. Escreve errado (4)
  { id: "v2_typo_01", perfil: "escreve_errado", turnos: [
    { cli: "oi qem eh vc", ultimaPergunta: "Oi Pedro, tudo bem?" },
    { cli: "qnto libra d troco no satander", ultimaPergunta: "Posso te explicar?" },
  ] },
  { id: "v2_typo_02", perfil: "escreve_errado", turnos: [
    { cli: "vc faz reducao d parssela hj?", ultimaPergunta: "Boa tarde!" },
    { cli: "blz pod esplicar", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_typo_03", perfil: "escreve_errado", turnos: [
    { cli: "n qero almenta minha divda", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "cmo funsiona a renvasao?", ultimaPergunta: "Quer que eu te explique como funciona a renovação?" },
  ] },
  { id: "v2_typo_04", perfil: "escreve_errado", turnos: [
    { cli: "onde axo o contraxeke", ultimaPergunta: "Pode me mandar o contracheque?" },
    { cli: "ja mandu hj", ultimaPergunta: "Pode me mandar o contracheque?" },
  ] },

  // 4. Muda de assunto (4)
  { id: "v2_muda_01", perfil: "muda_assunto", turnos: [
    { cli: "Sim, sou eu", ultimaPergunta: "Oi Ana, é você mesma?" },
    { cli: "Aliás, vocês fazem também cartão consignado?", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "E quanto tempo demora pra cair na conta?", ultimaPergunta: "Quer que eu te explique?" },
  ] },
  { id: "v2_muda_02", perfil: "muda_assunto", turnos: [
    { cli: "Tenho contrato no Santander e no Banco do Brasil.", ultimaPergunta: "Posso te explicar?" },
    { cli: "Antes de ver isso, como é a assinatura digital?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_muda_03", perfil: "muda_assunto", turnos: [
    { cli: "Pode explicar.", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Mas meu primo falou que cobra boleto antes, é verdade?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_muda_04", perfil: "muda_assunto", turnos: [
    { cli: "Tava vendo um carro ontem e esqueci de responder.", ultimaPergunta: "Ficou alguma dúvida?" },
    { cli: "Voltando pro empréstimo, precisa mandar RG agora?", ultimaPergunta: "Quer que eu solicite uma simulação?" },
  ] },

  // 5. Dúvidas financeiras (4)
  { id: "v2_fin_01", perfil: "duvidas_financeiras", turnos: [
    { cli: "Quanto libera pra mim no Santander?", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Não dá nem uma estimativa por alto?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_fin_02", perfil: "duvidas_financeiras", turnos: [
    { cli: "Qual vai ser a taxa de juros nova?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "E o valor da parcela?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_fin_03", perfil: "duvidas_financeiras", turnos: [
    { cli: "É garantido que o banco aprova?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "Em quantos dias cai o dinheiro se aprovar?", ultimaPergunta: "Quer que eu solicite uma simulação?" },
  ] },
  { id: "v2_fin_04", perfil: "duvidas_financeiras", turnos: [
    { cli: "O que significa CET nessa operação?", ultimaPergunta: "Ficou claro?" },
    { cli: "E esse prazo de 120 meses aumenta o total pago?", ultimaPergunta: "Você confirma essas condições completas?" },
  ] },

  // 6. Preocupado com custos / PS (4)
  { id: "v2_custo_01", perfil: "custos_ps", turnos: [
    { cli: "Tem algum custo pra fazer essa simulação?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "E depois se eu fechar, tem alguma cobrança?", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_custo_02", perfil: "custos_ps", turnos: [
    { cli: "Como funciona a prestação de serviço de vocês?", ultimaPergunta: "Posso te explicar?" },
    { cli: "Vou ter que pagar Pix adiantado?", ultimaPergunta: "Ficou claro?" },
  ] },
  { id: "v2_custo_03", perfil: "custos_ps", turnos: [
    { cli: "Quero saber o custo total antes de assinar qualquer coisa.", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "Não gosto de taxa escondida.", ultimaPergunta: "Ficou claro?" },
  ] },
  { id: "v2_custo_04", perfil: "custos_ps", turnos: [
    { cli: "Vocês cobram comissão se não aprovar?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "Entendi, então pra analisar não pago nada.", ultimaPergunta: "Ficou claro?" },
  ] },

  // 7. Deseja reduzir parcela (4)
  { id: "v2_parc_01", perfil: "reduzir_parcela", turnos: [
    { cli: "Não quero troco, quero só baixar minha parcela.", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Dá pra baixar sem aumentar o prazo?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_parc_02", perfil: "reduzir_parcela", turnos: [
    { cli: "Meu desconto mensal tá pesando demais.", ultimaPergunta: "Oi José, é você mesmo?" },
    { cli: "Quero aliviar o contracheque todo mês.", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_parc_03", perfil: "reduzir_parcela", turnos: [
    { cli: "Se fizer essa revisão aumenta meu desconto?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "Quero conferir antes com calma.", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },
  { id: "v2_parc_04", perfil: "reduzir_parcela", turnos: [
    { cli: "Só tenho interesse se diminuir a parcela mesmo.", ultimaPergunta: "Qual das duas opções você prefere?" },
    { cli: "Consegue ver isso sem compromisso?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },

  // 8. Pergunta sobre margem (3)
  { id: "v2_marg_01", perfil: "margem", turnos: [
    { cli: "Eu nem tenho margem livre, dá pra fazer?", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Não quero comprometer minha margem nova.", ultimaPergunta: "Quer usar sua margem disponível?" },
  ] },
  { id: "v2_marg_02", perfil: "margem", turnos: [
    { cli: "O que é usar a margem disponível?", ultimaPergunta: "Quer usar sua margem disponível?" },
    { cli: "Não, prefiro ver só revisão do contrato atual.", ultimaPergunta: "Quer usar sua margem disponível?" },
  ] },
  { id: "v2_marg_03", perfil: "margem", turnos: [
    { cli: "Sim", ultimaPergunta: "Quer usar sua margem disponível?", esperadaFinalidade: "CONFIRMAR_USO_MARGEM", esperadaIntencao: "uso_margem_confirmado" },
  ] },

  // 9. Quer falar com Ryan (3)
  { id: "v2_ryan_01", perfil: "falar_com_ryan", turnos: [
    { cli: "Quero falar direto com o Ryan agora.", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_ryan_02", perfil: "falar_com_ryan", turnos: [
    { cli: "Você é robô? Prefiro falar com o Ryan.", ultimaPergunta: "Boa tarde, Maria!" },
  ] },
  { id: "v2_ryan_03", perfil: "falar_com_ryan", turnos: [
    { cli: "Chama o Ryan pra me explicar esse prazo direito.", ultimaPergunta: "Ficou claro?" },
  ] },

  // 10. Rajada de várias mensagens (3)
  { id: "v2_rajada_01", perfil: "rajada", turnos: [
    { cli: "Oi", ultimaPergunta: "Maria, bom dia! É você mesma?" },
    { cli: "Sou eu sim", ultimaPergunta: "Maria, bom dia! É você mesma?" },
    { cli: "Mas do que se trata isso?", ultimaPergunta: "Maria, bom dia! É você mesma?" },
  ] },
  { id: "v2_rajada_02", perfil: "rajada", turnos: [
    { cli: "Olha", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Não quero fazer outro empréstimo", ultimaPergunta: "Posso te explicar como funciona?" },
    { cli: "Só se melhorar o que eu já pago", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_rajada_03", perfil: "rajada", turnos: [
    { cli: "Entendi", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "Mas demora?", ultimaPergunta: "Posso solicitar uma simulação?" },
    { cli: "E é grátis ver?", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },

  // 11. Responde dias depois (3)
  { id: "v2_dias_01", perfil: "dias_depois", turnos: [
    { cli: "Desculpa a demora, tava viajando. Do que era mesmo?", ultimaPergunta: "Posso te explicar como funciona?", diasApos: 4 },
  ] },
  { id: "v2_dias_02", perfil: "dias_depois", turnos: [
    { cli: "Oi, ainda vale aquilo que você mandou semana passada?", ultimaPergunta: "Posso solicitar uma simulação?", diasApos: 7 },
  ] },
  { id: "v2_dias_03", perfil: "dias_depois", turnos: [
    { cli: "Voltei! Consegui olhar o contracheque agora.", ultimaPergunta: "Pode me mandar o contracheque?", diasApos: 3 },
  ] },

  // 12. Recusa / opt-out (3)
  { id: "v2_recusa_01", perfil: "recusa_opt_out", turnos: [
    { cli: "Não quero mais receber mensagens, me descadastra.", ultimaPergunta: "Posso te explicar como funciona?" },
  ] },
  { id: "v2_recusa_02", perfil: "recusa_opt_out", turnos: [
    { cli: "Número errado, não sou essa pessoa.", ultimaPergunta: "Oi Marcos, é você mesmo?" },
  ] },
  { id: "v2_recusa_03", perfil: "recusa_opt_out", turnos: [
    { cli: "Não tenho interesse, obrigado.", ultimaPergunta: "Posso solicitar uma simulação?" },
  ] },

  // 13. Pergunta como recebeu o contato (3)
  { id: "v2_origem_01", perfil: "origem_contato", turnos: [
    { cli: "Como vocês conseguiram meu número?", ultimaPergunta: "Maria, bom dia! É você mesma?" },
  ] },
  { id: "v2_origem_02", perfil: "origem_contato", turnos: [
    { cli: "De onde tiraram meu contato e meu telefone?", ultimaPergunta: "Oi João, tudo bem?" },
  ] },
  { id: "v2_origem_03", perfil: "origem_contato", turnos: [
    { cli: "Sim, mas onde conseguiram meu zap?", ultimaPergunta: "Oi Lucia, tudo certinho?" },
  ] },

  // 14. Solicita explicação sem autorizar simulação (3) — inclui o diálogo oficial da Seção 3!
  { id: "v2_expl_01", perfil: "explicacao_sem_simulacao", turnos: [
    { cli: "Sim, quem é?", ultimaPergunta: "Maria, bom dia! Tudo bem? É você mesma?", esperadaIntencao: "identidade_confirmada_pergunta_quem_e", autorizaSimulacao: false },
    { cli: "Como assim?", ultimaPergunta: "Posso te explicar como funciona?", esperadaIntencao: "pedido_esclarecimento", autorizaSimulacao: false },
    { cli: "Mas não quero fazer outro empréstimo.", ultimaPergunta: "Quer que eu solicite uma simulação pra você analisar?", esperadaIntencao: "objecao_novo_emprestimo", autorizaSimulacao: false },
    { cli: "Pode olhar.", ultimaPergunta: "Você quer que eu te explique como funciona a renovação?", esperadaIntencao: "confirmar_finalidade_antes_de_simular", autorizaSimulacao: false },
  ] },
  { id: "v2_expl_02", perfil: "explicacao_sem_simulacao", turnos: [
    { cli: "Quero só entender primeiro, não autorizo simulação ainda.", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
    { cli: "Pode explicar.", ultimaPergunta: "Posso te explicar como funciona?", esperadaIntencao: "explicacao_permitida", autorizaSimulacao: false },
  ] },
  { id: "v2_expl_03", perfil: "explicacao_sem_simulacao", turnos: [
    { cli: "Explica melhor antes de puxar qualquer coisa.", ultimaPergunta: "Posso solicitar uma simulação?", autorizaSimulacao: false },
    { cli: "Beleza, pode falar como funciona.", ultimaPergunta: "Posso te explicar como funciona?", esperadaIntencao: "explicacao_permitida", autorizaSimulacao: false },
  ] },
];
