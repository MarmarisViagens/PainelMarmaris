// Substitui src/lib/open-negotiations.functions.ts: os leads vêm do servidor no Supabase e a soma é a mesma do original.
import { supabase } from "@/integrations/supabase/client";
import { summarizeOpenNegotiations, type ActiveLead, type OpenStage, type SellerVisibility } from "@/lib/open-negotiations";
import { servidor } from "./servidor-supabase";

export { getNegotiationHistory } from "@/lib/open-negotiations.functions";

type Resposta = { pipelineId: number; checkedAt: string; stages: OpenStage[]; leads: ActiveLead[] };

export async function getOpenNegotiations() {
  const [r, usuarios, config] = await Promise.all([
    servidor<Resposta>("kommo.negociacoes"),
    supabase.from("kommo_users").select("id,name"),
    supabase.from("org_settings").select("value").eq("key", "kommo_users_config").maybeSingle(),
  ]);
  if (usuarios.error || config.error) throw new Error("Não foi possível carregar os vendedores.");
  const vendedores = (usuarios.data ?? []).map((u) => ({ id: Number(u.id), name: u.name ?? `#${u.id}` }));
  const resumo = summarizeOpenNegotiations(
    r.leads, r.pipelineId, r.stages, vendedores, (config.data?.value ?? {}) as SellerVisibility,
  );
  return { ...resumo, pipelineId: r.pipelineId, checkedAt: r.checkedAt };
}
