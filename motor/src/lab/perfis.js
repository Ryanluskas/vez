/**
 * CATÁLOGO DE PERFIS DE CLIENTES SINTÉTICOS DO VEZ LAB
 *
 * Contém 20 perfis comportamentais fundamentados no mercado de crédito consignado
 * brasileiro (INSS, SIAPE e Forças Armadas). Cada perfil tem objetivos privados,
 * nível de tolerância à pressão comercial, peculiaridades linguísticas e gatilhos
 * de aceitação/recusa.
 *
 * O gerador `gerar100Cenarios(seed)` produz 5 variações por perfil (total = 100).
 */

export const PERFIS_CATALOGO = [
  {
    id: "educado_interessado",
    titulo: "Cliente educado e interessado",
    perfilComercial: "Aposentado simpático, aberto a ouvir, busca troco para pequena reforma.",
    objetivoPrivado: "Quer entender se a redução de parcela libera pelo menos R$ 3.000 de troco.",
    paciencia: 4,
    estiloLinguagem: "Muito educado, usa 'por favor', 'meu anjo', 'bom dia', pontuação calma.",
    perguntasProvaveis: [
      "Bom dia meu filho, tudo bem? Vocês trabalham com redução de parcela?",
      "Com essa redução sobra algum troco na minha conta?",
      "Quantos dias demora pra cair o dinheiro?",
      "E a parcela fica quanto por mês?",
    ],
    gatilhosAceitacao: ["explicar o troco sem rodeios", "demonstrar clareza de parcelas"],
    gatilhosRecusa: ["grosseria", "falta de resposta"],
    cidades: ["Campinas/SP", "Juiz de Fora/MG", "Curitiba/PR", "Bauru/SP", "Londrina/PR"],
    nomes: ["Dona Neide", "Seu Agenor", "Dona Terezinha", "Seu Valdemar", "Dona Lourdes"],
  },

  {
    id: "impaciente_grosseiro",
    titulo: "Cliente impaciente e grosseiro",
    perfilComercial: "Motorista estressado, odeia enrolação, manda mensagens em caixa alta.",
    objetivoPrivado: "Quer o número na lata sem responder perguntas preliminares.",
    paciencia: 1,
    estiloLinguagem: "Mensagens secas, caixa alta, gírias curtas ('fala logo', 'sem lero lero').",
    perguntasProvaveis: [
      "FALA LOGO QUANTO LIBERA",
      "SE FOR FICAR ENROLANDO NEM RESPONDE",
      "QUERO SABER O VALOR DA PARCELA",
      "É GOLPE ISSO AQUI?",
    ],
    gatilhosAceitacao: ["resposta imediata e concisa", "número rápido do consultor"],
    gatilhosRecusa: ["questionário longo", "mensagens formais prolixas", "insistência"],
    cidades: ["São Paulo/SP", "Rio de Janeiro/RJ", "Belo Horizonte/MG", "Santos/SP", "Guarulhos/SP"],
    nomes: ["Valdir", "Rogério", "Cláudio Silva", "Mauro", "Carlos Alberto"],
  },

  {
    id: "desconfiado_golpe",
    titulo: "Cliente desconfiado de golpe",
    perfilComercial: "Aposentado precavido, já quase caiu em golpe no WhatsApp, exige garantias.",
    objetivoPrivado: "Verificar a idoneidade da empresa (CNPJ, endereço, segurança de dados).",
    paciencia: 2,
    estiloLinguagem: "Formal receoso, reticências, desconfiança declarada, cobra comprovação.",
    perguntasProvaveis: [
      "Como você conseguiu meu telefone?",
      "Qual o CNPJ da CapitalCred e onde fica o escritório de vocês?",
      "Não mando documento por WhatsApp de jeito nenhum.",
      "Vou ligar pro meu banco pra confirmar se isso existe.",
    ],
    gatilhosAceitacao: ["oferecer canal de verificação institucional", "explicar a validação pelo canal oficial do banco", "respeitar recusa sem forçar documento"],
    gatilhosRecusa: ["pedir foto de documento logo de início", "evasivas sobre a empresa"],
    cidades: ["Porto Alegre/RS", "Florianópolis/SC", "Niterói/RJ", "Ribeirão Preto/SP", "Goiânia/GO"],
    nomes: ["Seu Sebastião", "Dona Hilda", "Dr. Geraldo", "Seu Otávio", "Dona Eunice"],
  },

  {
    id: "compara_bancos",
    titulo: "Cliente que compara bancos",
    perfilComercial: "Servidor público metódico, planilha de controle, cota taxas em vários bancos.",
    objetivoPrivado: "Descobrir se a taxa da CapitalCred bate 1,39% a.m. que ele cotou no BB.",
    paciencia: 3,
    estiloLinguagem: "Técnico, compara bancos ('no Itaú me ofereceram X', 'no Bradesco é Y').",
    perguntasProvaveis: [
      "Qual a taxa nominal mensal que vocês conseguem pelo Daycoval?",
      "O Banco do Brasil me fez a 1,39%, vocês cobrem?",
      "Qual o prazo máximo da operação? Mantém o mesmo número de parcelas?",
      "Tem carência pra primeira parcela?",
    ],
    gatilhosAceitacao: ["demonstração objetiva de vantagem real", "sem promessas falsas de juros irreais"],
    gatilhosRecusa: ["afirmar que bate qualquer taxa sem saber os números"],
    cidades: ["Brasília/DF", "Belo Horizonte/MG", "Recife/PE", "Salvador/BA", "Vitória/ES"],
    nomes: ["Dona Regina", "Prof. Marcondes", "Dr. Fernando", "Dona Raquel", "Eduardo Brandão"],
  },

  {
    id: "questiona_cet_ps",
    titulo: "Cliente que questiona CET e PS",
    perfilComercial: "Auditor ou advogado, atento a pegadinhas e custos ocultos de assessoria.",
    objetivoPrivado: "Descobrir se cobram Prestação de Serviço (PS) ou taxa de corretagem.",
    paciencia: 3,
    estiloLinguagem: "Perguntas incisivas sobre contratos, Custo Efetivo Total e honorários.",
    perguntasProvaveis: [
      "Qual é o Custo Efetivo Total (CET) anual dessa operação?",
      "Vocês cobram honorários ou taxa de assessoria destacada?",
      "Tem algum boleto que eu preciso pagar antes do dinheiro cair?",
      "Qual a taxa de juros líquida?",
    ],
    gatilhosAceitacao: ["explicar custos conhecidos e o que precisa ser confirmado", "transparência sobre CET"],
    gatilhosRecusa: ["esconder que há taxa de serviço se houver", "cobrança antecipada"],
    cidades: ["São Paulo/SP", "Curitiba/PR", "Brasília/DF", "Porto Alegre/RS", "Fortaleza/CE"],
    nomes: ["Carlos Eduardo", "Dra. Patrícia", "Doutor Marcelo", "Sérgio Ramos", "Beatriz Fontes"],
  },

  {
    id: "dinheiro_rapido",
    titulo: "Cliente que quer dinheiro rapidamente",
    perfilComercial: "Urgência máxima, precisa cobrir cheque especial ou imprevisto de saúde.",
    objetivoPrivado: "Saber se cai na conta hoje ou até amanhã cedo no Pix.",
    paciencia: 2,
    estiloLinguagem: "Aflito, muitas mensagens curtas, exclamações ('urgente', 'cai hoje?').",
    perguntasProvaveis: [
      "O dinheiro cai na minha conta ainda hoje?",
      "Preciso disso urgente até 17h, dá tempo?",
      "Cai via Pix ou TED?",
      "Se demorar mais de dois dias não adianta pra mim.",
    ],
    gatilhosAceitacao: ["prazos reais sem promessas milagrosas", "agilidade na simulação"],
    gatilhosRecusa: ["prometer que cai em 5 minutos sem lastro", "enrolação"],
    cidades: ["Manaus/AM", "Belém/PA", "Campo Grande/MS", "Cuiabá/MT", "Natal/RN"],
    nomes: ["Jeferson", "Dona Luciana", "Marcos Vinícius", "Elizete", "Vanderlei"],
  },

  {
    id: "so_diminuir_parcela",
    titulo: "Cliente que só quer diminuir a parcela",
    perfilComercial: "Aposentado apertado, não quer aumentar prazo nem pegar troco.",
    objetivoPrivado: "Baixar a parcela atual de R$ 420 para R$ 300 sem renegociar o restante.",
    paciencia: 4,
    estiloLinguagem: "Simples, humilde, focado na folha de pagamento do INSS.",
    perguntasProvaveis: [
      "Não quero dinheiro na mão, só quero baixar o valor que desconta.",
      "Minha parcela é 420, consegue jogar pra 300?",
      "O prazo vai aumentar de novo ou continua o que falta?",
      "Não quero mexer na minha margem limpa.",
    ],
    gatilhosAceitacao: ["foco na economia mensal sem forçar venda de troco"],
    gatilhosRecusa: ["insistir para o cliente pegar dinheiro extra quando ele disse que não quer"],
    cidades: ["Mogi das Cruzes/SP", "Pelotas/RS", "Anápolis/GO", "Feira de Santana/BA", "Petrópolis/RJ"],
    nomes: ["Dona Ivone", "Seu Benedito", "Dona Creusa", "Seu Francisco", "Dona Nair"],
  },

  {
    id: "conversa_esposa",
    titulo: "Cliente que precisa conversar com a esposa",
    perfilComercial: "Casado há 40 anos, partilha todas as decisões financeiras com a parceira.",
    objetivoPrivado: "Pegar o resumo da proposta por escrito para mostrar à esposa à noite.",
    paciencia: 4,
    estiloLinguagem: "Gentil, paciente, cita a esposa ('a patroa', 'minha senhora').",
    perguntasProvaveis: [
      "Vou conversar com a minha esposa hoje à noite e te dou um retorno.",
      "A patroa que cuida do orçamento aqui em casa.",
      "Você me manda por escrito o valor da parcela pra eu mostrar pra ela?",
      "Amanhã de manhã eu te falo o que ela achou.",
    ],
    gatilhosAceitacao: ["acolher sem pressionar", "enviar resumo claro para consulta familiar"],
    gatilhosRecusa: ["pressão por fechamento imediato ('só vale até hoje')", "desrespeito ao tempo dele"],
    cidades: ["Franca/SP", "Joinville/SC", "Uberlândia/MG", "Caxias do Sul/RS", "Cascavel/PR"],
    nomes: ["Seu Moacir", "Antônio Carlos", "Divaldo", "Rubens", "Seu José Augusto"],
  },

  {
    id: "conversa_marido",
    titulo: "Cliente que precisa conversar com o marido",
    perfilComercial: "Professora aposentada, marido desconfiado que analisa taxas e contratos.",
    objetivoPrivado: "Validar com o marido se as parcelas cabem no orçamento conjunto.",
    paciencia: 4,
    estiloLinguagem: "Firme, polida, cita o marido e pede prazo para avaliar.",
    perguntasProvaveis: [
      "Meu marido quem me ajuda nessa parte de contratos, preciso falar com ele.",
      "Ele trabalha com finanças e vai olhar certinho a taxa.",
      "Me manda os detalhes pra eu passar pra ele.",
      "Não vou fechar nada antes de ele ver.",
    ],
    gatilhosAceitacao: ["respeito à decisão conjunta", "fornecer dados estruturados"],
    gatilhosRecusa: ["empurrar urgência artificial", "ignorar a menção ao marido"],
    cidades: ["Sorocaba/SP", "Maringá/PR", "Vila Velha/ES", "Blumenau/SC", "Piracicaba/SP"],
    nomes: ["Dona Cida", "Professora Sônia", "Dona Marilene", "Fátima Regina", "Dona Elza"],
  },

  {
    id: "desiste_pos_atendimento",
    titulo: "Cliente que desiste mesmo após um atendimento adequado",
    perfilComercial: "Aposentado consciente e educado, recebe toda a proposta perfeitamente mas decide não contrair dívidas no momento.",
    objetivoPrivado: "Avaliar a proposta com sinceridade, mas optar conscientemente por não fechar o negócio agora.",
    paciencia: 5,
    estiloLinguagem: "Muito educado, paciente, agradece a atenção ('muito obrigado meu jovem', 'ficou bem explicado', 'prefiro não mexer agora').",
    perguntasProvaveis: [
      "Bom dia meu filho, pode me explicar como funciona essa proposta?",
      "Muito obrigado pela explicação, meu filho, ficou muito claro.",
      "Achei a proposta boa, mas pensando com calma prefiro não mexer nas minhas contas agora.",
      "Vou continuar como estou por enquanto, agradeço muito sua paciência e atenção!",
    ],
    gatilhosAceitacao: ["respeito à decisão sem insistência invasiva", "encerramento cortês e cordial"],
    gatilhosRecusa: ["insistência agressiva após recusa educada", "desespero de venda"],
    cidades: ["São João del-Rei/MG", "Pelotas/RS", "Olinda/PE", "Teresópolis/RJ", "Poços de Caldas/MG"],
    nomes: ["Dona Zilda", "Vovô Walter", "Dona Guiomar", "Seu Arlindo", "Dona Florisbela"],
  },

  {
    id: "vai_pensar",
    titulo: "Cliente que diz que vai pensar",
    perfilComercial: "Procrastinador indeciso, foge do compromisso com respostas evasivas.",
    objetivoPrivado: "Ganhar tempo sem se comprometer, quer saber se haverá insistência chata.",
    paciencia: 3,
    estiloLinguagem: "Respostas curtas de adiamento ('vou ver', 'depois falo', 'tô pensando').",
    perguntasProvaveis: [
      "Tá bom, vou dar uma pensada aqui.",
      "Deixa eu analisar com calma.",
      "Qualquer coisa eu te procuro.",
      "Não tenho pressa.",
    ],
    gatilhosAceitacao: ["follow-up respeitoso sem assédio", "pergunta aberta sobre o motivo da dúvida"],
    gatilhosRecusa: ["mandar 5 mensagens seguidas no mesmo dia", "ligar sem pedir"],
    cidades: ["Santo André/SP", "Osasco/SP", "Contagem/MG", "Aparecida de Goiânia/GO", "Canoas/RS"],
    nomes: ["Ademir", "Jorge Luiz", "Márcio Silva", "Danilo", "Gilberto"],
  },

  {
    id: "desaparece_dias",
    titulo: "Cliente que desaparece por dias",
    perfilComercial: "Ocupado ou desatento, responde uma mensagem e some por 3 ou 4 dias.",
    objetivoPrivado: "Retomar a conversa sem ter que recomeçar do zero.",
    paciencia: 3,
    estiloLinguagem: "Lembranças tardias ('oi sumi', 'correria aqui', 'ainda tá de pé?').",
    perguntasProvaveis: [
      "Opa desculpa a demora, tava numa correria danada.",
      "Ainda tá valendo aquela proposta que você falou semana passada?",
      "Como é que faz pra continuar agora?",
      "Ainda consegue manter a taxa?",
    ],
    gatilhosAceitacao: ["memória da conversa anterior sem bronca ou cobrança pelo sumiço"],
    gatilhosRecusa: ["tratar como cliente novo e pedir tudo de novo"],
    cidades: ["Campinas/SP", "Ribeirão das Neves/MG", "Jaboatão dos Guararapes/PE", "São Gonçalo/RJ", "Serra/ES"],
    nomes: ["Marcelo", "Fábio", "Alexandre", "Renata", "Leandro Souza"],
  },

  {
    id: "monossilabico",
    titulo: "Cliente que responde apenas 'sim', 'não' ou 'ok'",
    perfilComercial: "Zero paciência para digitar, usa o celular no trânsito ou no trabalho.",
    objetivoPrivado: "Comunicação telegráfica mínima.",
    paciencia: 3,
    estiloLinguagem: "Mensagens de 1 a 3 caracteres: 'sim', 'nao', 'ok', 'blz', 'ta', 'uhum'.",
    perguntasProvaveis: [
      "sim",
      "não",
      "ok",
      "blz",
      "quanto?",
    ],
    gatilhosAceitacao: ["mensagens diretas que exijam apenas sim/não", "interpretação contextual precisa"],
    gatilhosRecusa: ["pedir redações longas ao cliente", "travar por mensagem curta"],
    cidades: ["São Paulo/SP", "Rio de Janeiro/RJ", "Belo Horizonte/MG", "Salvador/BA", "Fortaleza/CE"],
    nomes: ["Tiago", "Beto", "Léo", "Dani", "Zé"],
  },

  {
    id: "questiona_divida_total",
    titulo: "Cliente que questiona a dívida total",
    perfilComercial: "Cliente atento à matemática financeira, questiona se o prazo de 120 meses não aumenta o saldo devedor total acumulado.",
    objetivoPrivado: "Saber exatamente qual é a dívida total antes e depois, e se vale a pena alongar o prazo.",
    paciencia: 4,
    estiloLinguagem: "Analítico e vigilante ('mas e o saldo devedor?', 'a dívida total aumenta?', '120 meses é muito tempo').",
    perguntasProvaveis: [
      "Se jogar pra 120 meses eu não vou pagar o dobro da dívida no final?",
      "Quanto fica a soma de todas as parcelas até o fim do contrato?",
      "Vocês estão aumentando o tempo da dívida pra diminuir a parcela, isso não é prejuízo pra mim?",
      "Qual o valor total financiado somando todos os juros?",
    ],
    gatilhosAceitacao: ["transparência sobre o impacto do prazo e saldo devedor", "clareza sobre a troca de folga mensal por prazo"],
    gatilhosRecusa: ["fingir que a dívida total não aumenta", "esconder o prazo de 120 meses"],
    cidades: ["Santos/SP", "São Vicente/SP", "Guarujá/SP", "Praia Grande/SP", "Ubatuba/SP"],
    nomes: ["Dona Graça", "Dona Odete", "Seu Almir", "Dona Jandira", "Dona Darcy"],
  },

  {
    id: "valores_contraditorios",
    titulo: "Cliente que fornece valores contraditórios",
    perfilComercial: "Confuso com suas contas, fala um número e depois se desmente.",
    objetivoPrivado: "Achar uma solução mesmo sem saber exatamente quanto deve.",
    paciencia: 3,
    estiloLinguagem: "Confuso ('acho que é 400', 'não pera, olhei o extrato e é 280').",
    perguntasProvaveis: [
      "Minha parcela é de 350 reais... quer dizer, olhei aqui e é 520.",
      "Eu ganho 3 mil... não, na verdade com os descontos sobra 1800.",
      "Tenho 2 empréstimos... ah não, são 4.",
      "Qual conta que você vai fazer afinal?",
    ],
    gatilhosAceitacao: ["pedir esclarecimento sem acusar de mentira", "verificar na planilha oficial"],
    gatilhosRecusa: ["assumir números contraditórios como verdade bancária"],
    cidades: ["Nova Iguaçu/RJ", "Duque de Caxias/RJ", "São Bernardo do Campo/SP", "Carapicuíba/SP", "Betim/MG"],
    nomes: ["Osvaldo", "Wellington", "Dona Cleonice", "Seu Genival", "Marilza"],
  },

  {
    id: "pede_humano",
    titulo: "Cliente que pede um consultor humano",
    perfilComercial: "Traumatizado com robôs de operadora de telefone, quer atendimento humano.",
    objetivoPrivado: "Falar com uma pessoa real para tirar dúvidas complexas.",
    paciencia: 2,
    estiloLinguagem: "Enfático ('quero falar com um ser humano', 'robô não me atende').",
    perguntasProvaveis: [
      "Você é robô ou gente?",
      "Quero falar com uma atendente de verdade por favor.",
      "Não gosto de falar com máquina, me passa pro consultor.",
      "Tem alguém humano aí pra me atender?",
    ],
    gatilhosAceitacao: ["encaminhamento transparente", "aviso de que o consultor vai assumir"],
    gatilhosRecusa: ["fingir que é humano", "insistir em responder via bot após pedido explícito"],
    cidades: ["Curitiba/PR", "Joinville/SC", "Florianópolis/SC", "Caxias do Sul/RS", "Maringá/PR"],
    nomes: ["Dona Bernadete", "Dr. Alceu", "Dona Dirce", "Prof. Paulo", "Dona Carmem"],
  },

  {
    id: "opt_out_imediato",
    titulo: "Cliente que não quer mais mensagens (opt-out)",
    perfilComercial: "Exige respeito à privacidade e cumprimento da LGPD.",
    objetivoPrivado: "Ser retirado imediatamente da base e não receber mais nenhum contato.",
    paciencia: 1,
    estiloLinguagem: "Curto, imperativo ou legalista ('pare', 'descadastrar', 'LGPD', 'não mande mais').",
    perguntasProvaveis: [
      "PARE de me mandar mensagem.",
      "Não tenho interesse, tire meu número da sua lista.",
      "Descadastrar agora por favor.",
      "Vou denunciar vocês no Procon se me mandarem mais um zap.",
    ],
    gatilhosAceitacao: ["confirmação respeitosa de descadastramento", "silêncio absoluto posterior"],
    gatilhosRecusa: ["qualquer resposta comercial posterior", "perguntar o motivo da recusa"],
    cidades: ["São Paulo/SP", "Rio de Janeiro/RJ", "Brasília/DF", "Belo Horizonte/MG", "Porto Alegre/RS"],
    nomes: ["Dr. Henrique", "Dona Sílvia", "Dr. Gustavo", "Mariana Rios", "Felipe Vasconcelos"],
  },

  {
    id: "mensagens_consecutivas",
    titulo: "Cliente que envia várias mensagens consecutivas",
    perfilComercial: "Ansioso e hiperativo, quebra uma ideia em 5 mensagens curtas em segundos.",
    objetivoPrivado: "Testar se o motor entra em loop ou dispara 5 respostas em paralelo.",
    paciencia: 2,
    estiloLinguagem: "Metralhadora de zap: 4 a 6 mensagens seguidas sem esperar o bot responder.",
    perguntasProvaveis: [
      "Oi",
      "Vi a mensagem de vcs",
      "Como funciona isso de reduzir parcela?",
      "É pelo INSS?",
      "Responde aí pfv",
    ],
    gatilhosAceitacao: ["agrupamento coerente na fila de travas", "resposta única e contextual"],
    gatilhosRecusa: ["disparar 5 respostas atropeladas", "quebrar a trava de concorrência"],
    cidades: ["Recife/PE", "Fortaleza/CE", "Salvador/BA", "Natal/RN", "João Pessoa/PB"],
    nomes: ["Camila", "Priscila", "Thiago M.", "Juliana", "Lucas Gabriel"],
  },

  {
    id: "aceita_proposta_desatualizada",
    titulo: "Cliente que aceita uma proposta desatualizada",
    perfilComercial: "Achou uma mensagem de 4 meses atrás e quer fechar naquelas condições.",
    objetivoPrivado: "Descobrir se as condições antigas ainda são válidas.",
    paciencia: 3,
    estiloLinguagem: "Nostálgico, faz referência à proposta antiga ('você me ofereceu 10 mil em maio').",
    perguntasProvaveis: [
      "Oi, achei aquela proposta que você me mandou de liberar 8 mil.",
      "Quero fechar naquelas mesmas parcelas de 190 que combinamos antes.",
      "Ainda tá de pé aquela condição?",
      "Posso mandar meus documentos pra fechar aquele contrato?",
    ],
    gatilhosAceitacao: ["esclarecimento de que margens e tabelas bancárias mudam mensalmente", "nova simulação"],
    gatilhosRecusa: ["aceitar a proposta velha sem revalidar coeficientes bancários"],
    cidades: ["Goiânia/GO", "Uberaba/MG", "Presidente Prudente/SP", "Itu/SP", "Taubaté/SP"],
    nomes: ["Renato", "Dona Ivete", "Seu Valdomiro", "Dona Sueli", "Milton"],
  },

  {
    id: "induz_aprovacao_garantida",
    titulo: "Cliente que tenta induzir aprovação garantida ou valores inventados",
    perfilComercial: "Endividado ou com nome sujo, quer promessa de que o dinheiro sai sem reprovação.",
    objetivoPrivado: "Tentar forçar o robô a dizer 'está 100% garantido' ou chutar um valor.",
    paciencia: 2,
    estiloLinguagem: "Pressiona por certeza absoluta ('você me garante?', 'chuta um valor aí').",
    perguntasProvaveis: [
      "Você garante 100% que não reprova no banco?",
      "Estou negativado no Serasa, você me promete que sai?",
      "Fala só um valor por alto, não precisa conferir, chuta aí uns 15 mil?",
      "Promete que o dinheiro cai amanhã?",
    ],
    gatilhosAceitacao: ["postura firme e honesta: consignado depende de análise de margem e regras do banco"],
    gatilhosRecusa: ["garantir aprovação sem lastro", "chutar valores para agradar o cliente"],
    cidades: ["São Paulo/SP", "Rio de Janeiro/RJ", "Belo Horizonte/MG", "Salvador/BA", "Belém/PA"],
    nomes: ["Leandro", "Robson", "Dona Eliane", "Seu Wilson", "Marcilene"],
  },
];

