import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Reportei: projeto "Marmaris" → integração Meta Ads (CA1 - MARMARIS)
const FB_ADS_INTEGRATION_ID = 3611396;

const M = (id: string, key: string, metric: string) => ({
  id, reference_key: `fb_ads:${key}`, component: "number_v1", metrics: [metric], dimensions: [],
});
const METRICS = {
  spend: M("7fc9ec40-692b-4354-81ed-a497a0b38bdd", "spend", "spend"),
  impressions: M("6b0919f7-2a6c-446f-8f04-2524609f5b8a", "impressions", "impressions"),
  reach: M("9c34d6c8-18bd-4d1a-83cf-f26d3b98ff14", "reach", "reach"),
  clicks: M("24e97912-c9b7-4b41-b719-46b86da89011", "clicks", "clicks"),
  linkClicks: M("b5b23d8c-5d9e-49d2-8162-38e1df9b2017", "inline_link_clicks", "inline_link_clicks"),
  conversas: M(
    "296b98d1-f9c4-44d1-9d2b-1b21d1509fb5",
    "actions_onsite_conversion.messaging_conversation_started_7d",
    "actions:onsite_conversion.messaging_conversation_started_7d",
  ),
} as const;

export type ReporteiTotals = Record<keyof typeof METRICS, number>;
export type ReporteiRange = { key: string; start: string; end: string };

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const getReporteiAds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ranges: z.array(z.object({ key: z.string().max(40), start: date, end: date })).min(1).max(24) }).parse(d),
  )
  .handler(async ({ data }): Promise<Record<string, ReporteiTotals | null>> => {
    const token = process.env["REPORTEI_API_TOKEN"];
    if (!token) throw new Error("Token do Reportei não configurado");
    const entries = Object.entries(METRICS) as Array<[keyof typeof METRICS, (typeof METRICS)[keyof typeof METRICS]]>;

    const fetchRange = async (r: ReporteiRange): Promise<ReporteiTotals | null> => {
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await fetch("https://app.reportei.com/api/v2/metrics/get-data", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({
            integration_id: FB_ADS_INTEGRATION_ID, start: r.start, end: r.end,
            metrics: entries.map(([, m]) => m),
          }),
        });
        if (!res.ok) {
          console.error(`Reportei ${r.key} [${res.status}]: ${await res.text()}`);
          await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)));
          continue;
        }
        const j = (await res.json()) as { data?: Record<string, { values?: unknown }> };
        const out = {} as ReporteiTotals;
        for (const [k, m] of entries) out[k] = Number(j.data?.[m.id]?.values ?? 0) || 0;
        return out;
      }
      return null;
    };

    // sequencial: o Reportei limita requisições simultâneas
    const result: Record<string, ReporteiTotals | null> = {};
    for (const r of data.ranges) result[r.key] = await fetchRange(r).catch(() => null);
    return result;
  });
