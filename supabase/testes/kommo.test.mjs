// Testa a sincronização e as consultas ao vivo do Kommo, com banco e Kommo simulados. Não acessa a internet.
// Uso: node --test supabase/testes/kommo.test.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { ufFromPhone } from "../../src/lib/ddd-uf.ts";
import { summarizeOpenNegotiations } from "../../src/lib/open-negotiations.ts";

const VENDEDOR = "33333333-3333-4333-8333-333333333333";
const FUNIL = 10446327;
const agora = () => Math.floor(Date.now() / 1000);
let banco, falhar, permitido;

class Consulta {
  constructor(t) { Object.assign(this, { t, op: "select", f: [] }); }
  select(_c, o) { this.contar = o?.head; return this; }
  eq(c, v) { this.f.push((l) => l[c] === v); return this; }
  or() { this.f.push((l) => !l.locked_until || l.locked_until < new Date().toISOString()); return this; }
  maybeSingle() { this.um = true; return this; }
  update(v) { return Object.assign(this, { op: "update", v }); }
  upsert(v, o) { return Object.assign(this, { op: "upsert", v, o }); }
  then(ok, erro) { return Promise.resolve().then(() => this.rodar()).then(ok, erro); }
  rodar() {
    if (falhar === `${this.op}:${this.t}`) return { data: null, error: { message: "falha simulada" } };
    const linhas = (banco[this.t] ??= []);
    if (this.op === "upsert") {
      const chaves = (this.o?.onConflict ?? { kommo_statuses: "pipeline_id,id", kommo_negotiation_daily: "pipeline_id,day" }[this.t] ?? "id").split(",");
      for (const v of this.v) {
        const l = linhas.find((x) => chaves.every((k) => x[k] === v[k]));
        if (!l) linhas.push({ ...v });
        else if (!this.o?.ignoreDuplicates) Object.assign(l, v);
      }
      return { data: null, error: null };
    }
    const achadas = linhas.filter((l) => this.f.every((x) => x(l)));
    if (this.op === "update") achadas.forEach((l) => Object.assign(l, this.v));
    const copia = structuredClone(achadas);
    return { data: this.um ? (copia[0] ?? null) : copia, count: achadas.length, error: null };
  }
}
globalThis.__criarCliente = () => ({
  from: (t) => new Consulta(t),
  rpc: async (n, a) => (assert.equal(n, "has_module_perm"), assert.equal(a._module, "funnel"), { data: permitido, error: null }),
  auth: { getUser: async () => ({ data: { user: { id: VENDEDOR } }, error: null }) },
});
registerHooks({
  resolve: (n, ctx, proximo) => n.startsWith("npm:@supabase/supabase-js")
    ? { url: "data:text/javascript,export const createClient = (...a) => globalThis.__criarCliente(...a);", shortCircuit: true }
    : proximo(n, ctx),
});
const ambiente = {};
let tratador;
globalThis.Deno = { env: { get: (n) => ambiente[n] }, serve: (h) => { tratador = h; } };
await import("../functions/kommo-sync/index.ts");
const sync = tratador;
await import("../functions/painel/index.ts");
const painel = tratador;

