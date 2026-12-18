import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { summarizeOpenNegotiations, type ActiveLead, type SellerVisibility } from "./open-negotiations";
import type { DailyNegotiationSnapshot } from "./negotiation-history";

export const getOpenNegotiations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error } = await context.supabase.rpc("has_module_perm", { _user: context.userId, _module: "funnel", _edit: false });
    if (error || !allowed) throw new Error("Sem permissão para o Funil de Vendas");
    const token = process.env["KOMMO_LONG_LIVED_TOKEN"] ?? process.env["KOMMO_ACCESS_TOKEN"];
    const subdomain = process.env["KOMMO_SUBDOMAIN"] ?? "crmmarmaris";
    if (!token || !/^[a-z0-9-]+$/i.test(subdomain)) throw new Error("A conexão com o Kommo não está disponível.");
    async function api<T>(path: string): Promise<T | null> {
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(`https://${subdomain}.kommo.com/api/v4${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000), cache: "no-store" });
        if (res.status === 204) return null;
        if (res.status === 429 && attempt < 2) { await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1))); continue; }
        if (!res.ok) throw new Error(`Kommo ${res.status}`);
        return await res.json() as T;
      }
      throw new Error("Kommo indisponível");
    }
    type Pipeline = { id: number; name: string; _embedded?: { statuses?: Array<{ id: number; name: string; sort: number }> } };
    try {
      const [pipelineData, users, cfg] = await Promise.all([
        api<{ _embedded?: { pipelines?: Pipeline[] } }>("/leads/pipelines"),
        context.supabase.from("kommo_users").select("id,name"),
        context.supabase.from("org_settings").select("value").eq("key", "kommo_users_config").maybeSingle(),
      ]);
      if (users.error || cfg.error) throw new Error("Referências indisponíveis");
      const pipeline = pipelineData?._embedded?.pipelines?.find(p => p.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("funil de vendas"));
      if (!pipeline) throw new Error("Funil de Vendas indisponível");
      const stages = (pipeline._embedded?.statuses ?? []).filter(s => s.id !== 142 && s.id !== 143);
      if (!stages.length) throw new Error("Etapas indisponíveis");
      const filter = stages.map((s, i) => `filter[statuses][${i}][pipeline_id]=${pipeline.id}&filter[statuses][${i}][status_id]=${s.id}`).join("&");
      const leads: ActiveLead[] = [];
      for (let page = 1; ; page++) {
        if (page > 1000) throw new Error("Consulta extensa demais");
        const response = await api<{ _embedded?: { leads?: ActiveLead[] }; _links?: { next?: unknown } }>(`/leads?${filter}&limit=250&page=${page}`);
        const items = response?._embedded?.leads ?? [];
        leads.push(...items);
        if (!response?._links?.next && items.length < 250) break;
      }
      return { ...summarizeOpenNegotiations(leads, pipeline.id, stages, (users.data ?? []).map(u => ({ id: Number(u.id), name: u.name ?? `#${u.id}` })), (cfg.data?.value ?? {}) as SellerVisibility), pipelineId: pipeline.id, checkedAt: new Date().toISOString() };
    } catch (err) {
      console.error("Falha ao consultar negociações atuais", err instanceof Error ? err.message : "Erro inesperado");
      throw new Error("Não foi possível atualizar as negociações no Kommo. Tente novamente.");
    }
  });

export const getNegotiationHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { month: string; pipelineId: number }) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month) || !Number.isSafeInteger(input.pipelineId)) throw new Error("Mês inválido");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_module_perm", { _user: context.userId, _module: "funnel", _edit: false });
    if (permissionError || !allowed) throw new Error("Sem permissão para o Funil de Vendas");
    const year = Number(data.month.slice(0, 4));
    const month = Number(data.month.slice(5, 7));
    const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const { data: snapshots, error } = await context.supabase.from("kommo_negotiation_daily").select("day,checked_at,stages,rows").eq("pipeline_id", data.pipelineId).gte("day", `${data.month}-01`).lt("day", end).order("day");
    if (error) throw new Error("Não foi possível consultar o histórico diário");
    return (snapshots ?? []) as unknown as DailyNegotiationSnapshot[];
  });