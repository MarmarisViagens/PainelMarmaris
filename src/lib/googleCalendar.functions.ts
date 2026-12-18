import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev";
const CONNECTOR_ID = "google_calendar";

type GoogleEvent = {
  id: string;
  summary: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  location: string | null;
  htmlLink: string | null;
};

/** Inicia o consentimento OAuth do Google Agenda para o usuário logado. */
export const startGoogleCalendarConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientAPIKey = process.env["GOOGLE_CALENDAR_APP_USER_CONNECTOR_CLIENT_API_KEY"];
    if (!clientAPIKey) {
      throw new Error("GOOGLE_CALENDAR_APP_USER_CONNECTOR_CLIENT_API_KEY não está configurada.");
    }
    const request = getRequest();
    if (!request) throw new Error("A conexão precisa começar a partir de uma requisição do app.");
    const url = new URL(request.url);
    const sandboxHost = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const returnUrl = new URL(
      "/oauth/google-calendar/return",
      sandboxHost ? `https://${sandboxHost}` : url.origin,
    ).toString();

    const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
    const { getConnectionKeyForUser, GOOGLE_CALENDAR_SCOPES } = await import("@/lib/googleCalendar.server");
    const existing = await getConnectionKeyForUser(context.userId, CONNECTOR_ID);

    const { authorizationUrl } = await authorizeAppUserOAuth({
      gatewayBaseUrl: GATEWAY_BASE_URL,
      connectorId: CONNECTOR_ID,
      appUserId: context.userId,
      clientAPIKey,
      returnUrl,
      ...(existing ? { connectionAPIKey: existing } : {}),
      credentialsConfiguration: { scopes: GOOGLE_CALENDAR_SCOPES },
    });
    return { authorizationUrl };
  });

/** Troca o código de uma vez por todas pela credencial do usuário e a guarda cifrada. */
export const completeGoogleCalendarConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { code: string }) => input)
  .handler(async ({ data, context }) => {
    const { exchangeAppUserOAuthCode } = await import("@/integrations/lovable/appUserConnector");
    const { saveConnectionKeyForUser } = await import("@/lib/googleCalendar.server");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY_BASE_URL, data.code);
    if (connectorId !== CONNECTOR_ID) throw new Error("A autorização retornou um serviço diferente.");
    await saveConnectionKeyForUser(context.userId, connectorId, connectionAPIKey);
    return { ok: true };
  });

/** Estado da ligação com o Google Agenda do usuário logado. */
export const getGoogleCalendarStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionKeyForUser, GOOGLE_CALENDAR_SCOPES, markReconnectRequired } = await import(
      "@/lib/googleCalendar.server"
    );
    const connectionAPIKey = await getConnectionKeyForUser(context.userId, CONNECTOR_ID);
    if (!connectionAPIKey)
      return { connected: false, reconnectRequired: false, email: null as string | null, aviso: null as string | null };

    const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
    const res = await callAsAppUser({
      gatewayBaseUrl: GATEWAY_BASE_URL,
      connectionAPIKey,
      connectorId: CONNECTOR_ID,
      path: "/calendar/v3/users/me/calendarList/primary",
      requiredScopes: GOOGLE_CALENDAR_SCOPES,
    });
    if (await appUserReconnectRequired(res)) {
      await markReconnectRequired(context.userId, CONNECTOR_ID, true);
      return { connected: false, reconnectRequired: true, email: null as string | null, aviso: null as string | null };
    }
    if (!res.ok) {
      const body = await res.text();
      console.error(`Google Calendar status failed [${res.status}]: ${body}`);
      const apiDesativada = body.includes("SERVICE_DISABLED") || body.includes("accessNotConfigured");
      return {
        connected: false,
        reconnectRequired: false,
        email: null as string | null,
        aviso: apiDesativada
          ? "A conta foi autorizada, mas a API do Google Agenda ainda está desativada no projeto do Google Cloud da empresa. Ative \"Google Calendar API\" no Google Cloud e tente novamente em alguns minutos."
          : `O Google recusou a leitura da agenda (erro ${res.status}).`,
      };
    }
    const cal = (await res.json()) as { id?: string; summary?: string };
    await markReconnectRequired(context.userId, CONNECTOR_ID, false);
    return {
      connected: true,
      reconnectRequired: false,
      email: cal.id ?? cal.summary ?? null,
      aviso: null as string | null,
    };
  });

