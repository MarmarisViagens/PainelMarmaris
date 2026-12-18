// Testa o servidor do painel com banco, Google e Gemini simulados. Não acessa a internet.
// Uso: node --test supabase/testes/painel.test.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const SUPER = "11111111-1111-4111-8111-111111111111";
const ADMIN = "22222222-2222-4222-8222-222222222222";
const VENDEDOR = "33333333-3333-4333-8333-333333333333";
const PAGES = "https://marmarisviagens.github.io/PainelMarmaris/";

// ---------- banco simulado ----------
let banco, contas, falharEm;
const token = (id) => `a.${id}.c`;

class Consulta {
  constructor(tabela) { Object.assign(this, { tabela, filtros: [], op: "select" }); }
  select() { return this; }
  eq(c, v) { this.filtros.push((l) => l[c] === v); return this; }
  gte(c, v) { this.filtros.push((l) => l[c] >= v); return this; }
  order() { return this; }
  limit() { return this; }
  maybeSingle() { this.um = true; return this; }
  insert(v) { return Object.assign(this, { op: "insert", v }); }
  update(v) { return Object.assign(this, { op: "update", v }); }
  upsert(v, o) { return Object.assign(this, { op: "upsert", v, chaves: (o?.onConflict ?? "id").split(",") }); }
  delete() { this.op = "delete"; return this; }
  then(ok, erro) { return Promise.resolve().then(() => this.rodar()).then(ok, erro); }
  rodar() {
    if (falharEm === `${this.op}:${this.tabela}`) return { data: null, error: { message: "falha simulada" } };
    const linhas = (banco[this.tabela] ??= []);
    const casa = (l) => this.filtros.every((f) => f(l));
    if (this.op === "insert") linhas.push({ ...this.v });
    if (this.op === "update") linhas.filter(casa).forEach((l) => Object.assign(l, this.v));
    if (this.op === "delete") banco[this.tabela] = linhas.filter((l) => !casa(l));
    if (this.op === "upsert") {
      const l = linhas.find((x) => this.chaves.every((k) => x[k] === this.v[k]));
      l ? Object.assign(l, this.v) : linhas.push({ ...this.v });
    }
    const achadas = structuredClone(linhas.filter(casa));
    return { data: this.op !== "select" ? null : this.um ? (achadas[0] ?? null) : achadas, error: null };
  }
}

globalThis.__criarCliente = (_url, chave) => ({
  from: (t) => new Consulta(t),
  rpc: async (_n, a) => ({
    data: banco.user_roles.some((r) => r.user_id === a._user_id && [a._role, "super_admin"].includes(r.role)),
    error: null,
  }),
  auth: {
    getUser: async (t) => {
      const id = t.split(".")[1];
      return contas.has(id) ? { data: { user: { id } }, error: null } : { data: { user: null }, error: { message: "x" } };
    },
    admin: {
      createUser: async (d) => {
        assert.equal(chave, "sb_secret_teste");
        const id = "99999999-9999-4999-8999-999999999999";
        contas.set(id, d);
        banco.profiles.push({ id, full_name: d.user_metadata.full_name, email: d.email });
        banco.user_roles.push({ user_id: id, role: "vendedor" }); // o que o gatilho do banco faz
        return { data: { user: { id } }, error: null };
      },
      updateUserById: async (id, d) => (Object.assign(contas.get(id), d), { error: null }),
      deleteUser: async (id) => (contas.delete(id), { error: null }),
    },
  },
});

registerHooks({
  resolve: (nome, ctx, proximo) =>
    nome.startsWith("npm:@supabase/supabase-js")
      ? { url: "data:text/javascript,export const createClient = (...a) => globalThis.__criarCliente(...a);", shortCircuit: true }
      : proximo(nome, ctx),
});

// ---------- Deno, Google e Gemini simulados ----------
const ambiente = {};
let tratador;
globalThis.Deno = { env: { get: (n) => ambiente[n] }, serve: (h) => { tratador = h; } };
await import("../functions/painel/index.ts");
const painel = tratador;
await import("../functions/google-retorno/index.ts");
const retorno = tratador;

