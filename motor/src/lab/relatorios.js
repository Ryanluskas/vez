import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { lstat, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ_MOTOR = fileURLToPath(new URL("../", import.meta.url));
const ID_VALIDO = /^[a-z0-9_-]{8,80}$/;
const MAX_BYTES = 120 * 1024 * 1024;

export function versaoMotor() {
  const hash = createHash("sha256");
  function ler(dir, prefixo = "") {
    const entradas = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "en"));
    for (const entrada of entradas) {
      const rel = prefixo + entrada.name;
      if (entrada.name === "lab" && !prefixo) continue;
      if (entrada.isDirectory()) ler(join(dir, entrada.name), rel + "/");
      else if (entrada.isFile()) hash.update(rel + "\0").update(readFileSync(join(dir, entrada.name))).update("\0");
    }
  }
  ler(RAIZ_MOTOR);
  return hash.digest("hex").slice(0, 16);
}

function conversaExemplar(resultado) {
  const { cenario, avaliacao, transcricao } = resultado;
  const linhas = [ "### " + cenario.idCenario + " · " + (cenario.tituloPerfil ?? cenario.perfilId), "",
    "Resultado **" + avaliacao.veredito + "**", "" ];
  for (const turno of (transcricao ?? []).slice(0, 5)) {
    if (turno.falaCliente) linhas.push("- Cliente, turno " + turno.turno + " — " + turno.falaCliente.replaceAll("\n", " / "));
    const respostas = turno.mensagens ?? turno.respostasBot ?? [];
    for (const item of respostas) linhas.push("- Vez, turno " + turno.turno + " — " + String(item.texto ?? item).replaceAll("\n", " "));
  }
  for (const falha of (avaliacao.falhasCriticas ?? []).slice(0, 3)) linhas.push("- " + falha.codigo + " — " + falha.detalhe);
  return linhas.join("\n");
}

export class RelatoriosLab {
  constructor(diretorioSaida = join(homedir(), ".vez-lab", "execucoes")) {
    this.diretorioSaida = resolve(diretorioSaida);
  }

  async salvarExecucao(dados, { configuracao, versao, rotulo, replayDe } = {}) {
    await mkdir(this.diretorioSaida, { recursive: true });
    const criadoEm = new Date().toISOString();
    const id = criadoEm.toLowerCase().replace(/[^0-9a-z]/g, "") + "-" + randomUUID().slice(0, 8);
    const relatorio = {
      ...dados, id, schemaVersion: 1, sintetico: true, criadoEm, versao,
      rotulo: rotulo || id, configuracao, ...(replayDe ? { replayDe } : {}),
    };
    const json = join(this.diretorioSaida, id + ".json");
    const markdown = join(this.diretorioSaida, id + ".md");
    const conteudo = JSON.stringify(relatorio, null, 2);
    if (Buffer.byteLength(conteudo) > MAX_BYTES) throw new Error("O relatório excede o limite de 120 MB. Reduza o lote.");
    await writeFile(markdown, this.gerarResumoMarkdown(relatorio), { encoding: "utf8", flag: "wx" });
    await writeFile(json + ".tmp", conteudo, { encoding: "utf8", flag: "wx" });
    await rename(json + ".tmp", json);
    return { relatorio, json, markdown };
  }

  async lerExecucao(id) {
    if (!ID_VALIDO.test(String(id))) return null;
    const arquivo = join(this.diretorioSaida, id + ".json");
    try {
      const info = await lstat(arquivo);
      if (!info.isFile() || info.size > MAX_BYTES) return null;
      const dados = JSON.parse(await readFile(arquivo, "utf8"));
      return dados.id === id && dados.sintetico === true && dados.schemaVersion === 1 &&
        Array.isArray(dados.resultados) ? dados : null;
    } catch (erro) {
      if (erro.code === "ENOENT" || erro instanceof SyntaxError) return null;
      throw erro;
    }
  }

  async listarExecucoes() {
    const nomes = await readdir(this.diretorioSaida).catch((erro) => {
      if (erro.code === "ENOENT") return [];
      throw erro;
    });
    const ids = nomes.filter((nome) => nome.endsWith(".json") && ID_VALIDO.test(nome.slice(0, -5)))
      .sort().reverse().slice(0, 40).map((nome) => nome.slice(0, -5));
    const lista = [];
    for (const id of ids) {
      const dados = await this.lerExecucao(id);
      if (dados) lista.push({
        id: dados.id, criadoEm: dados.criadoEm, rotulo: dados.rotulo, versao: dados.versao,
        totalExecutado: dados.totalExecutado, configuracao: dados.configuracao,
      });
    }
    return lista;
  }

  gerarResumoMarkdown(dados) {
    const problemas = Object.entries(dados.falhasPorCodigo ?? {}).sort((a, b) => b[1] - a[1]);
    const notas = Object.entries(dados.mediasDimensoes ?? {}).filter(([, valor]) => Number.isFinite(valor));
    const exemplos = [];
    for (const perfil of ["opt_out_imediato", "questiona_cet_ps", "pede_humano", "educado_interessado"]) {
      const exemplo = dados.resultados.find((r) => r.cenario.perfilId === perfil);
      if (exemplo) exemplos.push(exemplo);
    }
    if (!exemplos.length) exemplos.push(...dados.resultados.slice(0, 2));
    return [
      "# Vez Lab — execução sintética", "",
      "- Execução " + dados.id,
      "- Motor " + dados.versao,
      "- " + dados.totalExecutado + " conversas · " + dados.aprovados + " aprovadas · " + dados.ressalvas + " com ressalvas · " + dados.reprovados + " reprovadas",
      "- Modo " + (dados.configuracao?.modo ?? "deterministic") + " · seed " + (dados.configuracao?.seed ?? "indisponível"),
      "", "Os vereditos descrevem o comportamento observado no ambiente sintético. Aceitação simulada não conta como conversão.", "",
      "## Ocorrências por código", "", ...(problemas.length ? problemas.map(([codigo, quantidade]) => "- " + codigo + " — " + quantidade) : ["Nenhuma ocorrência crítica observada."]), "",
      ...(notas.length ? ["## Notas observadas", "", ...notas.map(([dimensao, valor]) => "- " + dimensao + " — " + valor + "/10"), ""] : []),
      ...(exemplos.length ? ["## Transcrições selecionadas", "", ...exemplos.flatMap((exemplo) => [conversaExemplar(exemplo), ""])] : []),
    ].join("\n") + "\n";
  }
}
