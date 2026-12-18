import { createPortal } from "react-dom";
import Comissoes from "./Comissoes";
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, BarChart } from "recharts";
import { Plus, Pencil, Trash2, Search, Copy, ChevronLeft, ChevronRight, X } from "lucide-react";

/* Identidade visual do sistema */
const C = {
  ink: "#26181C", inkSoft: "#84706F", line: "#F0E2DF", card: "#FFFFFF", areia: "#FAF6F4",
  red: "#D62839", redDark: "#9E1B2E", good: "#1E8A5A", goodBg: "#E7F4EC", warn: "#B45309", warnBg: "#FEF3C7",
  gold: "#D9A441", soft: "#FBEAE7",
  grad: "linear-gradient(115deg, #FFFDFC 0%, #FBEAE7 42%, #F3B7BC 74%, #D62839 110%)", gradInk: "#7A1226",
};

export type FinView = "dashboard" | "lanc" | "orc" | "fluxo" | "dre" | "plano" | "estoque" | "rel" | "comissoes";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const MABR = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const DRE_GROUPS = [
  { id: "receita_bruta", label: "Receita Bruta", tipo: "receita" },
  { id: "deducoes", label: "Impostos e Deduções", tipo: "despesa" },
  { id: "custos", label: "Custos dos Serviços", tipo: "despesa" },
  { id: "despesas_fixas", label: "Despesas Fixas", tipo: "despesa" },
  { id: "despesas_variaveis", label: "Despesas Variáveis", tipo: "despesa" },
];