// ---------- Kommo simulado ----------
let k, pedidos, aoPedir;
const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
globalThis.fetch = async (url, init = {}) => {
  await new Promise((ok) => setTimeout(ok, 1)); // resposta não é instantânea
  const u = new URL(url);
  assert.equal(u.host, "crmmarmaris.kommo.com");
  assert.equal(init.headers.Authorization, "Bearer chave-kommo");
  assert.ok(!init.method || init.method === "GET", "o painel só lê o Kommo");
  const c = u.pathname.replace("/api/v4", "");
  const q = u.searchParams;
  pedidos.push(c);
  const pronta = aoPedir?.(c, q);
  if (pronta) return pronta;
  const pagina = (nome, itens) => {
    const n = Number(q.get("limit") ?? 50), p = Number(q.get("page") ?? 1);
    const parte = itens.slice((p - 1) * n, p * n);
    return parte.length ? json({ _embedded: { [nome]: parte }, _links: itens.length > p * n ? { next: {} } : {} }) : new Response(null, { status: 204 });
  };
  const de = Number(q.get("filter[created_at][from]") ?? 0), ate = Number(q.get("filter[created_at][to]") ?? Infinity);
  const ids = q.getAll("filter[id][]").map(Number);
  if (c === "/leads/pipelines") return json({ _embedded: { pipelines: k.funis } });
  if (c === "/users") return pagina("users", k.usuarios);
  if (c === "/leads/loss_reasons") return pagina("loss_reasons", [{ id: 5, name: "Preço" }]);
  if (c.startsWith("/leads/custom_fields/")) return json({ enums: [{ id: 5, value: "Preço\u2028" }, { id: 6, value: "Sumiu" }] });
  if (c === "/contacts") return pagina("contacts", ids.map((id) => ({ id, custom_fields_values: [{ field_code: "PHONE", values: [{ value: k.fone(id) }] }] })));
  if (c === "/leads") {
    if (ids.length) return pagina("leads", k.leads.filter((l) => ids.includes(l.id)));
    if (q.has("filter[updated_at][from]")) {
      const desde = Number(q.get("filter[updated_at][from]"));
      return pagina("leads", k.leads.filter((l) => l.updated_at >= desde).sort((a, b) => a.updated_at - b.updated_at));
    }
    const etapas = [...q].filter(([n]) => n.endsWith("[status_id]")).map(([, v]) => Number(v));
    return pagina("leads", k.leads.filter((l) => l.pipeline_id === FUNIL && etapas.includes(l.status_id)));
  }
  if (c === "/events") return pagina("events", k.eventos.filter((e) => q.getAll("filter[type][]").includes(e.type) && e.created_at >= de && e.created_at <= ate).sort((a, b) => b.created_at - a.created_at));
  if (c.startsWith("/talks/")) return json(k.conversas[c.slice(7)]);
  if (c === "/tasks") return pagina("tasks", k.tarefas);
  if (c === "/bots") return pagina("items", k.bots);
  if (c === "/webhooks") return json({ _embedded: { webhooks: [{ id: 1, destination: "https://x", settings: ["add_lead"], disabled: false, created_at: 1 }] } });
  throw new Error(`pedido inesperado: ${c}`);
};

const lead = (id, extra = {}) => ({
  id, name: `Lead ${id}`, price: 10, pipeline_id: FUNIL, status_id: 100 + (id % 2), responsible_user_id: 1 + (id % 3),
  created_at: 1, updated_at: agora() - 86_400 + id, _embedded: { contacts: [{ id: id + 9000, is_main: true }] }, ...extra,
});
const mudanca = (id, created_at) => ({
  type: "lead_status_changed", entity_id: id, created_by: 1, created_at,
  value_before: [{ lead_status: { id: 100, pipeline_id: FUNIL } }], value_after: [{ lead_status: { id: 143, pipeline_id: FUNIL } }],
});

beforeEach(() => {
  [falhar, permitido, pedidos, aoPedir] = [null, true, [], null];
  k = {
    funis: [{ id: FUNIL, name: "Funil de Vendas", is_main: true, _embedded: { statuses: [
      { id: 101, name: "Proposta", sort: 20 }, { id: 100, name: "Novo", sort: 10 }, { id: 142, name: "Ganho" }, { id: 143, name: "Perdido" }] } }],
    usuarios: [{ id: 1, name: "Bia" }, { id: 2, name: "Ana Vitória" }, { id: 3, name: "Caio" }, { id: 4, name: "Duda" }, { id: 5, name: "Eva" }],
    leads: Array.from({ length: 600 }, (_, i) => lead(i + 1)),
    eventos: Array.from({ length: 250 }, (_, i) => mudanca(i + 1, agora() - 3 * 86_400 + i * 1000)),
    fone: () => "+55 (47) 99999-1234", conversas: {}, tarefas: [], bots: [],
  };
  banco = {
    kommo_sync_state: [{ id: "default", cursor_updated_at: agora() - 86_400, events_cursor_at: agora() - 4 * 86_400, status: "idle", locked_until: null }],
    kommo_sync_config: [{ id: "default", secret: "senha-do-banco" }],
    org_settings: [{ key: "kommo_users_config", value: { 4: { setor: "vendas" }, 5: { setor: "vendas", visivel: false } } }],
  };
  for (const n of Object.keys(ambiente)) delete ambiente[n];
  Object.assign(ambiente, {
    SUPABASE_URL: "https://p.supabase.co", SUPABASE_SECRET_KEYS: '{"x":"sb_secret_t"}',
    SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_t"}', KOMMO_LONG_LIVED_TOKEN: "chave-kommo",
  });
});

