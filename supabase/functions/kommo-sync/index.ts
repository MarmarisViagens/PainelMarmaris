// Sincronização do Kommo (Edge Function "kommo-sync"). Só lê o Kommo e grava no banco do painel.
// Quem chama é o agendamento do banco, a cada 15 minutos, com a senha guardada em kommo_sync_config.
// Precisa do segredo KOMMO_LONG_LIVED_TOKEN em Edge Functions > Secrets.
// Mesmas regras de src/routes/api/public/kommo-sync.ts, com uma diferença: o progresso é salvo a cada
// página, porque o Supabase encerra execuções longas. O que não couber continua na próxima.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const GANHO = 142;
const PERDIDO = 143;
const CAMPO = { destino: 762360, dataVenda: 844896, perda: 21708, origem: 901553 };
const POR_PAGINA = 250;
const TRAVA_MS = 4 * 60_000;
// Tempo máximo desde o início para cada parte (o Supabase encerra em 150 s)
const PRAZO = { leads: 60_000, eventos: 90_000, negociacoes: 135_000 };

const env = (nome: string) => Deno.env.get(nome) ?? "";
const agora = () => new Date().toISOString();
const data = (s?: number | null) => (s ? new Date(s * 1000).toISOString() : null);
const limpo = (v: unknown) => String(v ?? "").replace(/[\u2028\u2029]/g, "").trim();
const semAcento = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ---------- Kommo ----------

type Valor = { value?: string | number; enum_id?: number };
type Campos = Array<{ field_id?: number; field_code?: string; values?: Valor[] }> | null;
type Lead = {
  id: number; name?: string; price?: number; responsible_user_id?: number; status_id?: number; pipeline_id?: number;
  loss_reason_id?: number | null; created_at?: number; updated_at?: number; closed_at?: number | null;
  is_deleted?: boolean; custom_fields_values?: Campos; _embedded?: { contacts?: Array<{ id: number; is_main?: boolean }> };
};
type Etapa = { id: number; name?: string; sort?: number; type?: number; color?: string };
type Funil = { id: number; name?: string; sort?: number; is_main?: boolean; _embedded?: { statuses?: Etapa[] } };
type Status = { lead_status?: { id?: number; pipeline_id?: number } };
type Evento = { entity_id?: number; created_by?: number; created_at?: number; value_before?: Status[]; value_after?: Status[] };

/** Token do Kommo, tolerando espaços e quebras de linha que venham na colagem. */
const tokenKommo = () => env("KOMMO_LONG_LIVED_TOKEN").replace(/^\s*Bearer\s+/i, "").replace(/\s+/g, "");

/** Explica por que o Kommo pode ter recusado o token, sem revelar o conteúdo dele. */
function formatoDoToken(): string {
  const t = tokenKommo();
  const partes = t.split(".");
  if (partes.length !== 3) return `o valor cadastrado tem ${t.length} caracteres e não é um token de longa duração`;
  try {
    const p = JSON.parse(atob(partes[1]!.replaceAll("-", "+").replaceAll("_", "/"))) as { exp?: number; scopes?: string[] };
    const validade = p.exp ? new Date(p.exp * 1000).toISOString().slice(0, 10) : "sem data";
    return `token de ${t.length} caracteres, validade ${validade}, permissões ${(p.scopes ?? []).join(" ") || "nenhuma"}`;
  } catch {
    return `token de ${t.length} caracteres, cortado ou alterado na colagem`;
  }
}

