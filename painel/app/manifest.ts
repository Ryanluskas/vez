import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vez — Central de Operações Comerciais",
    short_name: "Vez",
    description: "Painel privado de produtividade comercial da CapitalCred.",
    start_url: "/visao-geral",
    display: "standalone",
    background_color: "#14110e",
    theme_color: "#14110e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
