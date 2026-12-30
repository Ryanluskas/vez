export function laboratorioLocalPermitido(host: string | null) {
  return process.env.VEZ_LAB_OPERACAO_LOCAL === "1"
    && /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host ?? "");
}