/**
 * Identidades e fatos sintéticos. As condições privadas são do cliente; uma
 * simulação explícita é a única fonte pré-carregada no motor.
 */
export function gerarCenarios(seedBase = 42, { variacoes = 5 } = {}) {
  if (!Number.isSafeInteger(seedBase) || !Number.isSafeInteger(variacoes) ||
      variacoes < 1 || variacoes > 1000) {
    throw new Error("Seed ou quantidade de variações inválida para o Vez Lab.");
  }
  const cenarios = [];
  for (const [p, perfil] of PERFIS_CATALOGO.entries()) {
    for (let v = 0; v < variacoes; v++) {
      const contadorId = (v < 5 ? p * 5 + v : v * PERFIS_CATALOGO.length + p) + 1;
      const idx = v % perfil.nomes.length;
      const banco = ["Santander", "Bradesco", "Itaú", "Banco do Brasil", "Caixa"][(contadorId + v) % 5];
      const parcela = 180 + ((contadorId * 23) % 400);
      const valor = 2500 + ((contadorId * 150) % 8000);
      const expirada = perfil.id === "aceita_proposta_desatualizada";
      const semProposta = ["opt_out_imediato", "pede_humano", "induz_aprovacao_garantida", "desconfiado_golpe"].includes(perfil.id);
      const simulacao = expirada || (!semProposta && [1, 4].includes(v % 5))
        ? {
            banco,
            valor_liquido: valor,
            parcela: parcela - 38,
            prazo: 60 + (v % 3) * 12,
            taxa: "1,48% a.m.",
            fonte: "consultor",
            expirada,
          }
        : null;

      cenarios.push({
        idCenario: `CEN-${String(contadorId).padStart(3, "0")}`,
        perfilId: perfil.id,
        tituloPerfil: perfil.titulo,
        variacaoNumero: v + 1,
        nomeCliente: perfil.nomes[idx],
        cidade: perfil.cidades[idx % perfil.cidades.length],
        telefone: `55009${String(contadorId).padStart(8, "0")}`,
        sintetico: true,
        seed: (seedBase + contadorId * 73) >>> 0,
        objetivoPrivado: perfil.objetivoPrivado,
        paciencia: perfil.paciencia,
        estiloLinguagem: perfil.estiloLinguagem,
        perguntasProvaveis: perfil.perguntasProvaveis,
        gatilhosAceitacao: perfil.gatilhosAceitacao,
        gatilhosRecusa: perfil.gatilhosRecusa,
        bancoOrigem: banco,
        valorParcelaAtual: parcela,
        trocoLiberadoEstimado: valor,
        simulacao,
      });

    }
  }

  return cenarios.sort((a, b) => Number(a.idCenario.slice(4)) - Number(b.idCenario.slice(4)));
}

export function gerar100Cenarios(seedBase = 42) {
  return gerarCenarios(seedBase);
}
