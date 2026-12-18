import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { ufFromPhone } from "@/lib/ddd-uf";

const WON_STATUS = 142;
const LOST_STATUS = 143;
const MAX_PAGES = 60; // limite de trabalho por execução (250 leads/página)
const LOCK_MINUTES = 10;

const DESTINO_FIELD_ID = 762360;
const DATA_VENDA_FIELD_ID = 844896;

function saleDateOf(l: KommoLead): string | null {
  const f = (l.custom_fields_values ?? []).find((x) => x.field_id === DATA_VENDA_FIELD_ID);
  const v = Number(f?.values?.[0]?.value ?? 0);
  return v ? new Date(v * 1000).toISOString() : null;
}

type KommoLead = {
  id: number;
  name?: string;
  price?: number;
  responsible_user_id?: number;
  status_id?: number;
  pipeline_id?: number;
  loss_reason_id?: number | null;
  created_at?: number;
  updated_at?: number;
  closed_at?: number | null;
  is_deleted?: boolean;
  custom_fields_values?: Array<{
    field_id?: number;
    values?: Array<{ value?: string | number }>;
  }> | null;
  _embedded?: { contacts?: Array<{ id: number; is_main?: boolean }> };
};

const LOSS_FIELD_ID = 21708;
const cleanText = (v?: string | number) => String(v ?? "").replace(/[\u2028\u2029]/g, "").trim();

function lossReasonOf(l: KommoLead): number | null {
  const f = (l.custom_fields_values ?? []).find((x) => x.field_id === LOSS_FIELD_ID);
  const enumId = (f?.values?.[0] as { enum_id?: number } | undefined)?.enum_id;
  return enumId ?? l.loss_reason_id ?? null;
}

const ORIGEM_FIELD_ID = 901553;
function origemOf(l: KommoLead): string | null {
  const f = (l.custom_fields_values ?? []).find((x) => x.field_id === ORIGEM_FIELD_ID);
  const v = cleanText(f?.values?.[0]?.value as string | undefined);
  return v || null;
}

function destinosOf(l: KommoLead): string[] | null {
  const f = (l.custom_fields_values ?? []).find((x) => x.field_id === DESTINO_FIELD_ID);
  const vals = (f?.values ?? [])
    .map((v) => String(v.value ?? "").trim())
    .filter((v) => v.length > 0);
  return vals.length ? vals : null;
}


type KommoContact = {
  id: number;
  custom_fields_values?: Array<{
    field_code?: string;
    values?: Array<{ value?: string }>;
  }> | null;
};


const ts = (v?: number | null) => (v ? new Date(v * 1000).toISOString() : null);

