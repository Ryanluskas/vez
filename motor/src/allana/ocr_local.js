import { spawn } from "node:child_process";
import { interpretarAllana } from "../../../painel/lib/operacao/allana.mjs";

const LIMITE_IMAGEM = 2_000_000;

export function imagemAceita(bytes) {
  return Buffer.isBuffer(bytes) && bytes.length <= LIMITE_IMAGEM && (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    || bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")));
}

export function interpretarTsvOcr(tsv) {
  const linhas = new Map();
  const confiancas = [];
  for (const registro of tsv.split(/\r?\n/).slice(1)) {
    const [nivel, pagina, bloco, paragrafo, linha, , , , , , confianca, ...partes] = registro.split("\t");
    const texto = partes.join("\t").trim();
    if (nivel !== "5" || !texto) continue;
    const chave = [pagina, bloco, paragrafo, linha].join(":");
    if (!linhas.has(chave)) linhas.set(chave, []);
    linhas.get(chave).push(texto);
    if (/\d/.test(texto) && Number.isFinite(Number(confianca))) confiancas.push(Number(confianca));
  }
  const texto = [...linhas.values()].map((palavras) => palavras.join(" ")).join("\n");
  const resultado = interpretarAllana(texto);
  const menorConfiancaNumerica = confiancas.length ? Math.min(...confiancas) : null;
  return { texto, resultado, menorConfiancaNumerica, revisaoObrigatoria: true };
}

export async function lerCardAllana({ estruturado, legenda, imagem }, extrairOcr = executarTesseract) {
  if (estruturado?.original && Array.isArray(estruturado.recalculadas)) return { fonte: "estruturada", resultado: estruturado, revisaoObrigatoria: false };
  const textual = interpretarAllana(legenda ?? "");
  if (textual.req && !textual.pendencias.length && (textual.recalculadas.length || textual.negativas.length)) {
    return { fonte: "legenda", resultado: textual, revisaoObrigatoria: false };
  }
  if (!imagemAceita(imagem)) return { fonte: "legenda", resultado: textual, revisaoObrigatoria: true };
  try {
    const extraido = interpretarTsvOcr(await extrairOcr(imagem));
    return { ...extraido, fonte: "ocr_local", reqConflitante: Boolean(textual.req && textual.req !== extraido.resultado.req) };
  } catch {
    return { fonte: "ocr_indisponivel", resultado: textual, revisaoObrigatoria: true };
  }
}

export function executarTesseract(imagem) {
  if (!imagemAceita(imagem)) return Promise.reject(new Error("Envie uma imagem PNG ou JPEG de até 2 MB."));
  const diretorioWsl = process.env.VEZ_OCR_WSL_DIR;
  const argsOcr = ["stdin", "stdout", "-l", "por", "--psm", "6", "tsv"];
  const args = diretorioWsl ? ["-d", "Ubuntu", "--", "env",
    `LD_LIBRARY_PATH=${diretorioWsl}/usr/lib/x86_64-linux-gnu`,
    `TESSDATA_PREFIX=${diretorioWsl}/usr/share/tesseract-ocr/5/tessdata`,
    `${diretorioWsl}/usr/bin/tesseract`, ...argsOcr] : argsOcr;
  const bin = diretorioWsl ? "wsl.exe" : process.env.VEZ_OCR_BIN || "tesseract";
  return new Promise((resolve, reject) => {
    const processo = spawn(bin, args, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, timeout: 15_000 });
    let saida = "";
    processo.stdout.setEncoding("utf8");
    processo.stdout.on("data", (trecho) => {
      saida += trecho;
      if (saida.length > 256_000) processo.kill();
    });
    processo.stdin.on("error", reject);
    processo.on("error", reject);
    processo.on("close", (codigo) => codigo === 0 && saida.length <= 256_000 ? resolve(saida) : reject(new Error("OCR local indisponível.")));
    processo.stdin.end(imagem);
  });
}