type Tipo = "receita" | "despesa";
type Cls = "fixa" | "variavel";
type Account = { id: string; name: string; tipo: Tipo; cls: Cls; dre: string };
type Entry = { id: string; desc: string; amount: number; accountId: string; date: string; due: string; cls: Cls; status: "pago" | "pendente"; recurring: boolean };
type Item = { id: string; name: string; cat: "brinde" | "material"; qty: number; cost: number; min: number };
type Mov = { id: string; itemId: string; itemName: string; tipo: "entrada" | "saida"; qty: number; cost: number; date: string; entryId: string | null; cliente: string | null; cidade: string | null };
type Budget = { id: string; desc: string; amount: number; accountId: string; year: number; month: number };
type DB = { accounts: Account[]; entries: Entry[]; stockItems: Item[]; stockMovs: Mov[]; budget: Budget[] };

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);
const fmtNum = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
const money = (s: string) => { let v = String(s).replace(/[^\d.,-]/g, ""); if (v.includes(",")) v = v.replace(/\./g, "").replace(",", "."); else if (/^-?\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ""); const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const todayISO = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const fmtDate = (s?: string) => { if (!s) return "—"; const p = (s.split("T")[0] ?? "").split("-"); return `${p[2]}/${p[1]}/${p[0]}`; };
const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const pct1 = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString("pt-BR")}%`;

function seed(): DB {
  const mk = (name: string, tipo: Tipo, cls: Cls, dre: string): Account => ({ id: uid(), name, tipo, cls, dre });
  return {
    accounts: [
      mk("Venda de Pacotes e Roteiros", "receita", "variavel", "receita_bruta"),
      mk("Comissões de Parceiros", "receita", "variavel", "receita_bruta"),
      mk("Consultoria e Marmaris Travel", "receita", "variavel", "receita_bruta"),
      mk("Impostos sobre Vendas", "despesa", "variavel", "deducoes"),
      mk("Fornecedores e Operadoras", "despesa", "variavel", "custos"),
      mk("Despesas com Pessoal", "despesa", "fixa", "despesas_fixas"),
      mk("Despesas Administrativas", "despesa", "fixa", "despesas_fixas"),
      mk("Inovação e Tecnologia", "despesa", "fixa", "despesas_fixas"),
      mk("Marketing e Publicidade", "despesa", "variavel", "despesas_variaveis"),
      mk("Brindes e Experiências de Clientes", "despesa", "variavel", "despesas_variaveis"),
      mk("Despesas Financeiras", "despesa", "variavel", "despesas_variaveis"),
    ],
    entries: [], stockItems: [], stockMovs: [], budget: [],
  };
}

/* ---------------- domínio ---------------- */
function makeDomain(db: DB) {
  const acc = (i: string) => db.accounts.find((a) => a.id === i);
  const accName = (i: string) => acc(i)?.name ?? "(centro removido)";
  const eTipo = (e: Entry): Tipo => acc(e.accountId)?.tipo ?? "despesa";
  const eDre = (e: Entry) => acc(e.accountId)?.dre ?? "despesas_variaveis";
  const eY = (e: Entry) => +e.date.slice(0, 4);
  const eM = (e: Entry) => +e.date.slice(5, 7) - 1;
  const inMonth = (e: Entry, y: number, m: number) => eY(e) === y && eM(e) === m;
  const monthTotals = (y: number, m: number) => { let rec = 0, desp = 0; db.entries.forEach((e) => { if (inMonth(e, y, m)) { if (eTipo(e) === "receita") rec += e.amount; else desp += e.amount; } }); return { rec, desp, res: rec - desp }; };
  const yearSeries = (y: number) => Array.from({ length: 12 }, (_, m) => monthTotals(y, m));
  const gSum = (y: number, m: number, g: string) => db.entries.reduce((s, e) => (inMonth(e, y, m) && eDre(e) === g ? s + e.amount : s), 0);
  const accMonthSum = (aid: string, y: number, m: number) => db.entries.reduce((s, e) => (e.accountId === aid && inMonth(e, y, m) ? s + e.amount : s), 0);
  const budgetTotals = (y: number, m: number) => { let rec = 0, desp = 0; db.budget.forEach((b) => { if (b.year === y && b.month === m) { if (acc(b.accountId)?.tipo === "receita") rec += b.amount; else desp += b.amount; } }); return { rec, desp, res: rec - desp }; };
  const histSeries = () => { const map: Record<string, { rec: number; desp: number }> = {}; db.entries.forEach((e) => { const k = e.date.slice(0, 7); map[k] ??= { rec: 0, desp: 0 }; const o = map[k]!; if (eTipo(e) === "receita") o.rec += e.amount; else o.desp += e.amount; }); return Object.keys(map).sort().map((k) => ({ k, res: map[k]!.rec - map[k]!.desp })); };
  const forecast = (n: number) => {
    const s = histSeries(), len = s.length;
    if (!len) return { points: [] as { y: number; m: number; v: number }[], conf: "—", n: 0 };
    const ys = s.map((p) => p.res); let b = 0, a = avg(ys);
    if (len >= 2) { const xm = (len - 1) / 2, ym = avg(ys); let num = 0, den = 0; ys.forEach((y, i) => { num += (i - xm) * (y - ym); den += (i - xm) ** 2; }); b = den ? num / den : 0; a = ym - b * xm; }
    const ma = avg(ys.slice(-3)); const [py = "0", pm = "1"] = s[len - 1]!.k.split("-"); let ly = +py, lm = +pm - 1;
    const points = [] as { y: number; m: number; v: number }[];
    for (let j = 1; j <= n; j++) { const v = 0.55 * (a + b * (len - 1 + j)) + 0.45 * ma; lm++; if (lm > 11) { lm = 0; ly++; } points.push({ y: ly, m: lm, v }); }
    return { points, conf: len < 3 ? "Baixa" : len < 6 ? "Média" : "Boa", n: len };
  };
  return { acc, accName, eTipo, eDre, eY, inMonth, monthTotals, yearSeries, gSum, accMonthSum, budgetTotals, forecast };
}

/* ---------------- UI base ---------------- */
const card: CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 20, boxShadow: "0 1px 2px rgba(38,24,28,.04)" };
const th: CSSProperties = { textAlign: "left", fontSize: 11, textTransform: "uppercase", letterSpacing: ".06em", color: C.inkSoft, padding: "10px 8px", borderBottom: `1px solid ${C.line}`, fontWeight: 700, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "10px 8px", borderBottom: `1px solid ${C.line}`, fontSize: 13.5, color: C.ink, verticalAlign: "middle" };
const inp: CSSProperties = { padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 13.5, width: "100%" };
const R: CSSProperties = { textAlign: "right" };

function Btn({ children, onClick, kind = "ghost", small, title, type = "button", disabled }: { children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger"; small?: boolean; title?: string; type?: "button" | "submit"; disabled?: boolean }) {
  const st: CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 6, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1,
    padding: small ? "5px 9px" : "9px 14px", borderRadius: 10, fontSize: small ? 12 : 13.5, fontWeight: 700,
    border: kind === "primary" ? "none" : `1px solid ${kind === "danger" ? "#F5C6CB" : C.line}`,
    background: kind === "primary" ? C.grad : "#fff", color: kind === "primary" ? C.gradInk : kind === "danger" ? C.redDark : C.ink,
  };
  return <button type={type} title={title} onClick={onClick} style={st} disabled={disabled}>{children}</button>;
}
function Badge({ children, tone = "neutral", onClick, title }: { children: ReactNode; tone?: "good" | "bad" | "warn" | "neutral" | "gold"; onClick?: () => void; title?: string }) {
  const map = { good: [C.goodBg, C.good], bad: [C.soft, C.redDark], warn: [C.warnBg, C.warn], neutral: ["#F4EEEC", C.inkSoft], gold: ["#FBF3DF", "#8A6514"] } as const;
  const [bg, fg] = map[tone];
  return <span title={title} onClick={onClick} style={{ background: bg, color: fg, borderRadius: 999, padding: "3px 9px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap", cursor: onClick ? "pointer" : undefined }}>{children}</span>;
}
function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "red" | "good" | "gold" | undefined }) {
  const bar = tone === "red" ? C.red : tone === "good" ? C.good : tone === "gold" ? C.gold : C.ink;
  return (
    <div style={{ ...card, flex: 1, minWidth: 190, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: bar, opacity: 0.85 }} />
      <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: C.inkSoft }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: C.ink, margin: "6px 0 2px", letterSpacing: "-0.02em" }}>{value}</div>
      {hint && <div style={{ fontSize: 12, color: C.inkSoft }}>{hint}</div>}
    </div>
  );
}
const Sec = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <div style={{ marginBottom: 12 }}>
    <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>{children}</div>
    {sub && <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 2 }}>{sub}</div>}
  </div>
);
const Row = ({ children, gap = 14 }: { children: ReactNode; gap?: number }) => <div style={{ display: "flex", gap, flexWrap: "wrap", marginBottom: 18 }}>{children}</div>;
const Empty = ({ children }: { children: ReactNode }) => <div style={{ padding: 28, textAlign: "center", color: C.inkSoft, fontSize: 13.5 }}>{children}</div>;
const Pos = ({ v }: { v: number }) => <span style={{ color: v >= 0 ? C.good : C.redDark }}>{brl(v)}</span>;

function Modal({ title, onClose, children, onSubmit, submitLabel = "Salvar" }: { title: string; onClose: () => void; children: ReactNode; onSubmit: (fd: FormData, form: HTMLFormElement) => void; submitLabel?: string }) {
  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, background: "rgba(38,24,28,.45)", zIndex: 80, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget), e.currentTarget); }}
        style={{ ...card, width: "min(560px, 100%)", maxHeight: "90vh", overflowY: "auto", padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, flex: 1 }}>{title}</div>
          <button type="button" onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}><X size={18} /></button>
        </div>
        <div style={{ display: "grid", gap: 12 }}>{children}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn type="submit" kind="primary">{submitLabel}</Btn>
        </div>
      </form>
    </div>
  );
}
const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label style={{ display: "grid", gap: 5 }}><span style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft }}>{label}</span>{children}</label>
);
const Two = ({ children }: { children: ReactNode }) => <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>{children}</div>;

function MonthChips({ sel, setSel }: { sel: number[]; setSel: (v: number[]) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {MABR.map((m, i) => {
        const on = sel.includes(i);
        return <button type="button" key={m} onClick={() => setSel(on ? sel.filter((x) => x !== i) : [...sel, i])}
          style={{ padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer", border: `1px solid ${on ? "transparent" : C.line}`, background: on ? C.grad : "#fff", color: on ? C.gradInk : C.inkSoft }}>{m}</button>;
      })}
    </div>
  );
}

/* ================= Componente principal ================= */
export default function GestaoFinanceira({ view: viewInicial = "dashboard" }: { view?: FinView }) {
  const [view, setView] = useState<FinView>(viewInicial);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(document.getElementById("gcm-header-slot")); }, []);
  const { can, role } = useAuthProfile();
  const podeEditar = role === "super_admin" || can("financeiro", "edit");
  const [db, setDb] = useState<DB | null>(null);
  const [status, setStatus] = useState("");
  const [toast, setToast] = useState<{ msg: string; err: boolean | undefined } | null>(null);
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("fin_data").select("data").eq("id", "default").maybeSingle();
      if (error) { setStatus("Sem acesso"); setDb(seed()); return; }
      const d = data?.data as Partial<DB> | undefined;
      if (d && Array.isArray(d.accounts)) setDb({ ...seed(), entries: [], ...d } as DB);
      else { const s = seed(); setDb(s); if (podeEditar) await supabase.from("fin_data").upsert({ id: "default", data: s as never }); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notify = (msg: string, err?: boolean) => { setToast({ msg, err }); setTimeout(() => setToast(null), 3200); };
  const update = (fn: (d: DB) => DB) => {
    if (!podeEditar) return notify("Você não tem permissão para editar a Gestão Financeira.", true);
    setDb((prev) => {
      if (!prev) return prev;
      const next = fn(structuredClone(prev));
      setStatus("Salvando…");
      if (saveT.current) clearTimeout(saveT.current);
      saveT.current = setTimeout(async () => {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await supabase.from("fin_data").upsert({ id: "default", data: next as never, updated_by: u.user?.id ?? null, updated_at: new Date().toISOString() });
        setStatus(error ? "Erro ao salvar" : "Salvo ✓");
      }, 450);
      return next;
    });
  };

  if (!db) return <div style={{ padding: 40, color: C.inkSoft }}>Carregando gestão financeira…</div>;
  const D = makeDomain(db);
  const p = { db, D, update, year, month, notify, podeEditar };

  const usaMes = ["dashboard", "lanc", "orc", "fluxo"].includes(view);
  const anos = Array.from(new Set([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1, year, ...db.entries.map((e) => D.eY(e))])).sort();
  const mover = (d: number) => { let m = month + d, y = year; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } setMonth(m); setYear(y); };

  const ABAS: [FinView, string][] = [["dashboard", "Dashboard"], ["lanc", "Entradas e Saídas"], ["orc", "Planej. Orçamentário"], ["fluxo", "Fluxo de Caixa"], ["dre", "DRE Gerencial"], ["plano", "Plano de Contas"], ["estoque", "Estoque"], ["rel", "Relatórios"], ...(role === "super_admin" ? [["comissoes", "Comissões"] as [FinView, string]] : [])];
  return (
    <div>
      {slot && createPortal(
      <div style={{ display: "flex", gap: 6, overflowX: "auto", alignItems: "center", scrollbarWidth: "none" }}>
        {ABAS.map(([k, l]) => {
          const on = view === k;
          return <button type="button" key={k} onClick={() => setView(k)}
            style={{ flexShrink: 0, padding: "6px 2px", margin: "0 8px", fontSize: 13, fontWeight: on ? 700 : 500, letterSpacing: "-0.01em", cursor: "pointer", border: "none", borderBottom: `2px solid ${on ? C.red : "transparent"}`, borderRadius: 0, background: "transparent", color: on ? C.ink : C.inkSoft, whiteSpace: "nowrap", transition: "color .2s, border-color .2s" }}>{l}</button>;
        })}
      </div>,
        slot)}
      <div style={{ display: view === "comissoes" ? "none" : "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        {usaMes && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Btn small onClick={() => mover(-1)} title="Mês anterior"><ChevronLeft size={14} /></Btn>
            <select value={month} onChange={(e) => setMonth(+e.target.value)} style={{ ...inp, width: "auto", fontWeight: 700 }}>
              {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <Btn small onClick={() => mover(1)} title="Próximo mês"><ChevronRight size={14} /></Btn>
          </div>
        )}
        <select value={year} onChange={(e) => setYear(+e.target.value)} style={{ ...inp, width: "auto", fontWeight: 700 }}>
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <div style={{ marginLeft: "auto", fontSize: 12, color: C.inkSoft }}>{!podeEditar ? "Somente leitura" : status}</div>
      </div>

      {view === "dashboard" && <VDash {...p} />}
      {view === "lanc" && <VLanc {...p} />}
      {view === "orc" && <VOrc {...p} />}
      {view === "fluxo" && <VFluxo {...p} />}
      {view === "dre" && <VDre {...p} />}
      {view === "plano" && <VPlano {...p} />}
      {view === "estoque" && <VEstoque {...p} />}
      {view === "rel" && <VRel {...p} />}
      {view === "comissoes" && role === "super_admin" && <Comissoes />}

      {toast && (
        <div style={{ position: "fixed", bottom: 22, right: 22, zIndex: 90, background: toast.err ? C.redDark : C.ink, color: "#fff", padding: "11px 16px", borderRadius: 12, fontSize: 13.5, fontWeight: 600, boxShadow: "0 10px 30px rgba(0,0,0,.18)" }}>{toast.msg}</div>
      )}
    </div>
  );
}

type P = { db: DB; D: ReturnType<typeof makeDomain>; update: (fn: (d: DB) => DB) => void; year: number; month: number; notify: (m: string, e?: boolean) => void; podeEditar: boolean };

/* ================= Dashboard ================= */
function VDash({ db, D, year: y, month: m }: P) {
  const t = D.monthTotals(y, m);
  const me = db.entries.filter((e) => D.inMonth(e, y, m));
  const recP = me.filter((e) => D.eTipo(e) === "receita" && e.status === "pago").reduce((s, e) => s + e.amount, 0);
  const despP = me.filter((e) => D.eTipo(e) === "despesa" && e.status === "pago").reduce((s, e) => s + e.amount, 0);
  const yr = D.yearSeries(y);
  const totY = yr.reduce((a, p) => ({ rec: a.rec + p.rec, desp: a.desp + p.desp, res: a.res + p.res }), { rec: 0, desp: 0, res: 0 });
  const fc = D.forecast(3);
  const monthsData = yr.filter((p) => p.rec || p.desp).length;
  const fixasAno = db.entries.reduce((s, e) => (D.eY(e) === y && D.eTipo(e) === "despesa" && e.cls === "fixa" ? s + e.amount : s), 0);
  const margem = totY.rec ? (totY.res / totY.rec) * 100 : null;
  let orcRec = 0, orcDesp = 0;
  db.budget.forEach((b) => { if (b.year === y) { if (D.acc(b.accountId)?.tipo === "receita") orcRec += b.amount; else orcDesp += b.amount; } });
  const orcRes = orcRec - orcDesp;
  const execRec = orcRec ? (totY.rec / orcRec) * 100 : null;
  const recIdx = yr.map((p, i) => (p.rec > 0 ? i : -1)).filter((i) => i >= 0);
  let cresc: number | null = null;
  if (recIdx.length >= 2) { const u = yr[recIdx[recIdx.length - 1]!]!.rec, pv = yr[recIdx[recIdx.length - 2]!]!.rec; if (pv) cresc = (u / pv - 1) * 100; }
  const pesoFixas = totY.rec ? (fixasAno / totY.rec) * 100 : null;

  // insights
  const ins: { i: string; t: ReactNode }[] = [];
  if (!db.entries.length) ins.push({ i: "💡", t: <>Comece cadastrando seus lançamentos em <b>Entradas e Saídas</b> — indicadores, DRE e projeções ganham vida conforme os meses são alimentados.</> });
  else {
    if (t.rec || t.desp) ins.push({ i: t.res >= 0 ? "📈" : "📉", t: <>Resultado de <b>{brl(t.res)}</b> em {MESES[m]} — {t.res >= 0 ? "operação lucrativa no mês." : "atenção: mês no vermelho."}</> });
    const fixas = me.reduce((s, e) => (D.eTipo(e) === "despesa" && e.cls === "fixa" ? s + e.amount : s), 0);
    if (t.rec > 0 && fixas > 0) { const pc = Math.round((fixas / t.rec) * 100); ins.push({ i: "💡", t: <>Despesas fixas consomem <b>{pc}%</b> das receitas do mês{pc > 70 ? " — margem apertada, vale revisar o ponto de equilíbrio." : "."}</> }); }
    let flags = 0;
    db.accounts.filter((a) => a.tipo === "despesa").forEach((a) => {
      if (flags >= 2) return;
      const cur = D.accMonthSum(a.id, y, m); if (cur <= 0) return;
      const prev: number[] = [];
      for (let j = 1; j <= 3; j++) { let mm = m - j, yy = y; while (mm < 0) { mm += 12; yy--; } const v = D.accMonthSum(a.id, yy, mm); if (v > 0) prev.push(v); }
      if (prev.length >= 2) { const pa = avg(prev); if (cur > pa * 1.15) { flags++; ins.push({ i: "⚠️", t: <><b>{a.name}</b> está <b>{Math.round((cur / pa - 1) * 100)}%</b> acima da média dos últimos meses ({brl(cur)} vs {brl(pa)}).</> }); } }
    });
    const hoje = todayISO();
    const venc = db.entries.filter((e) => e.status === "pendente" && (e.due || e.date) < hoje);
    if (venc.length) ins.push({ i: "⏰", t: <><b>{venc.length}</b> lançamento(s) pendente(s) vencido(s), somando <b>{brl(venc.reduce((s, e) => s + e.amount, 0))}</b>.</> });
    const low = db.stockItems.filter((it) => it.qty <= it.min).length;
    if (low) ins.push({ i: "📦", t: <><b>{low}</b> item(ns) de estoque no nível mínimo ou abaixo — programe a reposição.</> });
    let bi = -1, bv = -Infinity; yr.forEach((p, i) => { if ((p.rec || p.desp) && p.res > bv) { bv = p.res; bi = i; } });
    if (bi >= 0 && monthsData > 1) ins.push({ i: "🏆", t: <>Melhor mês de {y} até aqui: <b>{MESES[bi]}</b> ({brl(bv)}).</> });
  }

  // gráfico
  let lastIdx = -1; yr.forEach((p, i) => { if (p.rec || p.desp) lastIdx = i; });
  const fc12 = D.forecast(12);
  const chart = yr.map((p, i) => {
    const bt = D.budgetTotals(y, i);
    const proj = y === new Date().getFullYear() && lastIdx > -1 && i >= lastIdx
      ? (i === lastIdx ? p.res : fc12.points.find((q) => q.y === y && q.m === i)?.v ?? null) : null;
    return { mes: MABR[i], Receitas: p.rec, Despesas: p.desp, Resultado: i <= lastIdx ? p.res : null, "Orçado": bt.rec || bt.desp ? bt.res : null, "Projeção": proj };
  });

  return (
    <>
      <Row>
        <Kpi label={`Receitas · ${MESES[m]}`} value={brl(t.rec)} hint={`✓ ${brl(recP)} recebido · ${brl(t.rec - recP)} pendente`} />
        <Kpi tone="red" label={`Despesas · ${MESES[m]}`} value={brl(t.desp)} hint={`✓ ${brl(despP)} pago · ${brl(t.desp - despP)} pendente`} />
        <Kpi tone="gold" label="Resultado do mês" value={<Pos v={t.res} />} hint={t.rec ? `${Math.round((t.res / t.rec) * 100)}% de margem sobre as receitas` : "lucro da operação no mês"} />
        <Kpi tone="good" label={`Acumulado ${y}`} value={<Pos v={totY.res} />} hint={`receitas ${brl(totY.rec)} · despesas ${brl(totY.desp)}`} />
      </Row>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginBottom: 24 }}>
        <div style={{ ...card, gridColumn: "span 2", minWidth: 0 }}>
          <Sec>Evolução anual</Sec>
          <div style={{ height: 320 }}>
            <ResponsiveContainer>
              <ComposedChart data={chart}>
                <CartesianGrid vertical={false} stroke={C.line} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: C.inkSoft }} axisLine={false} tickLine={false} tickFormatter={(v) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
                <Tooltip formatter={(v) => brl(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Receitas" fill={C.ink} radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Despesas" fill={C.red} radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Line dataKey="Resultado" stroke={C.gold} strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} />
                <Line dataKey="Orçado" stroke="#B5A6A3" strokeWidth={2} dot={{ r: 2 }} connectNulls />
                <Line dataKey="Projeção" stroke={C.gold} strokeDasharray="6 5" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div style={card}>
            <Sec>Insights</Sec>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
              {ins.slice(0, 5).map((x, i) => <li key={i} style={{ display: "flex", gap: 10, fontSize: 13.5, color: C.ink, lineHeight: 1.5 }}><span>{x.i}</span><span>{x.t}</span></li>)}
            </ul>
          </div>
          <div style={card}>
            <Sec>Projeção inteligente</Sec>
            {fc.points.length ? (
              <>
                {fc.points.map((q) => (
                  <div key={`${q.y}-${q.m}`} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: `1px solid ${C.line}`, fontSize: 13.5 }}>
                    <span>{MABR[q.m]}/{String(q.y).slice(2)}</span><b><Pos v={q.v} /></b>
                  </div>
                ))}
                <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 10 }}>Confiança: <b>{fc.conf}</b> · baseada em {fc.n} {fc.n === 1 ? "mês" : "meses"} de histórico (tendência linear + média móvel).</div>
              </>
            ) : <Empty>Sem histórico suficiente para projetar.</Empty>}
          </div>
        </div>
      </div>
      <Sec sub="Leitura consolidada do ano inteiro — independente do mês selecionado.">Visão estratégica · {y}</Sec>
      <Row>
        <div style={{ ...card, flex: 2, minWidth: 280, background: C.grad }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: C.gradInk }}>Lucro da operação · {y}</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: totY.res >= 0 ? C.ink : C.redDark, margin: "6px 0" }}>{brl(totY.res)}</div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, color: C.gradInk }}>
            <span>Margem: <b>{margem === null ? "—" : pct1(margem)}</b></span>
            <span>Média mensal: <b>{brl(monthsData ? totY.res / monthsData : 0)}</b></span>
            {db.budget.some((b) => b.year === y) && <><span>Meta orçada: <b>{brl(orcRes)}</b></span><span>Real × meta: <b>{totY.res - orcRes >= 0 ? "+" : ""}{brl(totY.res - orcRes)}</b></span></>}
          </div>
        </div>
        <Kpi label="Receita no ano" value={brl(totY.rec)} hint={`média mensal ${brl(monthsData ? totY.rec / monthsData : 0)} · ${monthsData} mês(es) c/ movimento`} />
        <Kpi tone="red" label="Despesa no ano" value={brl(totY.desp)} hint={`fixas ${brl(fixasAno)} · variáveis ${brl(totY.desp - fixasAno)}`} />
      </Row>
      <Row>
        <Kpi tone="gold" label="Margem de lucro" value={margem === null ? "—" : pct1(margem)} hint={`resultado de ${brl(totY.res)} no ano`} />
        <Kpi tone={cresc === null ? undefined : cresc >= 0 ? "good" : "red"} label="Crescimento da receita" value={cresc === null ? "—" : `${cresc >= 0 ? "+" : ""}${pct1(cresc)}`} hint={cresc === null ? "requer 2 meses com receita" : "último mês com receita vs anterior"} />
        <Kpi label="Execução do orçamento" value={execRec === null ? "—" : `${Math.round(execRec)}%`} hint={orcRec ? `receita realizada vs orçada de ${brl(orcRec)}` : `sem receita orçada para ${y}`} />
        <Kpi tone={pesoFixas === null ? undefined : pesoFixas > 70 ? "red" : "good"} label="Peso das despesas fixas" value={pesoFixas === null ? "—" : `${Math.round(pesoFixas)}%`} hint={`fixas sobre a receita do ano${pesoFixas !== null && pesoFixas > 70 ? " — margem apertada" : ""}`} />
      </Row>
    </>
  );
}

/* ================= Entradas e Saídas ================= */
function AccSelect({ db, name, value, tipo }: { db: DB; name: string; value?: string; tipo?: Tipo }) {
  const grp = (t: Tipo, label: string) => {
    const os = db.accounts.filter((a) => a.tipo === t);
    return os.length ? <optgroup label={label}>{os.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup> : null;
  };
  return <select name={name} defaultValue={value} style={inp}>{(!tipo || tipo === "receita") && grp("receita", "Receitas")}{(!tipo || tipo === "despesa") && grp("despesa", "Despesas")}</select>;
}

function VLanc({ db, D, update, year: y, month: m, notify }: P) {
  const [f, setF] = useState({ q: "", tipo: "todos", cls: "todas", status: "todos", acc: "todas" });
  const [edit, setEdit] = useState<Entry | "new" | null>(null);
  const [dup, setDup] = useState(false);
  const [rec, setRec] = useState(false);
  const [recM, setRecM] = useState<number[]>([]);
  const [del, setDel] = useState<string | null>(null);

  const list = db.entries.filter((e) => D.inMonth(e, y, m))
    .filter((e) => f.tipo === "todos" || D.eTipo(e) === f.tipo)
    .filter((e) => f.cls === "todas" || e.cls === f.cls)
    .filter((e) => f.status === "todos" || e.status === f.status)
    .filter((e) => f.acc === "todas" || e.accountId === f.acc)
    .filter((e) => !f.q || e.desc.toLowerCase().includes(f.q.toLowerCase()) || D.accName(e.accountId).toLowerCase().includes(f.q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));
  const sRec = list.filter((e) => D.eTipo(e) === "receita").reduce((s, e) => s + e.amount, 0);
  const sDesp = list.filter((e) => D.eTipo(e) === "despesa").reduce((s, e) => s + e.amount, 0);
  const hoje = todayISO();

  const abrir = (e: Entry | "new") => {
    if (!db.accounts.length) return notify("Cadastre um centro de custo no Plano de Contas antes de lançar.", true);
    setRec(e !== "new" && e.recurring); setRecM([]); setEdit(e);
  };
  const defDate = y === new Date().getFullYear() && m === new Date().getMonth() ? hoje : iso(y, m, 1);
  const e0: Entry = edit && edit !== "new" ? edit : { id: "", date: defDate, due: defDate, desc: "", accountId: db.accounts[0]?.id ?? "", amount: 0, cls: db.accounts[0]?.cls ?? "variavel", status: "pago", recurring: false };

  let py = y, pm = m - 1; if (pm < 0) { pm = 11; py--; }
  const prev = db.entries.filter((e) => D.inMonth(e, py, pm));
  const recs = prev.filter((e) => e.recurring);
  const sel: CSSProperties = { ...inp, width: "auto" };

  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 240px" }}>
          <Search size={14} style={{ position: "absolute", left: 11, top: 12, color: C.inkSoft }} />
          <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Buscar por descrição ou centro de custo…" style={{ ...inp, paddingLeft: 32 }} />
        </div>
        <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })} style={sel}><option value="todos">Tipo: todos</option><option value="receita">Receitas</option><option value="despesa">Despesas</option></select>
        <select value={f.cls} onChange={(e) => setF({ ...f, cls: e.target.value })} style={sel}><option value="todas">Class.: todas</option><option value="fixa">Fixas</option><option value="variavel">Variáveis</option></select>
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} style={sel}><option value="todos">Status: todos</option><option value="pago">Pagos / Recebidos</option><option value="pendente">Pendentes</option></select>
        <select value={f.acc} onChange={(e) => setF({ ...f, acc: e.target.value })} style={sel}><option value="todas">Todos os centros</option>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <Btn onClick={() => (prev.length ? setDup(true) : notify(`Não há lançamentos em ${MESES[pm]}/${py} para duplicar.`, true))}><Copy size={14} /> Duplicar mês anterior</Btn>
        <Btn kind="primary" onClick={() => abrir("new")}><Plus size={14} /> Novo lançamento</Btn>
      </div>
      <div style={{ ...card, padding: "8px 16px 12px", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Data</th><th style={th}>Descrição</th><th style={th}>Centro de custo</th><th style={th}>Tipo</th><th style={th}>Class.</th><th style={th}>Venc.</th><th style={{ ...th, ...R }}>Valor</th><th style={th}>Status</th><th style={th}></th></tr></thead>
          <tbody>
            {list.length ? list.map((e) => {
              const tipo = D.eTipo(e); const od = e.status === "pendente" && (e.due || e.date) < hoje;
              return (
                <tr key={e.id}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtDate(e.date)}</td>
                  <td style={td}><b>{e.desc}</b> {e.recurring && <Badge tone="gold" title="Recorrente">↻</Badge>}</td>
                  <td style={td}>{D.accName(e.accountId)}</td>
                  <td style={td}><Badge tone={tipo === "receita" ? "good" : "bad"}>{tipo === "receita" ? "Receita" : "Despesa"}</Badge></td>
                  <td style={td}><Badge>{e.cls === "fixa" ? "Fixa" : "Variável"}</Badge></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{od ? <Badge tone="bad">{fmtDate(e.due || e.date)}</Badge> : fmtDate(e.due || e.date)}</td>
                  <td style={{ ...td, ...R, fontWeight: 700, color: tipo === "receita" ? C.good : C.redDark }}>{brl(e.amount)}</td>
                  <td style={td}><Badge tone={e.status === "pago" ? "good" : "warn"} title="Clique para alternar" onClick={() => update((d) => { const x = d.entries.find((z) => z.id === e.id)!; x.status = x.status === "pago" ? "pendente" : "pago"; return d; })}>{e.status === "pago" ? (tipo === "receita" ? "Recebido" : "Pago") : "Pendente"}</Badge></td>
                  <td style={{ ...td, ...R, whiteSpace: "nowrap" }}>
                    <Btn small onClick={() => abrir(e)} title="Editar"><Pencil size={12} /></Btn>{" "}
                    <Btn small kind="danger" onClick={() => setDel(e.id)} title="Excluir"><Trash2 size={12} /></Btn>
                  </td>
                </tr>
              );
            }) : <tr><td colSpan={9}><Empty>🗂️<br />Nenhum lançamento em {MESES[m]} de {y} com os filtros atuais.</Empty></td></tr>}
          </tbody>
        </table>
        <div style={{ padding: "12px 4px 4px", fontSize: 12.5, color: C.inkSoft }}>
          {list.length} lançamento(s) · Receitas <b style={{ color: C.good }}>{brl(sRec)}</b> · Despesas <b style={{ color: C.redDark }}>{brl(sDesp)}</b> · Saldo <b>{brl(sRec - sDesp)}</b>
        </div>
      </div>

      {edit && (
        <Modal title={edit === "new" ? "Novo lançamento" : "Editar lançamento"} onClose={() => setEdit(null)} onSubmit={(fd) => {
          const desc = String(fd.get("desc")).trim(), amount = money(String(fd.get("amount")));
          if (!desc) return notify("Informe a descrição.", true);
          if (amount <= 0) return notify("Informe um valor válido.", true);
          const date = String(fd.get("date")); if (!date) return notify("Informe a data.", true);
          const data = { desc, amount, accountId: String(fd.get("accountId")), date, due: String(fd.get("due") || date), cls: fd.get("cls") as Cls, status: fd.get("status") as Entry["status"], recurring: rec };
          let reps = 0;
          update((d) => {
            if (edit !== "new") Object.assign(d.entries.find((x) => x.id === edit.id)!, data);
            else d.entries.push({ id: uid(), ...data });
            if (rec && recM.length) {
              const ry = +date.slice(0, 4), bm = +date.slice(5, 7) - 1, bd = +date.slice(8, 10), dd = +data.due.slice(8, 10);
              recM.forEach((mm) => { if (mm === bm) return; d.entries.push({ ...data, id: uid(), date: iso(ry, mm, Math.min(bd, lastDay(ry, mm))), due: iso(ry, mm, Math.min(dd, lastDay(ry, mm))), status: "pendente" }); reps++; });
            }
            return d;
          });
          setEdit(null); notify(`${edit === "new" ? "Lançamento salvo" : "Lançamento atualizado"}${reps ? ` e replicado para ${reps} mês(es).` : "."}`);
        }}>
          <Field label="Descrição"><input name="desc" defaultValue={e0.desc} placeholder="Ex.: Salários da equipe · Julho" style={inp} autoFocus /></Field>
          <Two>
            <Field label="Centro de custo"><AccSelect db={db} name="accountId" value={e0.accountId} /></Field>
            <Field label="Valor (R$)"><input name="amount" inputMode="decimal" defaultValue={e0.amount ? fmtNum(e0.amount) : ""} placeholder="0,00" style={inp} /></Field>
          </Two>
          <Two>
            <Field label="Data (competência)"><input type="date" name="date" defaultValue={e0.date} style={inp} /></Field>
            <Field label="Vencimento"><input type="date" name="due" defaultValue={e0.due || e0.date} style={inp} /></Field>
          </Two>
          <Two>
            <Field label="Classificação"><select name="cls" defaultValue={e0.cls} style={inp}><option value="fixa">Fixa</option><option value="variavel">Variável</option></select></Field>
            <Field label="Status"><select name="status" defaultValue={e0.status} style={inp}><option value="pago">Pago / Recebido</option><option value="pendente">Pendente</option></select></Field>
          </Two>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5 }}><input type="checkbox" checked={rec} onChange={(e) => setRec(e.target.checked)} /> Lançamento recorrente</label>
          {rec && (
            <div style={{ background: C.areia, border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>Replicar este lançamento para os meses:</div>
              <MonthChips sel={recM} setSel={setRecM} />
              <div style={{ fontSize: 11.5, color: C.inkSoft }}>As cópias entram como <b>pendentes</b> nos meses selecionados do mesmo ano, no mesmo dia. Sem meses marcados, ele apenas fica disponível em "Duplicar mês anterior".</div>
            </div>
          )}
        </Modal>
      )}

      {dup && (
        <Modal title={`Duplicar ${MESES[pm]} → ${MESES[m]}`} submitLabel="Duplicar" onClose={() => setDup(false)} onSubmit={(fd) => {
          const src = fd.get("modo") === "rec" ? recs : prev;
          update((d) => { src.forEach((e) => { d.entries.push({ ...e, id: uid(), date: iso(y, m, Math.min(+e.date.slice(8, 10), lastDay(y, m))), due: iso(y, m, Math.min(+(e.due || e.date).slice(8, 10), lastDay(y, m))), status: "pendente" }); }); return d; });
          setDup(false); notify(`${src.length} lançamento(s) duplicado(s) para ${MESES[m]}.`);
        }}>
          <p style={{ fontSize: 13.5, color: C.inkSoft, margin: 0 }}>Encontrados <b>{prev.length}</b> lançamento(s) em {MESES[pm]}/{py} — <b>{recs.length}</b> recorrente(s). As cópias entram como <b>pendentes</b>.</p>
          <label style={{ display: "flex", gap: 8, fontSize: 13.5 }}><input type="radio" name="modo" value="rec" defaultChecked={recs.length > 0} disabled={!recs.length} /> Duplicar apenas recorrentes ({recs.length})</label>
          <label style={{ display: "flex", gap: 8, fontSize: 13.5 }}><input type="radio" name="modo" value="all" defaultChecked={!recs.length} /> Duplicar todos ({prev.length})</label>
        </Modal>
      )}
      {del && <Confirm msg="Excluir este lançamento?" onClose={() => setDel(null)} onYes={() => { update((d) => { d.entries = d.entries.filter((x) => x.id !== del); return d; }); setDel(null); notify("Lançamento excluído."); }} />}
    </>
  );
}

function Confirm({ msg, onYes, onClose }: { msg: string; onYes: () => void; onClose: () => void }) {
  return <Modal title="Confirmar" submitLabel="Excluir" onClose={onClose} onSubmit={onYes}><p style={{ margin: 0, fontSize: 14 }}>{msg}</p></Modal>;
}

/* ================= Planejamento Orçamentário ================= */
function VOrc({ db, D, update, year: y, month: m, notify }: P) {
  const [edit, setEdit] = useState<Budget | "new" | null>(null);
  const [rep, setRep] = useState(false);
  const [repM, setRepM] = useState<number[]>([]);
  const [del, setDel] = useState<string | null>(null);
  const list = db.budget.filter((b) => b.year === y && b.month === m);
  const bt = D.budgetTotals(y, m), rt = D.monthTotals(y, m), dif = rt.res - bt.res;
  const b0: Budget = edit && edit !== "new" ? edit : { id: "", desc: "", accountId: db.accounts[0]?.id ?? "", amount: 0, year: y, month: m };
  const anos = [y - 1, y, y + 1];
  return (
    <>
      <Row>
        <Kpi label={`Receitas orçadas · ${MESES[m]}`} value={brl(bt.rec)} hint={`realizado: ${brl(rt.rec)}`} />
        <Kpi tone="red" label={`Despesas orçadas · ${MESES[m]}`} value={brl(bt.desp)} hint={`realizado: ${brl(rt.desp)}`} />
        <Kpi tone="gold" label="Resultado orçado" value={<Pos v={bt.res} />} hint="meta de lucro do mês" />
        <Kpi tone={dif >= 0 ? "good" : "red"} label="Realizado × Orçado" value={<Pos v={dif} />} hint="resultado real vs planejado" />
      </Row>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, fontSize: 13.5, color: C.inkSoft }}>Planeje receitas e despesas por centro de custo — o orçado aparece como linha cinza no gráfico do Dashboard.</div>
        <Btn kind="primary" onClick={() => { if (!db.accounts.length) return notify("Cadastre um centro de custo antes de orçar.", true); setRep(false); setRepM([]); setEdit("new"); }}><Plus size={14} /> Novo valor orçado</Btn>
      </div>
      <div style={{ ...card, padding: "8px 16px 12px", overflowX: "auto" }}>
        {list.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Descrição</th><th style={th}>Centro de custo</th><th style={th}>Tipo</th><th style={{ ...th, ...R }}>Orçado</th><th style={{ ...th, ...R }}>Realizado</th><th style={{ ...th, ...R }}>Execução</th><th style={th}></th></tr></thead>
            <tbody>{list.map((b) => {
              const a = D.acc(b.accountId), tipo = a?.tipo ?? "despesa", real = a ? D.accMonthSum(a.id, y, m) : 0;
              const pc = b.amount ? Math.round((real / b.amount) * 100) : 0; const alto = tipo === "despesa" && real > b.amount;
              return (
                <tr key={b.id}>
                  <td style={td}><b>{b.desc}</b></td><td style={td}>{D.accName(b.accountId)}</td>
                  <td style={td}><Badge tone={tipo === "receita" ? "good" : "bad"}>{tipo === "receita" ? "Receita" : "Despesa"}</Badge></td>
                  <td style={{ ...td, ...R, fontWeight: 700 }}>{brl(b.amount)}</td><td style={{ ...td, ...R }}>{brl(real)}</td>
                  <td style={{ ...td, ...R }}><Badge tone={alto ? "bad" : pc >= 100 && tipo === "receita" ? "good" : "gold"}>{pc}%</Badge></td>
                  <td style={{ ...td, ...R, whiteSpace: "nowrap" }}><Btn small onClick={() => { setRep(false); setRepM([]); setEdit(b); }}><Pencil size={12} /></Btn>{" "}<Btn small kind="danger" onClick={() => setDel(b.id)}><Trash2 size={12} /></Btn></td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <Empty>🎯<br />Nenhum valor orçado para {MESES[m]} de {y}.</Empty>}
      </div>
      {edit && (
        <Modal title={edit === "new" ? "Novo valor orçado" : "Editar orçamento"} onClose={() => setEdit(null)} onSubmit={(fd) => {
          const desc = String(fd.get("desc")).trim(), amount = money(String(fd.get("amount")));
          if (!desc) return notify("Informe a descrição.", true);
          if (amount <= 0) return notify("Informe um valor válido.", true);
          const data = { desc, amount, accountId: String(fd.get("accountId")), year: +String(fd.get("year")), month: +String(fd.get("month")) };
          let reps = 0;
          update((d) => {
            if (edit !== "new") Object.assign(d.budget.find((x) => x.id === edit.id)!, data); else d.budget.push({ id: uid(), ...data });
            if (rep) repM.forEach((mm) => { if (mm === data.month) return; d.budget.push({ ...data, id: uid(), month: mm }); reps++; });
            return d;
          });
          setEdit(null); notify(`${edit === "new" ? "Valor orçado salvo" : "Orçamento atualizado"}${reps ? ` e replicado para ${reps} mês(es).` : "."}`);
        }}>
          <Field label="Descrição"><input name="desc" defaultValue={b0.desc} placeholder="Ex.: Meta de vendas de pacotes" style={inp} autoFocus /></Field>
          <Two>
            <Field label="Centro de custo"><AccSelect db={db} name="accountId" value={b0.accountId} /></Field>
            <Field label="Valor orçado (R$)"><input name="amount" inputMode="decimal" defaultValue={b0.amount ? fmtNum(b0.amount) : ""} placeholder="0,00" style={inp} /></Field>
          </Two>
          <Two>
            <Field label="Mês de referência"><select name="month" defaultValue={b0.month} style={inp}>{MESES.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></Field>
            <Field label="Ano"><select name="year" defaultValue={b0.year} style={inp}>{anos.map((a) => <option key={a} value={a}>{a}</option>)}</select></Field>
          </Two>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5 }}><input type="checkbox" checked={rep} onChange={(e) => setRep(e.target.checked)} /> Replicar para outros meses</label>
          {rep && <div style={{ background: C.areia, border: `1px solid ${C.line}`, borderRadius: 12, padding: 12 }}><MonthChips sel={repM} setSel={setRepM} /></div>}
        </Modal>
      )}
      {del && <Confirm msg="Excluir este valor orçado?" onClose={() => setDel(null)} onYes={() => { update((d) => { d.budget = d.budget.filter((x) => x.id !== del); return d; }); setDel(null); notify("Orçamento excluído."); }} />}
    </>
  );
}

/* ================= Fluxo de Caixa ================= */
function VFluxo({ db, D, update, year: y, month: m, notify }: P) {
  const end = iso(y, m, lastDay(y, m)), hoje = todayISO();
  const me = db.entries.filter((e) => D.inMonth(e, y, m));
  const recebido = me.filter((e) => D.eTipo(e) === "receita" && e.status === "pago").reduce((s, e) => s + e.amount, 0);
  const pago = me.filter((e) => D.eTipo(e) === "despesa" && e.status === "pago").reduce((s, e) => s + e.amount, 0);
  const pend = db.entries.filter((e) => e.status === "pendente" && (e.due || e.date) <= end);
  const ord = (a: Entry, b: Entry) => (a.due || a.date).localeCompare(b.due || b.date);
  const aRec = pend.filter((e) => D.eTipo(e) === "receita").sort(ord), aPag = pend.filter((e) => D.eTipo(e) === "despesa").sort(ord);
  const sRec = aRec.reduce((s, e) => s + e.amount, 0), sPag = aPag.reduce((s, e) => s + e.amount, 0);
  const saldo = recebido - pago + sRec - sPag;
  const baixar = (id: string) => { update((d) => { d.entries.find((x) => x.id === id)!.status = "pago"; return d; }); notify("Baixa registrada."); };
  const Lista = ({ title, arr, tot }: { title: string; arr: Entry[]; tot: number }) => (
    <div style={card}>
      <Sec sub={<>Total pendente: <b>{brl(tot)}</b></>}>{title}</Sec>
      {arr.length ? arr.map((e) => {
        const d = e.due || e.date, od = d < hoje;
        return (
          <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: `1px solid ${C.line}` }}>
            <div style={{ width: 46, textAlign: "center", borderRadius: 10, padding: "4px 0", background: od ? C.soft : C.areia, color: od ? C.redDark : C.ink }}>
              <b style={{ display: "block", fontSize: 16 }}>{d.slice(8, 10)}</b><span style={{ fontSize: 10.5 }}>{MABR[+d.slice(5, 7) - 1]}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: "block", fontSize: 13.5 }}>{e.desc}</b>
              <span style={{ fontSize: 12, color: C.inkSoft }}>{D.accName(e.accountId)}{od && <b style={{ color: C.redDark }}> · vencido</b>}</span>
            </div>
            <b style={{ whiteSpace: "nowrap", fontSize: 13.5 }}>{brl(e.amount)}</b>
            <Btn small kind="primary" onClick={() => baixar(e.id)}>Baixar</Btn>
          </div>
        );
      }) : <Empty>Nada pendente até o fim do mês. ✅</Empty>}
    </div>
  );
  return (
    <>
      <Row>
        <Kpi label="Recebido no mês" value={brl(recebido)} hint="entradas já realizadas" />
        <Kpi tone="red" label="Pago no mês" value={brl(pago)} hint="saídas já realizadas" />
        <Kpi tone="good" label="A receber" value={brl(sRec)} hint={`${aRec.length} pendência(s) até ${fmtDate(end)}`} />
        <Kpi tone="red" label="A pagar" value={brl(sPag)} hint={`${aPag.length} pendência(s) até ${fmtDate(end)}`} />
        <Kpi tone="gold" label="Saldo projetado" value={<Pos v={saldo} />} hint="realizado + pendências do período" />
      </Row>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        <Lista title="Contas a receber" arr={aRec} tot={sRec} />
        <Lista title="Contas a pagar" arr={aPag} tot={sPag} />
      </div>
      <p style={{ marginTop: 14, fontSize: 12, color: C.inkSoft }}>Inclui pendências de meses anteriores ainda em aberto (vencimento até {fmtDate(end)}). Clique em <b>Baixar</b> para marcar como pago/recebido.</p>
    </>
  );
}

/* ================= DRE ================= */
function VDre({ D, year: y }: P) {
  const gm = (g: string) => Array.from({ length: 12 }, (_, m) => D.gSum(y, m, g));
  const rb = gm("receita_bruta"), ded = gm("deducoes"), cus = gm("custos"), df = gm("despesas_fixas"), dv = gm("despesas_variaveis");
  const rl = rb.map((v, i) => v - ded[i]!), lb = rl.map((v, i) => v - cus[i]!), ro = lb.map((v, i) => v - df[i]! - dv[i]!);
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const rows: { c: "grp" | "sub" | "res" | "ro"; l: string; a: number[]; neg?: boolean }[] = [
    { c: "grp", l: "Receita Bruta", a: rb }, { c: "sub", l: "(–) Impostos e Deduções", a: ded, neg: true }, { c: "res", l: "(=) Receita Líquida", a: rl },
    { c: "sub", l: "(–) Custos dos Serviços", a: cus, neg: true }, { c: "res", l: "(=) Lucro Bruto", a: lb },
    { c: "sub", l: "(–) Despesas Fixas", a: df, neg: true }, { c: "sub", l: "(–) Despesas Variáveis", a: dv, neg: true }, { c: "ro", l: "(=) Resultado Operacional", a: ro },
  ];
  const cell = (v: number, neg?: boolean, k?: number) => {
    const z = Math.abs(v) < 0.005;
    return <td key={k} style={{ ...td, ...R, whiteSpace: "nowrap", fontSize: 12.5, color: z ? "#CDBFBC" : neg || v < 0 ? C.redDark : undefined }}>{z ? "—" : brl(neg ? -v : v)}</td>;
  };
  return (
    <div style={card}>
      <Sec sub="Regime de competência — inclui lançamentos pagos e pendentes, agrupados pelo vínculo definido no Plano de Contas.">DRE gerencial · {y}</Sec>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Linha</th>{MABR.map((x) => <th key={x} style={{ ...th, ...R }}>{x}</th>)}<th style={{ ...th, ...R }}>Total {y}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.l} style={{ background: r.c === "ro" ? C.soft : r.c === "res" ? C.areia : undefined, fontWeight: r.c === "sub" ? 400 : 700 }}>
                <td style={{ ...td, whiteSpace: "nowrap", paddingLeft: r.c === "sub" ? 20 : 8, color: r.c === "ro" ? C.redDark : C.ink }}>{r.l}</td>
                {r.a.map((v, i) => cell(v, r.neg, i))}{cell(sum(r.a), r.neg, 99)}
              </tr>
            ))}
            <tr>
              <td style={{ ...td, fontStyle: "italic", color: C.inkSoft }}>Margem operacional</td>
              {ro.map((v, i) => <td key={i} style={{ ...td, ...R, color: C.inkSoft, fontSize: 12.5 }}>{rb[i] ? `${Math.round((v / rb[i]) * 100)}%` : "—"}</td>)}
              <td style={{ ...td, ...R }}><b>{sum(rb) ? `${Math.round((sum(ro) / sum(rb)) * 100)}%` : "—"}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ================= Plano de Contas ================= */
function VPlano({ db, update, notify }: P) {
  const [edit, setEdit] = useState<Account | "new" | null>(null);
  const [tipoSel, setTipoSel] = useState<Tipo>("despesa");
  const [del, setDel] = useState<string | null>(null);
  const a0: Account = edit && edit !== "new" ? edit : { id: "", name: "", tipo: "despesa", cls: "variavel", dre: "despesas_variaveis" };
  const Tabela = ({ t, title }: { t: Tipo; title: string }) => {
    const rows = db.accounts.filter((a) => a.tipo === t);
    return (
      <div style={{ ...card, overflowX: "auto" }}>
        <Sec>{title}</Sec>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Centro de custo</th><th style={th}>Classificação padrão</th><th style={th}>Grupo na DRE</th><th style={{ ...th, ...R }}>Lançamentos</th><th style={th}></th></tr></thead>
          <tbody>
            {rows.length ? rows.map((a) => (
              <tr key={a.id}>
                <td style={td}><b>{a.name}</b></td>
                <td style={td}><Badge>{a.cls === "fixa" ? "Fixa" : "Variável"}</Badge></td>
                <td style={td}>{DRE_GROUPS.find((g) => g.id === a.dre)?.label ?? "—"}</td>
                <td style={{ ...td, ...R }}>{db.entries.filter((e) => e.accountId === a.id).length}</td>
                <td style={{ ...td, ...R, whiteSpace: "nowrap" }}><Btn small onClick={() => { setTipoSel(a.tipo); setEdit(a); }}>Editar</Btn>{" "}<Btn small kind="danger" onClick={() => setDel(a.id)}>Excluir</Btn></td>
              </tr>
            )) : <tr><td colSpan={5}><Empty>Nenhum centro cadastrado nesta seção.</Empty></td></tr>}
          </tbody>
        </table>
      </div>
    );
  };
  const delN = del ? db.entries.filter((e) => e.accountId === del).length : 0;
  return (
    <>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, fontSize: 13.5, color: C.inkSoft }}>Estruture os centros de custo — cada um alimenta automaticamente a DRE pelo grupo vinculado.</div>
        <Btn kind="primary" onClick={() => { setTipoSel("despesa"); setEdit("new"); }}><Plus size={14} /> Novo centro de custo</Btn>
      </div>
      <div style={{ display: "grid", gap: 18 }}><Tabela t="receita" title="Receitas" /><Tabela t="despesa" title="Despesas" /></div>
      {edit && (
        <Modal title={edit === "new" ? "Novo centro de custo" : "Editar centro de custo"} onClose={() => setEdit(null)} onSubmit={(fd) => {
          const name = String(fd.get("name")).trim(); if (!name) return notify("Informe o nome.", true);
          const data = { name, tipo: fd.get("tipo") as Tipo, cls: fd.get("cls") as Cls, dre: String(fd.get("dre")) };
          update((d) => { if (edit !== "new") Object.assign(d.accounts.find((x) => x.id === edit.id)!, data); else d.accounts.push({ id: uid(), ...data }); return d; });
          setEdit(null); notify(edit === "new" ? "Centro de custo criado." : "Centro de custo atualizado.");
        }}>
          <Field label="Nome"><input name="name" defaultValue={a0.name} placeholder="Ex.: Despesas Administrativas" style={inp} autoFocus /></Field>
          <Two>
            <Field label="Tipo"><select name="tipo" value={tipoSel} onChange={(e) => setTipoSel(e.target.value as Tipo)} style={inp}><option value="receita">Receita</option><option value="despesa">Despesa</option></select></Field>
            <Field label="Classificação padrão"><select name="cls" defaultValue={a0.cls} style={inp}><option value="fixa">Fixa</option><option value="variavel">Variável</option></select></Field>
          </Two>
          <Field label="Grupo na DRE">
            <select key={tipoSel} name="dre" defaultValue={DRE_GROUPS.some((g) => g.id === a0.dre && g.tipo === tipoSel) ? a0.dre : undefined} style={inp}>
              {DRE_GROUPS.filter((g) => g.tipo === tipoSel).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </Field>
        </Modal>
      )}
      {del && <Confirm msg={delN ? `Este centro tem ${delN} lançamento(s). Ao excluir, eles ficarão como "(centro removido)". Continuar?` : "Excluir este centro de custo?"} onClose={() => setDel(null)} onYes={() => { update((d) => { d.accounts = d.accounts.filter((x) => x.id !== del); return d; }); setDel(null); notify("Centro de custo excluído."); }} />}
    </>
  );
}

/* ================= Estoque ================= */
function VEstoque({ db, update, notify }: P) {
  const [editItem, setEditItem] = useState<Item | "new" | null>(null);
  const [mov, setMov] = useState<{ item: Item; tipo: "entrada" | "saida" } | null>(null);
  const [gera, setGera] = useState(true);
  const [editMov, setEditMov] = useState<Mov | null>(null);
  const [delItem, setDelItem] = useState<string | null>(null);
  const [delMov, setDelMov] = useState<string | null>(null);
  const items = db.stockItems;
  const totVal = items.reduce((s, i) => s + i.qty * i.cost, 0), totQty = items.reduce((s, i) => s + i.qty, 0);
  const low = items.filter((i) => i.qty <= i.min);
  const movs = db.stockMovs.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 15);
  const despAcc = db.accounts.filter((a) => a.tipo === "despesa");
  const defAcc = (despAcc.find((a) => /brinde/i.test(a.name)) ?? despAcc[0])?.id;
  const i0: Item = editItem && editItem !== "new" ? editItem : { id: "", name: "", cat: "brinde", qty: 0, cost: 0, min: 0 };
  return (
    <>
      <Row>
        <Kpi label="Valor imobilizado" value={brl(totVal)} hint="custo total parado em estoque" />
        <Kpi tone="gold" label="Itens cadastrados" value={items.length} hint="entre brindes e materiais" />
        <Kpi label="Unidades em estoque" value={totQty} hint="soma de todas as quantidades" />
        <Kpi tone={low.length ? "red" : "good"} label="Estoque baixo" value={low.length} hint={low.length ? low.slice(0, 2).map((i) => i.name).join(", ") + (low.length > 2 ? "…" : "") : "todos os itens acima do mínimo"} />
      </Row>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, fontSize: 13.5, color: C.inkSoft }}>A saída de estoque pode gerar automaticamente um lançamento de despesa no financeiro.</div>
        <Btn kind="primary" onClick={() => setEditItem("new")}><Plus size={14} /> Novo item</Btn>
      </div>
      <div style={{ ...card, overflowX: "auto", marginBottom: 18 }}>
        {items.length ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Item</th><th style={th}>Categoria</th><th style={{ ...th, ...R }}>Qtd</th><th style={{ ...th, ...R }}>Custo unit.</th><th style={{ ...th, ...R }}>Valor total</th><th style={{ ...th, ...R }}>Mín.</th><th style={th}>Situação</th><th style={th}></th></tr></thead>
            <tbody>{items.map((i) => (
              <tr key={i.id}>
                <td style={td}><b>{i.name}</b></td>
                <td style={td}><Badge tone={i.cat === "brinde" ? "good" : "neutral"}>{i.cat === "brinde" ? "Brinde de clientes" : "Material prom./escritório"}</Badge></td>
                <td style={{ ...td, ...R }}>{i.qty}</td><td style={{ ...td, ...R }}>{brl(i.cost)}</td><td style={{ ...td, ...R }}><b>{brl(i.qty * i.cost)}</b></td><td style={{ ...td, ...R }}>{i.min}</td>
                <td style={td}>{i.qty <= i.min ? <Badge tone="bad">Baixo</Badge> : <Badge tone="good">OK</Badge>}</td>
                <td style={{ ...td, ...R, whiteSpace: "nowrap" }}>
                  <Btn small onClick={() => setMov({ item: i, tipo: "entrada" })}>+ Entrada</Btn>{" "}
                  <Btn small onClick={() => { setGera(true); setMov({ item: i, tipo: "saida" }); }}>− Saída</Btn>{" "}
                  <Btn small onClick={() => setEditItem(i)}><Pencil size={12} /></Btn>{" "}
                  <Btn small kind="danger" onClick={() => setDelItem(i.id)}><Trash2 size={12} /></Btn>
                </td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty>📦<br />Nenhum item cadastrado ainda. Cadastre brindes de clientes e materiais promocionais.</Empty>}
      </div>
      {movs.length > 0 && (
        <div style={{ ...card, overflowX: "auto" }}>
          <Sec>Últimas movimentações</Sec>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Data</th><th style={th}>Item</th><th style={th}>Tipo</th><th style={{ ...th, ...R }}>Qtd</th><th style={{ ...th, ...R }}>Valor</th><th style={th}>Destino (cliente · cidade)</th><th style={th}></th><th style={th}></th></tr></thead>
            <tbody>{movs.map((mv) => {
              const it = items.find((x) => x.id === mv.itemId);
              return (
                <tr key={mv.id}>
                  <td style={td}>{fmtDate(mv.date)}</td><td style={td}>{it?.name ?? mv.itemName}</td>
                  <td style={td}><Badge tone={mv.tipo === "entrada" ? "good" : "bad"}>{mv.tipo === "entrada" ? "Entrada" : "Saída"}</Badge></td>
                  <td style={{ ...td, ...R }}>{mv.qty}</td><td style={{ ...td, ...R }}>{brl(mv.qty * mv.cost)}</td>
                  <td style={td}>{mv.cliente ? <>{mv.cliente}{mv.cidade && <span style={{ color: C.inkSoft }}> · {mv.cidade}</span>}</> : mv.cidade || <span style={{ color: "#CDBFBC" }}>—</span>}</td>
                  <td style={td}>{mv.entryId && <Badge tone="gold" title="Gerou lançamento de despesa">→ financeiro</Badge>}</td>
                  <td style={{ ...td, ...R, whiteSpace: "nowrap" }}><Btn small onClick={() => setEditMov(mv)}><Pencil size={12} /></Btn>{" "}<Btn small kind="danger" onClick={() => setDelMov(mv.id)}><Trash2 size={12} /></Btn></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}

      {editItem && (
        <Modal title={editItem === "new" ? "Novo item de estoque" : "Editar item"} onClose={() => setEditItem(null)} onSubmit={(fd) => {
          const name = String(fd.get("name")).trim(); if (!name) return notify("Informe o nome do item.", true);
          const data = { name, cat: fd.get("cat") as Item["cat"], qty: Math.max(0, Math.round(money(String(fd.get("qty"))))), cost: money(String(fd.get("cost"))), min: Math.max(0, Math.round(money(String(fd.get("min"))))) };
          update((d) => { if (editItem !== "new") Object.assign(d.stockItems.find((x) => x.id === editItem.id)!, data); else d.stockItems.push({ id: uid(), ...data }); return d; });
          setEditItem(null); notify(editItem === "new" ? "Item cadastrado." : "Item atualizado.");
        }}>
          <Two>
            <Field label="Nome"><input name="name" defaultValue={i0.name} placeholder="Ex.: Necessaire Marmaris" style={inp} autoFocus /></Field>
            <Field label="Categoria"><select name="cat" defaultValue={i0.cat} style={inp}><option value="brinde">Brinde de clientes</option><option value="material">Material prom./escritório</option></select></Field>
          </Two>
          <Two>
            <Field label="Quantidade"><input name="qty" inputMode="numeric" defaultValue={i0.qty} style={inp} /></Field>
            <Field label="Custo unitário (R$)"><input name="cost" inputMode="decimal" defaultValue={i0.cost ? fmtNum(i0.cost) : ""} placeholder="0,00" style={inp} /></Field>
            <Field label="Estoque mínimo"><input name="min" inputMode="numeric" defaultValue={i0.min} style={inp} /></Field>
          </Two>
        </Modal>
      )}

      {mov && (
        <Modal title={`${mov.tipo === "saida" ? "Saída" : "Entrada"} de estoque · ${mov.item.name}`} submitLabel={mov.tipo === "saida" ? "Registrar saída" : "Registrar entrada"} onClose={() => setMov(null)} onSubmit={(fd) => {
          const it = mov.item, saida = mov.tipo === "saida";
          const qty = Math.round(money(String(fd.get("qty"))));
          if (qty <= 0) return notify("Quantidade inválida.", true);
          if (saida && qty > it.qty) return notify(`Saída maior que o estoque disponível (${it.qty}).`, true);
          const date = String(fd.get("date") || todayISO());
          const cliente = String(fd.get("cliente") || "").trim(), cidade = String(fd.get("cidade") || "").trim();
          const dest = cliente ? cliente + (cidade ? ` (${cidade})` : "") : cidade;
          let gerou = false;
          update((d) => {
            const x = d.stockItems.find((z) => z.id === it.id)!; let entryId: string | null = null;
            if (saida) {
              x.qty -= qty;
              const accId = String(fd.get("acc") || "");
              if (gera && accId) {
                const a = d.accounts.find((z) => z.id === accId); entryId = uid(); gerou = true;
                d.entries.push({ id: entryId, desc: `Estoque · ${x.name} (x${qty})${dest ? ` — ${dest}` : ""}`, accountId: accId, amount: +(qty * x.cost).toFixed(2), date, due: date, cls: a?.cls ?? "variavel", status: "pago", recurring: false });
              }
            } else { x.qty += qty; const nc = money(String(fd.get("cost") || "")); if (nc > 0) x.cost = nc; }
            d.stockMovs.push({ id: uid(), itemId: x.id, itemName: x.name, tipo: mov.tipo, qty, cost: x.cost, date, entryId, cliente: cliente || null, cidade: cidade || null });
            return d;
          });
          setMov(null); notify(saida ? `Saída registrada${gerou ? " e lançada no financeiro." : "."}` : "Entrada registrada.");
        }}>
          <Two>
            <Field label={`Quantidade${mov.tipo === "saida" ? ` (disp.: ${mov.item.qty})` : ""}`}><input name="qty" inputMode="numeric" placeholder="0" style={inp} autoFocus /></Field>
            <Field label="Data"><input type="date" name="date" defaultValue={todayISO()} style={inp} /></Field>
          </Two>
          {mov.tipo === "saida" ? (
            <>
              <Two>
                <Field label="Cliente (opcional)"><input name="cliente" placeholder="Ex.: Família Oliveira" style={inp} /></Field>
                <Field label="Cidade de envio (opcional)"><input name="cidade" placeholder="Ex.: Curitiba - PR" style={inp} /></Field>
              </Two>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5 }}><input type="checkbox" checked={gera} onChange={(e) => setGera(e.target.checked)} /> Gerar lançamento de despesa no financeiro ({brl(mov.item.cost)}/un)</label>
              {gera && <Field label="Centro de custo do lançamento"><select name="acc" defaultValue={defAcc} style={inp}>{despAcc.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
            </>
          ) : <Field label="Custo unitário desta entrada — opcional, atualiza o item"><input name="cost" inputMode="decimal" placeholder={fmtNum(mov.item.cost)} style={inp} /></Field>}
        </Modal>
      )}

      {editMov && (
        <Modal title={`Editar ${editMov.tipo === "saida" ? "saída" : "entrada"} · ${editMov.itemName}`} onClose={() => setEditMov(null)} onSubmit={(fd) => {
          const qty = Math.round(money(String(fd.get("qty")))); if (qty <= 0) return notify("Quantidade inválida.", true);
          const date = String(fd.get("date") || editMov.date);
          const it = items.find((x) => x.id === editMov.itemId);
          if (!it) return notify("O item desta movimentação não existe mais.", true);
          const sinal = editMov.tipo === "entrada" ? 1 : -1;
          const novaQtd = it.qty - sinal * editMov.qty + sinal * qty;
          if (novaQtd < 0) return notify("A alteração deixaria o estoque negativo.", true);
          const cliente = String(fd.get("cliente") ?? editMov.cliente ?? "").trim(), cidade = String(fd.get("cidade") ?? editMov.cidade ?? "").trim();
          update((d) => {
            d.stockItems.find((x) => x.id === it.id)!.qty = novaQtd;
            const mv = d.stockMovs.find((x) => x.id === editMov.id)!; Object.assign(mv, { qty, date, cliente: cliente || null, cidade: cidade || null });
            if (mv.entryId) { const e = d.entries.find((x) => x.id === mv.entryId); const dest = cliente ? cliente + (cidade ? ` (${cidade})` : "") : cidade; if (e) Object.assign(e, { amount: +(qty * mv.cost).toFixed(2), date, due: date, desc: `Estoque · ${mv.itemName} (x${qty})${dest ? ` — ${dest}` : ""}` }); }
            return d;
          });
          setEditMov(null); notify("Movimentação atualizada.");
        }}>
          <Two>
            <Field label="Quantidade"><input name="qty" inputMode="numeric" defaultValue={editMov.qty} style={inp} /></Field>
            <Field label="Data"><input type="date" name="date" defaultValue={editMov.date} style={inp} /></Field>
          </Two>
          {editMov.tipo === "saida" && (
            <Two>
              <Field label="Cliente"><input name="cliente" defaultValue={editMov.cliente ?? ""} style={inp} /></Field>
              <Field label="Cidade"><input name="cidade" defaultValue={editMov.cidade ?? ""} style={inp} /></Field>
            </Two>
          )}
          {editMov.entryId && <p style={{ margin: 0, fontSize: 12, color: C.inkSoft }}>O lançamento financeiro vinculado será atualizado junto.</p>}
        </Modal>
      )}
      {delItem && <Confirm msg="Excluir este item do estoque?" onClose={() => setDelItem(null)} onYes={() => { update((d) => { d.stockItems = d.stockItems.filter((x) => x.id !== delItem); return d; }); setDelItem(null); notify("Item excluído."); }} />}
      {delMov && <Confirm msg="Excluir esta movimentação? O estoque será ajustado e o lançamento financeiro vinculado (se houver) também será removido." onClose={() => setDelMov(null)} onYes={() => {
        update((d) => {
          const mv = d.stockMovs.find((x) => x.id === delMov); if (!mv) return d;
          const it = d.stockItems.find((x) => x.id === mv.itemId); if (it) it.qty = Math.max(0, it.qty + (mv.tipo === "entrada" ? -mv.qty : mv.qty));
          if (mv.entryId) d.entries = d.entries.filter((e) => e.id !== mv.entryId);
          d.stockMovs = d.stockMovs.filter((x) => x.id !== delMov); return d;
        });
        setDelMov(null); notify("Movimentação excluída.");
      }} />}
    </>
  );
}

/* ================= Relatórios ================= */
function VRel({ db, D, year: y }: P) {
  const withData = (a: Account) => Array.from({ length: 12 }).some((_, m) => D.accMonthSum(a.id, y, m));
  const [sel, setSel] = useState<string | null>(null);
  const atual = useMemo(() => (sel && D.acc(sel) ? sel : (db.accounts.find(withData) ?? db.accounts[0])?.id ?? null), [sel, db, y]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = atual ? D.acc(atual) : undefined;
  const chip = (x: Account) => (
    <button key={x.id} onClick={() => setSel(x.id)} style={{ padding: "6px 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: "pointer", border: `1px solid ${atual === x.id ? "transparent" : C.line}`, background: atual === x.id ? C.grad : "#fff", color: atual === x.id ? C.gradInk : C.inkSoft }}>{x.name}</button>
  );
  const vals = a ? Array.from({ length: 12 }, (_, m) => D.accMonthSum(a.id, y, m)) : [];
  const tot = vals.reduce((s, v) => s + v, 0), months = vals.filter((v) => v > 0).length;
  const lista = db.accounts.filter(withData);
  return (
    <>
      <div style={{ ...card, marginBottom: 18 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft, marginBottom: 8 }}>RECEITAS</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>{db.accounts.filter((x) => x.tipo === "receita").map(chip)}</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft, marginBottom: 8 }}>DESPESAS</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{db.accounts.filter((x) => x.tipo === "despesa").map(chip)}</div>
      </div>
      {a ? (
        <div style={{ ...card, marginBottom: 18 }}>
          <Sec>{a.name} · {y}</Sec>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap", fontSize: 13, color: C.inkSoft, marginBottom: 10 }}>
            <span>Total no ano: <b style={{ color: C.ink }}>{brl(tot)}</b></span>
            <span>Média (meses c/ movimento): <b style={{ color: C.ink }}>{brl(months ? tot / months : 0)}</b></span>
          </div>
          <div style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={vals.map((v, i) => ({ mes: MABR[i], Valor: v }))}>
                <CartesianGrid vertical={false} stroke={C.line} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: C.inkSoft }} axisLine={false} tickLine={false} tickFormatter={(v) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
                <Tooltip formatter={(v) => brl(Number(v))} />
                <Bar dataKey="Valor" fill={a.tipo === "receita" ? C.ink : C.red} radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : <div style={card}><Empty>Cadastre centros de custo no Plano de Contas para visualizar relatórios.</Empty></div>}
      {lista.length > 0 && (
        <>
          <Sec>Resumo por centro de custo · {y}</Sec>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
            {lista.map((x) => {
              const v = Array.from({ length: 12 }, (_, m) => D.accMonthSum(x.id, y, m)); const t = v.reduce((s, z) => s + z, 0); const mx = Math.max(...v, 1);
              return (
                <button key={x.id} onClick={() => setSel(x.id)} style={{ ...card, padding: 14, textAlign: "left", cursor: "pointer", borderColor: atual === x.id ? C.red : C.line }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginBottom: 4 }}>{x.name}</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: x.tipo === "receita" ? C.good : C.redDark }}>{brl(t)}</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 30, marginTop: 8 }}>
                    {v.map((z, i) => <div key={i} style={{ flex: 1, height: `${Math.max(4, (z / mx) * 100)}%`, background: z ? (x.tipo === "receita" ? C.ink : C.red) : C.line, borderRadius: 2, opacity: z ? 0.8 : 1 }} />)}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