// deno-lint-ignore no-explicit-any
async function kommo(caminho: string): Promise<any> {
  const url = `https://${env("KOMMO_SUBDOMAIN") || "crmmarmaris"}.kommo.com/api/v4${caminho}`;
  for (let tentativa = 0; ; tentativa++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${tokenKommo()}`, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 204) return null;
    if (res.ok) return res.json();
    await res.body?.cancel();
    if (res.status === 401) throw new Error(`Kommo recusou a chave (401): ${formatoDoToken()}`);
    if ((res.status !== 429 && res.status < 500) || tentativa === 2) {
      throw new Error(`Kommo ${caminho.split("?")[0]} -> ${res.status}`);
    }
    await new Promise((ok) => setTimeout(ok, 1000 * (tentativa + 1)));
  }
}

const campo = (l: Lead, id: number) => (l.custom_fields_values ?? []).find((f) => f.field_id === id)?.values ?? [];

const DDD: Record<string, string> = {
  AC: "68", AL: "82", AP: "96", AM: "92 97", BA: "71 73 74 75 77", CE: "85 88", DF: "61", ES: "27 28", GO: "62 64",
  MA: "98 99", MT: "65 66", MS: "67", MG: "31 32 33 34 35 37 38", PA: "91 93 94", PB: "83", PR: "41 42 43 44 45 46",
  PE: "81 87", PI: "86 89", RJ: "21 22 24", RN: "84", RS: "51 53 54 55", RO: "69", RR: "95", SC: "47 48 49",
  SP: "11 12 13 14 15 16 17 18 19", SE: "79", TO: "63",
};
const UF = new Map(Object.entries(DDD).flatMap(([uf, ddds]) => ddds.split(" ").map((d) => [d, uf] as const)));

function ufDoTelefone(telefone: string | null): string | null {
  let d = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return UF.get(d.slice(0, 2)) ?? null;
}

// ---------- partes da sincronização ----------

/** Todo erro de gravação interrompe: o ponto de retomada só avança depois do que foi salvo. */
async function gravar(db: SupabaseClient, tabela: string, linhas: unknown[], opcoes?: { onConflict: string; ignoreDuplicates?: boolean }) {
  if (!linhas.length) return;
  const { error } = await db.from(tabela).upsert(linhas, opcoes);
  if (error) throw new Error(`gravar ${tabela}: ${error.message}`);
}

async function anotar(db: SupabaseClient, mudanca: Record<string, unknown>) {
  const { error } = await db.from("kommo_sync_state").update({ ...mudanca, updated_at: agora() }).eq("id", "default");
  if (error) throw new Error(`anotar progresso: ${error.message}`);
}

async function referencias(db: SupabaseClient) {
  const [f, u, m] = [
    await kommo("/leads/pipelines"),
    await kommo("/users?limit=250"),
    await kommo("/leads/loss_reasons?limit=250"),
  ];
  const updated_at = agora();
  const funis: Funil[] = f?._embedded?.pipelines ?? [];
  const usuarios: Array<{ id: number; name?: string; email?: string }> = u?._embedded?.users ?? [];
  const motivos: Array<{ id: number; name?: string }> = m?._embedded?.loss_reasons ?? [];
  try {
    const c = await kommo(`/leads/custom_fields/${CAMPO.perda}`);
    for (const e of c?.enums ?? []) motivos.push({ id: e.id, name: limpo(e.value) });
  } catch { /* segue só com os motivos nativos */ }

  await gravar(db, "kommo_pipelines", funis.map((p) => ({
    id: p.id, name: p.name ?? "", sort: p.sort ?? 0, is_main: Boolean(p.is_main), updated_at,
  })));
  await gravar(db, "kommo_statuses", funis.flatMap((p) => (p._embedded?.statuses ?? []).map((s) => ({
    id: s.id, pipeline_id: p.id, name: s.name ?? "", sort: s.sort ?? 0, type: s.type ?? 0, color: s.color ?? null, updated_at,
  }))));
  await gravar(db, "kommo_users", usuarios.map((x) => ({ id: x.id, name: x.name ?? "", email: x.email ?? "", updated_at })));
  const unicos = new Map(motivos.map((x) => [x.id, { id: x.id, name: x.name ?? "", updated_at }]));
  await gravar(db, "kommo_loss_reasons", [...unicos.values()]);
  return { funis, usuarios };
}

async function telefones(leads: Lead[]): Promise<Map<number, string>> {
  const contatoDe = new Map<number, number>();
  for (const l of leads) {
    const cs = l._embedded?.contacts ?? [];
    const c = cs.find((x) => x.is_main) ?? cs[0];
    if (c?.id) contatoDe.set(l.id, c.id);
  }
  const ids = [...new Set(contatoDe.values())];
  const telefoneDe = new Map<number, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const r = await kommo(`/contacts?limit=250&${ids.slice(i, i + 100).map((x) => `filter[id][]=${x}`).join("&")}`);
    for (const c of (r?._embedded?.contacts ?? []) as Array<{ id: number; custom_fields_values?: Campos }>) {
      const v = (c.custom_fields_values ?? []).find((f) => f.field_code === "PHONE")?.values?.[0]?.value;
      if (v) telefoneDe.set(c.id, String(v));
    }
  }
  return new Map([...contatoDe].flatMap(([lead, c]) => (telefoneDe.has(c) ? [[lead, telefoneDe.get(c)!]] : [])));
}

function linhaDoLead(l: Lead, phone: string | null) {
  const venda = Number(campo(l, CAMPO.dataVenda)[0]?.value ?? 0);
  const destinos = campo(l, CAMPO.destino).map((v) => String(v.value ?? "").trim()).filter(Boolean);
  return {
    id: l.id,
    name: l.name ?? "",
    price: l.price ?? 0,
    pipeline_id: l.pipeline_id ?? null,
    status_id: l.status_id ?? null,
    responsible_user_id: l.responsible_user_id ?? null,
    loss_reason_id: campo(l, CAMPO.perda)[0]?.enum_id ?? l.loss_reason_id ?? null,
    is_won: l.status_id === GANHO,
    is_lost: l.status_id === PERDIDO,
    created_at_kommo: data(l.created_at),
    updated_at_kommo: data(l.updated_at),
    closed_at: data(l.closed_at),
    phone,
    uf: ufDoTelefone(phone),
    destinos: destinos.length ? destinos : null,
    sale_date: data(venda),
    origem: limpo(campo(l, CAMPO.origem)[0]?.value) || null,
    synced_at: agora(),
  };
}

/** Leads alterados desde a última vez, do mais antigo para o mais novo. */
async function sincronizarLeads(db: SupabaseClient, cursor: number, continuar: boolean, prazo: number) {
  // Volta 1 hora para pegar alterações que o Kommo publica com atraso (menos ao continuar uma fila)
  let desde = Math.max(0, continuar ? cursor : cursor - 3600);
  let pagina = 1;
  let gravados = 0;
  while (Date.now() < prazo) {
    const r = await kommo(`/leads?limit=${POR_PAGINA}&page=${pagina}&order[updated_at]=asc&with=contacts&filter[updated_at][from]=${desde}`);
    const leads: Lead[] = r?._embedded?.leads ?? [];
    const vivos = leads.filter((l) => !l.is_deleted);
    const fones = await telefones(vivos);
    await gravar(db, "kommo_leads", vivos.map((l) => linhaDoLead(l, fones.get(l.id) ?? null)));
    gravados += vivos.length;
    const ultimo = leads.reduce((m, l) => Math.max(m, l.updated_at ?? 0), 0);
    if (ultimo > cursor) await anotar(db, { cursor_updated_at: (cursor = ultimo) });
    if (leads.length < POR_PAGINA) return { gravados, completo: true };
    // Avança pela data, não pelo número da página: um lead alterado no meio não empurra outro para fora.
    if (ultimo > desde) [desde, pagina] = [ultimo, 1];
    else pagina += 1;
  }
  return { gravados, completo: false };
}

/** Mudanças de etapa, em blocos de tempo. O ponto de retomada só avança com o bloco inteiro lido. */
async function sincronizarEventos(db: SupabaseClient, cursor: number, inicio: number, prazo: number) {
  let gravados = 0;
  while (cursor < inicio) {
    const ate = Math.min(inicio, cursor + 86_400);
    for (let pagina = 1; ; pagina++) {
      if (Date.now() > prazo) return { gravados, completo: false };
      const r = await kommo(
        `/events?limit=100&page=${pagina}&filter[type][]=lead_status_changed&filter[entity][]=lead` +
          `&filter[created_at][from]=${Math.max(0, cursor - 600)}&filter[created_at][to]=${ate}`,
      );
      const eventos: Evento[] = r?._embedded?.events ?? [];
      const linhas = eventos.flatMap((e) => {
        const antes = e.value_before?.[0]?.lead_status;
        const depois = e.value_after?.[0]?.lead_status;
        if (!e.entity_id || !e.created_at || depois?.id == null) return [];
        return [{
          lead_id: e.entity_id,
          pipeline_id: depois.pipeline_id ?? antes?.pipeline_id ?? null,
          from_status_id: antes?.id ?? null,
          to_status_id: depois.id,
          responsible_user_id: e.created_by ?? null,
          changed_at: data(e.created_at),
        }];
      });
      await gravar(db, "kommo_lead_stage_events", linhas, { onConflict: "lead_id,changed_at,to_status_id", ignoreDuplicates: true });
      gravados += linhas.length;
      if (eventos.length < 100) break;
    }
    cursor = ate;
    await anotar(db, { events_cursor_at: cursor });
  }
  return { gravados, completo: true };
}

type Config = Record<string, { visivel?: boolean; setor?: string }>;

/** Foto do dia das negociações abertas por vendedor (mesma conta de src/lib/open-negotiations.ts). */
async function registrarNegociacoes(db: SupabaseClient, funis: Funil[], usuarios: Array<{ id: number; name?: string }>, prazo: number) {
  const funil = funis.find((p) => semAcento(p.name ?? "").includes("funil de vendas"));
  const etapas = (funil?._embedded?.statuses ?? [])
    .filter((s) => s.id !== GANHO && s.id !== PERDIDO)
    .map((s) => ({ id: s.id, name: s.name ?? "", sort: s.sort ?? 0 }))
    .sort((a, b) => a.sort - b.sort);
  if (!funil || !etapas.length) return false;
  const { data: cfg, error } = await db.from("org_settings").select("value").eq("key", "kommo_users_config").maybeSingle();
  if (error) throw new Error(`ler configuração: ${error.message}`);
  const config = (cfg?.value ?? {}) as Config;

  const filtro = etapas.map((s, i) =>
    `filter[statuses][${i}][pipeline_id]=${funil.id}&filter[statuses][${i}][status_id]=${s.id}`).join("&");
  const leads = new Map<number, Lead>();
  for (let pagina = 1; ; pagina++) {
    if (Date.now() > prazo) return false; // foto pela metade não é gravada
    const r = await kommo(`/leads?${filtro}&limit=${POR_PAGINA}&page=${pagina}`);
    const lote: Lead[] = r?._embedded?.leads ?? [];
    for (const l of lote) leads.set(l.id, l);
    if (!r?._links?.next && lote.length < POR_PAGINA) break;
  }

  const fora = new Set(usuarios
    .filter((u) => /\balane\b|\bana vitoria\b|\bdanieli garcia\b/.test(semAcento(u.name ?? "").trim())).map((u) => u.id));
  const visivel = (id: number) => !fora.has(id) && config[id]?.visivel !== false;
  const idsEtapa = new Set(etapas.map((s) => s.id));
  const atuais = [...leads.values()].filter((l) =>
    l.pipeline_id === funil.id && idsEtapa.has(l.status_id ?? 0) && visivel(l.responsible_user_id ?? 0));
  const vendedores = new Set([
    ...atuais.map((l) => l.responsible_user_id ?? 0),
    ...usuarios.filter((u) => config[u.id]?.setor === "vendas" && visivel(u.id)).map((u) => u.id),
  ]);
  const linhas = [...vendedores].map((id) => {
    const seus = atuais.filter((l) => (l.responsible_user_id ?? 0) === id);
    return {
      id,
      name: usuarios.find((u) => u.id === id)?.name ?? (id ? `Responsável #${id}` : "Sem responsável"),
      total: seus.length,
      counts: etapas.map((s) => seus.filter((l) => l.status_id === s.id).length),
    };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));

  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  await gravar(db, "kommo_negotiation_daily", [{ pipeline_id: funil.id, day: dia, checked_at: agora(), stages: etapas, rows: linhas }]);
  return true;
}

