import { summarizeOpenNegotiations, type ActiveLead, type OpenStage, type OpenSeller, type SellerVisibility } from "./open-negotiations";
import { saoPauloDay } from "./negotiation-history";

// Only the authenticated Kommo cron calls this; snapshot writes never depend on an open browser.
export async function captureNegotiationSnapshot(token: string, subdomain: string, pipelineId: number, stages: OpenStage[], sellers: OpenSeller[], config: SellerVisibility) {
  const activeStages = stages.filter(stage => stage.id !== 142 && stage.id !== 143);
  if (!activeStages.length) throw new Error("Etapas indisponíveis para registrar negociações");
  const filter = activeStages.map((stage, index) => `filter[statuses][${index}][pipeline_id]=${pipelineId}&filter[statuses][${index}][status_id]=${stage.id}`).join("&");
  const leads: ActiveLead[] = [];
  for (let page = 1; ; page++) {
    if (page > 1000) throw new Error("Consulta de negociações extensa demais");
    let response: Response | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch(`https://${subdomain}.kommo.com/api/v4/leads?${filter}&limit=250&page=${page}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000), cache: "no-store" });
      if (response.status !== 429 || attempt === 2) break;
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
    if (!response || (response.status !== 204 && !response.ok)) throw new Error("Falha ao registrar negociações no Kommo");
    const data = response.status === 204 ? null : await response.json() as { _embedded?: { leads?: ActiveLead[] }; _links?: { next?: unknown } };
    const items = data?._embedded?.leads ?? [];
    leads.push(...items);
    if (!data?._links?.next && items.length < 250) break;
  }
  const summary = summarizeOpenNegotiations(leads, pipelineId, activeStages, sellers, config);
  const checkedAt = new Date();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("kommo_negotiation_daily").upsert({ pipeline_id: pipelineId, day: saoPauloDay(checkedAt), checked_at: checkedAt.toISOString(), stages: summary.stages, rows: summary.rows });
  if (error) throw new Error("Não foi possível salvar o registro diário de negociações");
}