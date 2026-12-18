// Service worker mínimo: habilita instalação do app (PWA) sem cache agressivo.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // Passa direto para a rede (sem cache) — evita servir conteúdo desatualizado.
});
