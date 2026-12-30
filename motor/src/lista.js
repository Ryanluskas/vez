/*
  ============================================================================
  A LISTA: A PRIMEIRA FONTE REAL DE VALOR

  Até aqui nenhum número de dinheiro existia dentro do produto. A regra de
  ouro dizia: valor vem do consultor, nunca do modelo. `consultar_simulacao`
  existia só pra responder "não tenho esse dado".

  A lista não afrouxa essa regra — ela cumpre. O valor continua não vindo do
  modelo: vem de uma planilha que o consultor apurou e subiu. O modelo
  continua decidindo COMO falar, nunca QUAL é o número.

  TRÊS COISAS QUE ESTE ARQUIVO GARANTE

  1. Campo que o consultor não liberou não existe. Não é "não mostrado" —
     não sai daqui, então o redator nunca o vê e não tem como vazá-lo.

  2. A porcentagem é aplicada AQUI, no código, antes de qualquer prompt. O
     modelo recebe o número já reduzido e não sabe que existiu outro. Não há
     como ele "arredondar de volta" para o valor cheio.

  3. Sem lista, ou com o cliente fora dela, a resposta é a mesma de sempre:
     não tem o dado. A lista é atalho, nunca dependência.
  ============================================================================
*/

export const CAMPOS_DA_LISTA = {
  reducao_total: {
    rotulo: "Redução total",
    ajuda: "Quanto o cliente recebe líquido na redução. É sobre o bruto que a porcentagem incide.",
    coluna: "Reducao_Total",
    tipo: "dinheiro",
    aplicaPorcentagem: true,
  },
  margem_livre: {
    rotulo: "Margem livre",
    ajuda: "Quanto sobra da margem consignável.",
    coluna: "Margem_Livre",
    tipo: "dinheiro",
  },
  saldo_devedor: {
    rotulo: "Saldo devedor",
    ajuda: "Quanto ele ainda deve, somando os contratos.",
    coluna: "Saldo_Devedor_Total",
    tipo: "dinheiro",
  },
  soma_parcelas: {
    rotulo: "Soma das parcelas",
    ajuda: "Quanto ele paga por mês hoje, somando tudo.",
    coluna: "Soma_Parcelas",
    tipo: "dinheiro",
  },
  total_parcelas: {
    rotulo: "Total de parcelas",
    ajuda: "Quantas parcelas ao todo.",
    coluna: "Total_Parcelas",
    tipo: "numero",
  },
  contratos: {
    rotulo: "Contratos",
    ajuda: "Cada contrato com taxa, valor da parcela e quantas já pagou.",
    tipo: "contratos",
  },
};

export const CHAVES_DOS_CAMPOS = Object.keys(CAMPOS_DA_LISTA);

import {
  comoNumero,
  comoDinheiro,
  calcularReducaoCapitalCred,
} from "./comercial/calculadora.js";

export { comoNumero, comoDinheiro, calcularReducaoCapitalCred };

export function normalizarTelefone(ddd, celular) {
  const so = (v) => String(v ?? "").replace(/\D/g, "");
  const d = so(ddd);
  const c = so(celular);
  if (!c) return { telefone: null, curto: null };

  const inteiro = `55${d}${c}`.replace(/^(55)+/, "55");
  return { telefone: inteiro, curto: c.slice(-8) };
}

function contratosDe(dados) {
  const saida = [];

  for (let i = 1; i <= 15; i++) {
    const contrato = dados[`Contrato_${i}`];
    if (!contrato) continue;

    const parcela = comoNumero(dados[`Valor_Parcela_${i}`]);
    saida.push({
      contrato: String(contrato),
      taxa: dados[`Taxa_${i}`] ?? null,
      parcela: comoDinheiro(parcela),
      pagas: comoNumero(dados[`Parcelas_Pagas_${i}`]),
      total: comoNumero(dados[`Parcelas_${i}`]),
    });
  }

  return saida;
}