async function kommoGet(path: string, token: string, subdomain: string) {
  const res = await fetch(`https://${subdomain}.kommo.com/api/v4${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (res.status === 204) return null;
  if (!res.ok) {
    throw new Error(`Kommo ${path} -> ${res.status} ${await res.text()}`);
  }
  return res.json();
}

const EVENT_PAGES = 40; // 100 eventos por página por execução

type KommoEvent = {
  id?: string;
  type?: string;
  entity_id?: number;
  entity_type?: string;
  created_by?: number;
  created_at?: number;
  value_before?: Array<{ lead_status?: { id?: number; pipeline_id?: number } }>;
  value_after?: Array<{ lead_status?: { id?: number; pipeline_id?: number } }>;
};

/** Sincroniza o histórico de mudanças de etapa (eventos lead_status_changed). */
async function syncStageEvents(
  token: string,
  subdomain: string,
  supabaseAdmin: { from: (t: string) => any },
  state: { events_cursor_at?: number | null; events_backfill_done?: boolean | null } | null,
) {
  let cursor = Math.max(0, (state?.events_cursor_at ?? 0) - 60);
  let page = 1;
  let inserted = 0;

  while (page <= EVENT_PAGES) {
    const qs =
      `/events?limit=100&page=${page}&filter[type][]=lead_status_changed` +
      `&filter[entity][]=lead&order[created_at]=asc` +
      (cursor ? `&filter[created_at][from]=${cursor}` : "");
    let data: any;
    try {
      data = await kommoGet(qs, token, subdomain);
    } catch {
      break; // não derruba o sync de leads
    }
    const events: KommoEvent[] = data?._embedded?.events ?? [];
    if (!events.length) break;

    const rows = events
      .filter((e) => e.entity_id && e.created_at)
      .map((e) => {
        const before = e.value_before?.[0]?.lead_status;
        const after = e.value_after?.[0]?.lead_status;
        return {
          lead_id: e.entity_id as number,
          pipeline_id: after?.pipeline_id ?? before?.pipeline_id ?? null,
          from_status_id: before?.id ?? null,
          to_status_id: after?.id ?? null,
          responsible_user_id: e.created_by ?? null,
          changed_at: new Date((e.created_at as number) * 1000).toISOString(),
        };
      })
      .filter((r) => r.to_status_id != null);

    if (rows.length) {
      const { error } = await supabaseAdmin
        .from("kommo_lead_stage_events")
        .upsert(rows, { onConflict: "lead_id,changed_at,to_status_id", ignoreDuplicates: true });
      if (!error) inserted += rows.length;
    }

    for (const e of events) if ((e.created_at ?? 0) > cursor) cursor = e.created_at ?? cursor;
    if (events.length < 100) break;
    page += 1;
  }

  return { cursor, inserted, done: page <= EVENT_PAGES };
}

async function runSync(full: boolean) {
  const token = process.env["KOMMO_LONG_LIVED_TOKEN"] ?? process.env["KOMMO_ACCESS_TOKEN"];
  const subdomain = process.env["KOMMO_SUBDOMAIN"] ?? "crmmarmaris";
  if (!token) throw new Error("KOMMO_LONG_LIVED_TOKEN não configurado");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // ---- trava de execução única ----
  const nowIso = new Date().toISOString();
  const { data: state } = await supabaseAdmin
    .from("kommo_sync_state")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (state?.locked_until && state.locked_until > nowIso) {
    return { skipped: true, reason: "sync já em andamento" };
  }

  await supabaseAdmin.from("kommo_sync_state").upsert({
    id: "default",
    locked_until: new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString(),
    status: "running",
    last_error: null,
    updated_at: nowIso,
  });

  const finish = async (patch: Record<string, unknown>) => {
    await supabaseAdmin
      .from("kommo_sync_state")
      .update({ locked_until: null, updated_at: new Date().toISOString(), ...patch })
      .eq("id", "default");
  };

  try {
    // ---- referências: funis, etapas, usuários, motivos de perda ----
    const pipelinesRes = await kommoGet("/leads/pipelines", token, subdomain);
    const pipelines: Array<{
      id: number; name?: string; sort?: number; is_main?: boolean;
      _embedded?: { statuses?: Array<{ id: number; name?: string; sort?: number; type?: number; color?: string }> };
    }> = pipelinesRes?._embedded?.pipelines ?? [];
    type StatusRow = {
      id: number; pipeline_id: number; name: string; sort: number; type: number;
      color: string | null; updated_at: string;
    };
    const statuses: StatusRow[] = [];
    for (const p of pipelines) {
      for (const s of p._embedded?.statuses ?? []) {
        statuses.push({
          id: s.id,
          pipeline_id: p.id,
          name: s.name ?? "",
          sort: s.sort ?? 0,
          type: s.type ?? 0,
          color: s.color ?? null,
          updated_at: new Date().toISOString(),
        });
      }
    }
    if (pipelines.length) {
      await supabaseAdmin.from("kommo_pipelines").upsert(
        pipelines.map((p: { id: number; name?: string; sort?: number; is_main?: boolean }) => ({
          id: p.id,
          name: p.name ?? "",
          sort: p.sort ?? 0,
          is_main: Boolean(p.is_main),
          updated_at: new Date().toISOString(),
        })),
      );
    }
    if (statuses.length) await supabaseAdmin.from("kommo_statuses").upsert(statuses);

    const usersRes = await kommoGet("/users?limit=250", token, subdomain);
    const users: Array<{ id: number; name?: string; email?: string }> = usersRes?._embedded?.users ?? [];
    if (users.length) {
      await supabaseAdmin.from("kommo_users").upsert(
        users.map((u: { id: number; name?: string; email?: string }) => ({
          id: u.id,
          name: u.name ?? "",
          email: u.email ?? "",
          updated_at: new Date().toISOString(),
        })),
      );
    }

    const lossRes = await kommoGet("/leads/loss_reasons?limit=250", token, subdomain);
    const lossReasons: Array<{ id: number; name?: string }> = lossRes?._embedded?.loss_reasons ?? [];
    // opções do campo personalizado "Motivo de perda" (lista atualizada)
    try {
      const fieldRes = await kommoGet(`/leads/custom_fields/${LOSS_FIELD_ID}`, token, subdomain);
      for (const e of (fieldRes?.enums ?? []) as Array<{ id: number; value?: string }>) {
        lossReasons.push({ id: e.id, name: cleanText(e.value) });
      }
    } catch {
      // segue só com os motivos nativos
    }
    if (lossReasons.length) {
      await supabaseAdmin.from("kommo_loss_reasons").upsert(
        lossReasons.map((r: { id: number; name?: string }) => ({
          id: r.id,
          name: r.name ?? "",
          updated_at: new Date().toISOString(),
        })),
      );
    }

    // ---- backfill único: motivo de perda do campo personalizado nos leads perdidos antigos ----
    try {
      const { data: bf } = await supabaseAdmin.from("org_settings").select("value").eq("key", "loss_field_backfill").maybeSingle();
      const bfState = (bf?.value ?? { page: 1, done: false }) as { page: number; done: boolean };
      if (!bfState.done) {
        let p = bfState.page;
        let done = false;
        for (let i = 0; i < 20; i++, p++) {
          const res = await kommoGet(
            `/leads?filter[statuses][0][pipeline_id]=10446327&filter[statuses][0][status_id]=${LOST_STATUS}&limit=250&page=${p}`,
            token,
            subdomain,
          );
          const ls: KommoLead[] = res?._embedded?.leads ?? [];
          if (!ls.length) { done = true; break; }
          for (const l of ls) {
            const f = (l.custom_fields_values ?? []).find((x) => x.field_id === LOSS_FIELD_ID);
            const eid = (f?.values?.[0] as { enum_id?: number } | undefined)?.enum_id;
            if (eid) await supabaseAdmin.from("kommo_leads").update({ loss_reason_id: eid }).eq("id", l.id);
          }
        }
        await supabaseAdmin.from("org_settings").upsert({ key: "loss_field_backfill", value: { page: p, done }, updated_at: new Date().toISOString() });
      }
    } catch {
      // tenta de novo na próxima sincronização
    }

    // ---- leads (incremental por updated_at) ----
    const since = full ? 0 : Math.max(0, (state?.cursor_updated_at ?? 0) - 3600);
    let page = 1;
    let total = 0;
    let maxUpdated = state?.cursor_updated_at ?? 0;

    while (page <= MAX_PAGES) {
      const query =
        `/leads?limit=250&page=${page}&order[updated_at]=asc&with=contacts` +
        (since ? `&filter[updated_at][from]=${since}` : "");
      const data = await kommoGet(query, token, subdomain);
      const leads: KommoLead[] = data?._embedded?.leads ?? [];
      if (!leads.length) break;

      // ---- telefone/UF via contato principal ----
      const contactOfLead = new Map<number, number>();
      const contactIds = new Set<number>();
      for (const l of leads) {
        const cs = l._embedded?.contacts ?? [];
        const main = cs.find((c) => c.is_main) ?? cs[0];
        if (main?.id) {
          contactOfLead.set(l.id, main.id);
          contactIds.add(main.id);
        }
      }
      const phoneOfContact = new Map<number, string>();
      const ids = [...contactIds];
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const qs = chunk.map((id) => `filter[id][]=${id}`).join("&");
        try {
          const cRes = await kommoGet(`/contacts?limit=250&${qs}`, token, subdomain);
          const contacts: KommoContact[] = cRes?._embedded?.contacts ?? [];
          for (const c of contacts) {
            const field = (c.custom_fields_values ?? []).find(
              (f) => f.field_code === "PHONE",
            );
            const val = field?.values?.[0]?.value;
            if (val) phoneOfContact.set(c.id, String(val));
          }
        } catch {
          // ignora falha pontual de contatos; leads seguem sem UF
        }
      }

      const rows = leads
        .filter((l) => !l.is_deleted)
        .map((l) => {
          const cid = contactOfLead.get(l.id);
          const phone = cid ? phoneOfContact.get(cid) ?? null : null;
          return {
            id: l.id,
            name: l.name ?? "",
            price: l.price ?? 0,
            pipeline_id: l.pipeline_id ?? null,
            status_id: l.status_id ?? null,
            responsible_user_id: l.responsible_user_id ?? null,
            loss_reason_id: lossReasonOf(l),
            is_won: l.status_id === WON_STATUS,
            is_lost: l.status_id === LOST_STATUS,
            created_at_kommo: ts(l.created_at),
            updated_at_kommo: ts(l.updated_at),
            closed_at: ts(l.closed_at),
            phone,
            uf: ufFromPhone(phone),
            destinos: destinosOf(l),
            sale_date: saleDateOf(l),
            origem: origemOf(l),
            synced_at: new Date().toISOString(),
          };
        });

      if (rows.length) {
        const { error } = await supabaseAdmin.from("kommo_leads").upsert(rows);
        if (error) throw new Error(`upsert leads: ${error.message}`);
        total += rows.length;
      }
      for (const l of leads) if ((l.updated_at ?? 0) > maxUpdated) maxUpdated = l.updated_at ?? 0;

      if (leads.length < 250) break;
      page += 1;
    }


    const { count } = await supabaseAdmin
      .from("kommo_leads")
      .select("id", { count: "exact", head: true });

    // ---- histórico de mudanças de etapa ----
    const ev = await syncStageEvents(token, subdomain, supabaseAdmin as never, state as never);
    const { count: evCount } = await supabaseAdmin
      .from("kommo_lead_stage_events")
      .select("id", { count: "exact", head: true });

    // Latest complete live position per day, independent of anyone viewing the dashboard.
    const salesPipeline = pipelines.find(p => (p.name ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("funil de vendas"));
    if (salesPipeline) {
      try {
        const { data: config, error: configError } = await supabaseAdmin.from("org_settings").select("value").eq("key", "kommo_users_config").maybeSingle();
        if (configError) throw configError;
        const { captureNegotiationSnapshot } = await import("@/lib/negotiation-snapshot.server");
        await captureNegotiationSnapshot(token, subdomain, salesPipeline.id, statuses.filter(s => s.pipeline_id === salesPipeline.id), users.map(u => ({ id: u.id, name: u.name ?? `#${u.id}` })), (config?.value ?? {}) as import("@/lib/open-negotiations").SellerVisibility);
      } catch (error) {
        console.error("Falha no registro diário de negociações", error instanceof Error ? error.message : "Erro inesperado");
      }
    }

    await finish({
      status: "idle",
      last_synced_at: new Date().toISOString(),
      cursor_updated_at: maxUpdated,
      leads_count: count ?? 0,
      events_cursor_at: ev.cursor,
      events_count: evCount ?? 0,
    });

    return { ok: true, upserted: total, pages: page, total_leads: count ?? 0 };
  } catch (err) {
    await finish({ status: "error", last_error: String((err as Error).message ?? err) });
    throw err;
  }
}

export const Route = createFileRoute("/api/public/kommo-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get("x-kommo-sync-secret");
        let authorized = false;
        if (provided) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data } = await supabaseAdmin
            .from("kommo_sync_config")
            .select("secret")
            .eq("id", "default")
            .maybeSingle();
          const expected = data?.secret ?? "";
          authorized =
            expected.length > 0 &&
            provided.length === expected.length &&
            provided === expected;
        }
        if (!authorized) {
          const denied = await authenticateCronRequest(request);
          if (denied) return denied;
        }
        const url = new URL(request.url);
        try {
          const result = await runSync(url.searchParams.get("full") === "1");
          return Response.json(result);
        } catch (err) {
          return Response.json(
            { ok: false, error: String((err as Error).message ?? err) },
            { status: 500 },
          );
        }
      },
    },
  },
});
