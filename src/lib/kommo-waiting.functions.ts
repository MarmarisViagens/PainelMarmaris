import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { unansweredTalks, isEligibleTalk, type ChatEvent } from "./waiting-conversations";

type Talk = { talk_id: number; created_at: number; entity_type: string; entity_id: number; is_in_work: boolean; origin: string };
type Lead = { id: number; name: string; pipeline_id: number; status_id: number; responsible_user_id: number };
type Task = { id: number; entity_id: number; text: string; complete_till: number; is_completed: boolean };
type ApiPage<T> = { _embedded?: Record<string, T[]>; _links?: { next?: { href?: string } } };
export type WaitingRow = {
  talkId: number; leadId: number; name: string; sellerId: number; seller: string; stage: string;
  startedAt: number; lastIncoming: number; waitingSeconds: number; channel: string; url: string;
  tasks: Array<{ id: number; text: string; dueAt: number }>;
};
export type WaitingResult = { rows: WaitingRow[]; checkedAt: number; error: string | null };

export const getWaitingConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { since: string }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.since) || !Number.isFinite(Date.parse(`${input.since}T00:00:00-03:00`))) throw new Error("Data inválida");
    return { since: input.since };
  })
  .handler(async ({ data, context }): Promise<WaitingResult> => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_module_perm", { _user: context.userId, _module: "funnel", _edit: false });
    if (permissionError || !allowed) throw new Error("Sem permissão para o Funil de Vendas");
    const now = Math.floor(Date.now() / 1000);
    const since = Date.parse(`${data.since}T00:00:00-03:00`) / 1000;
    const token = process.env["KOMMO_LONG_LIVED_TOKEN"] ?? process.env["KOMMO_ACCESS_TOKEN"];
    const subdomain = process.env["KOMMO_SUBDOMAIN"] ?? "crmmarmaris";
    if (!token || !/^[a-z0-9-]+$/i.test(subdomain)) return { rows: [], checkedAt: now, error: "A conexão com o Kommo não está disponível." };
    const base = `https://${subdomain}.kommo.com`;
    async function api<T>(path: string): Promise<T | null> {
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(`${base}/api/v4${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
        if (res.status === 204) return null;
        if (res.status === 429 && attempt < 2) { await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1))); continue; }
        if (!res.ok) throw new Error(`Kommo ${res.status}`);
        return await res.json() as T;
      }
      throw new Error("Kommo indisponível");
    }
    async function pages<T>(path: string, collection: string): Promise<T[]> {
      const rows: T[] = [];
      for (let page = 1; page <= 1000; page++) {
        const response = await api<ApiPage<T>>(`${path}&limit=100&page=${page}`);
        const items = response?._embedded?.[collection] ?? [];
        rows.push(...items);
        if (items.length < 100) return rows;
      }
      throw new Error("Consulta muito extensa; escolha uma data mais recente");
    }
    try {
      // Do not filter events by entity=lead: Kommo omits current chat events on that path.
      // Scan all messages since the selected conversation start date; no first-page shortcut.
      const events = await pages<ChatEvent>(`/events?filter[type][]=incoming_chat_message&filter[type][]=outgoing_chat_message&filter[created_at][from]=${since}`, "events");
      const pending = unansweredTalks(events, now);
      const talks = new Map<number, Talk>();
      for (let i = 0; i < pending.length; i += 4) {
        await Promise.all(pending.slice(i, i + 4).map(async p => {
          const talk = await api<Talk>(`/talks/${p.talkId}`);
          if (talk?.entity_type === "lead" && talk.is_in_work && talk.created_at >= since) talks.set(p.talkId, talk);
        }));
      }
      const ids = [...new Set([...talks.values()].map(t => t.entity_id))];
      const leads = new Map<number, Lead>();
      for (let i = 0; i < ids.length; i += 100) {
        const query = ids.slice(i, i + 100).map(id => `filter[id][]=${id}`).join("&");
        for (const lead of await pages<Lead>(`/leads?${query}`, "leads")) leads.set(lead.id, lead);
      }
      const eligibleIds = [...new Set([...talks.values()].filter(t => {
        const lead = leads.get(t.entity_id);
        return lead && isEligibleTalk(t, lead, since);
      }).map(t => t.entity_id))];
      const tasks: Task[] = [];
      for (let i = 0; i < eligibleIds.length; i += 50) {
        const query = eligibleIds.slice(i, i + 50).map(id => `filter[entity_id][]=${id}`).join("&");
        tasks.push(...await pages<Task>(`/tasks?filter[entity_type]=leads&filter[is_completed]=0&${query}`, "tasks"));
      }
      const [{ data: users, error: usersError }, { data: statuses, error: statusesError }] = await Promise.all([
        context.supabase.from("kommo_users").select("id,name"),
        context.supabase.from("kommo_statuses").select("id,name").eq("pipeline_id", 10446327),
      ]);
      if (usersError || statusesError) throw new Error("Não foi possível carregar vendedores e etapas");
      const rows: WaitingRow[] = [];
      for (const p of pending) {
        const talk = talks.get(p.talkId);
        const lead = talk ? leads.get(talk.entity_id) : undefined;
        if (!talk || !lead || !isEligibleTalk(talk, lead, since)) continue;
        rows.push({
          talkId: p.talkId, leadId: lead.id, name: lead.name, sellerId: lead.responsible_user_id,
          seller: users?.find(u => Number(u.id) === lead.responsible_user_id)?.name ?? `#${lead.responsible_user_id}`,
          stage: statuses?.find(s => Number(s.id) === lead.status_id)?.name ?? `Etapa ${lead.status_id}`,
          startedAt: talk.created_at, lastIncoming: p.lastIncoming, waitingSeconds: p.waitingSeconds,
          channel: talk.origin, url: `${base}/leads/detail/${lead.id}/`,
          tasks: tasks.filter(t => t.entity_id === lead.id && !t.is_completed).map(t => ({ id: t.id, text: t.text || "Tarefa", dueAt: t.complete_till })).sort((a,b) => a.dueAt - b.dueAt),
        });
      }
      return { rows: rows.sort((a,b) => b.waitingSeconds - a.waitingSeconds), checkedAt: now, error: null };
    } catch (error) {
      console.error("Falha ao consultar atendimentos pendentes", error instanceof Error ? error.message : "Erro inesperado");
      return { rows: [], checkedAt: now, error: "Não foi possível conferir todas as conversas no Kommo. Tente atualizar ou escolha uma data mais recente." };
    }
  });