export function montarValores(dados, { campos = [], porcentagem = 100 } = {}) {
  const liberados = new Set(campos);
  const valores = {};
  const numeros = [];

  for (const [chave, def] of Object.entries(CAMPOS_DA_LISTA)) {
    if (!liberados.has(chave)) continue;

    if (def.tipo === "contratos") {
      const lista = contratosDe(dados);
      if (lista.length) {
        valores.contratos = lista;
        for (const c of lista) {
          if (c.parcela) numeros.push(c.parcela);
          if (c.taxa) numeros.push(String(c.taxa));
        }
      }
      continue;
    }

    const cru = comoNumero(dados[def.coluna]);
    if (cru === null) continue;

    let valor = cru;
    if (def.aplicaPorcentagem) {
      if (porcentagem === "capitalcred" || porcentagem === "dinamica") {
        const calc = calcularReducaoCapitalCred(cru);
        valor = calc.valido ? calc.cliente : 0;
      } else if (typeof porcentagem === "function") {
        valor = porcentagem(cru);
      } else {
        const pct = Number(porcentagem);
        valor = pct === 100 ? cru : Math.round(Math.round(cru * 100) * (pct / 100)) / 100;
      }
    }

    const texto = def.tipo === "dinheiro" ? comoDinheiro(valor) : String(Math.round(valor));
    valores[chave] = texto;
    numeros.push(texto);
  }

  return { valores, numeros };
}

export function emTexto(valores) {
  const linhas = [];

  if (valores.reducao_total) {
    linhas.push(`valor líquido liberado ao cliente (economia total: ${valores.reducao_total})`);
  }
  if (valores.soma_parcelas) linhas.push(`paga hoje por mês: ${valores.soma_parcelas}`);
  if (valores.saldo_devedor) linhas.push(`saldo devedor: ${valores.saldo_devedor}`);
  if (valores.margem_livre) linhas.push(`margem livre: ${valores.margem_livre}`);
  if (valores.total_parcelas) linhas.push(`total de parcelas: ${valores.total_parcelas}`);

  for (const c of valores.contratos ?? []) {
    const partes = [`contrato ${c.contrato}`];
    if (c.parcela) partes.push(`parcela de ${c.parcela}`);
    if (c.taxa) partes.push(`taxa ${c.taxa}`);
    if (c.pagas !== null && c.total !== null) partes.push(`${c.pagas} de ${c.total} pagas`);
    linhas.push(partes.join(", "));
  }

  return linhas.join(" · ");
}

export function criarLista(supabase, userId) {
  async function preferenciasDaLista() {
    const { data } = await supabase
      .from("preferencias")
      .select("campos_da_lista, porcentagem_reducao")
      .eq("user_id", userId)
      .maybeSingle();

    return {
      campos: data?.campos_da_lista ?? [],
      porcentagem: data?.porcentagem_reducao ?? 100,
    };
  }

  function extrairDdd(digitos) {
    const semDdi = digitos.startsWith("55") && digitos.length >= 12 ? digitos.slice(2) : digitos;
    return semDdi.length >= 10 ? semDdi.slice(0, 2) : null;
  }

  async function buscarPorTelefone(telefone) {
    const so = String(telefone ?? "").replace(/\D/g, "");
    if (so.length < 8) return null;

    const curto = so.slice(-8);
    const dddBuscado = extrairDdd(so);

    let query = supabase
      .from("lista_clientes")
      .select("id, nome, cpf, telefone, dados, listas!inner(ativa, nome, user_id)")
      .eq("listas.ativa", true);

    if (userId && typeof query.eq === "function") {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query
      .or(`telefone.eq.${so},telefone_curto.eq.${curto}`)
      .limit(5);

    if (error || !data?.length) return null;

    const compativeis = data.filter((d) => {
      const telCand = String(d.telefone ?? "").replace(/\D/g, "");
      if (telCand === so) return true;
      const dddCand = extrairDdd(telCand);
      if (dddBuscado && dddCand && dddBuscado !== dddCand) {
        return false;
      }
      return true;
    });

    if (compativeis.length === 0) return null;

    if (compativeis.length > 1) {
      const exato = compativeis.filter((d) => String(d.telefone ?? "").replace(/\D/g, "") === so);
      if (exato.length !== 1) return null;
      return exato[0];
    }

    return compativeis[0];
  }

  return {
    preferenciasDaLista,

    async valoresPara(telefone) {
      const cliente = await buscarPorTelefone(telefone);
      if (!cliente) return null;

      const { campos, porcentagem } = await preferenciasDaLista();
      if (!campos.length) return null;

      const { valores, numeros } = montarValores(cliente.dados ?? {}, {
        campos,
        porcentagem,
      });

      if (Object.keys(valores).length === 0) return null;

      return {
        nome: cliente.nome ?? null,
        lista: cliente.listas?.nome ?? null,
        porcentagem,
        valores,
        numeros,
        texto: emTexto(valores),
      };
    },
  };
}