let eventos, pedidosGoogle, respostaToken, respostaGemini;
const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://oauth2.googleapis.com/token")) return respostaToken(new URLSearchParams(init.body));
  if (u.startsWith("https://oauth2.googleapis.com/revoke")) return json({});
  if (u.startsWith("https://generativelanguage.googleapis.com/")) return respostaGemini(JSON.parse(init.body), init);
  if (u.startsWith("https://www.googleapis.com/calendar/")) {
    assert.equal(init.headers.Authorization, "Bearer acesso");
    pedidosGoogle.push(init.method);
    const id = new URL(u).pathname.split("/events/")[1];
    if (init.method === "GET") return json({ summary: "pessoa@gmail.com", items: [...eventos.values()] });
    const corpo = JSON.parse(init.body);
    if (init.method === "PUT") {
      if (!eventos.has(id)) return json({}, 404);
      eventos.set(id, { id, ...corpo });
      return json({ id });
    }
    const novo = corpo.id ?? `google${eventos.size}`;
    if (eventos.has(novo)) return json({}, 409);
    eventos.set(novo, { ...corpo, id: novo });
    return json({ id: novo });
  }
  throw new Error(`pedido inesperado: ${u}`);
};

beforeEach(() => {
  falharEm = null;
  eventos = new Map();
  pedidosGoogle = [];
  contas = new Map([SUPER, ADMIN, VENDEDOR].map((id) => [id, {}]));
  banco = {
    user_roles: [
      { user_id: SUPER, role: "super_admin" }, { user_id: ADMIN, role: "admin" }, { user_id: VENDEDOR, role: "vendedor" },
    ],
    profiles: [{ id: VENDEDOR, full_name: "Ana Souza" }],
  };
  respostaToken = (p) =>
    p.get("grant_type") === "refresh_token"
      ? json({ access_token: "acesso" })
      : json({ refresh_token: "renova-secreto", scope: "https://www.googleapis.com/auth/calendar.events" });
  respostaGemini = () => { throw new Error("não era para chamar"); };
  for (const k of Object.keys(ambiente)) delete ambiente[k];
  Object.assign(ambiente, {
    SUPABASE_URL: "https://projeto.supabase.co",
    SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_teste"}',
    SUPABASE_SECRET_KEYS: '{"painelmarmaris":"sb_secret_teste"}', // o projeto não tem chave "default"
    GOOGLE_CLIENT_ID: "cliente", GOOGLE_CLIENT_SECRET: "segredo",
  });
});

async function chamar(quem, acao, dados, origem = new URL(PAGES).origin) {
  const res = await painel(new Request("https://projeto.supabase.co/functions/v1/painel", {
    method: "POST",
    headers: { origin: origem, ...(quem ? { authorization: `Bearer ${token(quem)}` } : {}) },
    body: JSON.stringify({ acao, dados }),
  }));
  return { status: res.status, cors: res.headers.get("access-control-allow-origin"), corpo: await res.json() };
}

// ---------- acesso ----------
test("sem login, com login inválido ou de outro site não passa", async () => {
  assert.equal((await chamar(null, "agenda.situacao")).status, 401);
  assert.equal((await chamar("44444444-4444-4444-8444-444444444444", "agenda.situacao")).status, 401);
  assert.equal((await chamar(ADMIN, "agenda.situacao", {}, "https://outro.site")).cors, null);
  assert.equal((await chamar(ADMIN, "agenda.situacao")).cors, "https://marmarisviagens.github.io");
  assert.equal((await chamar(ADMIN, "constructor")).status, 404);
});

// ---------- usuários ----------
const novo = { full_name: "Nova Pessoa", email: "nova@exemplo.com", password: "senha-teste", role: "gestor" };

test("super administrador cria usuário com o papel escolhido", async () => {
  const r = await chamar(SUPER, "usuarios.criar", novo);
  assert.equal(r.status, 200);
  assert.deepEqual(banco.user_roles.filter((x) => x.user_id === r.corpo.user_id).map((x) => x.role), ["gestor"]);
  assert.equal(contas.get(r.corpo.user_id).email_confirm, true);
});

test("vendedor não gerencia usuários e admin não alcança super administrador", async () => {
  assert.equal((await chamar(VENDEDOR, "usuarios.criar", novo)).status, 403);
  assert.equal((await chamar(VENDEDOR, "usuarios.excluir", { user_id: ADMIN })).status, 403);
  assert.equal((await chamar(ADMIN, "usuarios.criar", { ...novo, role: "super_admin" })).status, 403);
  assert.equal((await chamar(ADMIN, "usuarios.atualizar", { user_id: SUPER, password: "outra-senha" })).status, 403);
  assert.equal((await chamar(ADMIN, "usuarios.excluir", { user_id: SUPER })).status, 403);
  assert.equal(contas.size, 3);
});

test("se algo falha no meio, a conta não fica pela metade", async () => {
  falharEm = "insert:user_roles";
  const r = await chamar(SUPER, "usuarios.criar", novo);
  assert.equal(r.status, 500);
  assert.doesNotMatch(r.corpo.erro, /simulada/);
  assert.equal(contas.size, 3);
});

