import { gzipSync } from "node:zlib";
import { criarClienteServidor } from "@/lib/supabase/servidor";

type Arquivo = { tipo: string; mime: string; conteudo: string };
const extensoes: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };

function entradaTar(nome: string, conteudo: Buffer) {
  const cabecalho = Buffer.alloc(512);
  cabecalho.write(nome, 0, 100, "ascii");
  cabecalho.write("0000600\0", 100, "ascii");
  cabecalho.write("0000000\0", 108, "ascii");
  cabecalho.write("0000000\0", 116, "ascii");
  cabecalho.write(`${conteudo.length.toString(8).padStart(11, "0")}\0`, 124, "ascii");
  cabecalho.write("00000000000\0", 136, "ascii");
  cabecalho.fill(32, 148, 156);
  cabecalho.write("0", 156, "ascii");
  cabecalho.write("ustar\0", 257, "ascii");
  cabecalho.write("00", 263, "ascii");
  const soma = cabecalho.reduce((total, b) => total + b, 0);
  cabecalho.write(`${soma.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return [cabecalho, conteudo, Buffer.alloc((512 - conteudo.length % 512) % 512)];
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data, error } = await supabase.rpc("allana_exportar", { p_id: id }).maybeSingle();
  const pacote = data as { texto: string; arquivos: Arquivo[] } | null;
  if (error || !pacote) return new Response(null, { status: 404 });
  const entradas = entradaTar("texto-correntista.txt", Buffer.from(pacote.texto, "utf8"));
  for (const arquivo of pacote.arquivos) {
    entradas.push(...entradaTar(`documentos/${arquivo.tipo}.${extensoes[arquivo.mime]}`, Buffer.from(arquivo.conteudo, "base64")));
  }
  const tar = gzipSync(Buffer.concat([...entradas, Buffer.alloc(1024)]));
  return new Response(Uint8Array.from(tar), { headers: {
    "Content-Type": "application/gzip", "Content-Disposition": 'attachment; filename="dossie-vez.tar.gz"',
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