// ---------- execução ----------

async function contar(db: SupabaseClient, tabela: string) {
  const { count, error } = await db.from(tabela).select("*", { count: "exact", head: true });
  if (error) throw new Error(`contar ${tabela}: ${error.message}`);
  return count ?? 0;
}

async function executar(db: SupabaseClient) {
  const inicio = Date.now();
  if (!env("KOMMO_LONG_LIVED_TOKEN")) throw new Error("KOMMO_LONG_LIVED_TOKEN não configurado");

  // Trava numa única gravação: duas execuções ao mesmo tempo não passam juntas.
  const { data: estado, error } = await db.from("kommo_sync_state")
    .update({ locked_until: new Date(inicio + TRAVA_MS).toISOString(), last_error: null, updated_at: agora() })
    .eq("id", "default").or(`locked_until.is.null,locked_until.lt.${new Date(inicio).toISOString()}`)
    .select("*").maybeSingle();
  if (error) throw new Error(`travar: ${error.message}`);
  if (!estado) return { ok: true, pulou: "já há uma sincronização em andamento" };

  try {
    const { funis, usuarios } = await referencias(db);
    const continuar = estado.status === "parcial";
    const leads = await sincronizarLeads(db, Number(estado.cursor_updated_at ?? 0), continuar, inicio + PRAZO.leads);
    const eventos = await sincronizarEventos(
      db, Number(estado.events_cursor_at ?? 0), Math.floor(inicio / 1000), inicio + PRAZO.eventos,
    );
    let negociacoes = false;
    try {
      negociacoes = await registrarNegociacoes(db, funis, usuarios, inicio + PRAZO.negociacoes);
    } catch (e) {
      console.error("registro diário de negociações:", (e as Error).message);
    }
    await anotar(db, {
      locked_until: null,
      status: leads.completo ? "idle" : "parcial",
      ...(leads.completo ? { last_synced_at: agora() } : {}),
      leads_count: await contar(db, "kommo_leads"),
      events_count: await contar(db, "kommo_lead_stage_events"),
    });
    return { ok: true, leads, eventos, negociacoes, segundos: Math.round((Date.now() - inicio) / 1000) };
  } catch (e) {
    await anotar(db, { locked_until: null, status: "error", last_error: (e as Error).message }).catch(() => {});
    throw e;
  }
}

