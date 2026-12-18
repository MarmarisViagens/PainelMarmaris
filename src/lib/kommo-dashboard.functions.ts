import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type KommoLeadRow = [
  id: number,
  createdMs: number,
  closedMs: number,
  statusId: number,
  pipelineId: number,
  responsibleId: number,
  price: number,
  lossReasonId: number,
  flags: number,
  uf: string,
  destinos: string[],
  origem: string,
  closedAtMs: number,
];


export type KommoDashboardData = {
  syncedAt: string | null;
  mainPipelineId: number | null;
  pipelines: Array<{ id: number; name: string; isMain: boolean }>;
  stages: Array<{ id: number; name: string }>;
  sellers: Array<{ id: number; name: string }>;
  lossReasons: Array<{ id: number; name: string }>;
  leads: KommoLeadRow[];
  sellerConfig: Record<string, { setor?: string; visivel?: boolean; ranking?: boolean; metas?: boolean }>;
};

const MONTHS_BACK = 24;

export const getKommoDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<KommoDashboardData> => {
    const sb = context.supabase;

    const [pipelinesRes, statusesRes, usersRes, lossRes, stateRes] = await Promise.all([
      sb.from("kommo_pipelines").select("id,name,is_main,sort").order("sort"),
      sb.from("kommo_statuses").select("id,pipeline_id,name,sort,type").order("sort"),
      sb.from("kommo_users").select("id,name,email"),
      sb.from("kommo_loss_reasons").select("id,name"),
      sb.from("kommo_sync_state").select("last_synced_at").eq("id", "default").maybeSingle(),
    ]);
    const cfgRes = await sb.from("org_settings").select("value").eq("key", "kommo_users_config").maybeSingle();

    const pipelines = (pipelinesRes.data ?? []).map((p) => ({
      id: Number(p.id),
      name: p.name ?? "",
      isMain: Boolean(p.is_main),
    }));
    const main =
      pipelines.find((p) => p.isMain) ??
      pipelines.find((p) => /vendas/i.test(p.name)) ??
      pipelines[0] ??
      null;

    const stages = (statusesRes.data ?? [])
      .filter((s) => Number(s.pipeline_id) === main?.id && Number(s.id) !== 143)
      .sort((a, b) => {
        const av = Number(a.id) === 142 ? 1e9 : (a.sort ?? 0);
        const bv = Number(b.id) === 142 ? 1e9 : (b.sort ?? 0);
        return av - bv;
      })
      .map((s) => ({ id: Number(s.id), name: s.name ?? "" }));

    // ---- leads (paginados) ----
    const from = new Date();
    from.setMonth(from.getMonth() - MONTHS_BACK);
    const leads: KommoLeadRow[] = [];
    const PAGE = 1000;
    for (let page = 0; page < 60; page++) {
      const { data, error } = await sb
        .from("kommo_leads")
        .select("id,created_at_kommo,closed_at,status_id,pipeline_id,responsible_user_id,price,loss_reason_id,is_won,is_lost,uf,destinos,sale_date,origem")
        .gte("created_at_kommo", from.toISOString())
        .order("id")
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      for (const l of rows) {
        // Faturamento: só vendas do funil principal (pós-venda desconsiderado), mês pela "Data Venda:"
        if (l.is_won && main && Number(l.pipeline_id) !== main.id) continue;
        leads.push([
          Number(l.id),
          l.created_at_kommo ? Date.parse(l.created_at_kommo) : 0,
          l.is_won ? (l.sale_date ? Date.parse(l.sale_date) : l.closed_at ? Date.parse(l.closed_at) : 0) : 0,
          Number(l.status_id ?? 0),
          Number(l.pipeline_id ?? 0),
          Number(l.responsible_user_id ?? 0),
          Number(l.price ?? 0),
          Number(l.loss_reason_id ?? 0),
          (l.is_won ? 1 : 0) | (l.is_lost ? 2 : 0),
          l.uf ?? "",
          (l.destinos as string[] | null) ?? [],
          (l as { origem?: string | null }).origem ?? "",
          l.closed_at ? Date.parse(l.closed_at) : 0,
        ]);
      }
      if (rows.length < PAGE) break;
    }

    const activeIds = new Set(leads.map((l) => l[5]));
    const sellers = (usersRes.data ?? [])
      .filter((u) => activeIds.has(Number(u.id)))
      .map((u) => ({ id: Number(u.id), name: u.name ?? u.email ?? `#${u.id}` }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    return {
      syncedAt: stateRes.data?.last_synced_at ?? null,
      mainPipelineId: main?.id ?? null,
      pipelines,
      stages,
      sellers,
      lossReasons: (lossRes.data ?? []).map((r) => ({ id: Number(r.id), name: r.name ?? "" })),
      leads,
      sellerConfig: ((cfgRes.data?.value as KommoDashboardData["sellerConfig"] | null) ?? {}),
    };
  });
