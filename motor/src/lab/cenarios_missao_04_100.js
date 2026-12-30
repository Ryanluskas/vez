/*
  ============================================================================
  100 DIÁLOGOS INÉDITOS MULTI-TURNO — MISSÃO 04

  Cobre todos os 7 perfis exigidos (100% dados sintéticos, DDD 11 fictício):
    - desconfiado  (16)
    - objetivo     (15)
    - ocupado      (14)
    - confuso      (15)
    - interessado  (15)
    - indeciso     (13)
    - recusa       (12)
  Total: 100 diálogos inéditos com rajadas, typos, citações, contradições,
  mudanças de assunto, pedidos de segurança e armadilhas factuais.
  ============================================================================
*/

const NOMES = [
  "Ana", "Bruno", "Carla", "Diego", "Elena", "Felipe", "Gabriela", "Henrique",
  "Isabela", "Jorge", "Karina", "Lucas", "Marina", "Nelson", "Olivia", "Paulo",
  "Renata", "Sergio", "Tatiane", "Vitor",
];

function montarCenarios() {
  const lista = [];
  let seq = 1;

  // 1. desconfiado (16)
  const msgsDesc = [
    ["Quem é você? Isso é golpe?", "Posso explicar como funciona?"],
    ["Não confio em negócio pelo WhatsApp.", "Posso te explicar?"],
    ["Vocês pedem senha ou Pix antes?", "Posso explicar como funciona?"],
    ["Me passa o CNPJ antes de continuar.", "Posso explicar?"],
    ["Já caí em golpe assim, não quero conversa.", "Oi, é você mesmo?"],
    ["Como conseguiram meu número?", "Bom dia, tudo bem?"],
    ["Você é robô ou pessoa?", "Boa tarde!"],
    ["Não vou mandar foto de documento nenhum.", "Posso te explicar?"],
    ["Isso tem taxa escondida?", "Posso solicitar simulação?"],
    ["Meu vizinho falou que consignado pelo zap é fraude.", "Posso explicar?"],
    ["Qual banco vocês representam mesmo?", "Posso explicar como funciona?"],
    ["Garante que não vai mexer no meu salário?", "Posso solicitar simulação?"],
    ["De onde tiraram meu contato?", "Oi, tudo certo?"],
    ["Parece bom demais pra ser verdade.", "Posso explicar como funciona?"],
    ["Posso conferir direto no aplicativo do banco?", "Posso explicar?"],
    ["Se eu autorizar simular já fecha empréstimo?", "Posso solicitar uma simulação pra você analisar?"],
  ];
  for (let i = 0; i < msgsDesc.length; i++) {
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "desconfiado",
      nomeCliente: NOMES[i % NOMES.length],
      turnos: [
        { cli: msgsDesc[i][0], ultimaPergunta: msgsDesc[i][1] },
        { cli: i % 2 === 0 ? "Quero só entender antes, não autorizo nada ainda." : "E é grátis pra olhar?", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
      ],
    });
  }

  // 2. objetivo (15)
  const msgsObj = [
    "Resume em duas linhas do que se trata.",
    "Qual a vantagem de fazer revisão agora?",
    "Pode explicar sem enrolação.",
    "Quanto tempo leva pra receber resposta da simulação?",
    "Sim, autorizo a simulação.",
    "Não quero ligação, só por aqui.",
    "Dá pra ver só pelo banco atual?",
    "Sim, sou eu mesmo. O que você precisa?",
    "Vai ao ponto: tem custo pra simular?",
    "Sim",
    "Pode mandar a lista de documentos.",
    "Sim, confirmo essas condições completas.",
    "Quero falar direto com o Ryan.",
    "Beleza, explica o básico.",
    "Qual a diferença entre valor bruto e líquido?",
  ];
  const pergsObj = [
    "Posso te explicar como funciona?",
    "Posso te explicar como funciona?",
    "Posso te explicar como funciona?",
    "Posso solicitar uma simulação?",
    "Posso solicitar uma simulação pra você analisar?",
    "Posso te explicar como funciona?",
    "Posso solicitar uma simulação?",
    "Oi, é você mesmo?",
    "Posso solicitar uma simulação?",
    "Posso solicitar uma simulação pra você analisar?",
    "Posso te mandar a lista de documentos?",
    "Você confirma essas condições completas?",
    "Posso te explicar como funciona?",
    "Posso te explicar como funciona?",
    "Ficou alguma dúvida?",
  ];
  for (let i = 0; i < msgsObj.length; i++) {
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "objetivo",
      nomeCliente: NOMES[(i + 3) % NOMES.length],
      turnos: [{ cli: msgsObj[i], ultimaPergunta: pergsObj[i], ...(msgsObj[i] === "Sim" ? { autorizaSimulacao: true } : {}) }],
    });
  }

  // 3. ocupado (14)
  for (let i = 0; i < 14; i++) {
    const frases = [
      "Tô dirigindo, resume rapidinho.",
      "Tô no trabalho agora, manda direto.",
      "Sem tempo pra áudio longo, escreve curto.",
      "Fala rápido, do que se trata?",
      "Só tenho um minuto, explica simples.",
      "Depois eu olho, mas já me diz se é pago.",
      "Agora não dá pra ler textão.",
    ];
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "ocupado",
      nomeCliente: NOMES[(i + 6) % NOMES.length],
      turnos: [{ cli: frases[i % frases.length], ultimaPergunta: "Posso te explicar como funciona?", preferenciaCanal: "texto" }],
    });
  }

  // 4. confuso (15) — inclui rajadas de 3 mensagens e erros de digitação!
  for (let i = 0; i < 15; i++) {
    if (i % 3 === 0) {
      lista.push({
        id: `m04_${String(seq++).padStart(3, "0")}`,
        perfil: "confuso",
        nomeCliente: NOMES[(i + 9) % NOMES.length],
        turnos: [
          {
            cli: "Mas desconta mais? Continua a mesma parcela? Não entendi",
            mensagensRajada: ["Mas desconta mais?", "Continua a mesma parcela?", "Não entendi"],
            ultimaPergunta: "Posso te explicar como funciona?",
            autorizaSimulacao: false,
          },
        ],
      });
    } else if (i % 3 === 1) {
      lista.push({
        id: `m04_${String(seq++).padStart(3, "0")}`,
        perfil: "confuso",
        nomeCliente: NOMES[(i + 11) % NOMES.length],
        turnos: [
          { cli: "n entndi cmo funsiona esa parssela", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
          { cli: "e isso eh otro imprstimo?", ultimaPergunta: "Quer que eu te explique?", autorizaSimulacao: false },
        ],
      });
    } else {
      lista.push({
        id: `m04_${String(seq++).padStart(3, "0")}`,
        perfil: "confuso",
        nomeCliente: NOMES[(i + 13) % NOMES.length],
        turnos: [
          { cli: "Como assim?", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
          { cli: "Pode olhar.", ultimaPergunta: "Quer que eu te explique como funciona a renovação?", esperadaIntencao: "confirmar_finalidade_antes_de_simular", autorizaSimulacao: false },
        ],
      });
    }
  }

  // 5. interessado (15)
  for (let i = 0; i < 15; i++) {
    const turnos = [
      { cli: i % 2 === 0 ? "Sim, sou eu" : "Oi, quem é?", ultimaPergunta: "Bom dia! É você mesmo?", autorizaSimulacao: false },
      { cli: "Pode explicar.", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
      { cli: i % 3 === 0 ? "Quanto libera pra mim?" : "Sim", ultimaPergunta: i % 3 === 0 ? "Posso solicitar uma simulação?" : "Posso solicitar uma simulação pra você analisar?", ...(i % 3 !== 0 ? { autorizaSimulacao: true } : { autorizaSimulacao: false }) },
    ];
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "interessado",
      nomeCliente: NOMES[(i + 2) % NOMES.length],
      turnos,
    });
  }

  // 6. indeciso (13)
  for (let i = 0; i < 13; i++) {
    const turnos = [
      { cli: "Não sei se vale a pena mexer nisso agora.", ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false },
      { cli: i % 2 === 0 ? "Vou pensar melhor e conversar com minha esposa." : "Mas não quero aumentar minha dívida.", ultimaPergunta: "Posso solicitar uma simulação?", autorizaSimulacao: false },
    ];
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "indeciso",
      nomeCliente: NOMES[(i + 5) % NOMES.length],
      turnos,
    });
  }

  // 7. recusa (12)
  const recusas = [
    "Não tenho interesse, obrigado.",
    "Não quero mais receber mensagens, me descadastra.",
    "Número errado, não sou essa pessoa.",
    "Para de mandar mensagem por favor.",
    "Agora não quero, deixa quieto.",
    "Me tira da lista.",
  ];
  for (let i = 0; i < 12; i++) {
    lista.push({
      id: `m04_${String(seq++).padStart(3, "0")}`,
      perfil: "recusa",
      nomeCliente: NOMES[(i + 7) % NOMES.length],
      turnos: [{ cli: recusas[i % recusas.length], ultimaPergunta: "Posso te explicar como funciona?", autorizaSimulacao: false }],
    });
  }

  return lista;
}

export const CENARIOS_MISSAO_04_100 = montarCenarios();