test("troca senha, exclui outro e não exclui a si mesmo", async () => {
  assert.equal((await chamar(SUPER, "usuarios.atualizar", { user_id: VENDEDOR, password: "curta" })).status, 400);
  assert.equal((await chamar(SUPER, "usuarios.atualizar", { user_id: VENDEDOR, password: "senha-nova" })).status, 200);
  assert.equal(contas.get(VENDEDOR).password, "senha-nova");
  assert.equal((await chamar(SUPER, "usuarios.excluir", { user_id: SUPER })).status, 400);
  assert.equal((await chamar(SUPER, "usuarios.excluir", { user_id: VENDEDOR })).status, 200);
  assert.equal(contas.has(VENDEDOR), false);
});

// ---------- desfazer ----------
test("desfaz uma alteração e avisa quando o item mudou depois", async () => {
  const log_id = "55555555-5555-4555-8555-555555555555";
  banco.activity_log = [{
    id: log_id, actor_id: VENDEDOR, table_name: "notes", record_id: "n1", action: "update",
    before: { id: "n1", title: "antes" }, after: { id: "n1", title: "depois" }, undone_at: null,
  }];
  banco.notes = [{ id: "n1", title: "mudou de novo" }];
  assert.equal((await chamar(VENDEDOR, "acoes.desfazer", { log_id })).corpo.conflict, true);
  assert.equal((await chamar(VENDEDOR, "acoes.desfazer", { log_id, force: true })).corpo.ok, true);
  assert.equal(banco.notes[0].title, "antes");
  assert.equal((await chamar(VENDEDOR, "acoes.desfazer", { log_id })).status, 400);
});

// ---------- agenda ----------
async function autorizar(quem) {
  const { corpo } = await chamar(quem, "agenda.iniciar", { endereco: PAGES });
  const url = new URL(corpo.authorizationUrl);
  assert.equal(url.searchParams.get("redirect_uri"), "https://projeto.supabase.co/functions/v1/google-retorno");
  const volta = await retorno(new Request(
    `https://projeto.supabase.co/functions/v1/google-retorno?${new URLSearchParams({ state: url.searchParams.get("state"), code: "4/0A~b" })}`,
  ));
  const destino = new URL(volta.headers.get("location"));
  assert.equal(destino.origin + destino.pathname, `${PAGES}oauth/google-calendar/return`);
  return destino.searchParams.get("code");
}

test("conecta a agenda e guarda a autorização cifrada", async () => {
  assert.deepEqual((await chamar(VENDEDOR, "agenda.situacao")).corpo.connected, false);
  respostaToken = ((antes) => (p) => (p.get("code") && assert.equal(p.get("code"), "4/0A~b"), antes(p)))(respostaToken);
  const code = await autorizar(VENDEDOR);
  assert.equal((await chamar(VENDEDOR, "agenda.concluir", { code })).status, 200);
  assert.doesNotMatch(JSON.stringify(banco.app_user_connections), /renova-secreto/);
  const s = (await chamar(VENDEDOR, "agenda.situacao")).corpo;
  assert.deepEqual([s.connected, s.email], [true, "pessoa@gmail.com"]);
});

test("autorização não serve para outra pessoa, adulterada ou vencida", async (t) => {
  const code = await autorizar(VENDEDOR);
  assert.equal((await chamar(ADMIN, "agenda.concluir", { code })).status, 400);
  assert.equal((await chamar(VENDEDOR, "agenda.concluir", { code: `x${code}` })).status, 400);
  assert.equal((await chamar(VENDEDOR, "agenda.concluir", { code: "" })).status, 400);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 16 * 60_000 });
  assert.equal((await chamar(VENDEDOR, "agenda.concluir", { code })).status, 400);
  assert.equal((banco.app_user_connections ?? []).length, 0);
});

test("o retorno só leva para endereços do painel", async () => {
  assert.equal((await chamar(VENDEDOR, "agenda.iniciar", { endereco: "https://outro.site/" })).status, 400);
  const state = Buffer.from(JSON.stringify({ r: "https://outro.site/" })).toString("base64url");
  for (const q of [`state=${state}.x&code=1`, "state=%%%&code=1", ""]) {
    assert.equal((await retorno(new Request(`https://p.supabase.co/functions/v1/google-retorno?${q}`))).status, 400);
  }
});

