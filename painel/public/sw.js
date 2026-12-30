// Service Worker seguro da PWA Vez.
// REGRA DE SEGURANÇA: nunca armazena /api/, documentos, dossiês ou dados financeiros em cache.
const CACHE_NAME = "vez-static-v1";
const ROTAS_BLOQUEADAS = [
  "/api/",
  "/documentacao",
  "/clientes-para-crm",
  "/simulacoes",
  "/conversas",
  "/listas",
];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (ROTAS_BLOQUEADAS.some((p) => url.pathname.startsWith(p))) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp.ok) cache.put(req, resp.clone());
        return resp;
      })
    );
  }
});
