import { execFile } from "node:child_process";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const executar = promisify(execFile);
const raizVoz = fileURLToPath(new URL("../../../voz/", import.meta.url));
const scriptSTT = [
  "import json, sys",
  "from pathlib import Path",
  "from stt import transcrever_arquivo",
  "print(json.dumps(transcrever_arquivo(Path(sys.argv[1])), ensure_ascii=True))",
].join("\n");

export async function transcreverAudioLab(bytes) {
  const bin = process.env.VEZ_LAB_WHISPER_BIN;
  const modelo = process.env.VEZ_LAB_WHISPER_MODEL;
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 2_000_000) throw Error("Envie um áudio de até 2 MB.");
  const usarWhisperCpp = Boolean(bin && modelo);
  const wave = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE";
  if (usarWhisperCpp && !wave) throw Error("O executável local configurado aceita áudio WAV. Você também pode informar a transcrição.");
  const diretorio = await mkdtemp(join(tmpdir(), "vez-audio-lab-"));
  const arquivo = join(diretorio, wave ? "entrada.wav" : "entrada.audio");
  try {
    await writeFile(arquivo, bytes);
    const python = process.env.VEZ_LAB_VOZ_PYTHON ?? join(raizVoz, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    const { stdout } = await executar(usarWhisperCpp ? bin : python,
      usarWhisperCpp ? ["-m", modelo, "-f", arquivo, "-l", "pt", "-nt"] : ["-c", scriptSTT, arquivo], {
      cwd: raizVoz, env: { ...process.env, HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", PYTHONDONTWRITEBYTECODE: "1" },
      timeout: 45_000, maxBuffer: 128_000, windowsHide: true,
    });
    const resultado = usarWhisperCpp ? { disponivel: true, texto: stdout } : JSON.parse(stdout.trim().split(/\r?\n/).at(-1));
    if (!resultado.disponivel) throw Error("Modelo local de voz indisponível.");
    const texto = resultado.texto.trim();
    if (!texto || texto.length > 4_000) throw Error("O áudio não gerou uma transcrição utilizável.");
    return texto;
  } catch {
    throw Error("O transcritor local não conseguiu ler o áudio. Informe uma transcrição para seguir.");
  } finally {
    await unlink(arquivo).catch(() => {});
    await rmdir(diretorio).catch(() => {});
  }
}