/** Remove a ligação do usuário com o Google Agenda. */
export const disconnectGoogleCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionKeyForUser, deleteConnectionForUser } = await import("@/lib/googleCalendar.server");
    const connectionAPIKey = await getConnectionKeyForUser(context.userId, CONNECTOR_ID);
    if (connectionAPIKey) {
      const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector");
      try {
        await disconnectAppUser({ gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey, connectorId: CONNECTOR_ID });
      } catch (e) {
        console.error("Google Calendar disconnect:", e);
      }
    }
    await deleteConnectionForUser(context.userId, CONNECTOR_ID);
    return { ok: true };
  });

function dateOnly(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function addDaysISO(day: string, days: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Envia reuniões e tarefas com prazo do usuário para a agenda pessoal dele. */
export const syncGoogleCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionKeyForUser, getSyncedEventId, rememberSyncedEvent, markReconnectRequired, GOOGLE_CALENDAR_SCOPES } =
      await import("@/lib/googleCalendar.server");
    const connectionAPIKey = await getConnectionKeyForUser(context.userId, CONNECTOR_ID);
    if (!connectionAPIKey) return { connected: false, reunioes: 0, tarefas: 0, reconnectRequired: false };

    const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
    let reconnect = false;

    async function upsertEvent(sourceType: string, sourceKey: string, body: Record<string, unknown>) {
      if (reconnect) return false;
      const existingId = await getSyncedEventId(context.userId, sourceType, sourceKey);
      const path = existingId
        ? `/calendar/v3/calendars/primary/events/${encodeURIComponent(existingId)}`
        : "/calendar/v3/calendars/primary/events";
      const res = await callAsAppUser({
        gatewayBaseUrl: GATEWAY_BASE_URL,
        connectionAPIKey: connectionAPIKey!,
        connectorId: CONNECTOR_ID,
        path,
        requiredScopes: GOOGLE_CALENDAR_SCOPES,
        init: {
          method: existingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      });
      if (await appUserReconnectRequired(res)) {
        reconnect = true;
        await markReconnectRequired(context.userId, CONNECTOR_ID, true);
        return false;
      }
      if (res.status === 404 && existingId) {
        // Evento apagado no Google: recria do zero.
        const recreate = await callAsAppUser({
          gatewayBaseUrl: GATEWAY_BASE_URL,
          connectionAPIKey: connectionAPIKey!,
          connectorId: CONNECTOR_ID,
          path: "/calendar/v3/calendars/primary/events",
          requiredScopes: GOOGLE_CALENDAR_SCOPES,
          init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        });
        if (!recreate.ok) {
          console.error(`Google Calendar recreate failed [${recreate.status}]: ${await recreate.text()}`);
          return false;
        }
        const created = (await recreate.json()) as { id?: string };
        if (created.id) await rememberSyncedEvent(context.userId, sourceType, sourceKey, created.id);
        return true;
      }
      if (!res.ok) {
        console.error(`Google Calendar upsert failed [${res.status}]: ${await res.text()}`);
        return false;
      }
      const saved = (await res.json()) as { id?: string };
      if (saved.id) await rememberSyncedEvent(context.userId, sourceType, sourceKey, saved.id);
      return true;
    }

    // 1) Reuniões: criadas pelo usuário ou em que ele foi convidado (e não recusou).
    const desde = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: meetings } = await context.supabase
      .from("meetings")
      .select("id,title,description,location,starts_at,ends_at,created_by,meeting_participants(user_id,status)")
      .gte("starts_at", desde)
      .order("starts_at", { ascending: true })
      .limit(200);

    let reunioes = 0;
    for (const m of (meetings ?? []) as any[]) {
      const parts = (m.meeting_participants ?? []) as { user_id: string; status: string }[];
      const mine = m.created_by === context.userId;
      const invited = parts.find((p) => p.user_id === context.userId);
      if (!mine && (!invited || invited.status === "recusada")) continue;
      const start = m.starts_at as string;
      const end = (m.ends_at as string) || new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString();
      const ok = await upsertEvent("meeting", m.id as string, {
        summary: m.title,
        description: m.description || undefined,
        location: m.location || undefined,
        start: { dateTime: new Date(start).toISOString(), timeZone: "America/Sao_Paulo" },
        end: { dateTime: new Date(end).toISOString(), timeZone: "America/Sao_Paulo" },
        source: { title: "Marmaris Admin", url: "https://admin.marmarisviagens.com" },
      });
      if (ok) reunioes += 1;
    }

    // 2) Tarefas com prazo, dos quadros que o usuário enxerga.
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("full_name")
      .eq("id", context.userId)
      .maybeSingle();
    const myName = ((profile as { full_name?: string } | null)?.full_name ?? "").trim().toLowerCase();

    const { data: boards } = await context.supabase.from("task_boards").select("id,name,tasks,owner_id").limit(50);
    const hoje = new Date();
    hoje.setDate(hoje.getDate() - 14);
    const limite = hoje.toISOString().slice(0, 10);

    let tarefas = 0;
    for (const b of (boards ?? []) as any[]) {
      const list = Array.isArray(b.tasks) ? b.tasks : [];
      for (const t of list) {
        const prazo = typeof t?.prazo === "string" ? t.prazo.slice(0, 10) : "";
        if (!prazo || !dateOnly(prazo) || prazo < limite) continue;
        const resp = String(t?.responsavel ?? "").trim().toLowerCase();
        const isMine = b.owner_id === context.userId || (myName && resp && myName.includes(resp)) || (myName && resp && resp.includes(myName));
        if (!isMine) continue;
        const inicio = typeof t?.inicio === "string" && dateOnly(t.inicio.slice(0, 10)) ? t.inicio.slice(0, 10) : prazo;
        const ok = await upsertEvent("task", `${b.id}:${t.id}`, {
          summary: `📌 ${t.titulo ?? "Tarefa"}`,
          description: [t.descricao, `Quadro: ${b.name}`].filter(Boolean).join("\n\n"),
          start: { date: inicio },
          end: { date: addDaysISO(prazo, 1) },
          source: { title: "Marmaris Admin", url: "https://admin.marmarisviagens.com" },
        });
        if (ok) tarefas += 1;
      }
    }

    return { connected: true, reunioes, tarefas, reconnectRequired: reconnect };
  });

