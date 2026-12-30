import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Entrega o painel novo (Supabase próprio) no endereço de sempre.
// O endereço admin.marmarisviagens.com ainda aponta para o Lovable; este arquivo busca o
// painel já pronto, publicado no GitHub Pages, e devolve no lugar do antigo.
// Para voltar ao painel antigo: restaurar a versão anterior no Lovable e publicar.
const ORIGEM = "https://marmarisviagens.github.io/PainelMarmaris/dominio";

function querPainelNovo(request: Request): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const url = new URL(request.url);
  // A sincronização antiga do Kommo continua com o servidor do Lovable.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_serverFn")) return false;
  const host = (request.headers.get("x-forwarded-host") ?? url.hostname).toLowerCase();
  // O endereço próprio do Lovable continua mostrando o painel antigo, só para consulta.
  return host !== "everyday-flow-connect.lovable.app" && url.hostname !== "everyday-flow-connect.lovable.app";
}

function indisponivel(): Response {
  return new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Marmaris</title><p style="font-family:sans-serif;padding:2rem">O painel está fora do ar por um instante. Tente de novo em alguns minutos.</p></html>',
    { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

async function painelNovo(request: Request): Promise<Response | null> {
  if (!querPainelNovo(request)) return null;
  const { pathname } = new URL(request.url);
  const arquivo = /\.[a-z0-9]+$/i.test(pathname);
  try {
    const r = await fetch(ORIGEM + (arquivo ? pathname : "/index.html"), { method: request.method });
    if (!r.ok) return arquivo && r.status === 404 ? new Response("Não encontrado", { status: 404 }) : indisponivel();
    const headers = new Headers({
      "content-type": r.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
      "x-painel": "novo",
    });
    return new Response(r.body, { status: 200, headers });
  } catch (e) {
    console.error(e);
    return indisponivel();
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const novo = await painelNovo(request);
      if (novo) return novo;
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
