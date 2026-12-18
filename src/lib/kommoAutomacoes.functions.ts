import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type KommoBot = {
  id: number;
  name: string;
  tipo: string;
  ativo: boolean;
  visual: boolean;
};

export type KommoWebhook = {
  id: number;
  destino: string;
  eventos: string[];
  desativado: boolean;
  criadoEm: string | null;
};

export type KommoAutomacoes = {
  bots: KommoBot[];
  webhooks: KommoWebhook[];
  atualizadoEm: string;
};

async function kommoGet(path: string, token: string, subdomain: string) {
  const res = await fetch(`https://${subdomain}.kommo.com/api/v4${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`Kommo ${path} -> ${res.status}`);
  return res.json();
}

export const listarAutomacoesKommo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<KommoAutomacoes> => {
    const token = process.env["KOMMO_LONG_LIVED_TOKEN"] ?? process.env["KOMMO_ACCESS_TOKEN"];
    const subdomain = process.env["KOMMO_SUBDOMAIN"] ?? "crmmarmaris";
    if (!token) throw new Error("Integração Kommo não configurada");

    const bots: KommoBot[] = [];
    for (let page = 1; page <= 10; page++) {
      const data = (await kommoGet(`/bots?limit=250&page=${page}`, token, subdomain)) as
        | { _embedded?: { items?: Array<Record<string, any>> } }
        | null;
      const items = data?._embedded?.items ?? [];
      for (const b of items) {
        bots.push({
          id: Number(b["id"]),
          name: String(b["name"] ?? "Sem nome"),
          tipo: String(b["type_functionality"] ?? "regular"),
          ativo: Boolean(b["settings"]?.active ?? b["is_active"] ?? false),
          visual: Boolean(b["is_visual_editor"]),
        });
      }
      if (items.length < 250) break;
    }

    let webhooks: KommoWebhook[] = [];
    try {
      const data = (await kommoGet("/webhooks", token, subdomain)) as
        | { _embedded?: { webhooks?: Array<Record<string, any>> } }
        | null;
      webhooks = (data?._embedded?.webhooks ?? []).map((w) => ({
        id: Number(w["id"]),
        destino: String(w["destination"] ?? ""),
        eventos: Array.isArray(w["settings"]) ? (w["settings"] as string[]) : [],
        desativado: Boolean(w["disabled"]),
        criadoEm: w["created_at"] ? new Date(Number(w["created_at"]) * 1000).toISOString() : null,
      }));
    } catch {
      webhooks = [];
    }

    bots.sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.name.localeCompare(b.name, "pt-BR"));

    return { bots, webhooks, atualizadoEm: new Date().toISOString() };
  });