function bancoAdmin(): SupabaseClient {
  const chaves = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}") as Record<string, string>;
  const chave = chaves["default"] ?? Object.values(chaves)[0] ?? env("SUPABASE_SERVICE_ROLE_KEY");
  return createClient(env("SUPABASE_URL"), chave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (entrada: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        h.set("apikey", chave);
        // As chaves novas (sb_...) não são tokens de login e não podem ir em Authorization.
        if (chave.startsWith("sb_")) h.delete("Authorization");
        return fetch(entrada, { ...init, headers: h });
      },
    },
  });
}

/** Compara pelos resumos, em tempo constante. */
async function mesmaSenha(a: string, b: string) {
  if (!a || !b) return false;
  const resumo = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await resumo(a), await resumo(b)];
  return x.reduce((dif, v, i) => dif | (v ^ y[i]!), 0) === 0;
}

Deno.serve(async (req: Request) => {
  const responder = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
  if (req.method !== "POST") return responder({ erro: "Método não permitido." }, 405);
  const senha = req.headers.get("x-kommo-sync-secret") ?? "";
  if (!senha) return responder({ erro: "Não autorizado." }, 401);
  try {
    const db = bancoAdmin();
    const { data: cfg } = await db.from("kommo_sync_config").select("secret").eq("id", "default").maybeSingle();
    if (!(await mesmaSenha(senha, cfg?.secret ?? ""))) return responder({ erro: "Não autorizado." }, 401);
    return responder(await executar(db));
  } catch (e) {
    console.error("sincronização do Kommo:", (e as Error).message);
    return responder({ ok: false, erro: (e as Error).message }, 500);
  }
});