async function sincronizar(senha = "senha-do-banco") {
  const r = await sync(new Request("https://p/", { method: "POST", headers: senha ? { "x-kommo-sync-secret": senha } : {} }));
  return { status: r.status, corpo: await r.json() };
}
async function chamar(acao, dados = {}) {
  const r = await painel(new Request("https://p/", { method: "POST", headers: { authorization: "Bearer a.b.c" }, body: JSON.stringify({ acao, dados }) }));
  return { status: r.status, corpo: await r.json() };
}
const estado = () => banco.kommo_sync_state[0];

test("sem a senha certa não sincroniza", async () => {
  for (const s of ["", "errada"]) assert.equal((await sincronizar(s)).status, 401);
  banco.kommo_sync_config = [];
  assert.equal((await sincronizar("qualquer")).status, 401);
  assert.deepEqual(pedidos, []);
});

test("traz todos os leads e todas as mudanças de etapa", async () => {
  Object.assign(k.leads[0], { status_id: 143, loss_reason_id: 9, custom_fields_values: [
    { field_id: 21708, values: [{ enum_id: 6 }] }, { field_id: 762360, values: [{ value: " Orlando " }, { value: "" }] },
    { field_id: 844896, values: [{ value: 1_700_000_000 }] }, { field_id: 901553, values: [{ value: "Anúncios\u2028" }] }] });
  k.leads[1].is_deleted = true;
  const { status, corpo } = await sincronizar();
  assert.equal(status, 200, JSON.stringify(corpo));
  assert.equal(banco.kommo_leads.length, 599);
  assert.equal(banco.kommo_lead_stage_events.length, 250);
  const l = banco.kommo_leads.find((x) => x.id === 1);
  assert.deepEqual([l.is_lost, l.loss_reason_id, l.destinos, l.sale_date, l.origem, l.uf],
    [true, 6, ["Orlando"], "2023-11-14T22:13:20.000Z", "Anúncios", "SC"]);
  assert.deepEqual(banco.kommo_loss_reasons.map((m) => m.name), ["Preço", "Sumiu"]);
  assert.deepEqual([estado().status, estado().locked_until, estado().leads_count, estado().events_count], ["idle", null, 599, 250]);
  assert.equal(estado().cursor_updated_at, k.leads.at(-1).updated_at);
});

test("muitos leads com a mesma data não travam nem se perdem", async () => {
  const t = agora() - 5000;
  k.leads.forEach((l) => { l.updated_at = t; });
  await sincronizar();
  assert.equal(banco.kommo_leads.length, 600);
});

test("um lead alterado no meio da leitura não faz outro sumir", async () => {
  let vez = 0;
  aoPedir = (c, q) => { if (c === "/leads" && q.has("filter[updated_at][from]") && ++vez === 2) k.leads[0].updated_at = agora(); };
  await sincronizar();
  assert.equal(banco.kommo_leads.length, 600);
});

test("se falhar no meio, não apaga telefone, solta a trava e continua de onde parou", async () => {
  banco.kommo_leads = [{ id: 300, phone: "antigo" }];
  let vez = 0;
  aoPedir = (c) => (c === "/contacts" && ++vez > 3 ? json({}, 400) : null);
  assert.equal((await sincronizar()).status, 500);
  assert.equal(banco.kommo_leads.find((l) => l.id === 300).phone, "antigo");
  assert.deepEqual([estado().status, estado().locked_until], ["error", null]);
  assert.equal(estado().cursor_updated_at, k.leads[249].updated_at);
  assert.equal(estado().last_synced_at, undefined);
  aoPedir = null;
  assert.equal((await sincronizar()).status, 200);
  assert.equal(banco.kommo_leads.length, 600);
});

test("se o banco recusar eventos, o ponto de retomada não avança", async () => {
  const antes = estado().events_cursor_at;
  falhar = "upsert:kommo_lead_stage_events";
  assert.equal((await sincronizar()).status, 500);
  assert.equal(estado().events_cursor_at, antes);
});

test("quando o tempo acaba, para e completa na próxima", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  let vez = 0;
  aoPedir = (c) => { if (c === "/contacts" && ++vez === 3) t.mock.timers.tick(61_000); };
  const r = await sincronizar();
  assert.equal(r.corpo.leads.completo, false);
  assert.equal(estado().status, "parcial");
  assert.equal((await sincronizar()).corpo.leads.completo, true);
  assert.equal(banco.kommo_leads.length, 600);
});

