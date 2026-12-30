import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const host = "127.0.0.1";
const limiteJson = 4_096;
const staticos = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/painel.css", ["painel.css", "text/css; charset=utf-8"]],
  ["/painel.js", ["painel.js", "text/javascript; charset=utf-8"]],
]);
const cabecalhos = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function enviar(res, status, tipo, conteudo) {
  res.writeHead(status, { ...cabecalhos, "Content-Type": tipo });
  res.end(conteudo);
}

function json(res, status, valor) {
  enviar(res, status, "application/json; charset=utf-8", JSON.stringify(valor));
}

function erro(status, mensagemPublica) {
  return Object.assign(new Error(mensagemPublica), { status, mensagemPublica });
}

function validarId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_][a-zA-Z0-9_.:-]{0,119}$/.test(id) && !id.includes("..");
}

async function lerJson(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers["content-type"] ?? "")) {
    throw erro(415, "Envie a solicitação em JSON.");
  }
  if (Number(req.headers["content-length"]) > limiteJson) throw erro(413, "Solicitação muito grande.");
  const corpo = await new Promise((resolve, reject) => {
    const partes = [];
    let bytes = 0;
    req.on("data", (parte) => {
      bytes += parte.length;
      if (bytes > limiteJson) {
        reject(erro(413, "Solicitação muito grande."));
      } else {
        partes.push(parte);
      }
    });
    req.once("end", () => resolve(Buffer.concat(partes).toString("utf8")));
    req.once("error", reject);
    req.once("aborted", () => reject(erro(400, "Solicitação interrompida.")));
  });
  try {
    return JSON.parse(corpo);
  } catch {
    throw erro(400, "JSON inválido.");
  }
}

export async function iniciarPainelLab({ listarExecucoes, lerExecucao, reproduzir, porta = 4315 } = {}) {
  if (typeof listarExecucoes !== "function" || typeof lerExecucao !== "function") {
    throw new TypeError("O painel exige callbacks de listagem e leitura de execuções.");
  }
  if (!Number.isInteger(porta) || porta < 0 || porta > 65_535) throw new RangeError("Porta do painel inválida.");
  const arquivos = new Map(await Promise.all(
    Array.from(staticos, async ([rota, [nome, tipo]]) => [
      rota, { tipo, conteudo: await readFile(new URL(nome, import.meta.url)) },
    ]),
  ));
  let url;
  let reproduzindo = false;
  const servidor = createServer(async (req, res) => {
    try {
      const autoridade = new URL(url).host;
      if (
        req.headers.host !== autoridade ||
        (req.headers.origin != null && req.headers.origin !== url) ||
        (req.method === "POST" && req.headers.origin !== url) ||
        req.headers["sec-fetch-site"] === "cross-site"
      ) throw erro(403, "Acesso restrito à origem local do painel.");
      if (!req.url?.startsWith("/") || req.url.startsWith("//")) throw erro(400, "Rota inválida.");
      const rota = req.url.split("?")[0];
      if (req.method === "GET") {
        const arquivo = arquivos.get(rota);
        if (arquivo) return enviar(res, 200, arquivo.tipo, arquivo.conteudo);
        if (rota === "/api/execucoes") {
          const execucoes = await listarExecucoes();
          return json(res, 200, Array.isArray(execucoes) ? { execucoes } : execucoes);
        }
        const match = /^\/api\/execucoes\/([^/]+)$/.exec(rota);
        if (match) {
          let id;
          try { id = decodeURIComponent(match[1]); } catch { throw erro(400, "Identificador inválido."); }
          if (!validarId(id)) throw erro(400, "Identificador inválido.");
          const relatorio = await lerExecucao(id);
          if (!relatorio) throw erro(404, "Execução não encontrada.");
          return json(res, 200, relatorio);
        }
      }
      if (req.method === "POST" && rota === "/api/reproduzir") {
        if (typeof reproduzir !== "function") throw erro(501, "A reprodução não está disponível neste servidor.");
        const dados = await lerJson(req);
        if (
          !dados || typeof dados !== "object" || Array.isArray(dados) ||
          Object.keys(dados).length !== 2 || !validarId(dados.execucaoId) || !validarId(dados.cenarioId)
        ) throw erro(400, "Informe a execução e o cenário a reproduzir.");
        if (reproduzindo) throw erro(409, "Aguarde a reprodução em andamento.");
        reproduzindo = true;
        try {
          const resultado = await reproduzir({ execucaoId: dados.execucaoId, cenarioId: dados.cenarioId });
          if (!resultado) throw erro(404, "Cenário não encontrado na execução.");
          return json(res, 200, resultado);
        } finally {
          reproduzindo = false;
        }
      }
      return json(res, 404, { erro: "Rota não encontrada." });
    } catch (falha) {
      const status = Number.isInteger(falha?.status) && falha.status >= 400 && falha.status <= 599 ? falha.status : 500;
      if (!res.destroyed && !res.headersSent) {
        json(res, status, { erro: falha?.mensagemPublica ?? "O painel local não conseguiu concluir a operação." });
      }
    }
  });
  await new Promise((resolve, reject) => {
    servidor.once("error", reject);
    servidor.listen(porta, host, () => {
      servidor.off("error", reject);
      url = "http://" + host + ":" + servidor.address().port;
      resolve();
    });
  });
  return { servidor, url };
}
