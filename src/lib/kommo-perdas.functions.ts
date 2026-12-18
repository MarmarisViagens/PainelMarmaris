import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAIN_PIPELINE = 10446327;
const LOST = 143;

async function kommo(path: string) {
  const token = process.env["KOMMO_LONG_LIVED_TOKEN"] ?? process.env["KOMMO_ACCESS_TOKEN"];
  const sub = process.env["KOMMO_SUBDOMAIN"] ?? "crmmarmaris";
  if (!token) throw new Error("Kommo não configurado");
  const res = await fetch(`https://${sub}.kommo.com/api/v4${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`Kommo ${res.status}`);
  return res.json();
}

const clean = (v: unknown) => String(v ?? "").replace(/[\u2028\u2029]/g, "").trim();

export type LostLead = {
  id: number;
  name: string;
  price: number;
  responsibleId: number;
  closedAt: string | null;
  lostFrom: string;
  motivo: string;
  fields: Array<{ name: string; value: string }>;
  stages: Array<{ name: string; hours: number }>;
};
export type LostResult = {
  rows: LostLead[];
  total: number;
  motivos: Array<[string, number]>;
  etapas: Array<[string, number]>;
};

async function pageAll<T>(fn: (a: number, b: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await fn(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export const getLostLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { sellerId: number; from: string; to: string; limit: number; motivo?: string; etapa?: string }) => ({
    sellerId: Number(d.sellerId) || 0,
    from: String(d.from),
    to: String(d.to),
    limit: Math.min(100, Math.max(1, Number(d.limit) || 10)),
    motivo: d.motivo ? String(d.motivo) : "",
    etapa: d.etapa ? String(d.etapa) : "",
  }))
  .handler(async ({ data, context }): Promise<LostResult> => {
    const sb = context.supabase;
    const [{ data: statuses }, { data: reasons }] = await Promise.all([
      sb.from("kommo_statuses").select("id,name"),
      sb.from("kommo_loss_reasons").select("id,name"),
    ]);
    const sName = new Map((statuses ?? []).map((s) => [Number(s.id), s.name as string]));
    const rName = new Map((reasons ?? []).map((r) => [Number(r.id), r.name as string]));

    type L = { id: number; name: string | null; price: number | null; responsible_user_id: number | null; closed_at: string | null; loss_reason_id: number | null };
    const all = await pageAll<L>((a, b) => {
      let q = sb
        .from("kommo_leads")
        .select("id,name,price,responsible_user_id,closed_at,loss_reason_id")
        .eq("is_lost", true)
        .eq("pipeline_id", MAIN_PIPELINE)
        .gte("closed_at", data.from)
        .lte("closed_at", data.to)
        .order("closed_at", { ascending: false })
        .order("id", { ascending: false })
        .range(a, b);
      if (data.sellerId) q = q.eq("responsible_user_id", data.sellerId);
      return q as unknown as PromiseLike<{ data: L[] | null; error: { message: string } | null }>;
    });

    // etapa de onde saiu para "perdido" (último evento para 143)
    type E = { lead_id: number; from_status_id: number | null; changed_at: string };
    const lostEv = await pageAll<E>((a, b) =>
      sb
        .from("kommo_lead_stage_events")
        .select("lead_id,from_status_id,changed_at")
        .eq("to_status_id", LOST)
        .eq("pipeline_id", MAIN_PIPELINE)
        .gte("changed_at", new Date(Date.parse(data.from) - 86_400_000).toISOString())
        .lte("changed_at", new Date(Date.parse(data.to) + 86_400_000).toISOString())
        .order("changed_at")
        .range(a, b) as unknown as PromiseLike<{ data: E[] | null; error: { message: string } | null }>,
    );
    const EXCLUDED = new Set([13272307, 13806663, 14048348, 14048364, 14048392]); // Alane, Ana Vitória
    const keep = all.filter((l) => !EXCLUDED.has(Number(l.responsible_user_id)));
    all.length = 0; all.push(...keep);
    const fromOf = new Map<number, number>();
    for (const e of lostEv) if (e.from_status_id) fromOf.set(Number(e.lead_id), Number(e.from_status_id));

    const motivoOf = (l: L) => (l.loss_reason_id ? rName.get(Number(l.loss_reason_id)) ?? "Sem motivo" : "Sem motivo");
    const etapaOf = (l: L) => {
      const f = fromOf.get(Number(l.id));
      return f ? sName.get(f) ?? `Etapa ${f}` : "Não identificada";
    };
    const count = (fn: (l: L) => string) => {
      const m = new Map<string, number>();
      for (const l of all) m.set(fn(l), (m.get(fn(l)) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const motivos = count(motivoOf);
    const etapas = count(etapaOf);
    const filtered = all.filter((l) => (!data.motivo || motivoOf(l) === data.motivo) && (!data.etapa || etapaOf(l) === data.etapa));
    const leads = filtered.slice(0, data.limit);
    if (!leads.length) return { rows: [], total: filtered.length, motivos, etapas };
    const ids = leads.map((l) => Number(l.id));

    const { data: events } = await sb
      .from("kommo_lead_stage_events")
      .select("lead_id,from_status_id,to_status_id,changed_at")
      .in("lead_id", ids)
      .order("changed_at");

    // campos preenchidos (ao vivo no Kommo)
    const fieldsOf = new Map<number, Array<{ name: string; value: string }>>();
    try {
      const qs = ids.map((id) => `filter[id][]=${id}`).join("&");
      const res = await kommo(`/leads?limit=250&${qs}`);
      for (const l of res?._embedded?.leads ?? []) {
        const f = (l.custom_fields_values ?? []).map((c: { field_name?: string; values?: Array<{ value?: unknown }> }) => ({
          name: clean(c.field_name),
          value: (c.values ?? []).map((v) => {
            const x = v.value;
            if (typeof x === "number" && x > 1e9 && x < 4e9) return new Date(x * 1000).toLocaleDateString("pt-BR");
            return clean(x);
          }).filter(Boolean).join(", "),
        })).filter((x: { value: string }) => x.value);
        fieldsOf.set(Number(l.id), f);
      }
    } catch {
      // segue sem campos
    }

    const rows = leads.map((l) => {
      const id = Number(l.id);
      const evs = (events ?? []).filter((e) => Number(e.lead_id) === id);
      const stages: Array<{ name: string; hours: number }> = [];
      for (let i = 0; i < evs.length; i++) {
        const cur = evs[i]!;
        const st = Number(cur.to_status_id);
        if (st === LOST) continue;
        const end = evs[i + 1]?.changed_at ?? l.closed_at;
        if (!end) continue;
        const hours = (Date.parse(end) - Date.parse(cur.changed_at)) / 3_600_000;
        stages.push({ name: sName.get(st) ?? `Etapa ${st}`, hours: Math.max(0, hours) });
      }
      return {
        id,
        name: l.name ?? "",
        price: Number(l.price ?? 0),
        responsibleId: Number(l.responsible_user_id ?? 0),
        closedAt: l.closed_at,
        lostFrom: etapaOf(l),
        motivo: motivoOf(l),
        fields: fieldsOf.get(id) ?? [],
        stages,
      };
    });
    return { rows, total: filtered.length, motivos, etapas };
  });

export type LeadMessage = { at: number; kind: "in" | "out" | "note"; channel: string; text: string | null; author: string };
export type Retomada = { at: number; channel: string; author: string; hoursSinceClient: number | null };
export type LeadHistory = { messages: LeadMessage[]; retomadas: Retomada[] };

const WINDOW_MS = 24 * 3_600_000;

export const getLeadMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { leadId: number }) => ({ leadId: Number(d.leadId) }))
  .handler(async ({ data, context }): Promise<LeadHistory> => {
    const { data: users } = await context.supabase.from("kommo_users").select("id,name");
    const uName = new Map((users ?? []).map((u) => [Number(u.id), u.name as string]));
    const chat: LeadMessage[] = [];
    const notes: LeadMessage[] = [];
    try {
      for (let page = 1; page <= 4; page++) {
        const ev = await kommo(
          `/events?limit=100&page=${page}&filter[entity][]=lead&filter[entity_id][]=${data.leadId}` +
            `&filter[type][]=incoming_chat_message&filter[type][]=outgoing_chat_message`,
        );
        const list = ev?._embedded?.events ?? [];
        for (const e of list) {
          const inc = e.type === "incoming_chat_message";
          chat.push({
            at: e.created_at * 1000,
            kind: inc ? "in" : "out",
            channel: e.value_after?.[0]?.message?.origin ?? "chat",
            text: null,
            author: inc ? "Cliente" : uName.get(Number(e.created_by)) ?? (e.created_by ? "Vendedora" : "Automação"),
          });
        }
        if (list.length < 100) break;
      }
    } catch { /* ignora */ }
    try {
      const nt = await kommo(`/leads/${data.leadId}/notes?limit=10&order[created_at]=desc`);
      for (const n of nt?._embedded?.notes ?? []) {
        const text = clean(n.params?.text);
        if (!text) continue;
        notes.push({ at: n.created_at * 1000, kind: "note", channel: n.params?.service ?? "nota", text, author: uName.get(Number(n.created_by)) ?? "Sistema" });
      }
    } catch { /* ignora */ }

    // Retomada = mensagem enviada com a janela de 24h do WhatsApp fechada
    // (só é possível com modelo aprovado pela Meta).
    const asc = [...chat].sort((a, b) => a.at - b.at);
    const retomadas: Retomada[] = [];
    let lastIn: number | null = null;
    let lastOut: number | null = null;
    for (const m of asc) {
      if (m.kind === "in") { lastIn = m.at; continue; }
      const closed = lastIn === null || m.at - lastIn > WINDOW_MS;
      const newBurst = lastOut === null || m.at - lastOut > 60_000;
      if (m.channel === "waba" && closed && newBurst && lastIn !== null) {
        retomadas.push({ at: m.at, channel: m.channel, author: m.author, hoursSinceClient: (m.at - lastIn) / 3_600_000 });
      }
      lastOut = m.at;
    }

    const messages = [...chat, ...notes].sort((a, b) => b.at - a.at).slice(0, 10);
    return { messages, retomadas: retomadas.reverse() };
  });