/** Lê os próximos compromissos da agenda pessoal do usuário (sentido Google → sistema). */
export const listGoogleCalendarEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionKeyForUser, GOOGLE_CALENDAR_SCOPES } = await import("@/lib/googleCalendar.server");
    const connectionAPIKey = await getConnectionKeyForUser(context.userId, CONNECTOR_ID);
    if (!connectionAPIKey) return { connected: false, events: [] as GoogleEvent[] };

    const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
    const timeMin = new Date().toISOString();
    const timeMax = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const qs = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "50",
    });
    const res = await callAsAppUser({
      gatewayBaseUrl: GATEWAY_BASE_URL,
      connectionAPIKey,
      connectorId: CONNECTOR_ID,
      path: `/calendar/v3/calendars/primary/events?${qs.toString()}`,
      requiredScopes: GOOGLE_CALENDAR_SCOPES,
    });
    if (await appUserReconnectRequired(res)) return { connected: false, reconnectRequired: true, events: [] as GoogleEvent[] };
    if (!res.ok) {
      console.error(`Google Calendar list failed [${res.status}]: ${await res.text()}`);
      return { connected: true, events: [] as GoogleEvent[] };
    }
    const body = (await res.json()) as { items?: any[] };
    const events: GoogleEvent[] = (body.items ?? []).map((e) => ({
      id: String(e.id),
      summary: e.summary ?? "(sem título)",
      start: e.start?.dateTime ?? e.start?.date ?? null,
      end: e.end?.dateTime ?? e.end?.date ?? null,
      allDay: !e.start?.dateTime,
      location: e.location ?? null,
      htmlLink: e.htmlLink ?? null,
    }));
    return { connected: true, events };
  });