test("envia reuniões e tarefas sem repetir, e recria o que foi apagado", async () => {
  const amanha = new Date(Date.now() + 86_400_000).toISOString();
  banco.meetings = [
    { id: "m1", title: "Minha", starts_at: amanha, created_by: VENDEDOR, meeting_participants: [] },
    { id: "m2", title: "Recusada", starts_at: amanha, created_by: ADMIN, meeting_participants: [{ user_id: VENDEDOR, status: "recusada" }] },
  ];
  banco.task_boards = [{
    id: "q1", name: "Vendas", owner_id: ADMIN,
    tasks: [
      { id: "t1", titulo: "Minha tarefa", prazo: amanha.slice(0, 10), responsavel: "Ana Souza" },
      { id: "t2", titulo: "De outra pessoa", prazo: amanha.slice(0, 10), responsavel: "Beto" },
    ],
  }];
  await chamar(VENDEDOR, "agenda.concluir", { code: await autorizar(VENDEDOR) });
  // dois envios ao mesmo tempo, como ao abrir o painel em duas abas
  await Promise.all([chamar(VENDEDOR, "agenda.sincronizar"), chamar(VENDEDOR, "agenda.sincronizar")]);
  assert.deepEqual([...eventos.values()].map((e) => e.summary).sort(), ["Minha", "📌 Minha tarefa"]);
  const r = (await chamar(VENDEDOR, "agenda.sincronizar")).corpo;
  assert.deepEqual([r.connected, r.reunioes, r.tarefas], [true, 1, 1]);
  assert.equal(eventos.size, 2);
  eventos.clear();
  await chamar(VENDEDOR, "agenda.sincronizar");
  assert.equal(eventos.size, 2);
});

test("acesso revogado no Google pede renovação", async () => {
  await chamar(VENDEDOR, "agenda.concluir", { code: await autorizar(VENDEDOR) });
  ambiente.GOOGLE_CLIENT_SECRET = "segredo trocado";
  assert.equal((await chamar(VENDEDOR, "agenda.situacao")).corpo.reconnectRequired, true);
  ambiente.GOOGLE_CLIENT_SECRET = "segredo";
  assert.equal((await chamar(VENDEDOR, "agenda.situacao")).corpo.connected, true);
  respostaToken = () => json({ error: "invalid_grant" }, 400);
  assert.equal((await chamar(VENDEDOR, "agenda.situacao")).corpo.reconnectRequired, true);
  assert.equal((await chamar(VENDEDOR, "agenda.sincronizar")).corpo.reconnectRequired, true);
});

test("sem chaves do Google, a agenda só aparece como não conectada", async () => {
  for (const k of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) delete ambiente[k];
  assert.equal((await chamar(VENDEDOR, "agenda.sincronizar")).corpo.connected, false);
  assert.match((await chamar(VENDEDOR, "agenda.iniciar", { endereco: PAGES })).corpo.erro, /não foi configurada/);
});

// ---------- voz ----------
const fala = { audioBase64: "UklGRg==", hoje: "2026-12-17", pessoas: [{ id: ADMIN, nome: "Beto" }] };
const gemini = (v) => json({ steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify(v) }] }] });

test("voz vira agendamento e descarta o que veio errado", async () => {
  assert.match((await chamar(VENDEDOR, "voz.interpretar", fala)).corpo.erro, /não foi configurada/);
  ambiente.GEMINI_API_KEY = "chave-voz";
  respostaGemini = (corpo, init) => {
    assert.equal(init.headers["x-goog-api-key"], "chave-voz");
    assert.equal(corpo.store, false);
    assert.match(corpo.input[0].text, /quinta-feira/);
    return gemini({
      transcricao: "reunião com o Beto amanhã às três", titulo: "Reunião com Beto", descricao: "", local: "",
      data: "2026-12-18", inicio: "15:00", fim: "errado", convidados: [ADMIN, ADMIN, SUPER, "inventado"],
    });
  };
  const r = (await chamar(VENDEDOR, "voz.interpretar", fala)).corpo;
  assert.deepEqual([r.titulo, r.data, r.inicio, r.fim, r.convidados], ["Reunião com Beto", "2026-12-18", "15:00", "16:00", [ADMIN]]);
  respostaGemini = () => gemini({ transcricao: "" });
  assert.match((await chamar(VENDEDOR, "voz.interpretar", fala)).corpo.erro, /Não entendi/);
  respostaGemini = () => json({ error: {} }, 429);
  assert.match((await chamar(VENDEDOR, "voz.interpretar", fala)).corpo.erro, /limite/);
  assert.equal((await chamar(null, "voz.interpretar", fala)).status, 401);
});
