export type OpenStage = { id: number; name: string; sort: number };
export type OpenSeller = { id: number; name: string };
export type ActiveLead = { id: number; pipeline_id: number; status_id: number; responsible_user_id: number };
export type SellerVisibility = Record<string, { visivel?: boolean; setor?: string }>;

export function excludedFromOpenNegotiations(name: string) {
  const normalized = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return /\balane\b|\bana vitoria\b|\bdanieli garcia\b/.test(normalized);
}

export function summarizeOpenNegotiations(leads: ActiveLead[], pipelineId: number, stages: OpenStage[], sellers: OpenSeller[], config: SellerVisibility) {
  const activeStages = stages.filter(s => s.id !== 142 && s.id !== 143).sort((a, b) => a.sort - b.sort);
  const stageIds = new Set(activeStages.map(s => s.id));
  const excludedIds = new Set(sellers.filter(s => excludedFromOpenNegotiations(s.name)).map(s => s.id));
  const current = [...new Map(leads.map(l => [l.id, l])).values()].filter(l =>
    l.pipeline_id === pipelineId && stageIds.has(l.status_id) && !excludedIds.has(l.responsible_user_id) && config[l.responsible_user_id]?.visivel !== false);
  const sellerIds = new Set(current.map(l => l.responsible_user_id));
  for (const s of sellers) if (!excludedIds.has(s.id) && config[s.id]?.setor === "vendas" && config[s.id]?.visivel !== false) sellerIds.add(s.id);
  const rows = [...sellerIds].map(id => {
    const own = current.filter(l => l.responsible_user_id === id);
    return { id, name: sellers.find(s => s.id === id)?.name ?? (id ? `Responsável #${id}` : "Sem responsável"), total: own.length,
      counts: activeStages.map(s => own.filter(l => l.status_id === s.id).length) };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));
  return { stages: activeStages, rows, total: current.length, totals: activeStages.map(s => current.filter(l => l.status_id === s.id).length) };
}