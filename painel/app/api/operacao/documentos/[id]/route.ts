import { criarClienteServidor } from "@/lib/supabase/servidor";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data, error } = await supabase.rpc("allana_arquivo", { p_id: id }).maybeSingle();
  const arquivo = data as { conteudo: string; mime: string } | null;
  if (error || !arquivo) return new Response(null, { status: 404 });
  return new Response(Uint8Array.from(Buffer.from(arquivo.conteudo, "base64")), { headers: {
    "Content-Type": arquivo.mime, "Content-Disposition": "inline", "Cache-Control": "private, no-store",
    "Content-Security-Policy": "sandbox; default-src 'none'", "X-Content-Type-Options": "nosniff",
  } });
}