test("chave recusada: diz o formato sem revelar o valor, e aceita colagem com quebra de linha", async () => {
  ambiente.KOMMO_LONG_LIVED_TOKEN = " Bearer chave-\nkommo\n";
  assert.equal((await sincronizar()).status, 200);
  aoPedir = () => json({}, 401);
  assert.match((await sincronizar()).corpo.erro, /11 caracteres e não é um token/);
  assert.doesNotMatch(estado().last_error, /chave-kommo/);
});

test("duas ao mesmo tempo: só uma roda", async () => {
  const r = await Promise.all([sincronizar(), sincronizar()]);
  assert.equal(r.filter((x) => x.corpo.pulou).length, 1);
});

test("telefone e negociações do dia batem com as contas do painel", async () => {
  for (const f of ["+5547999991234", "047 3333-1234", "5511987654321", "55999998888", "0055 21 99999-0000", "00", "+1 407 555 0100"]) {
    k.leads = [lead(1)];
    k.fone = () => f;
    banco.kommo_leads = [];
    await sincronizar();
    assert.equal(banco.kommo_leads[0].uf, ufFromPhone(f), f);
  }
  k.leads = Array.from({ length: 600 }, (_, i) => lead(i + 1));
  await sincronizar();
  const etapas = k.funis[0]._embedded.statuses.map(({ id, name, sort }) => ({ id, name, sort }));
  const certo = summarizeOpenNegotiations(k.leads, FUNIL, etapas, k.usuarios, banco.org_settings[0].value);
  const foto = banco.kommo_negotiation_daily.at(-1);
  assert.deepEqual(JSON.parse(JSON.stringify({ s: foto.stages, r: foto.rows })), { s: certo.stages, r: certo.rows });
});

test("negociações ao vivo exigem permissão e só levam o necessário", async () => {
  const r = await chamar("kommo.negociacoes");
  assert.equal(r.corpo.leads.length, 600);
  assert.deepEqual(Object.keys(r.corpo.leads[0]), ["id", "pipeline_id", "status_id", "responsible_user_id"]);
  permitido = false;
  assert.equal((await chamar("kommo.negociacoes")).status, 403);
  assert.equal((await chamar("kommo.atendimentos", { since: "2026-12-01" })).status, 403);
});

test("atendimentos mostram só quem espera há mais de 2 horas", async () => {
  const h = 3600, t = agora();
  const msg = (talk_id, type, atras) => ({ type, created_at: t - atras, value_after: [{ message: { talk_id } }] });
  const [cli, eqp] = ["incoming_chat_message", "outgoing_chat_message"];
  k.eventos = [msg(1, cli, 5 * h), msg(2, cli, 5 * h), msg(2, eqp, 4 * h), msg(3, cli, h), msg(4, cli, 6 * h), msg(5, cli, 7 * h)];
  const conversa = (entity_id, extra) => ({ created_at: t - 8 * h, entity_type: "lead", entity_id, is_in_work: true, origin: "waba", ...extra });
  k.conversas = { 1: conversa(1), 4: conversa(2, { is_in_work: false }), 5: conversa(3) };
  k.leads[2].status_id = 142;
  k.tarefas = [{ id: 7, entity_id: 1, text: "", complete_till: 9, is_completed: false }];
  banco.kommo_users = [{ id: 2, name: "Bia" }];
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  const { corpo } = await chamar("kommo.atendimentos", { since });
  assert.deepEqual(corpo.rows.map((r) => [r.talkId, r.seller, r.tasks]), [[1, "Bia", [{ id: 7, text: "Tarefa", dueAt: 9 }]]]);
  assert.equal((await chamar("kommo.atendimentos", { since: "ontem" })).status, 400);
});

test("automações listam robôs ativos primeiro, e sem token avisa", async () => {
  k.bots = [{ id: 1, name: "A", is_active: false }, { id: 2, name: "B", settings: { active: true } }];
  const { corpo } = await chamar("kommo.automacoes");
  assert.deepEqual([corpo.bots.map((b) => b.name), corpo.webhooks.length], [["B", "A"], 1]);
  delete ambiente.KOMMO_LONG_LIVED_TOKEN;
  assert.equal((await chamar("kommo.automacoes")).status, 503);
});
