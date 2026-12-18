import React, { useMemo, useState, useEffect, useRef, Fragment } from "react";
import {
  LayoutDashboard, Filter, Users, MapPin, XCircle, Target, Network, Flag,
  ListTodo, Plus, Pencil, Trash2, Plane, UserPlus, Gift, ExternalLink,
  ChevronLeft, ChevronRight, ChevronDown, AlertTriangle, CheckCircle2, TrendingUp, Settings, LogOut,
  TrendingDown, Circle, Copy, Lock, Bell, Menu, MessageSquare, Wrench, SlidersHorizontal, Clapperboard, Gauge, Zap, Timer, Check
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area, Cell, LabelList, ComposedChart, Line,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getKommoDashboard } from "@/lib/kommo-dashboard.functions";
import { getReporteiAds } from "@/lib/reportei.functions";
import { getLostLeads, getLeadMessages } from "@/lib/kommo-perdas.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import Configuracoes from "@/components/Configuracoes";
import ChatInterno from "@/components/ChatInterno";
import KommoAjustes from "@/components/KommoAjustes";
import KommoAutomacoes from "@/components/KommoAutomacoes";
import Conteudo from "@/components/Conteudo";
import ProgramaPontos from "@/components/ProgramaPontos";
import Maturidade from "@/components/Maturidade";
import GestaoFinanceira from "@/components/GestaoFinanceira";
import { Megaphone } from "lucide-react";
import { Wallet, ArrowDownUp, PiggyBank, Waves, FileSpreadsheet, BookOpen, Package, BarChart3 } from "lucide-react";
import TempoEtapas from "@/components/TempoEtapas";
import marmarisLogo from "@/assets/marmaris-logo.png.asset.json";
import PainelLateralTarefas from "@/components/PainelLateralTarefas";
import { addHeatmapEvent } from "@/lib/sales-heatmap";
import LossStageFunnel from "@/components/LossStageFunnel";
import AtendimentosSemRetorno from "@/components/AtendimentosSemRetorno";
import NegociacoesAtuais from "@/components/NegociacoesAtuais";
import { Button } from "@/components/ui/button";


/* ============================================================
   PALETA — identidade visual Marmaris Viagens (claro + vermelho)
   ============================================================ */
const C = {
  petrol: "#221317",      // sidebar
  petrolSoft: "#38232A",  // hover sidebar
  turquesa: "#D62839",    // acento principal
  turquesaDark: "#9E1B2E",
  areia: "#FAF6F4",       // fundo do conteúdo
  ink: "#26181C",         // texto principal
  inkSoft: "#84706F",     // texto secundário
  card: "#FFFFFF",
  line: "#F0E2DF",
  won: "#D62839",
  lost: "#8F1030",
  warn: "#B45309",
  warnBg: "#FEF3C7",
  gold: "#D9A441",
  good: "#1E8A5A",        // verde semântico (metas batidas, deltas positivos)
  grad: "linear-gradient(115deg, #FFFDFC 0%, #FBEAE7 42%, #F3B7BC 74%, #D62839 110%)", // degradê claro -> vermelho (botões importantes)
  gradInk: "#7A1226",     // texto sobre o degradê
};

/* ============================================================
   DADOS REAIS — sincronizados do Kommo (tabelas kommo_*)
   Preenchidos em applyKommoData() a partir do servidor.
   ============================================================ */
let TODAY = new Date();
let STAGES = [];
const LOST_STAGE = { id: 143, name: "Venda perdida" };
let SELLERS = [];
let SELLERS_ALL = [];
let SELLER_CFG = {};
let ALL_LEADS = [];
let PIPELINES = [];
let LOSS_REASONS_KOMMO = [];
let LAST_SYNC = null;
let DATA_START = new Date();

const MONTH_LABELS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const monthKeyOf = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
const CURRENT_MONTH_KEY = () => monthKeyOf(TODAY);

let PERIODS = [{ key: "all", label: "Todos os meses", frac: null }];
let ANOS = [new Date().getFullYear()];
let SELECTED_YEAR = new Date().getFullYear();
const setSelectedYear = (y) => { SELECTED_YEAR = Number(y); };
let FATOR_ANO = 1;

function applyKommoData(d) {
  TODAY = new Date();
  LAST_SYNC = d.syncedAt ? new Date(d.syncedAt) : null;
  PIPELINES = d.pipelines || [];
  LOSS_REASONS_KOMMO = d.lossReasons || [];
  const pipeName = new Map(PIPELINES.map((p) => [p.id, p.name]));
  const lossName = new Map(LOSS_REASONS_KOMMO.map((r) => [r.id, r.name]));

  STAGES = (d.stages && d.stages.length ? d.stages : [{ id: 142, name: "Venda ganha" }]).map((s) => ({ ...s }));
  const stageIndex = new Map(STAGES.map((s, i) => [s.id, i]));
  SELLER_CFG = d.sellerConfig || {};
  SELLERS_ALL = (d.sellers || []).map((s) => ({ ...s }));
  SELLERS = SELLERS_ALL.filter((s) => SELLER_CFG[s.id]?.visivel !== false);

  ALL_LEADS = (d.leads || []).map((r) => {
    const [id, createdMs, closedMs, statusId, pipelineId, respId, price, lossId, flags, uf, destinos, origem, closedAtMs] = r;
    const created_at = new Date(createdMs);
    const won = (flags & 1) === 1;
    const lost = (flags & 2) === 2;
    const funil = pipeName.get(pipelineId) || "Outro funil";
    return {
      id,
      responsible_user_id: respId,
      created_at,
      won_at: won ? new Date(closedMs || createdMs) : null,
      max_stage: won ? STAGES.length : (stageIndex.get(statusId) ?? 0),
      status: won ? "won" : lost ? "lost" : "open",
      price: price || null,
      first_response_min: null,
      pipeline_id: pipelineId,
      status_id: statusId,
      closed_real: closedAtMs ? new Date(closedAtMs) : null,
      loss_reason_id: lossId || null,
      destinos: Array.isArray(destinos) ? destinos : [],
      origem: origem || "",
      custom_fields: {
        destino: funil,
        data_viagem: created_at,
        origem: funil,
        estado: uf || null,
        motivo_perda: lossId ? (lossName.get(lossId) || "Outro") : null,
      },
    };
  });

  // períodos = meses que possuem leads (últimos 24)
  const keys = [...new Set(ALL_LEADS.map((l) => monthKeyOf(l.created_at)))].sort().slice(-24);
  DATA_START = keys.length ? new Date(Number(keys[0].slice(0, 4)), Number(keys[0].slice(5, 7)) - 1, 1) : new Date();
  const cur = monthKeyOf(TODAY);
  PERIODS = [
    { key: "all", label: "Todos os meses", frac: null },
    ...keys.map((k) => {
      const y = Number(k.slice(0, 4));
      const m = Number(k.slice(5, 7)) - 1;
      const diasMes = new Date(y, m + 1, 0).getDate();
      const frac = k === cur ? TODAY.getDate() / diasMes : 1;
      return {
        key: k,
        label: k === cur ? `${MONTH_LABELS[m]} ${y} (parcial)` : `${MONTH_LABELS[m]} ${y}`,
        curto: MONTH_LABELS[m].slice(0, 3).toLowerCase(),
        frac,
      };
    }),
  ];
  ANOS = [...new Set(keys.map((k) => Number(k.slice(0, 4))))];
  if (!ANOS.length) ANOS = [TODAY.getFullYear()];
  FATOR_ANO = PERIODS.slice(1).reduce((a, p) => a + p.frac, 0) || 1;
}

const periodFator = (key) => {
  if (key === "all") return FATOR_ANO;
  if (key.startsWith("custom:")) {
    const [a, b] = periodRange(key);
    return Math.max(1, (b - a) / 86400000 + 1) / 30;
  }
  return PERIODS.find((p) => p.key === key)?.frac ?? 1;
};
const prevPeriodKey = (key) => {
  const i = PERIODS.findIndex((p) => p.key === key);
  return i > 1 ? PERIODS[i - 1].key : null;
};

function periodRange(key) {
  if (key.startsWith("custom:")) {
    const [, de, ate] = key.split(":");
    const [y1, m1, d1] = de.split("-").map(Number);
    const [y2, m2, d2] = ate.split("-").map(Number);
    return [new Date(y1, m1 - 1, d1), new Date(y2, m2 - 1, d2, 23, 59, 59)];
  }
  if (key === "all") {
    const ini = new Date(SELECTED_YEAR, 0, 1);
    const fim = new Date(SELECTED_YEAR, 11, 31, 23, 59, 59);
    return [ini < DATA_START ? DATA_START : ini, fim > TODAY ? TODAY : fim];
  }
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7)) - 1;
  const ini = new Date(y, m, 1);
  const fimMes = new Date(y, m + 1, 0, 23, 59, 59);
  return [ini, fimMes > TODAY ? TODAY : fimMes];
}

function useFiltered(period, sellerId) {
  return useMemo(() => {
    const [a, b] = periodRange(period);
    const inRange = (dt) => dt >= a && dt <= b;
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const created = ALL_LEADS.filter((l) => bySeller(l) && inRange(l.created_at));
    const wonInPeriod = ALL_LEADS.filter((l) => bySeller(l) && l.won_at && inRange(l.won_at));
    return { created, wonInPeriod, range: [a, b] };
  }, [period, sellerId]);
}

/* ============================================================
   METAS
   ============================================================ */
const METAS = {
  faturamentoEquipe: 1400000,
  faturamentoVendedora: 200000,
  conversao: 0.12,
  respostaMediana: 15, // minutos
};

/* Metas mensais configuráveis (org_settings "sales_goals"):
   { "AAAA-MM": { equipe: number, vend: { [kommoSellerId]: number }, manual: { [id]: true } } } */
let GOALS = {};
const goalListeners = new Set();
let goalsLoaded = false;
async function loadGoals() {
  const { data } = await supabase.from("org_settings").select("value").eq("key", "sales_goals").maybeSingle();
  GOALS = (data?.value && typeof data.value === "object") ? data.value : {};
  goalsLoaded = true;
  goalListeners.forEach((f) => f());
}
async function saveGoals(next) {
  const { error } = await supabase.from("org_settings").upsert({ key: "sales_goals", value: next }, { onConflict: "key" });
  if (error) throw error;
  GOALS = next;
  goalListeners.forEach((f) => f());
}
function useGoals() {
  const [, setV] = useState(0);
  useEffect(() => {
    const f = () => setV((x) => x + 1);
    goalListeners.add(f);
    if (!goalsLoaded) loadGoals();
    return () => { goalListeners.delete(f); };
  }, []);
  return GOALS;
}
const isMonthKey = (k) => /^\d{4}-\d{2}$/.test(k || "");
const metaEquipeDe = (key) => {
  if (isMonthKey(key) && GOALS[key]?.equipe) return GOALS[key].equipe;
  if (key === "all") {
    const ks = Object.keys(GOALS).filter((k) => k.startsWith(String(TODAY.getFullYear())));
    if (ks.length) return null;
  }
  return null;
};
const metaVendDe = (key, sellerId) => {
  if (isMonthKey(key) && GOALS[key]?.vend?.[sellerId] != null) return GOALS[key].vend[sellerId];
  return null;
};
const PESO_NIVEL = { 1: 4, 2: 3, 3: 2, 4: 1 };
const normNome = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/)[0] || "";
function nivelDoVendedor(nome, vendCom) {
  const a = normNome(nome);
  const v = vendCom.find((x) => { const b = normNome(x.nome); return b && a && (a === b || a.startsWith(b) || b.startsWith(a)); });
  return v ? (Number(v.nivel) || 4) : null;
}


/* ============================================================
   HELPERS
   ============================================================ */
const brl = (v) =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v, d = 1) => `${((v ?? 0) * 100).toFixed(d).replace(".", ",")}%`;
const num = (v) => (v ?? 0).toLocaleString("pt-BR");

function median(arr) {
  const vals = arr.filter((x) => typeof x === "number" && !Number.isNaN(x));
  if (!vals.length) return 0;
  const s = [...vals].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function kpisOf(created, wonInPeriod) {
  const won = created.filter((l) => l.status === "won");
  const revenue = wonInPeriod.reduce((s, l) => s + (l.price || 0), 0);
  const ticket = wonInPeriod.length ? revenue / wonInPeriod.length : 0;
  return {
    leads: created.length,
    vendas: wonInPeriod.length,
    perdidos: created.filter((l) => l.status === "lost").length,
    conversao: created.length ? won.length / created.length : 0,
    faturamento: revenue,
    ticket,
    respMediana: null,
  };
}


/* ============================================================
   UI BÁSICA
   ============================================================ */
function useIsNarrow(bp = 900) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${bp}px)`);
    const on = () => setNarrow(mql.matches);
    on();
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, [bp]);
  return narrow;
}

function Card({ children, style }) {
  return (
    <div className="gcm-card" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 20, boxShadow: "0 1px 3px rgba(38,24,28,.05), 0 8px 24px rgba(38,24,28,.03)", ...style }}>
      {children}
    </div>
  );
}


function SectionTitle({ children, sub }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: C.ink, letterSpacing: "-0.01em" }}>{children}</h2>
      {sub && <p style={{ margin: "4px 0 0", fontSize: 13, color: C.inkSoft }}>{sub}</p>}
    </div>
  );
}

function Delta({ value, invert = false }) {
  if (value === null || !isFinite(value)) return null;
  const good = invert ? value < 0 : value > 0;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600,
      color: good ? C.good : C.lost,
    }}>
      <Icon size={13} /> {Math.abs(value * 100).toFixed(0)}%
    </span>
  );
}

function Kpi({ label, value, delta, invert, hint }) {
  return (
    <Card style={{ flex: 1, minWidth: 170 }}>
      <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: C.inkSoft }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: C.ink, margin: "6px 0 2px", letterSpacing: "-0.02em" }}>{value}</div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 18 }}>
        {delta !== undefined && <Delta value={delta} invert={invert} />}
        {hint && <span style={{ fontSize: 12, color: C.inkSoft }}>{hint}</span>}
      </div>
    </Card>
  );
}

function WarnBanner({ children }) {
  return (
    <div style={{
      display: "flex", gap: 10, alignItems: "flex-start", background: C.warnBg,
      border: "1px solid #F1DDA5", color: C.warn, borderRadius: 12, padding: "12px 14px",
      fontSize: 13, lineHeight: 1.5, marginBottom: 16,
    }}>
      <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>{children}</div>
    </div>
  );
}

/* ============================================================
   SIDEBAR
   ============================================================ */
const MODULES = [
  { key: "overview", label: "Visão Geral", icon: LayoutDashboard },
  { key: "funnel", label: "Funil de Vendas", icon: Filter, group: "Comercial" },
  { key: "tempo_etapas", label: "Tempo por Etapa", icon: Timer, group: "Comercial" },
  { key: "sellers", label: "Vendas & Vendedoras", icon: Users, group: "Comercial" },
  { key: "leads", label: "Leads & Origens", icon: MapPin, group: "Comercial" },
  { key: "loss", label: "Motivos de Perda", icon: XCircle, group: "Comercial" },
  { key: "marketing", label: "Marketing & Anúncios", icon: Megaphone, group: "Comercial" },
  { key: "tasks", label: "Tarefas", icon: ListTodo, group: "Operação" },
  { key: "conteudo", label: "Conteúdo", icon: Clapperboard, group: "Operação" },
  { key: "grupos", label: "Viagens em Grupo", icon: Plane, group: "Operação" },
  { key: "programa_pontos", label: "Programa de Pontos", icon: Gift, group: "Operação" },
  { key: "chat", label: "Chat Interno", icon: MessageSquare, group: "Operação" },
  { key: "goals", label: "Metas", icon: Target, group: "Gestão" },
  { key: "financeiro", label: "Financeiro", icon: Wallet, group: "Gestão" },
  { key: "okrs", label: "OKRs & KPIs", icon: Flag, group: "Gestão" },
  { key: "maturidade", label: "Maturidade", icon: Gauge, group: "Gestão" },
  { key: "org", label: "Organograma", icon: Network, group: "Gestão" },
  { key: "kommo", label: "Kommo", icon: Settings, group: "Gestão" },
  { key: "settings", label: "Configurações", icon: SlidersHorizontal, group: "Gestão" },
];

function KommoHub({ can }) {
  const tabs = [
    { key: "ajustes", label: "Ajustes", ok: can("kommo_ajustes", "view") },
    { key: "automacoes", label: "Automações", ok: can("kommo_automacoes", "view") },
  ].filter((t) => t.ok);
  const [tab, setTab] = useState(() => {
    const t = typeof window !== "undefined" ? window.__kommoTab : null;
    return tabs.some((x) => x.key === t) ? t : tabs[0]?.key;
  });
  if (!tabs.length) return null;
  return (
    <div>
      <div style={{ display: "flex", gap: 22, borderBottom: `1px solid ${C.line}`, marginBottom: 18 }}>
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            border: "none", background: "transparent", cursor: "pointer", padding: "8px 0", fontSize: 13.5,
            fontWeight: tab === t.key ? 800 : 500, color: tab === t.key ? C.ink : C.inkSoft,
            borderBottom: `2px solid ${tab === t.key ? C.red : "transparent"}`, marginBottom: -1,
          }}>{t.label}</button>
        ))}
      </div>
      {tab === "ajustes" && <KommoAjustes />}
      {tab === "automacoes" && <KommoAutomacoes />}
    </div>
  );
}


function Sidebar({ collapsed, setCollapsed, active, setActive, modules = MODULES, profile, roleLabel, onSignOut, isMobile = false, open = false }) {
  const [closedGroups, setClosedGroups] = useState({});
  useEffect(() => {
    try { setClosedGroups(JSON.parse(localStorage.getItem("menu_closed_groups") || "{}")); } catch {}
  }, []);
  useEffect(() => {
    const g = modules.find((x) => x.key === active)?.group;
    if (g) setClosedGroups((c) => (c[g] ? { ...c, [g]: false } : c));
  }, [active, modules]);
  const toggleGroup = (g) => setClosedGroups((c) => {
    const n = { ...c, [g]: !c[g] };
    try { localStorage.setItem("menu_closed_groups", JSON.stringify(n)); } catch {}
    return n;
  });
  const mobileStyle = {
    position: "fixed", top: 0, left: 0, zIndex: 60, width: 250, height: "100vh",
    transform: open ? "translateX(0)" : "translateX(-105%)",
    transition: "transform .25s ease", boxShadow: open ? "0 0 40px rgba(0,0,0,.35)" : "none",
  };
  return (
    <aside style={{
      width: collapsed ? 64 : 248, transition: "width .22s ease", background: C.petrol,
      display: "flex", flexDirection: "column", flexShrink: 0, minHeight: "100vh",
      position: "sticky", top: 0, alignSelf: "flex-start", height: "100vh",
      ...(isMobile ? mobileStyle : null),
    }}>

      <div style={{ padding: collapsed ? "18px 12px" : "20px 18px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
        {collapsed ? (
          <div style={{ width: 34, height: 34, borderRadius: 10, background: C.grad, color: C.gradInk, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 15 }}>M</div>
        ) : (
          <img src={marmarisLogo.url} alt="Marmaris Viagens" style={{ width: "100%", maxWidth: 180, height: "auto", display: "block" }} />
        )}
      </div>

      <nav className="side-nav-scroll" style={{ padding: 10, flex: 1, overflowY: "auto" }}>
        {modules.map((m, idx) => {
          const Icon = m.icon;
          const isActive = active === m.key;
          const showHeader = m.group && m.group !== modules[idx - 1]?.group;
          return (
            <div key={m.key}>
              {showHeader && (collapsed
                ? <div style={{ height: 1, background: "rgba(255,255,255,.08)", margin: "10px 8px" }} />
                : <button onClick={() => toggleGroup(m.group)} aria-expanded={!closedGroups[m.group]} style={{ display: "flex", alignItems: "center", width: "100%", border: "none", background: "transparent", cursor: "pointer", color: "rgba(255,255,255,.45)", fontSize: 10, fontWeight: 700, letterSpacing: ".12em", textTransform: "uppercase", padding: "14px 12px 6px" }}>
                    <span style={{ flex: 1, textAlign: "left" }}>{m.group}</span>
                    <ChevronDown size={13} style={{ transition: "transform .3s cubic-bezier(.4,0,.2,1)", transform: closedGroups[m.group] ? "rotate(-90deg)" : "none" }} />
                  </button>)}
            {(() => { const hid = !!(m.group && closedGroups[m.group] && !collapsed); return (
            <div aria-hidden={hid} style={{ display: "grid", gridTemplateRows: hid ? "0fr" : "1fr", opacity: hid ? 0 : 1, transform: hid ? "translateY(-4px)" : "none", transition: "grid-template-rows .32s cubic-bezier(.4,0,.2,1), opacity .25s ease, transform .32s cubic-bezier(.4,0,.2,1)" }}>
            <div style={{ overflow: "hidden", minHeight: 0 }}>
            <button tabIndex={hid ? -1 : 0}
              onClick={() => setActive(m.key)}
              title={m.label}
              style={{
                display: "flex", alignItems: "center", gap: 12, width: "100%",
                padding: collapsed ? "9px 0" : "8px 12px",
                justifyContent: collapsed ? "center" : "flex-start",
                background: isActive ? C.grad : "transparent",
                color: isActive ? C.gradInk : "rgba(255,255,255,.72)",
                border: "none", borderRadius: 10, cursor: "pointer",
                fontSize: 12.5, fontWeight: isActive ? 800 : 500, marginBottom: 1,
                transition: "background .15s, box-shadow .15s",
                boxShadow: isActive ? "0 4px 14px rgba(214,40,57,.35)" : "none",
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = C.petrolSoft; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = "transparent"; }}
            >
              <Icon size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span style={{ textAlign: "left", flex: 1 }}>{m.label}</span>}
            </button>
            </div></div>); })()}
            </div>
          );
        })}
      </nav>

      <div style={{ padding: collapsed ? "10px 8px" : "12px 14px", borderTop: "1px solid rgba(255,255,255,.08)" }}>
        {!collapsed && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ color: "#fff", fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {profile?.full_name || profile?.email || "Usuário"}
            </div>
            <div style={{ color: "rgba(255,255,255,.5)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {roleLabel || "—"}
            </div>
          </div>
        )}
        <button
          onClick={onSignOut}
          title="Sair"
          style={{
            width: "100%", padding: collapsed ? "9px 0" : "9px 10px", background: "rgba(255,255,255,.06)",
            color: "rgba(255,255,255,.8)", border: "1px solid rgba(255,255,255,.12)", borderRadius: 10,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 13,
          }}
        >
          <LogOut size={16} />{!collapsed && "Sair"}
        </button>
      </div>

      {!isMobile && (
      <button
        onClick={() => setCollapsed(!collapsed)}
        style={{
          margin: 10, padding: "10px 0", background: "rgba(255,255,255,.06)",
          color: "rgba(255,255,255,.75)", border: "1px solid rgba(255,255,255,.12)",
          borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center",
          justifyContent: "center", gap: 8, fontSize: 13,
        }}
      >
        {collapsed ? <ChevronRight size={16} /> : (<><ChevronLeft size={16} /> Recolher menu</>)}
      </button>
      )}

    </aside>
  );
}

/* ============================================================
   NOTIFICAÇÕES
   ============================================================ */
const primeiroNome = (n) => (n || "").trim().split(" ")[0]?.toLowerCase() || "";

async function findProfileByName(nome) {
  const alvo = primeiroNome(nome);
  if (!alvo || alvo === "a") return null;
  const { data } = await supabase.from("profiles").select("id, full_name, active").eq("active", true);
  return (data || []).find((p) => primeiroNome(p.full_name) === alvo) || null;
}

async function notificarMencao(nomeResponsavel, tituloTarefa, quem) {
  try {
    const p = await findProfileByName(nomeResponsavel);
    if (!p) return;
    await supabase.from("notifications").insert({
      user_id: p.id,
      kind: "mencao",
      title: "Você foi mencionado em uma tarefa",
      body: `${quem || "Alguém"} atribuiu a você: “${tituloTarefa}”.`,
      module_key: "tasks",
      dedupe_key: null,
    });
  } catch { /* silencioso */ }
}

const NOTIF_ICON = { mencao: "@", geral: "!", atraso: "⏰", convite: "👥" };

function NotificationBell({ profile, isAdmin }) {
  const estreito = useIsNarrow(900);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [avisoOpen, setAvisoOpen] = useState(false);
  const [aviso, setAviso] = useState({ title: "", body: "" });
  const [enviando, setEnviando] = useState(false);

  const load = React.useCallback(async () => {
    if (!profile?.id) return;
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(50);
    setItems(data || []);
  }, [profile?.id]);

  // gera notificações de tarefas em atraso / atribuídas ao usuário logado
  const syncTarefas = React.useCallback(async () => {
    if (!profile?.id) return;
    const meu = primeiroNome(profile.full_name);
    if (!meu) return;
    const pendentes = [];
    seedBoards().forEach((b) => {
      b.tarefas.forEach((t) => {
        if (primeiroNome(t.responsavel) !== meu) return;
        if (isConcluida(b, t)) return;
        const base = `${b.nome}|${t.titulo}`;
        pendentes.push({
          user_id: profile.id,
          kind: "mencao",
          title: "Tarefa atribuída a você",
          body: `${t.titulo} · quadro ${b.nome}`,
          module_key: "tasks",
          dedupe_key: `tarefa:${base}`,
        });
        if (t.prazo && t.prazo < TODAY_STR) {
          pendentes.push({
            user_id: profile.id,
            kind: "atraso",
            title: "Tarefa em atraso",
            body: `${t.titulo} · venceu em ${fmtPrazo(t.prazo)} · quadro ${b.nome}`,
            module_key: "tasks",
            dedupe_key: `atraso:${base}`,
          });
        }
      });
    });
    if (!pendentes.length) return;
    const { data: existentes } = await supabase
      .from("notifications")
      .select("dedupe_key")
      .eq("user_id", profile.id)
      .not("dedupe_key", "is", null);
    const jaTem = new Set((existentes || []).map((e) => e.dedupe_key));
    const novos = pendentes.filter((n) => !jaTem.has(n.dedupe_key));
    if (novos.length) await supabase.from("notifications").insert(novos);
  }, [profile?.id, profile?.full_name]);

  useEffect(() => {
    if (!profile?.id) return;
    let alive = true;
    (async () => {
      await syncTarefas();
      if (alive) await load();
    })();
    const iv = setInterval(() => { void load(); }, 60000);
    return () => { alive = false; clearInterval(iv); };
  }, [profile?.id, load, syncTarefas]);

  const naoLidas = items.filter((n) => !n.read_at).length;

  async function marcarTodas() {
    if (!profile?.id || !naoLidas) return;
    setItems((xs) => xs.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    await supabase.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", profile.id).is("read_at", null);
  }

  async function marcarUma(id) {
    setItems((xs) => xs.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  }

  async function responderConvite(n, aceitar) {
    if (!n.ref_id) return;
    const status = aceitar ? "aceito" : "recusado";
    const { data: membro } = await supabase
      .from("task_board_members")
      .update({ status })
      .eq("id", n.ref_id)
      .select("board_id, invited_by")
      .maybeSingle();
    if (membro?.invited_by) {
      const { data: quadro } = await supabase
        .from("task_boards").select("name").eq("id", membro.board_id).maybeSingle();
      await supabase.from("notifications").insert({
        user_id: membro.invited_by,
        kind: "geral",
        title: aceitar ? "Convite aceito" : "Convite recusado",
        body: `${profile?.full_name || "Um usuário"} ${aceitar ? "aceitou" : "recusou"} o convite para o quadro “${quadro?.name || ""}”.`,
        module_key: "tasks",
      });
    }
    await supabase.from("notifications")
      .update({ read_at: new Date().toISOString(), kind: "geral", title: aceitar ? "Convite aceito" : "Convite recusado" })
      .eq("id", n.id);
    await load();
    window.dispatchEvent(new CustomEvent("marmaris:boards-changed"));
  }

  async function apagar(id) {
    setItems((xs) => xs.filter((n) => n.id !== id));
    await supabase.from("notifications").delete().eq("id", id);
  }

  async function enviarAviso() {
    if (!aviso.title.trim()) return;
    setEnviando(true);
    const { data: pessoas } = await supabase.from("profiles").select("id").eq("active", true);
    const linhas = (pessoas || []).map((p) => ({
      user_id: p.id, kind: "geral", title: aviso.title.trim(), body: aviso.body.trim(), module_key: null,
    }));
    if (linhas.length) await supabase.from("notifications").insert(linhas);
    setAviso({ title: "", body: "" });
    setAvisoOpen(false);
    setEnviando(false);
    await load();
  }

  const quando = (iso) => {
    const d = new Date(iso);
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    if (min < 1440) return `há ${Math.round(min / 60)} h`;
    return d.toLocaleDateString("pt-BR");
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        title="Notificações"
        style={{
          position: "relative", width: 40, height: 40, borderRadius: 12, cursor: "pointer",
          border: `1px solid ${C.line}`, background: open ? "#FDEDEF" : "#fff", color: C.ink,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
      >
        <Bell size={18} />
        {naoLidas > 0 && (
          <span style={{
            position: "absolute", top: -3, right: -3, minWidth: 15, height: 15, padding: "0 3px",
            borderRadius: 999, background: C.turquesa, color: "#fff",
            fontSize: 9.5, fontWeight: 700, lineHeight: 1, letterSpacing: -0.2,
            border: "2px solid #fff", boxSizing: "content-box",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 1px 3px rgba(38,24,28,.22)",
          }}>{naoLidas > 99 ? "99+" : naoLidas}</span>
        )}
      </button>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 20 }} />
          <div style={{
            ...(estreito
              ? { position: "fixed", left: 8, right: 8, top: 64, width: "auto", maxWidth: "calc(100vw - 16px)", maxHeight: "calc(100vh - 84px)" }
              : { position: "absolute", right: 0, top: 48, width: 360, maxHeight: 460 }),
            overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch",
            background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, zIndex: 21,
            boxShadow: "0 18px 40px rgba(38,24,28,.16)",
          }}>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 14px", borderBottom: `1px solid ${C.line}`,
            }}>
              <strong style={{ fontSize: 14, color: C.ink }}>Notificações</strong>
              <button onClick={marcarTodas} disabled={!naoLidas}
                style={{ border: "none", background: "none", color: naoLidas ? C.turquesa : C.inkSoft, fontSize: 12.5, fontWeight: 700, cursor: naoLidas ? "pointer" : "default" }}>
                Marcar todas como lidas
              </button>
            </div>

            {isAdmin && (
              <div style={{ padding: "10px 14px", borderBottom: `1px solid ${C.line}`, background: "#FFFBFA" }}>
                {!avisoOpen ? (
                  <button onClick={() => setAvisoOpen(true)}
                    style={{ border: `1px dashed ${C.turquesa}`, background: "none", color: C.turquesa, fontSize: 12.5, fontWeight: 700, borderRadius: 9, padding: "7px 10px", cursor: "pointer", width: "100%" }}>
                    + Publicar aviso geral
                  </button>
                ) : (
                  <div style={{ display: "grid", gap: 7 }}>
                    <input placeholder="Título do aviso" value={aviso.title}
                      onChange={(e) => setAviso({ ...aviso, title: e.target.value })}
                      style={{ padding: "8px 10px", borderRadius: 9, border: `1px solid ${C.line}`, fontSize: 13 }} />
                    <textarea placeholder="Mensagem" rows={2} value={aviso.body}
                      onChange={(e) => setAviso({ ...aviso, body: e.target.value })}
                      style={{ padding: "8px 10px", borderRadius: 9, border: `1px solid ${C.line}`, fontSize: 13, resize: "vertical" }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={enviarAviso} disabled={enviando}
                        style={{ flex: 1, border: "none", background: C.turquesa, color: "#fff", fontWeight: 700, fontSize: 12.5, borderRadius: 9, padding: "8px 10px", cursor: "pointer" }}>
                        {enviando ? "Enviando…" : "Enviar a todos"}
                      </button>
                      <button onClick={() => setAvisoOpen(false)}
                        style={{ border: `1px solid ${C.line}`, background: "#fff", color: C.inkSoft, fontSize: 12.5, borderRadius: 9, padding: "8px 10px", cursor: "pointer" }}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {items.length === 0 ? (
              <div style={{ padding: 22, textAlign: "center", color: C.inkSoft, fontSize: 13 }}>
                Nenhuma notificação por aqui.
              </div>
            ) : items.map((n) => (
              <div key={n.id} onClick={() => {
                  if (n.kind === "convite") return;
                  if (!n.read_at) marcarUma(n.id);
                  if (n.module_key) {
                    setOpen(false);
                    window.dispatchEvent(new CustomEvent("marmaris:ir", { detail: { module: n.module_key, refId: n.ref_id || null } }));
                  }
                }}
                style={{
                  display: "flex", gap: 10, padding: "11px 14px", borderBottom: `1px solid ${C.line}`,
                  background: n.read_at ? "#fff" : "#FFF6F6", cursor: n.kind === "convite" ? "default" : "pointer",
                }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 8, flexShrink: 0, fontSize: 13, fontWeight: 800,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: n.kind === "atraso" ? C.warnBg : "#FDEDEF",
                  color: n.kind === "atraso" ? C.warn : C.turquesaDark,
                }}>{NOTIF_ICON[n.kind] || "•"}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{n.title}</div>
                  {n.body && <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 2 }}>{n.body}</div>}
                  {n.kind === "convite" && (
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button onClick={(e) => { e.stopPropagation(); responderConvite(n, true); }}
                        style={{ border: "none", background: C.turquesa, color: "#fff", fontWeight: 700, fontSize: 12, borderRadius: 8, padding: "6px 12px", cursor: "pointer" }}>
                        Aceitar
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); responderConvite(n, false); }}
                        style={{ border: `1px solid ${C.line}`, background: "#fff", color: C.inkSoft, fontWeight: 700, fontSize: 12, borderRadius: 8, padding: "6px 12px", cursor: "pointer" }}>
                        Recusar
                      </button>
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 3 }}>{quando(n.created_at)}</div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); apagar(n.id); }} title="Remover"
                  style={{ border: "none", background: "none", color: C.inkSoft, cursor: "pointer", padding: 2 }}>
                  <XCircle size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================
   HEADER (filtros globais)
   ============================================================ */
function Header({ year, setYear, period, setPeriod, sellerId, setSellerId, title, showFilters = true, hideLossExcluded = false, profile, isAdmin, isMobile = false, onMenu }) {
  const selStyle = {
    padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.line}`,
    background: "#fff", color: C.ink, fontSize: 13.5, fontWeight: 600, cursor: "pointer",
    maxWidth: "100%",
  };
  return (
    <header style={{
      display: "flex", alignItems: "center", justifyContent: "space-between", gap: isMobile ? 10 : 16,
      padding: isMobile ? "12px 14px" : "18px 28px", background: "#fff", borderBottom: `1px solid ${C.line}`,
      position: "sticky", top: 0, zIndex: 5, flexWrap: "wrap",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 auto" }}>
        {isMobile && (
          <button onClick={onMenu} aria-label="Abrir menu" style={{
            flexShrink: 0, width: 38, height: 38, borderRadius: 10, border: `1px solid ${C.line}`,
            background: "#fff", color: C.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          }}>
            <Menu size={18} />
          </button>
        )}
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 16 : 19, fontWeight: 800, color: C.ink, letterSpacing: "-0.02em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</h1>
          {showFilters && (
            <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 2 }}>
              {LAST_SYNC
                ? `Dados do Kommo · última sincronização ${LAST_SYNC.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                : "Sincronizando dados do Kommo..."}
            </div>
          )}


        </div>
        <div id="gcm-header-slot" style={{ minWidth: 0, flex: "1 1 auto", display: "flex" }} />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {showFilters && (
          <>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={selStyle} title="Ano">
              {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <select value={period.startsWith("custom:") ? "custom" : period} onChange={(e) => {
              const v = e.target.value;
              if (v === "custom") {
                const hoje = new Date();
                const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                setPeriod(`custom:${iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1))}:${iso(hoje)}`);
              } else setPeriod(v);
            }} style={selStyle}>
              {PERIODS.filter((p) => p.key === "all" || Number(p.key.slice(0, 4)) === year).map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
              <option value="custom">Data personalizada</option>
            </select>
            {(() => {
              const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
              const [ra, rb] = periodRange(period);
              const [de, ate] = period.startsWith("custom:") ? period.split(":").slice(1) : [isoD(ra), isoD(rb)];
              return (
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setPeriod(`custom:${e.target.value}:${ate}`)} style={selStyle} title="De" />
                  <span style={{ color: C.inkSoft, fontSize: 12.5 }}>até</span>
                  <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setPeriod(`custom:${de}:${e.target.value}`)} style={selStyle} title="Até" />
                </div>
              );
            })()}
            <select value={sellerId} onChange={(e) => setSellerId(Number(e.target.value))} style={selStyle}>
              <option value={0}>Todas as vendedoras</option>
              {SELLERS.filter((s) => !hideLossExcluded || !LOSS_EXCLUDED.has(Number(s.id))).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </>
        )}
        <NotificationBell profile={profile} isAdmin={isAdmin} />
      </div>
    </header>
  );
}

/* ============================================================
   MAPA DO BRASIL — cartograma interativo por estado
   ============================================================ */
const UFS = [
  ["AC", "Acre", 0, 2], ["AL", "Alagoas", 8, 3], ["AP", "Amapá", 4, 0], ["AM", "Amazonas", 1, 1],
  ["BA", "Bahia", 5, 3], ["CE", "Ceará", 7, 1], ["DF", "Distrito Federal", 5, 4], ["ES", "Espírito Santo", 6, 5],
  ["GO", "Goiás", 4, 4], ["MA", "Maranhão", 5, 1], ["MT", "Mato Grosso", 3, 3], ["MS", "Mato Grosso do Sul", 3, 5],
  ["MG", "Minas Gerais", 5, 5], ["PA", "Pará", 3, 1], ["PB", "Paraíba", 8, 2], ["PR", "Paraná", 4, 7],
  ["PE", "Pernambuco", 7, 3], ["PI", "Piauí", 6, 2], ["RJ", "Rio de Janeiro", 5, 6], ["RN", "Rio Grande do Norte", 8, 1],
  ["RS", "Rio Grande do Sul", 3, 9], ["RO", "Rondônia", 2, 2], ["RR", "Roraima", 2, 0], ["SC", "Santa Catarina", 4, 8],
  ["SP", "São Paulo", 4, 6], ["SE", "Sergipe", 7, 4], ["TO", "Tocantins", 4, 2],
];

// Mapa geográfico real publicado no Felt (dados simulados idênticos aos do painel)
const FELT_URL = "https://felt.com/map/Marmaris-Viagens-Mapa-Comercial-por-Estado-simulacao-PGOsG8Y5RyeuGa5UIyL2eD";
const FELT_EMBED = "https://felt.com/embed/map/Marmaris-Viagens-Mapa-Comercial-por-Estado-simulacao-PGOsG8Y5RyeuGa5UIyL2eD";

const MAP_METRICS = {
  leads: { label: "Clientes (leads)", rgb: [166, 38, 57], desc: "De onde chegam os clientes" },
  vendas: { label: "Vendas ganhas", rgb: [30, 138, 90], desc: "Onde a agência mais fecha" },
  perdidos: { label: "Clientes perdidos", rgb: [77, 70, 78], desc: "Onde mais se perde negócio" },
};

function BrazilMap({ created }) {
  const [view, setView] = useState("mosaico"); // "mosaico" (cartograma) | "felt" (mapa real)
  const [feltLoaded, setFeltLoaded] = useState(false);
  const [feltTimedOut, setFeltTimedOut] = useState(false);

  // se o embed do Felt não carregar em alguns segundos (ambientes que
  // bloqueiam conteúdo externo, como o preview do Claude), mostra o fallback
  useEffect(() => {
    if (view !== "felt" || feltLoaded) return;
    const t = setTimeout(() => setFeltTimedOut(true), 4000);
    return () => clearTimeout(t);
  }, [view, feltLoaded]);
  const [metric, setMetric] = useState("leads");
  const [selected, setSelected] = useState("PR");
  const [hovered, setHovered] = useState(null);

  const byUF = useMemo(() => {
    const map = {};
    UFS.forEach(([uf]) => { map[uf] = { leads: 0, vendas: 0, perdidos: 0, faturamento: 0 }; });
    created.forEach((l) => {
      const s = map[l.custom_fields.estado];
      if (!s) return;
      s.leads++;
      if (l.status === "won") { s.vendas++; s.faturamento += l.price || 0; }
      if (l.status === "lost") s.perdidos++;
    });
    return map;
  }, [created]);

  const max = Math.max(1, ...UFS.map(([uf]) => byUF[uf][metric]));
  const [r, g, b] = MAP_METRICS[metric].rgb;
  const focusUF = hovered || selected;
  const focus = byUF[focusUF];
  const focusName = UFS.find(([uf]) => uf === focusUF)?.[1] || focusUF;

  const ranking = [...UFS]
    .map(([uf, name]) => ({ uf, name, v: byUF[uf][metric] }))
    .sort((a, b2) => b2.v - a.v)
    .slice(0, 5);

  const tabBtn = (key) => ({
    padding: "8px 14px", borderRadius: 999, border: `1px solid ${metric === key ? "transparent" : C.line}`,
    background: metric === key ? `rgb(${MAP_METRICS[key].rgb.join(",")})` : "#fff",
    color: metric === key ? "#fff" : C.inkSoft, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
  });

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <SectionTitle sub={view === "felt"
          ? "Mapa geográfico real via Felt — círculos proporcionais ao nº de leads; clique em um estado para ver vendas, perdidos, faturamento e conversão. Distribuição simulada."
          : `${MAP_METRICS[metric].desc} — passe o mouse ou toque em um estado para ver o detalhe. Distribuição simulada.`}>
          Mapa do Brasil por estado <span style={{ fontSize: 11, fontWeight: 800, color: C.warn, background: C.warnBg, padding: "3px 10px", borderRadius: 999, marginLeft: 8, verticalAlign: "middle" }}>SIMULAÇÃO</span>
        </SectionTitle>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", background: C.areia, borderRadius: 999, padding: 3, border: `1px solid ${C.line}` }}>
            {[["mosaico", "Mosaico interativo"], ["felt", "Mapa real (Felt)"]].map(([k, l3]) => (
              <button key={k} onClick={() => setView(k)} style={{
                padding: "6px 13px", borderRadius: 999, border: "none", cursor: "pointer",
                fontSize: 12.5, fontWeight: 700,
                background: view === k ? C.grad : "transparent",
                color: view === k ? C.gradInk : C.inkSoft,
                boxShadow: view === k ? "0 2px 8px rgba(214,40,57,.25)" : "none",
                transition: "background .15s, box-shadow .15s",
              }}>{l3}</button>
            ))}
          </div>
          {view === "mosaico" && Object.keys(MAP_METRICS).map((k) => (
            <button key={k} style={tabBtn(k)} onClick={() => setMetric(k)}>{MAP_METRICS[k].label}</button>
          ))}
          {view === "felt" && (
            <a href={FELT_URL} target="_blank" rel="noreferrer" style={{
              fontSize: 12.5, fontWeight: 800, color: C.turquesaDark, textDecoration: "none",
              padding: "7px 12px", border: `1px solid ${C.line}`, borderRadius: 999, background: "#fff",
            }}>
              Abrir no Felt ↗
            </a>
          )}
        </div>
      </div>

      {view === "felt" ? (
        <div>
          <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", border: `1px solid ${C.line}`, boxShadow: "0 8px 26px rgba(38,24,28,.10)", height: 500, background: C.areia }}>
            <iframe
              title="Mapa comercial Marmaris Viagens (Felt)"
              src={FELT_EMBED}
              onLoad={() => setFeltLoaded(true)}
              style={{ width: "100%", height: "100%", border: "none", display: "block" }}
              allowFullScreen
            />
            {!feltLoaded && (
              <div style={{
                position: "absolute", inset: 0, display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center", gap: 14, textAlign: "center",
                padding: 24, background: C.areia,
              }}>
                {!feltTimedOut ? (
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: C.inkSoft }}>Carregando o mapa do Felt…</div>
                ) : (
                  <>
                    <div style={{ width: 52, height: 52, borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <MapPin size={26} color={C.turquesa} />
                    </div>
                    <div style={{ maxWidth: 460 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginBottom: 6 }}>
                        Este ambiente bloqueia mapas incorporados
                      </div>
                      <div style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.6 }}>
                        O preview do Claude não permite carregar conteúdo externo por segurança. O mapa real
                        está pronto no Felt — abra no navegador, ou use o Mosaico interativo aqui mesmo.
                        Quando o sistema estiver hospedado num servidor próprio, o mapa aparece incorporado normalmente.
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                      <a href={FELT_URL} target="_blank" rel="noreferrer" style={{
                        padding: "11px 20px", borderRadius: 10, background: C.grad, color: C.gradInk,
                        fontWeight: 800, fontSize: 13.5, textDecoration: "none",
                        border: "1px solid #F2C6CB", boxShadow: "0 4px 14px rgba(214,40,57,.22)",
                      }}>
                        Abrir mapa no Felt ↗
                      </a>
                      <button onClick={() => setView("mosaico")} style={{
                        padding: "11px 20px", borderRadius: 10, background: "#fff", color: C.ink,
                        fontWeight: 700, fontSize: 13.5, border: `1px solid ${C.line}`, cursor: "pointer",
                      }}>
                        Ver o mosaico interativo
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          <div style={{ marginTop: 10, fontSize: 12.5, color: C.inkSoft, lineHeight: 1.55 }}>
            Círculos no vermelho Marmaris, dimensionados pelo nº de leads de cada estado. Clique em um círculo para o
            detalhe completo (vendas, perdidos, faturamento e conversão).
          </div>
        </div>
      ) : (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(300px, 3fr) minmax(220px, 2fr)", gap: 20, alignItems: "start" }}>
        {/* Cartograma */}
        <div>
          <div style={{
            display: "grid", gridTemplateColumns: "repeat(9, 1fr)", gridTemplateRows: "repeat(10, 1fr)",
            gap: 4, aspectRatio: "9 / 10", maxWidth: 460,
          }}>
            {UFS.map(([uf, name, col, row]) => {
              const v = byUF[uf][metric];
              const t = v / max;
              const alpha = v === 0 ? 0.06 : 0.14 + 0.86 * t;
              const isFocus = uf === focusUF;
              return (
                <button
                  key={uf}
                  onMouseEnter={() => setHovered(uf)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setSelected(uf)}
                  title={`${name}: ${num(v)} ${MAP_METRICS[metric].label.toLowerCase()}`}
                  style={{
                    gridColumn: col + 1, gridRow: row + 1,
                    background: `rgba(${r},${g},${b},${alpha})`,
                    border: isFocus ? `2px solid ${C.ink}` : "1px solid rgba(38,24,28,.08)",
                    borderRadius: 8, cursor: "pointer", padding: 0,
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                    color: t > 0.55 ? "#fff" : C.ink, transition: "transform .12s, box-shadow .12s",
                    transform: isFocus ? "scale(1.08)" : "scale(1)",
                    boxShadow: isFocus ? "0 4px 12px rgba(38,24,28,.18)" : "none",
                    zIndex: isFocus ? 2 : 1, position: "relative",
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 800, lineHeight: 1 }}>{uf}</span>
                  <span style={{ fontSize: 9.5, fontWeight: 600, opacity: 0.85, lineHeight: 1.2 }}>{v > 0 ? num(v) : ""}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 11.5, color: C.inkSoft }}>
            <span>menos</span>
            <div style={{ flex: "0 0 120px", height: 8, borderRadius: 4, background: `linear-gradient(90deg, rgba(${r},${g},${b},.1), rgba(${r},${g},${b},1))` }} />
            <span>mais</span>
          </div>
        </div>

        {/* Painel de detalhe + ranking */}
        <div>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, background: C.areia, marginBottom: 14 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {hovered ? "Visualizando" : "Selecionado"}
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, margin: "3px 0 10px" }}>{focusName} ({focusUF})</div>
            {[
              ["Clientes (leads)", num(focus.leads), C.ink],
              ["Vendas ganhas", `${num(focus.vendas)} · ${brl(focus.faturamento)}`, C.good],
              ["Clientes perdidos", num(focus.perdidos), C.lost],
              ["Conversão", focus.leads ? pct(focus.vendas / focus.leads) : "–", C.ink],
            ].map(([l2, v2, c2]) => (
              <div key={l2} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 13 }}>
                <span style={{ color: C.inkSoft }}>{l2}</span>
                <strong style={{ color: c2 }}>{v2}</strong>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
            Top 5 — {MAP_METRICS[metric].label}
          </div>
          {ranking.map((s2, i) => (
            <button key={s2.uf} onClick={() => setSelected(s2.uf)} style={{
              display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "7px 8px",
              background: s2.uf === focusUF ? "#fff" : "transparent", border: "none",
              borderRadius: 8, cursor: "pointer", textAlign: "left",
            }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: i === 0 ? C.gold : C.inkSoft, width: 22 }}>{i + 1}º</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: C.ink, flex: 1 }}>{s2.name}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: `rgb(${r},${g},${b})` }}>{num(s2.v)}</span>
            </button>
          ))}
        </div>
      </div>
      )}
    </Card>
  );
}

/* ============================================================
   MÓDULO 1 — VISÃO GERAL
   ============================================================ */
// Visão geral: "Todos os meses" = ano corrente
const overviewRange = (period) => periodRange(period);
const overviewPeriods = () =>
  PERIODS.slice(1).filter((p) => Number(p.key.slice(0, 4)) === SELECTED_YEAR);
// áreas que não são de vendas (pós-vendas) — ocultas na visão geral
const NAO_VENDEDORAS = ["ana", "alane"];
// Configuração por usuário (Configurações → Sincronização Kommo) tem prioridade.
const isVendedora = (nome) => {
  const n = (nome || "").trim().toLowerCase();
  const s = SELLERS_ALL.find((x) => String(x.name || "").trim().toLowerCase() === n);
  const cfg = s ? SELLER_CFG[s.id] : null;
  if (cfg) return cfg.setor === "vendas" && cfg.ranking !== false && cfg.visivel !== false;
  return !NAO_VENDEDORAS.some((x) => n === x || n.startsWith(x + " "));
};
const entraNasMetas = (s) => {
  const cfg = SELLER_CFG[s.id];
  if (cfg) return cfg.setor === "vendas" && cfg.metas !== false && cfg.visivel !== false;
  return !["alane", "ana vitoria", "ana vitória"].includes(String(s.name || "").trim().toLowerCase());
};


/* ===== Vendas por dia — heat map dia × turno ===== */
const HM_METRICS = [
  { key: "criadas", label: "Oportunidades criadas", cor: "#4A63A8" },
  { key: "ganhas", label: "Vendas ganhas", cor: "#1E8A5A" },
  { key: "perdidas", label: "Vendas perdidas", cor: "#8F1030" },
];
const HM_TURNOS = ["Manhã", "Tarde", "Noite"];
const turnoOf = (d) => { const h = d.getHours(); return h >= 6 && h < 12 ? 0 : h >= 12 && h < 18 ? 1 : 2; };
function VendasPorDia({ period, sellerId }) {
  const [sel, setSel] = useState(["ganhas", "criadas"]);
  const [etapa, setEtapa] = useState(0);
  const [cruzar, setCruzar] = useState(true);
  const toggle = (k) => setSel((s) => s.includes(k) ? (s.length > 1 ? s.filter((x) => x !== k) : s) : [...s, k].slice(-2));
  const propIdx = Math.max(0, STAGES.findIndex((s) => s.id === 80102703 || /proposta/i.test(s.name)));
  const [rangeStart, rangeEnd] = overviewRange(period);
  const aggregated = period === "all" || (period.startsWith("custom:") && monthKeyOf(rangeStart) !== monthKeyOf(rangeEnd));
  const base = rangeStart;
  const y = base.getFullYear(), m = base.getMonth();
  const dias = aggregated ? 31 : new Date(y, m + 1, 0).getDate();
  const isCur = isMonthKey(period) && y === TODAY.getFullYear() && m === TODAY.getMonth();
  const hoje = isCur ? TODAY.getDate() : dias + 1;

  const data = useMemo(() => {
    const by = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const mk = () => Array.from({ length: 3 }, () => Array(dias).fill(0));
    const g = { criadas: mk(), ganhas: mk(), perdidas: mk(), proposta: mk() };
    const put = (arr, dDay, dTime) => addHeatmapEvent(arr, dDay, dTime, rangeStart, rangeEnd);
    // tendência: média por dia da semana × turno nos últimos 90 dias
    const ini90 = new Date(TODAY); ini90.setDate(ini90.getDate() - 90);
    const tr = {}; for (const k of ["criadas", "ganhas", "perdidas"]) tr[k] = Array.from({ length: 7 }, () => [0, 0, 0]);
    const bumpT = (k, dDay, dTime) => { if (dDay >= ini90 && dDay <= TODAY) tr[k][dDay.getDay()][turnoOf(dTime)]++; };
    for (const l of ALL_LEADS) {
      if (!by(l)) continue;
      const c = l.created_at;
      if (etapa === 0 || l.max_stage >= etapa) { put(g.criadas, c, c); bumpT("criadas", c, c); }
      if (l.max_stage >= propIdx && l.status !== "lost") put(g.proposta, c, c);
      if (l.won_at) { const t = l.closed_real || l.won_at; put(g.ganhas, l.won_at, t); bumpT("ganhas", l.won_at, t); }
      if (l.status === "lost" && l.closed_real) { put(g.perdidas, l.closed_real, l.closed_real); bumpT("perdidas", l.closed_real, l.closed_real); }
    }
    const semanas = 90 / 7;
    for (const k in tr) tr[k] = tr[k].map((r) => r.map((v) => v / semanas));
    return { g, tr };
  }, [period, rangeStart.getTime(), rangeEnd.getTime(), dias, sellerId, etapa, propIdx]);

  const prim = sel[0];
  const valor = (k, t, d) => (d + 1 > hoje ? data.tr[k][new Date(y, m, d + 1).getDay()][t] : data.g[k][t][d]);
  let max = 1, maxP = 1;
  for (let t = 0; t < 3; t++) for (let d = 0; d < dias; d++) { max = Math.max(max, valor(prim, t, d)); maxP = Math.max(maxP, data.g.proposta[t][d]); }
  const corPrim = HM_METRICS.find((x) => x.key === prim).cor;
  const hex = (h, a) => `${h}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
  const fmt = (v, fut) => (fut ? (v >= 1 ? Math.round(v) : v > 0 ? v.toFixed(1).replace(".", ",") : "0") : num(v));

  return (
    <Card style={{ marginTop: 14, minWidth: 0, maxWidth: "100%" }}>
      <div>
        <SectionTitle sub={`${period === "all" ? `Todos os meses · ${SELECTED_YEAR}` : period.startsWith("custom:") ? `${rangeStart.toLocaleDateString("pt-BR")} a ${rangeEnd.toLocaleDateString("pt-BR")}` : `${MONTH_LABELS[m]} ${y}`}${aggregated ? " · totais acumulados por dia do mês" : ""} · por dia e turno (manhã 6h–12h, tarde 12h–18h, noite 18h–6h)${isCur ? " · dias futuros mostram a tendência dos últimos 90 dias" : ""}`}>Vendas por dia</SectionTitle>
        <div className="sales-heatmap-filters">
          {HM_METRICS.map((x) => {
            const on = sel.includes(x.key);
            return (
              <button key={x.key} onClick={() => toggle(x.key)} style={{ border: `1px solid ${on ? x.cor : C.line}`, background: on ? hex(x.cor, 0.1) : "transparent", color: on ? x.cor : C.inkSoft, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                {x.label}
              </button>
            );
          })}
            <select aria-label="Etapa das oportunidades" disabled={!sel.includes("criadas")} value={etapa} onChange={(e) => setEtapa(Number(e.target.value))} style={{ fontSize: 12, padding: "5px 8px", border: `1px solid ${C.line}`, borderRadius: 8, color: C.ink, background: C.card }}>
              <option value={0}>Todas as etapas</option>
              {STAGES.map((s, i) => i > 0 && <option key={s.id} value={i}>Chegaram a {s.name}</option>)}
            </select>
          <button onClick={() => setCruzar((v) => !v)} style={{ border: `1px solid ${cruzar ? C.gold : C.line}`, background: cruzar ? hex(C.gold, 0.12) : "transparent", color: cruzar ? "#8A6416" : C.inkSoft, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            Cruzar com 1ª Proposta
          </button>
        </div>
      </div>

      <div className="sales-heatmap" style={{ marginTop: 8 }}>
        <div className="sales-heatmap-grid" style={{ "--heatmap-days": dias }}>
          <div />
          {Array.from({ length: dias }, (_, d) => {
            const wd = new Date(y, m, d + 1).getDay();
            const fds = !aggregated && (wd === 0 || wd === 6);
            return <div key={d} style={{ textAlign: "center", fontSize: 10.5, fontWeight: 700, color: fds ? C.gold : C.inkSoft, paddingBottom: 2 }}>
              {d + 1}{!aggregated && <div style={{ fontSize: 9, fontWeight: 600, opacity: 0.8 }}>{"DSTQQSS"[wd]}</div>}
            </div>;
          })}
          {HM_TURNOS.map((tn, t) => (
            <Fragment key={tn}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, display: "flex", alignItems: "center" }}>{tn}</div>
              {Array.from({ length: dias }, (_, d) => {
                const fut = d + 1 > hoje;
                const wd = new Date(y, m, d + 1).getDay();
                const fds = !aggregated && (wd === 0 || wd === 6);
                const v = valor(prim, t, d);
                const a = v > 0 ? 0.12 + 0.78 * (v / max) : 0;
                const pv = !fut && cruzar ? data.g.proposta[t][d] / maxP : 0;
                const bg = fut ? hex(corPrim, a * 0.45) : v > 0 ? hex(corPrim, a) : fds ? "#EDE3DF" : C.areia;
                const dark = !fut && a > 0.55;
                const tip = [`${aggregated ? `Dia ${d + 1} · todos os meses do período` : `${d + 1}/${m + 1}`} · ${tn}${fut ? " (tendência)" : ""}`, ...sel.map((k) => `${HM_METRICS.find((x) => x.key === k).label}: ${fmt(valor(k, t, d), fut)}`), ...(cruzar && !fut ? [`1ª Proposta: ${data.g.proposta[t][d]}`] : [])].join("\n");
                return (
                  <div className="sales-heatmap-cell" key={d} title={tip} style={{
                    position: "relative", height: 42, borderRadius: 6, background: bg,
                    border: fut ? `1px dashed ${hex(corPrim, 0.45)}` : fds ? "1px solid #D9C9C4" : "1px solid transparent",
                    boxShadow: pv > 0 ? `inset 0 0 0 ${1 + Math.round(pv * 3)}px ${hex(C.gold, 0.35 + pv * 0.6)}` : "none",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 2, fontSize: 10.5, fontWeight: 800, fontStyle: fut ? "italic" : "normal",
                    opacity: fds && !fut ? 0.92 : 1,
                  }}>
                    {sel.map((k, i) => {
                      const val = valor(k, t, d);
                      const cor = HM_METRICS.find((x) => x.key === k).cor;
                      return (
                        <Fragment key={k}>
                          {i > 0 && <span className="sales-heatmap-divider" style={{ color: dark ? "#ffffffaa" : C.inkSoft, fontWeight: 400 }}>|</span>}
                          <span style={{ color: dark && k === prim ? "#fff" : cor, opacity: fut ? 0.75 : 1 }}>{val > 0 || !fut ? fmt(val, fut) : ""}</span>
                        </Fragment>
                      );
                    })}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 12, fontSize: 11.5, color: C.inkSoft, alignItems: "center" }}>
        {sel.map((k, i) => {
          const x = HM_METRICS.find((h) => h.key === k);
          return <span key={k} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: x.cor }} />
            <strong style={{ color: x.cor }}>{i === 0 ? "1º número" : "2º número"}</strong> {x.label}{i === 0 ? " (define a cor de calor)" : ""}
          </span>;
        })}
        {cruzar && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, boxShadow: `inset 0 0 0 2px ${C.gold}` }} />Borda dourada: volume de leads que chegaram à 1ª Proposta</span>}
        {!aggregated && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: "#EDE3DF", border: "1px solid #D9C9C4" }} />Sábado e domingo</span>}
        {isCur && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, border: `1px dashed ${corPrim}` }} />Tendência (média dos últimos 90 dias)</span>}
      </div>
    </Card>
  );
}

function Overview({ period, sellerId }) {
  const { created, wonInPeriod } = useMemo(() => {
    const [a, b] = overviewRange(period);
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    return {
      created: ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b),
      wonInPeriod: ALL_LEADS.filter((l) => bySeller(l) && l.won_at && l.won_at >= a && l.won_at <= b),
    };
  }, [period, sellerId]);
  const k = kpisOf(created, wonInPeriod);
  const perdidas = created.filter((l) => l.status === "lost").length;

  // ranking de destinos (campo "Destino(s)" do Kommo)
  const destinosRank = useMemo(() => {
    const map = new Map();
    const bump = (l, key) => {
      for (const d of l.destinos || []) {
        const nome = String(d).trim();
        if (!nome) continue;
        if (!map.has(nome)) map.set(nome, { destino: nome, leads: 0, vendas: 0, faturamento: 0 });
        const it = map.get(nome);
        if (key === "lead") it.leads += 1;
        else { it.vendas += 1; it.faturamento += l.price || 0; }
      }
    };
    created.forEach((l) => bump(l, "lead"));
    wonInPeriod.forEach((l) => bump(l, "venda"));
    const semDestino = created.filter((l) => !(l.destinos && l.destinos.length)).length;
    return { lista: [...map.values()].sort((a, b) => b.faturamento - a.faturamento || b.leads - a.leads).slice(0, 6), semDestino };
  }, [created, wonInPeriod]);


  // conversão exibida: no ano = média das conversões mensais do ano corrente; num mês = conversão do mês
  const convExibida = useMemo(() => {
    if (period !== "all") return k.conversao;
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const taxas = overviewPeriods().map((pp) => {
      const [a, b] = periodRange(pp.key);
      const cs = ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b);
      return cs.length ? cs.filter((l) => l.status === "won").length / cs.length : null;
    }).filter((t) => t !== null);
    return taxas.length ? taxas.reduce((a, b) => a + b, 0) / taxas.length : 0;
  }, [period, sellerId, k.conversao]);

  // comparação com o mês anterior — só quando um mês específico está selecionado
  const prevK = useMemo(() => {
    const pk = prevPeriodKey(period);
    if (!pk) return null;
    const [pa, pb] = periodRange(pk);
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const created2 = ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= pa && l.created_at <= pb);
    const won2 = ALL_LEADS.filter((l) => bySeller(l) && l.won_at && l.won_at >= pa && l.won_at <= pb);
    return { ...kpisOf(created2, won2), perdidas: created2.filter((l) => l.status === "lost").length };
  }, [period, sellerId]);

  const d = (cur, prev) => (prevK && prev ? (cur - prev) / prev : null);

  // leads por semana (área)
  const weekly = useMemo(() => {
    const map = new Map();
    created.forEach((l) => {
      const w = new Date(l.created_at);
      w.setDate(w.getDate() - w.getDay()); // domingo da semana
      const key = `${String(w.getDate()).padStart(2, "0")}/${String(w.getMonth() + 1).padStart(2, "0")}`;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()].map(([semana, leads]) => ({ semana, leads }));
  }, [created]);

  // faturamento / vendas mês a mês (dados reais do Kommo)
  const mensal = useMemo(() => {
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    return overviewPeriods().map((p) => {
      const [a, b] = periodRange(p.key);
      const cs = ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b);
      const ws = ALL_LEADS.filter((l) => bySeller(l) && l.won_at && l.won_at >= a && l.won_at <= b);
      return {
        mes: `${p.curto}/${p.key.slice(2, 4)}`,
        faturamento: ws.reduce((s, l) => s + (l.price || 0), 0),
        vendas: ws.length,
        leads: cs.length,
      };
    });
  }, [sellerId]);

  // desempenho por vendedora no período
  const porVendedora = useMemo(() => {
    const [a, b] = overviewRange(period);
    return SELLERS.filter((s) => isVendedora(s.name)).map((s) => {
      const cs = ALL_LEADS.filter((l) => l.responsible_user_id === s.id && l.created_at >= a && l.created_at <= b);
      const ws = ALL_LEADS.filter((l) => l.responsible_user_id === s.id && l.won_at && l.won_at >= a && l.won_at <= b);
      return {
        id: s.id, name: s.name, leads: cs.length, vendas: ws.length,
        faturamento: ws.reduce((x, l) => x + (l.price || 0), 0),
        conversao: cs.length ? cs.filter((l) => l.status === "won").length / cs.length : 0,
      };
    }).filter((r) => r.leads || r.vendas).sort((x, y) => y.faturamento - x.faturamento);
  }, [period]);

  // origem dos leads — campo "Origem" (901553) do Kommo, dados reais
  const ORIGENS = ["Anúncios", "Bio Instagram", "Site Marmaris", "Grupo de Whatsapp", "Indicação", "Já é cliente", "App"];
  const CORES_ORIGEM = ["#9E1B2F", "#D62839", "#D98A94", "#E0A83B", "#4F7A5A", "#6B7FA8", "#8A8A8A"];
  const canais = useMemo(() => {
    const m = new Map(ORIGENS.map((o, i) => [o, { canal: o, cor: CORES_ORIGEM[i], leads: 0, vendas: 0, faturamento: 0 }]));
    let semOrigem = 0;
    for (const l of created) {
      if (!l.origem) { semOrigem++; continue; }
      if (!m.has(l.origem)) m.set(l.origem, { canal: l.origem, cor: "#B0A89A", leads: 0, vendas: 0, faturamento: 0 });
      const r = m.get(l.origem);
      r.leads++;
      if (l.won_at) { r.vendas++; r.faturamento += l.price || 0; }
    }
    const lista = [...m.values()].map((r) => ({ ...r, conversao: r.leads ? r.vendas / r.leads : 0 })).sort((a, b) => b.leads - a.leads);
    lista.semOrigem = semOrigem;
    return lista;
  }, [created]);


  const fatorAnoCorrente = overviewPeriods().reduce((a, p) => a + p.frac, 0) || 1;
  useGoals();
  const metaCfg = sellerId === 0 ? metaEquipeDe(period) : metaVendDe(period, sellerId);
  const metaFat = metaCfg ?? ((sellerId === 0 ? METAS.faturamentoEquipe : METAS.faturamentoVendedora)
    * (period === "all" ? fatorAnoCorrente : periodFator(period)));
  const progresso = Math.min(1, k.faturamento / metaFat);

  return (
    <div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 18 }}>
        <Kpi label={period === "all" ? "Faturamento no ano" : "Faturamento"} value={brl(k.faturamento)} delta={d(k.faturamento, prevK?.faturamento)} hint={prevK ? "vs. mês anterior" : "todo o histórico"} />
        <Kpi label={period === "all" ? "Leads no ano" : "Leads recebidos"} value={num(k.leads)} delta={d(k.leads, prevK?.leads)} hint={prevK ? "vs. mês anterior" : "todos os canais"} />
        <Kpi label="Vendas ganhas" value={num(k.vendas)} delta={d(k.vendas, prevK?.vendas)} hint={prevK ? "vs. mês anterior" : undefined} />
        <Kpi label="Vendas perdidas" value={num(perdidas)} delta={d(perdidas, prevK?.perdidas)} invert hint={prevK ? "vs. mês anterior" : undefined} />
        <Kpi label={period === "all" ? "Conversão (média mensal)" : "Conversão"} value={pct(convExibida)} delta={d(convExibida, prevK?.conversao)} hint={`meta ${pct(METAS.conversao, 0)}`} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14 }}>
        <Card>
          <SectionTitle sub="Volume de entrada por semana no período selecionado">Entrada de leads</SectionTitle>
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={weekly} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="gLeads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.turquesa} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={C.turquesa} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="semana" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => [num(v), "Leads"]} labelFormatter={(l) => `Semana de ${l}`} />
              <Area type="monotone" dataKey="leads" stroke={C.turquesa} strokeWidth={2.5} fill="url(#gLeads)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        <Card>
          <SectionTitle sub={(sellerId === 0 ? "Meta da equipe" : "Meta individual") + (period === "all" ? " · acumulada no ano (proporcional aos meses com dados)" : " · do mês")}>Progresso da meta</SectionTitle>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 30, fontWeight: 800, color: C.ink, letterSpacing: "-0.02em" }}>{pct(progresso, 0)}</div>
            {isMonthKey(period) && <EditarMetaBotao period={period} />}
          </div>
          <div style={{ fontSize: 13, color: C.inkSoft, marginBottom: 12 }}>{brl(k.faturamento)} de {brl(metaFat)}</div>
          <div style={{ height: 12, background: C.areia, borderRadius: 8, overflow: "hidden" }}>
            <div style={{ width: `${progresso * 100}%`, height: "100%", background: `linear-gradient(90deg, ${C.turquesaDark}, ${C.turquesa})`, borderRadius: 8, transition: "width .4s" }} />
          </div>
          {period === CURRENT_MONTH_KEY() && (() => {
            const proj = (k.faturamento / TODAY.getDate()) * new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 0).getDate();
            const metaCheia = metaCfg ?? (sellerId === 0 ? METAS.faturamentoEquipe : METAS.faturamentoVendedora);
            const ok = proj >= metaCheia;
            // Projeção pelo ritmo dos últimos 90 dias: já faturado + média diária × dias restantes
            const ini90 = new Date(TODAY); ini90.setDate(ini90.getDate() - 90);
            const fat90 = ALL_LEADS.filter((l) => l.won_at && (sellerId === 0 || l.responsible_user_id === sellerId)
              && new Date(l.won_at) >= ini90 && new Date(l.won_at) <= TODAY).reduce((a, l) => a + (l.price || 0), 0);
            const diasMes = new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 0).getDate();
            const proj90 = k.faturamento + (fat90 / 90) * (diasMes - TODAY.getDate());
            const ok90 = proj90 >= metaCheia;
            return (
              <div style={{ marginTop: 14, fontSize: 13, color: C.inkSoft, lineHeight: 1.5 }}>
                Projeção no ritmo atual: <strong style={{ color: ok ? C.good : C.lost }}>{brl(proj)}</strong> até o fim do mês
                {ok ? " — meta deve ser batida." : " — abaixo da meta; veja o módulo Funil para localizar o gargalo."}
                <div style={{ height: 1, background: C.line, margin: "10px 0" }} />
                Projeção pelos últimos 90 dias: <strong style={{ color: ok90 ? C.good : C.lost }}>{brl(proj90)}</strong> até o fim do mês
                <div style={{ fontSize: 11.5, marginTop: 2 }}>já faturado no mês + média diária dos últimos 90 dias ({brl(fat90 / 90)}/dia) nos dias restantes</div>
              </div>
            );
          })()}
        </Card>
      </div>

      <VendasPorDia period={period} sellerId={sellerId} />

      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 14, marginTop: 14 }}>
        <Card>
          <SectionTitle sub="Valor das vendas ganhas em cada mês, com a quantidade de vendas (dados reais do Kommo)">
            Faturamento mês a mês
          </SectionTitle>
          <ResponsiveContainer width="100%" height={250}>
            <ComposedChart data={mensal} margin={{ top: 24, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="l" tick={{ fontSize: 10, fill: C.inkSoft }} tickLine={false} axisLine={false}
                tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
              <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v, n) => (n === "faturamento" ? [brl(v), "Faturamento"] : [num(v), "Vendas"])} />
              <Bar yAxisId="l" dataKey="faturamento" fill="#D62839" radius={[6, 6, 0, 0]} />
              <Line yAxisId="r" type="monotone" dataKey="vendas" stroke="#1E8A5A" strokeWidth={2.5} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
              <strong style={{ fontSize: 14, color: C.ink }}>Ranking de destinos</strong>
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".06em", color: "#1E8A5A", background: "#E4F4EC", padding: "3px 7px", borderRadius: 6 }}>DADOS REAIS</span>
            </div>
            <div style={{ fontSize: 12, color: C.inkSoft, marginBottom: 10 }}>
              Destinos mais vendidos no período, a partir do campo “Destino(s)” do Kommo
            </div>
            {destinosRank.lista.length === 0 ? (
              <div style={{ fontSize: 13, color: C.inkSoft, padding: "8px 0" }}>Nenhum destino registrado no período.</div>
            ) : destinosRank.lista.map((d, i) => {
              const max = Math.max(1, ...destinosRank.lista.map((x) => x.faturamento));
              return (
                <div key={d.destino} style={{ padding: "8px 0", borderBottom: i < destinosRank.lista.length - 1 ? `1px solid ${C.line}` : "none" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                    <span style={{ color: C.ink, fontWeight: 600 }}>
                      <span style={{ color: C.inkSoft, marginRight: 6 }}>{i + 1}.</span>{d.destino}
                    </span>
                    <span style={{ color: C.ink, fontWeight: 700, whiteSpace: "nowrap" }}>{brl(d.faturamento)}</span>
                  </div>
                  <div style={{ height: 8, background: C.areia, borderRadius: 6, overflow: "hidden", margin: "6px 0 4px" }}>
                    <div style={{ width: `${(d.faturamento / max) * 100}%`, height: "100%", background: i === 0 ? "linear-gradient(90deg,#F3B7BC,#D62839)" : "#E7B6BD", borderRadius: 6 }} />
                  </div>
                  <div style={{ fontSize: 12, color: C.inkSoft }}>
                    {num(d.vendas)} vendas · {num(d.leads)} leads
                  </div>
                </div>
              );
            })}
            {destinosRank.semDestino > 0 && (
              <div style={{ fontSize: 11, color: C.inkSoft, marginTop: 10 }}>
                {num(destinosRank.semDestino)} leads do período ainda sem destino preenchido no Kommo.
              </div>
            )}
          </div>
        </Card>


        <Card>
          <SectionTitle sub="Valor vendido e conversão de cada vendedora no período selecionado">
            Vendas por vendedora
          </SectionTitle>
          {porVendedora.length === 0 ? (
            <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Sem vendas no período.</div>
          ) : porVendedora.map((v, i) => {
            const max = Math.max(1, ...porVendedora.map((x) => x.faturamento));
            const metaV = isMonthKey(period) ? (metaVendDe(period, v.id) ?? METAS.faturamentoVendedora) : null;
            const pV = metaV ? Math.min(1, v.faturamento / metaV) : v.faturamento / max;
            const bateu = metaV && v.faturamento >= metaV;
            return (
              <div key={v.id} style={{ padding: "9px 0", borderBottom: i < porVendedora.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                  <strong style={{ color: C.ink }}>{v.name}</strong>
                  <span style={{ color: C.inkSoft, whiteSpace: "nowrap" }}>
                    <strong style={{ color: C.ink }}>{brl(v.faturamento)}</strong>
                    {metaV ? <> de {brl(metaV)} · {pct(v.faturamento / metaV, 0)}</> : null}
                  </span>
                </div>
                <div style={{ height: 10, background: metaV ? "#F6E3C6" : C.areia, borderRadius: 6, overflow: "hidden", margin: "6px 0 4px" }}>
                  <div style={{ width: `${pV * 100}%`, height: "100%", background: metaV ? (bateu ? C.good : C.gold) : (i === 0 ? "linear-gradient(90deg,#F3B7BC,#D62839)" : "#E7B6BD"), borderRadius: 6 }} />
                </div>
                <div style={{ fontSize: 12, color: C.inkSoft }}>
                  {num(v.vendas)} vendas · {num(v.leads)} leads · conversão <strong style={{ color: v.conversao >= METAS.conversao ? C.good : C.lost }}>{pct(v.conversao)}</strong>
                </div>
              </div>
            );
          })}
        </Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 14, marginTop: 14 }}>
        <Card>
          <SectionTitle sub="Leads criados no período por canal, segundo o campo Origem do Kommo">
            Origem dos leads
          </SectionTitle>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={canais} margin={{ top: 22, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="canal" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => [num(v), "Leads"]} />
              <Bar dataKey="leads" radius={[6, 6, 0, 0]}>
                {canais.map((c) => <Cell key={c.canal} fill={c.cor} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card>
          <SectionTitle sub="Leads do período que viraram venda, por canal de origem">
            Conversão por canal
          </SectionTitle>
          {canais.map((c, i) => {
            const maxConv = Math.max(0.01, ...canais.map((x) => x.conversao));
            return (
              <div key={c.canal} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: i < canais.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <strong style={{ fontSize: 13, color: C.ink, flex: "0 0 120px" }}>{c.canal}</strong>
                <div style={{ flex: 1, height: 10, background: C.areia, borderRadius: 6, overflow: "hidden" }}>
                  <div style={{ width: `${(c.conversao / maxConv) * 100}%`, height: "100%", background: c.conversao >= METAS.conversao ? C.good : "#E7B6BD", borderRadius: 6 }} />
                </div>
                <span style={{ fontSize: 12, color: C.inkSoft, whiteSpace: "nowrap" }}>
                  <strong style={{ color: C.ink }}>{pct(c.conversao)}</strong> · {num(c.vendas)} de {num(c.leads)} · {brl(c.faturamento)}
                </span>
              </div>
            );
          })}
          {canais.semOrigem > 0 && (
            <div style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.5, marginTop: 12 }}>
              {num(canais.semOrigem)} leads do período ainda sem origem preenchida (o campo é obrigatório a partir da 1ª Proposta).
            </div>
          )}
        </Card>
      </div>

      <AdsResumo period={period} />

      <div style={{ marginTop: 14 }}>
        <MapaBrasil created={created} wonInPeriod={wonInPeriod} />
      </div>
    </div>
  );
}

/* ============================================================
   MAPA DO BRASIL POR ESTADO (mosaico) — simulação até o campo
   de estado do cliente ser preenchido no Kommo
   ============================================================ */
const UF_GRID = [
  ["RR", 3, 1, 13], ["AP", 5, 1, 8],
  ["AM", 2, 2, 17], ["PA", 4, 2, 14], ["MA", 6, 2, 9], ["CE", 8, 2, 25], ["RN", 9, 2, 12],
  ["AC", 1, 3, 10], ["RO", 3, 3, 7], ["TO", 5, 3, 9], ["PI", 7, 3, 10], ["PB", 9, 3, 13],
  ["MT", 4, 4, 20], ["BA", 6, 4, 27], ["PE", 8, 4, 26], ["AL", 9, 4, 9],
  ["GO", 5, 5, 37], ["DF", 6, 5, 40], ["SE", 8, 5, 6],
  ["MS", 4, 6, 46], ["MG", 6, 6, 74], ["ES", 7, 6, 15],
  ["SP", 5, 7, 200], ["RJ", 6, 7, 60],
  ["PR", 5, 8, 246],
  ["SC", 5, 9, 126],
  ["RS", 4, 10, 122],
];
const UF_NOMES = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul",
  MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí",
  RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

function MapaBrasil({ created, wonInPeriod }) {
  const [metric, setMetric] = useState("leads");
  const [sel, setSel] = useState("PR");

  const dados = useMemo(() => {
    const base = {};
    UF_GRID.forEach(([uf, col, row]) => {
      base[uf] = { uf, col, row, nome: UF_NOMES[uf], leads: 0, vendas: 0, faturamento: 0, perdidos: 0 };
    });
    const ufDe = (l) => l?.custom_fields?.estado || null;
    created.forEach((l) => {
      const uf = ufDe(l);
      if (!uf || !base[uf]) return;
      base[uf].leads += 1;
      if (l.status === "lost") base[uf].perdidos += 1;
    });
    wonInPeriod.forEach((l) => {
      const uf = ufDe(l);
      if (!uf || !base[uf]) return;
      base[uf].vendas += 1;
      base[uf].faturamento += l.price || 0;
    });
    return Object.values(base).map((d) => ({ ...d, conversao: d.leads ? d.vendas / d.leads : 0 }));
  }, [created, wonInPeriod]);

  const semUf = useMemo(() => created.filter((l) => !l?.custom_fields?.estado).length, [created]);

  const valorDe = (d) => (metric === "leads" ? d.leads : metric === "vendas" ? d.vendas : d.perdidos);
  const max = Math.max(1, ...dados.map(valorDe));
  const top5 = [...dados].sort((a, b) => valorDe(b) - valorDe(a)).slice(0, 5);
  const atual = dados.find((d) => d.uf === sel) || dados[0];

  const metricas = [
    { key: "leads", label: "Clientes (leads)", cor: C.turquesa, rgb: "158,27,47" },
    { key: "vendas", label: "Vendas ganhas", cor: C.good, rgb: "30,138,90" },
    { key: "perdidos", label: "Clientes perdidos", cor: "#6B7280", rgb: "107,114,128" },
  ];
  const metricaAtiva = metricas.find((m) => m.key === metric);


  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <SectionTitle sub={`De onde chegam os clientes — estado identificado pelo DDD do telefone do contato no Kommo.${semUf ? ` ${num(semUf)} lead(s) sem telefone/DDD válido no período.` : ""}`}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            Mapa do Brasil por estado
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".06em", color: "#1E8A5A", background: "#E4F5EC", padding: "3px 7px", borderRadius: 6 }}>DADOS REAIS</span>
          </span>
        </SectionTitle>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {metricas.map((m) => (
            <button key={m.key} onClick={() => setMetric(m.key)}
              style={{
                border: `1px solid ${metric === m.key ? m.cor : C.line}`, cursor: "pointer",
                background: metric === m.key ? m.cor : C.card, color: metric === m.key ? "#fff" : C.ink,
                fontSize: 12.5, fontWeight: 700, padding: "7px 13px", borderRadius: 999,
              }}>{m.label}</button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(300px,1fr) minmax(260px,1fr)", gap: 18, marginTop: 12 }}>
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(9, minmax(30px, 46px))", gridAutoRows: 46, gap: 6 }}>
            {dados.map((d) => {
              const v = valorDe(d);
              const t = v / max;
              const ativo = sel === d.uf;
              return (
                <button key={d.uf}
                  onMouseEnter={() => setSel(d.uf)}
                  onClick={() => setSel(d.uf)}
                  title={`${d.nome}: ${num(v)}`}
                  style={{
                    gridColumn: d.col, gridRow: d.row, borderRadius: 8, cursor: "pointer",
                    border: ativo ? `2px solid ${C.ink}` : "1px solid rgba(0,0,0,0.04)",
                    background: `rgba(${metricaAtiva.rgb},${0.12 + t * 0.8})`,
                    color: t > 0.55 ? "#fff" : C.ink, display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center", lineHeight: 1.1, padding: 0,
                  }}>
                  <span style={{ fontSize: 11, fontWeight: 800 }}>{d.uf}</span>
                  <span style={{ fontSize: 10 }}>{num(v)}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 11, color: C.inkSoft }}>
            menos
            <div style={{ width: 120, height: 8, borderRadius: 6, background: `linear-gradient(90deg, rgba(${metricaAtiva.rgb},0.12), rgba(${metricaAtiva.rgb},0.92))` }} />
            mais
          </div>
        </div>

        <div>
          <div style={{ background: C.areia, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".08em", color: C.inkSoft }}>SELECIONADO</div>
            <div style={{ fontSize: 19, fontWeight: 800, color: C.ink, margin: "2px 0 10px" }}>{atual.nome} ({atual.uf})</div>
            {[
              ["Clientes (leads)", num(atual.leads), C.ink],
              ["Vendas ganhas", `${num(atual.vendas)} · ${brl(atual.faturamento)}`, C.good],
              ["Clientes perdidos", num(atual.perdidos), C.ink],
              ["Conversão", pct(atual.conversao), C.ink],
            ].map(([l, v, cor], i) => (
              <div key={l} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "7px 0", borderTop: i ? `1px solid ${C.line}` : "none" }}>
                <span style={{ color: C.inkSoft }}>{l}</span>
                <strong style={{ color: cor }}>{v}</strong>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".08em", color: C.inkSoft, margin: "14px 0 4px" }}>
            TOP 5 — {metricaAtiva.label.toUpperCase()}
          </div>
          {top5.map((d, i) => (
            <div key={d.uf} onMouseEnter={() => setSel(d.uf)} onClick={() => setSel(d.uf)}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: i < 4 ? `1px solid ${C.line}` : "none", cursor: "pointer" }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: C.gold, width: 20 }}>{i + 1}º</span>
              <span style={{ flex: 1, fontSize: 13, color: C.ink, fontWeight: 600 }}>{d.nome}</span>
              <strong style={{ fontSize: 13, color: metricaAtiva.cor }}>{num(valorDe(d))}</strong>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}



/* ============================================================
   MÓDULO 2 — FUNIL DE VENDAS (assinatura visual do sistema)
   ============================================================ */
function Funnel({ period, sellerId }) {
  const { created } = useFiltered(period, sellerId);

  const LAST = Math.max(0, STAGES.length - 1);
  const counts = STAGES.map((_, i) => created.filter((l) => l.max_stage >= i).length);
  const lost = created.filter((l) => l.status === "lost").length;
  const passages = counts.slice(1).map((c, i) => (counts[i] ? c / counts[i] : 0));
  const worst = passages.indexOf(Math.min(...passages));
  const max = counts[0] || 1;

  return (
    <div>
      <NegociacoesAtuais sellerId={sellerId} />
      <Card>
        <SectionTitle sub="Quantos leads alcançam cada etapa e a taxa de passagem entre elas. A maior perda do funil aparece destacada em vermelho.">
          Funil — {STAGES[0]?.name ?? "início"} até {STAGES[LAST]?.name ?? "fim"}
        </SectionTitle>

        <div>
          {STAGES.map((s, i) => {
            const w = Math.max(6, (counts[i] / max) * 100);
            const isWon = i === LAST;
            return (
              <div key={s.id}>
                <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "7px 0" }}>
                  <div style={{ width: 210, fontSize: 13.5, fontWeight: 600, color: C.ink, flexShrink: 0 }}>
                    <span style={{ color: C.inkSoft, fontWeight: 700, marginRight: 8, fontSize: 12 }}>{i + 1}</span>
                    {s.name}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{
                      width: `${w}%`, minWidth: 70, height: 34, borderRadius: 8,
                      background: isWon
                        ? `linear-gradient(90deg, ${C.turquesaDark}, ${C.turquesa})`
                        : `linear-gradient(90deg, #5A0F1D, #A62639)`,
                      display: "flex", alignItems: "center", justifyContent: "flex-end",
                      paddingRight: 12, color: "#fff", fontWeight: 800, fontSize: 13.5,
                      transition: "width .4s",
                    }}>
                      {num(counts[i])}
                    </div>
                  </div>
                  <div style={{ width: 90, fontSize: 12.5, color: C.inkSoft, textAlign: "right", flexShrink: 0 }}>
                    {pct(counts[i] / max)} do total
                  </div>
                </div>
                {i < LAST && (
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div style={{ width: 210 }} />
                    <div style={{
                      fontSize: 12, fontWeight: 700, padding: "2px 10px", borderRadius: 999,
                      background: i === worst ? "#FDE8ED" : C.areia,
                      color: i === worst ? C.lost : C.inkSoft,
                      display: "inline-flex", alignItems: "center", gap: 6,
                    }}>
                      ↓ passagem {pct(passages[i])}{i === worst && " · maior perda do funil"}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px dashed ${C.line}`, display: "flex", gap: 24, flexWrap: "wrap", fontSize: 13.5 }}>
          <span><Circle size={9} fill={C.turquesa} color={C.turquesa} style={{ marginRight: 6 }} />Conversão geral: <strong>{pct((counts[LAST] || 0) / max)}</strong></span>
          <span><Circle size={9} fill={C.lost} color={C.lost} style={{ marginRight: 6 }} />Perdidos: <strong>{num(lost)}</strong> ({pct(lost / max)})</span>
          <span style={{ color: C.inkSoft }}>Em aberto: {num(created.length - (counts[LAST] || 0) - lost)}</span>
        </div>
      </Card>

      <div style={{ marginTop: 14 }}>
        <WarnBanner>
          <strong>Leitura recomendada:</strong> a etapa com a pior taxa de passagem é onde vale concentrar treinamento e revisão de processo.
          Quando os <strong>motivos de perda</strong> passarem a ser registrados no Kommo, este módulo mostrará também <em>por que</em> os leads travam em cada etapa.
        </WarnBanner>
      </div>
      <AtendimentosSemRetorno sellerId={sellerId} />
    </div>
  );
}

/* ============================================================
   MÓDULO 3 — DESEMPENHO POR VENDEDORA
   ============================================================ */
function VendasModule() {
  const MESES = [
    { key: "all", label: "Geral · todos os meses" },
    ...PERIODS.slice(1).slice(-12),
  ];
  const FATOR_GERAL = MESES.slice(1).reduce((a, m) => a + m.frac, 0) || 1;

  // metas mensais individuais por indicador
  const METAS_V = { leads: 190, conversao: 0.12, faturamento: 200000, rentabilidade: 24000, rentPct: 0.12, ticket: 9500 };

  // avaliação de habilidades (1–10) — registrada por mês; "Geral" mostra a média dos meses avaliados
  const SKILLS_LABELS = ["Negociação", "Follow-up", "Clareza", "Conhecimento", "Agilidade", "Argumentação"];
  const SKILLS_BASE = {
    501: [8, 7, 8, 9, 7, 8], 502: [7, 8, 7, 7, 8, 7], 503: [6, 6, 7, 7, 6, 7],
    504: [7, 7, 7, 8, 7, 6], 505: [5, 5, 6, 6, 4, 6], 506: [8, 8, 7, 8, 9, 8], 507: [6, 5, 6, 7, 5, 6],
  };
  const seedSkills = () => {
    const out = {};
    Object.entries(SKILLS_BASE).forEach(([id, base]) => {
      out[id] = {
        "2026-05": base.map((v) => Math.max(1, v - 1)), // avaliação de maio (um degrau abaixo)
        "2026-06": [...base],                            // avaliação de junho
      };
    });
    return out;
  };

  const [mes, setMes] = useState("all");
  const [selId, setSelId] = useState(null);
  const [mesRel, setMesRel] = useState("all"); // escopo do relatório da vendedora
  const [skills, setSkills] = useState(seedSkills);

  const rangeOf = (key) => periodRange(key);

  const margemDe = (l) => 0.10 + (l.id % 7) * 0.01; // margem simulada 10–16%

  const statsFor = (sellerId, key) => {
    const [a, b] = rangeOf(key);
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const created = ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b);
    const won = ALL_LEADS.filter((l) => bySeller(l) && l.won_at && l.won_at >= a && l.won_at <= b);
    const fat = won.reduce((s2, l) => s2 + (l.price || 0), 0);
    const rent = won.reduce((s2, l) => s2 + (l.price || 0) * margemDe(l), 0);
    return {
      leads: created.length,
      vendas: won.length,
      conversao: created.length ? created.filter((l) => l.status === "won").length / created.length : 0,
      faturamento: fat,
      rentabilidade: rent,
      rentPct: fat ? rent / fat : 0,
      ticket: won.length ? fat / won.length : 0,
    };
  };

  // Pós-vendas: não entram no ranking comercial
  const POS_VENDAS = ["alane", "ana vitoria", "ana vitória"];
  const VENDEDORAS = SELLERS.filter((s2) => entraNasMetas(s2));

  const rows = VENDEDORAS.map((s2) => ({ ...s2, ...statsFor(s2.id, mes) })).sort((x, y) => y.faturamento - x.faturamento);
  const media = { conversao: rows.length ? rows.reduce((a, r) => a + r.conversao, 0) / rows.length : 0 };

  const sel = selId ? SELLERS.find((s2) => s2.id === selId) : null;
  const selStats = sel ? statsFor(sel.id, mesRel) : null;

  // série mensal da vendedora selecionada (para os gráficos de evolução)
  const serie = useMemo(() => {
    if (!sel) return [];
    return MESES.slice(1).map((m) => {
      const st = statsFor(sel.id, m.key);
      return { mes: m.curto, frac: m.frac, ...st };
    });
  }, [selId]);

  const fatorRel = mesRel === "all" ? FATOR_GERAL : MESES.find((m) => m.key === mesRel).frac;

  const CHARTS = [
    { key: "leads", label: "Leads", fmt: num, escala: true },
    { key: "conversao", label: "Conversão", fmt: (v) => pct(v, 1), escala: false },
    { key: "faturamento", label: "Faturamento", fmt: (v) => `${Math.round(v / 1000)}k`, escala: true },
    { key: "rentabilidade", label: "Rentabilidade", fmt: (v) => `${(v / 1000).toFixed(1)}k`, escala: true },
    { key: "rentPct", label: "Rentabilidade (%)", fmt: (v) => pct(v, 1), escala: false },
    { key: "ticket", label: "Ticket médio", fmt: (v) => `${(v / 1000).toFixed(1)}k`, escala: false },
  ];

  const th = { textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `1px solid ${C.line}` };
  const td = { padding: "12px", fontSize: 13.5, color: C.ink, borderBottom: `1px solid ${C.line}` };
  const pillM = (active) => ({
    padding: "7px 14px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 700,
    background: active ? C.grad : "transparent", color: active ? C.gradInk : C.inkSoft,
    boxShadow: active ? "0 2px 8px rgba(214,40,57,.25)" : "none", transition: "background .15s",
  });

  return (
    <div>
      {/* seletor de escopo da tela */}
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em" }}>Período</span>
          <div style={{ display: "flex", background: C.areia, borderRadius: 999, padding: 3, border: `1px solid ${C.line}`, flexWrap: "wrap" }}>
            {MESES.map((m) => (
              <button key={m.key} onClick={() => setMes(m.key)} style={pillM(mes === m.key)}>{m.key === "all" ? "Geral" : m.label.split(" ")[0]}</button>
            ))}
          </div>
          <span style={{ fontSize: 12, color: C.inkSoft }}>{MESES.find((m) => m.key === mes).label}</span>
        </div>
      </Card>

      {/* ranking */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "18px 20px 6px" }}>
          <SectionTitle sub="Ranking por faturamento no escopo selecionado. Clique numa vendedora para abrir o relatório individual abaixo.">
            Vendas — resultado por vendedora
          </SectionTitle>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
            <thead>
              <tr>
                <th style={th}>#</th><th style={th}>Vendedora</th><th style={th}>Leads</th><th style={th}>Vendas</th>
                <th style={th}>Conversão</th><th style={th}>Faturamento</th><th style={th}>Rentabilidade</th>
                <th style={th}>Ticket</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} onClick={() => { setSelId(r.id); setMesRel("all"); }}
                  style={{ cursor: "pointer", background: selId === r.id ? "#FFF7F6" : i === 0 ? "#F3F9F5" : "transparent" }}>
                  <td style={{ ...td, fontWeight: 800, color: i === 0 ? C.gold : C.inkSoft }}>{i + 1}º</td>
                  <td style={{ ...td, fontWeight: 800, color: selId === r.id ? C.turquesaDark : C.ink }}>{r.name}</td>
                  <td style={td}>{num(r.leads)}</td>
                  <td style={td}>{num(r.vendas)}</td>
                  <td style={{ ...td, fontWeight: 700, color: r.conversao >= media.conversao ? C.good : C.lost }}>{pct(r.conversao)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{brl(r.faturamento)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{brl(r.rentabilidade)}</td>
                  <td style={td}>{brl(r.ticket)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: "12px 20px", fontSize: 12.5, color: C.inkSoft, background: C.areia }}>
          Rentabilidade = margem estimada da agência sobre as vendas (simulação de 10–16% por venda) · conversão média da equipe: <strong>{pct(media.conversao)}</strong>
        </div>
      </Card>

      {/* vendas por funil × vendedora */}
      {(() => {
        const [a, b] = rangeOf(mes);
        const wonAll = ALL_LEADS.filter((l) => l.won_at && l.won_at >= a && l.won_at <= b && (!selId || l.responsible_user_id === selId));
        const map = new Map();
        wonAll.forEach((l) => {
          const dst = l.custom_fields.destino;
          const cur = map.get(dst) || { destino: dst, total: 0, por: {} };
          cur.total++; cur.por[l.responsible_user_id] = (cur.por[l.responsible_user_id] || 0) + 1;
          map.set(dst, cur);
        });
        const linhas = [...map.values()].sort((x, y) => y.total - x.total).slice(0, 8);
        const maxCel = Math.max(1, ...linhas.flatMap((r) => SELLERS.map((s2) => r.por[s2.id] || 0)));
        const totalGeral = wonAll.length;
        const selNome = selId ? SELLERS.find((s2) => s2.id === selId)?.name : null;
        const thM = { padding: "9px 10px", fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em", borderBottom: `1px solid ${C.line}`, textAlign: "center", whiteSpace: "nowrap" };
        const celula = (n) => {
          if (!n) return <span style={{ color: C.line, fontWeight: 700 }}>–</span>;
          const t = n / maxCel;
          return (
            <span style={{
              display: "inline-block", minWidth: 30, padding: "4px 8px", borderRadius: 8, fontSize: 12.5, fontWeight: 800,
              background: `rgba(214,40,57,${(0.08 + 0.62 * t).toFixed(2)})`, color: t > 0.55 ? "#fff" : C.ink,
            }}>{num(n)}</span>
          );
        };
        return (
          <Card style={{ marginTop: 14 }}>
            <SectionTitle sub={selNome
              ? `Mostrando apenas as vendas de ${selNome} no escopo selecionado — clique na mesma linha da tabela acima para voltar à visão da equipe.`
              : "Vendedoras nas linhas, funis do Kommo nas colunas — quantidade de vendas ganhas no escopo selecionado. Células mais escuras = mais vendas."}>
              Vendas por funil {selNome ? `— ${selNome}` : "× vendedora"}
            </SectionTitle>
            {linhas.length === 0 ? (
              <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Nenhuma venda no escopo selecionado.</div>
            ) : selNome ? (
              <div>
                {linhas.map((r) => (
                  <div key={r.destino} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
                    <div style={{ width: 130, fontSize: 13, fontWeight: 700, color: C.ink }}>{r.destino}</div>
                    <div style={{ flex: 1, height: 16, background: C.areia, borderRadius: 8, overflow: "hidden" }}>
                      <div style={{ width: `${(r.total / linhas[0].total) * 100}%`, minWidth: 12, height: "100%", background: "linear-gradient(90deg, #F3B7BC, #D62839)", borderRadius: 8 }} />
                    </div>
                    <div style={{ width: 140, fontSize: 12.5, color: C.inkSoft, textAlign: "right" }}>
                      <strong style={{ color: C.ink }}>{num(r.total)}</strong> {r.total === 1 ? "venda" : "vendas"} · {pct(totalGeral ? r.total / totalGeral : 0, 0)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
                  <thead>
                    <tr>
                      <th style={{ ...thM, textAlign: "left" }}>Vendedora</th>
                      {linhas.map((r) => <th key={r.destino} style={thM}>{r.destino}</th>)}
                      <th style={{ ...thM, color: C.ink }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SELLERS.map((s2) => {
                      const totVend = linhas.reduce((acc, r) => acc + (r.por[s2.id] || 0), 0);
                      return (
                        <tr key={s2.id}>
                          <td style={{ padding: "8px 10px", fontSize: 13, fontWeight: 700, color: C.ink, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" }}>{s2.name}</td>
                          {linhas.map((r) => (
                            <td key={r.destino} style={{ padding: "6px 6px", textAlign: "center", borderBottom: `1px solid ${C.line}` }}>{celula(r.por[s2.id] || 0)}</td>
                          ))}
                          <td style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, fontWeight: 800, color: "#9E1B2E", borderBottom: `1px solid ${C.line}` }}>{num(totVend)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td style={{ padding: "9px 10px", fontSize: 11.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em" }}>Total</td>
                      {linhas.map((r) => (
                        <td key={r.destino} style={{ padding: "9px 6px", textAlign: "center", fontSize: 13, fontWeight: 800, color: C.ink }}>{num(r.total)}</td>
                      ))}
                      <td style={{ padding: "9px 10px", textAlign: "center", fontSize: 13.5, fontWeight: 800, color: "#9E1B2E" }}>{num(linhas.reduce((acc, r) => acc + r.total, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        );
      })()}

      {/* relatório individual */}
      {sel && (
        <Card style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <SectionTitle sub={`Consultora de viagens · relatório ${mesRel === "all" ? "geral (todos os meses)" : MESES.find((m) => m.key === mesRel).label}`}>
              Relatório — {sel.name}
            </SectionTitle>
            <div style={{ display: "flex", background: C.areia, borderRadius: 999, padding: 3, border: `1px solid ${C.line}`, flexWrap: "wrap" }}>
              {MESES.map((m) => (
                <button key={m.key} onClick={() => setMesRel(m.key)} style={pillM(mesRel === m.key)}>{m.key === "all" ? "Geral" : m.label.split(" ")[0]}</button>
              ))}
            </div>
          </div>

          {/* números do escopo com nível vs meta */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, margin: "8px 0 20px" }}>
            {[
              ["Leads", num(selStats.leads), METAS_V.leads, true, false],
              ["Conversão", pct(selStats.conversao), METAS_V.conversao, false, false, (v) => pct(v, 0)],
              ["Faturamento", brl(selStats.faturamento), METAS_V.faturamento, true, false, brl],
              ["Rentabilidade", brl(selStats.rentabilidade), METAS_V.rentabilidade, true, false, brl],
              ["Ticket médio", brl(selStats.ticket), METAS_V.ticket, false, false, brl],
            ].map(([l2, v2, metaBase, escala, invert, fmtM]) => {
              const meta = escala ? metaBase * fatorRel : metaBase;
              const raw = { Leads: selStats.leads, "Conversão": selStats.conversao, Faturamento: selStats.faturamento, Rentabilidade: selStats.rentabilidade, "Ticket médio": selStats.ticket }[l2];
              const nivel = invert ? (raw ? Math.min(1.5, meta / raw) : 0) : meta ? raw / meta : 0;
              const cor = nivel >= 0.95 ? C.good : nivel >= 0.7 ? C.warn : C.lost;
              const metaTxt = invert ? `≤ ${Math.round(meta)} min` : fmtM ? fmtM(meta) : num(Math.round(meta));
              return (
                <div key={l2} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "11px 13px", background: "#fff" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em" }}>{l2}</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, margin: "3px 0 1px" }}>{v2}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.inkSoft }}>
                    meta {metaTxt} · <span style={{ color: cor, fontWeight: 800 }}>nível {Math.round(nivel * 100)}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* evolução mensal por indicador */}
          <div style={{ fontSize: 11.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>
            Evolução mês a mês · linha tracejada = meta (proporcional nos meses parciais)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 12, marginBottom: 22 }}>
            {CHARTS.map((cf) => {
              const data = serie.map((pnt) => ({
                mes: pnt.mes, valor: pnt[cf.key],
                meta: cf.escala ? METAS_V[cf.key] * pnt.frac : METAS_V[cf.key],
              }));
              return (
                <div key={cf.key} style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 8px 4px", background: "#fff" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: C.ink, padding: "0 8px 4px" }}>{cf.label}</div>
                  <ResponsiveContainer width="100%" height={130}>
                    <ComposedChart data={data} margin={{ top: 16, right: 12, left: 12, bottom: 0 }}>
                      <defs>
                        <linearGradient id={`gv-${cf.key}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#D62839" stopOpacity={0.16} />
                          <stop offset="100%" stopColor="#D62839" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="mes" tick={{ fontSize: 10.5, fill: C.inkSoft, fontWeight: 700 }} tickLine={false} axisLine={false} />
                      <YAxis hide domain={[0, "auto"]} />
                      <Tooltip
                        formatter={(v, n) => [cf.fmt(v), n === "valor" ? cf.label : "Meta"]}
                        contentStyle={{ borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 12 }}
                      />
                      <Area type="monotone" dataKey="valor" stroke="none" fill={`url(#gv-${cf.key})`} />
                      <Line type="monotone" dataKey="meta" stroke={C.gold} strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
                      <Line type="monotone" dataKey="valor" stroke="#9E1B2E" strokeWidth={2.2}
                        dot={(dp) => {
                          const ok = dp.payload.valor >= dp.payload.meta;
                          return <circle key={dp.index} cx={dp.cx} cy={dp.cy} r={4} fill={ok ? C.good : "#9E1B2E"} stroke="#fff" strokeWidth={1.5} />;
                        }}>
                        <LabelList dataKey="valor" position="top" formatter={cf.fmt} style={{ fontSize: 10, fontWeight: 800, fill: C.ink }} />
                      </Line>
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              );
            })}
          </div>

          {/* panorama mensal — colunas de leads + pontos de meta, faturamento e rentabilidade */}
          {(() => {
            const mesAtivo = mesRel !== "all" ? MESES.find((m) => m.key === mesRel)?.curto : null;
            const panorama = serie.map((pnt) => ({
              mes: pnt.mes,
              leads: pnt.leads,
              meta: METAS_V.faturamento * pnt.frac,
              faturamento: pnt.faturamento,
              rentabilidade: pnt.rentabilidade,
            }));
            const NOMES = { leads: "Leads", meta: "Meta do mês", faturamento: "Faturamento", rentabilidade: "Rentabilidade" };
            return (
              <div style={{ border: `1px solid ${C.line}`, borderRadius: 16, padding: "16px 14px 10px", background: "#fff", marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "0 8px 4px" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>
                    Panorama mensal — volume × resultado
                  </div>
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11, fontWeight: 700, color: C.inkSoft }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: "#E4B7BD" }} /> Leads (coluna)
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <span style={{ width: 16, height: 0, borderTop: "2px dashed #D9A441" }} /><span style={{ width: 9, height: 9, borderRadius: 99, border: "2px solid #D9A441", background: "#fff", marginLeft: -13 }} /> Meta do mês
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, background: "#9E1B2E" }} /> Faturamento
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, background: C.good }} /> Rentabilidade
                    </span>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={265}>
                  <ComposedChart data={panorama} margin={{ top: 24, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={C.line} strokeDasharray="2 5" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft, fontWeight: 700 }} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="qtd" domain={[0, "auto"]} width={44} tickLine={false} axisLine={false}
                      tick={{ fontSize: 10.5, fill: "#C79AA1", fontWeight: 700 }}
                      label={{ value: "leads", angle: -90, position: "insideLeft", offset: 12, style: { fontSize: 10, fill: "#C79AA1", fontWeight: 800, textAnchor: "middle" } }} />
                    <YAxis yAxisId="brl" orientation="right" domain={[0, "auto"]} width={48} tickLine={false} axisLine={false}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                      tick={{ fontSize: 10.5, fill: C.inkSoft, fontWeight: 700 }}
                      label={{ value: "R$", angle: 90, position: "insideRight", offset: 10, style: { fontSize: 10, fill: C.inkSoft, fontWeight: 800, textAnchor: "middle" } }} />
                    <Tooltip
                      formatter={(v, n) => [n === "leads" ? num(v) : brl(v), NOMES[n] || n]}
                      labelFormatter={(l2) => `Mês: ${l2}`}
                      contentStyle={{ borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 12 }}
                    />
                    <Bar yAxisId="qtd" dataKey="leads" barSize={38} radius={[9, 9, 0, 0]}>
                      <LabelList dataKey="leads" position="top" formatter={num} style={{ fontSize: 10.5, fontWeight: 800, fill: C.inkSoft }} />
                      {panorama.map((pnt) => (
                        <Cell key={pnt.mes} fill={mesAtivo === pnt.mes ? "#A62639" : "#E4B7BD"} />
                      ))}
                    </Bar>
                    <Line yAxisId="brl" type="monotone" dataKey="meta" stroke="#D9A441" strokeWidth={1.6} strokeDasharray="6 4" isAnimationActive={false}
                      dot={(dp) => <circle key={dp.index} cx={dp.cx} cy={dp.cy} r={5.5} fill="#fff" stroke="#D9A441" strokeWidth={2.5} />} />
                    <Line yAxisId="brl" type="monotone" dataKey="faturamento" stroke="#9E1B2E" strokeWidth={2.2} isAnimationActive={false}
                      dot={(dp) => <circle key={dp.index} cx={dp.cx} cy={dp.cy} r={5.5} fill="#9E1B2E" stroke="#fff" strokeWidth={1.5} />} />
                    <Line yAxisId="brl" type="monotone" dataKey="rentabilidade" stroke={C.good} strokeWidth={2} isAnimationActive={false}
                      dot={(dp) => <circle key={dp.index} cx={dp.cx} cy={dp.cy} r={5} fill={C.good} stroke="#fff" strokeWidth={1.5} />} />
                  </ComposedChart>
                </ResponsiveContainer>
                <div style={{ fontSize: 11.5, color: C.inkSoft, padding: "2px 8px 6px", lineHeight: 1.5 }}>
                  Eixo esquerdo: leads (colunas) · eixo direito: R$ (linhas). Linha vinho acima da tracejada dourada = meta do
                  mês batida (proporcional em abril e julho, parciais).{mesAtivo ? " A coluna destacada é o mês selecionado no relatório." : ""}
                </div>
              </div>
            );
          })()}

          {/* hexágono de habilidades — avaliação por mês; "Geral" mostra a média (somente leitura) */}
          {(() => {
            const av = skills[sel.id] || {};
            const mesesAvaliados = MESES.slice(1).filter((m) => av[m.key]);
            const isGeral = mesRel === "all";
            const valores = isGeral
              ? (mesesAvaliados.length
                ? SKILLS_LABELS.map((_, i) => mesesAvaliados.reduce((a2, m) => a2 + av[m.key][i], 0) / mesesAvaliados.length)
                : null)
              : (av[mesRel] || null);
            const notaMedia = valores ? valores.reduce((a2, b2) => a2 + b2, 0) / valores.length : null;
            const anterior = !isGeral && valores ? [...mesesAvaliados].reverse().find((m) => m.key < mesRel) : null;
            const iniciarAvaliacao = () => {
              const base = mesesAvaliados.length ? [...av[mesesAvaliados[mesesAvaliados.length - 1].key]] : [5, 5, 5, 5, 5, 5];
              setSkills((sk) => ({ ...sk, [sel.id]: { ...(sk[sel.id] || {}), [mesRel]: base } }));
            };
            const setNota = (i, v) =>
              setSkills((sk) => ({ ...sk, [sel.id]: { ...sk[sel.id], [mesRel]: sk[sel.id][mesRel].map((x, j) => (j === i ? v : x)) } }));
            const radarData = valores
              ? SKILLS_LABELS.map((h, i) => ({ hab: h, v: +valores[i].toFixed(1), ...(anterior ? { ant: av[anterior.key][i] } : {}) }))
              : [];
            const mesLabel = (k) => MESES.find((m) => m.key === k)?.curto || k;

            return (
              <div style={{ border: `1px solid ${C.line}`, borderRadius: 16, padding: "18px 20px", background: "linear-gradient(180deg, #FFFDFC 0%, #FDF7F6 100%)" }}>
                {/* cabeçalho da seção */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>Avaliação de habilidades</div>
                    <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 2 }}>
                      {isGeral
                        ? (mesesAvaliados.length
                          ? `Média das avaliações de ${mesesAvaliados.map((m) => m.curto).join(" + ")} — somente leitura`
                          : "Nenhuma avaliação registrada ainda")
                        : `Avaliação de ${MESES.find((m) => m.key === mesRel).label.split(" ")[0].toLowerCase()} — arraste para ajustar as notas`}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {isGeral && mesesAvaliados.length > 0 && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 800, color: C.inkSoft, background: C.areia, border: `1px solid ${C.line}`, padding: "5px 11px", borderRadius: 999, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        <Lock size={11} /> média · {mesesAvaliados.length} {mesesAvaliados.length === 1 ? "mês" : "meses"}
                      </span>
                    )}
                    {notaMedia !== null && (
                      <span style={{ background: C.grad, color: C.gradInk, fontWeight: 800, fontSize: 13, padding: "7px 14px", borderRadius: 999, boxShadow: "0 3px 10px rgba(214,40,57,.2)" }}>
                        {notaMedia.toFixed(1).replace(".", ",")} / 10
                      </span>
                    )}
                  </div>
                </div>

                {!valores ? (
                  /* estado vazio */
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "34px 16px", textAlign: "center" }}>
                    <div style={{ width: 54, height: 54, borderRadius: 16, background: "#fff", border: `1px solid ${C.line}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Target size={26} color={C.turquesa} />
                    </div>
                    <div style={{ fontSize: 13, color: C.inkSoft, maxWidth: 420, lineHeight: 1.55 }}>
                      {isGeral
                        ? "Ainda não há avaliações para esta consultora. Selecione um mês específico acima para registrar a primeira."
                        : "Este mês ainda não foi avaliado. A avaliação começa a partir da última registrada (ou notas neutras, se for a primeira)."}
                    </div>
                    {!isGeral && (
                      <button onClick={iniciarAvaliacao} style={{ padding: "10px 20px", borderRadius: 10, border: "1px solid #F2C6CB", background: C.grad, color: C.gradInk, fontWeight: 800, fontSize: 13, cursor: "pointer", boxShadow: "0 4px 14px rgba(214,40,57,.22)" }}>
                        Avaliar {MESES.find((m) => m.key === mesRel).label.split(" ")[0].toLowerCase()}
                      </button>
                    )}
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 3fr) minmax(230px, 2fr)", gap: 18, alignItems: "center" }}>
                    {/* radar */}
                    <div>
                      <ResponsiveContainer width="100%" height={290}>
                        <RadarChart data={radarData} outerRadius="74%">
                          <PolarGrid stroke={C.line} />
                          <PolarAngleAxis dataKey="hab" tick={{ fontSize: 11.5, fill: C.inkSoft, fontWeight: 700 }} />
                          <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
                          {anterior && (
                            <Radar dataKey="ant" stroke="#BCAFB2" strokeWidth={1.5} strokeDasharray="4 4" fill="none" fillOpacity={0} isAnimationActive={false} />
                          )}
                          <Radar dataKey="v" stroke="#9E1B2E" strokeWidth={2.2} fill="#D62839" fillOpacity={0.2}
                            dot={(dp) => {
                              // conforme a versão do recharts, o valor do ponto chega em locais diferentes
                              const bruto = dp.value ?? dp.payload?.v ?? dp.payload?.value ?? dp.payload?.payload?.v;
                              const nota = Number(bruto);
                              if (!isFinite(nota)) return <circle key={dp.index} cx={dp.cx} cy={dp.cy} r={3.5} fill="#9E1B2E" />;
                              return (
                                <g key={dp.index}>
                                  <circle cx={dp.cx} cy={dp.cy} r={3.5} fill="#9E1B2E" />
                                  <text x={dp.cx} y={dp.cy - 8} textAnchor="middle"
                                    style={{ fontSize: 10, fontWeight: 800, fill: "#9E1B2E", paintOrder: "stroke", stroke: "#FFFDFC", strokeWidth: 3 }}>
                                    {nota % 1 === 0 ? nota : nota.toFixed(1).replace(".", ",")}
                                  </text>
                                </g>
                              );
                            }} />
                          <Tooltip formatter={(v2, n) => [Number(v2).toFixed(1).replace(".", ","), n === "v" ? "Nota" : `Anterior (${mesLabel(anterior?.key)})`]}
                            contentStyle={{ borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 12 }} />
                        </RadarChart>
                      </ResponsiveContainer>
                      {anterior && (
                        <div style={{ fontSize: 11.5, color: C.inkSoft, textAlign: "center", marginTop: -6 }}>
                          linha tracejada cinza = avaliação anterior ({mesLabel(anterior.key)})
                        </div>
                      )}
                    </div>

                    {/* notas */}
                    <div style={{ display: "grid", gap: 8 }}>
                      {SKILLS_LABELS.map((h, i) => {
                        const v = valores[i];
                        return (
                          <div key={h} style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 11, padding: "9px 12px" }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: C.ink, width: 96, flexShrink: 0 }}>{h}</span>
                            {isGeral ? (
                              <div style={{ flex: 1, height: 7, background: C.areia, borderRadius: 5, overflow: "hidden" }}>
                                <div style={{ width: `${(v / 10) * 100}%`, height: "100%", background: "linear-gradient(90deg, #F3B7BC, #D62839)", borderRadius: 5 }} />
                              </div>
                            ) : (
                              <input type="range" min={1} max={10} step={1} value={v}
                                onChange={(e) => setNota(i, Number(e.target.value))}
                                style={{ flex: 1, accentColor: "#D62839", cursor: "pointer" }} />
                            )}
                            <span style={{ fontSize: 12.5, fontWeight: 800, color: "#9E1B2E", background: "#FDEDEF", borderRadius: 8, padding: "3px 9px", minWidth: 38, textAlign: "center" }}>
                              {isGeral ? v.toFixed(1).replace(".", ",") : v}
                            </span>
                          </div>
                        );
                      })}
                      <div style={{ fontSize: 11.5, color: C.inkSoft, lineHeight: 1.5, marginTop: 2 }}>
                        {isGeral
                          ? "Para alterar notas, selecione um mês específico no filtro do relatório."
                          : "Avaliação qualitativa sua — vira histórico e entra na média do escopo Geral."}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </Card>
      )}
    </div>
  );
}

/* ============================================================
   AUXILIAR — dias da semana (usado no calendário de Tarefas)
   ============================================================ */
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/* ============================================================
   MÓDULO 5 — LEADS POR MÊS (dados reais do Kommo)
   ============================================================ */
function LeadsOrigins({ period, sellerId }) {
  const serie = useMemo(() => {
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    return PERIODS.slice(1).map((p) => {
      const [a, b] = periodRange(p.key);
      const cs = ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b);
      const ganhos = cs.filter((l) => l.status === "won").length;
      const perdidos = cs.filter((l) => l.status === "lost").length;
      return {
        key: p.key,
        mes: `${p.curto}/${p.key.slice(2, 4)}`,
        label: p.label,
        leads: cs.length,
        ganhos,
        perdidos,
        abertos: cs.length - ganhos - perdidos,
        conversao: cs.length ? ganhos / cs.length : 0,
        faturamento: cs.filter((l) => l.status === "won").reduce((s, l) => s + (l.price || 0), 0),
      };
    });
  }, [sellerId]);

  const [modo, setModo] = useState("mes");
  const diaria = useMemo(() => {
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const base = isMonthKey(period) ? period : monthKeyOf(TODAY);
    const y = Number(base.slice(0, 4)), m = Number(base.slice(5, 7)) - 1;
    const nDias = new Date(y, m + 1, 0).getDate();
    const ehAtual = y === TODAY.getFullYear() && m === TODAY.getMonth();
    const ate = ehAtual ? TODAY.getDate() : nDias;
    const contar = (yy, mm) => {
      const arr = new Array(32).fill(0);
      const ini = new Date(yy, mm, 1), fim = new Date(yy, mm + 1, 0, 23, 59, 59);
      ALL_LEADS.forEach((l) => { if (bySeller(l) && l.created_at >= ini && l.created_at <= fim) arr[l.created_at.getDate()]++; });
      return arr;
    };
    const atual = contar(y, m);
    const ants = [1, 2, 3].map((k) => contar(y, m - k));
    const dias = [];
    let total = 0, totAnt = 0, totMedia = 0;
    for (let d = 1; d <= nDias; d++) {
      const media3 = (ants[0][d] + ants[1][d] + ants[2][d]) / 3;
      dias.push({ dia: d, leads: d <= ate ? atual[d] : null, anterior: ants[0][d], media3 });
      if (d <= ate) { total += atual[d]; totAnt += ants[0][d]; totMedia += media3; }
    }
    const pa = new Date(y, m - 1, 1);
    return { dias, ate, total, totAnt, totMedia, titulo: `${MONTH_LABELS[m].toLowerCase()}/${String(y).slice(2)}`, tituloAnt: `${MONTH_LABELS[pa.getMonth()].toLowerCase()}/${String(pa.getFullYear()).slice(2)}` };
  }, [period, sellerId]);

  const porFunil = useMemo(() => {
    const [a, b] = periodRange(period);
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    const map = new Map();
    ALL_LEADS.filter((l) => bySeller(l) && l.created_at >= a && l.created_at <= b).forEach((l) => {
      const f = l.custom_fields.destino;
      const cur = map.get(f) || { funil: f, leads: 0, vendas: 0 };
      cur.leads++; if (l.status === "won") cur.vendas++;
      map.set(f, cur);
    });
    return [...map.values()].map((r) => ({ ...r, conversao: r.leads ? r.vendas / r.leads : 0 }))
      .sort((x, y) => y.leads - x.leads).slice(0, 8);
  }, [period, sellerId]);

  const td = { padding: "9px 10px", fontSize: 13, color: C.ink, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };
  const th = { ...td, fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em" };

  return (
    <div>
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <SectionTitle sub={modo === "mes" ? "Leads criados em cada mês, com quantos viraram venda e quantos foram perdidos" : `Leads criados em cada dia de ${diaria.titulo}, comparados ao mês anterior e à média dos últimos 3 meses`}>
            {modo === "mes" ? "Entrada de leads por mês" : "Entrada de leads por dia"}
          </SectionTitle>
          <div style={{ display: "flex", border: `1px solid ${C.line}`, borderRadius: 9, overflow: "hidden" }}>
            {[["mes", "Por mês"], ["dia", "Por dia"]].map(([k, l]) => (
              <button key={k} onClick={() => setModo(k)} style={{ padding: "6px 12px", border: "none", fontSize: 12.5, fontWeight: 700, cursor: "pointer", background: modo === k ? C.ink : "#fff", color: modo === k ? "#fff" : C.inkSoft }}>{l}</button>
            ))}
          </div>
        </div>
        {modo === "dia" ? (
          <>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={diaria.dias} margin={{ top: 18, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={C.line} vertical={false} />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
                <Tooltip labelFormatter={(d) => `Dia ${d}`} formatter={(v, n) => [n === "media3" ? Number(v).toFixed(1).replace(".", ",") : num(v), n === "leads" ? diaria.titulo : n === "anterior" ? diaria.tituloAnt : "Média últimos 3 meses"]} />
                <Bar dataKey="leads" fill="#E7B6BD" radius={[5, 5, 0, 0]} />
                <Line type="monotone" dataKey="anterior" stroke={C.inkSoft} strokeWidth={2} strokeDasharray="4 3" dot={false} />
                <Line type="monotone" dataKey="media3" stroke="#D62839" strokeWidth={2.2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 12 }}>
              {[
                { t: `${diaria.titulo}${diaria.ate < diaria.dias.length ? ` (até dia ${diaria.ate})` : ""}`, v: diaria.total, ref: null },
                { t: `vs. ${diaria.tituloAnt} (mesmos dias)`, v: diaria.totAnt, ref: diaria.totAnt },
                { t: "vs. média dos últimos 3 meses (mesmos dias)", v: diaria.totMedia, ref: diaria.totMedia },
              ].map((c, i) => {
                const d = c.ref ? (diaria.total - c.ref) / c.ref : null;
                return (
                  <div key={i} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", background: C.areia }}>
                    <div style={{ fontSize: 11.5, color: C.inkSoft, fontWeight: 700 }}>{c.t}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: C.ink }}>{num(Math.round(c.v))} leads</div>
                    {d != null && <div style={{ fontSize: 12.5, fontWeight: 700, color: d >= 0 ? C.good : C.lost }}>{d >= 0 ? "▲" : "▼"} {pct(Math.abs(d))} {d >= 0 ? "acima" : "abaixo"} · {diaria.total - Math.round(c.ref) >= 0 ? "+" : ""}{num(diaria.total - Math.round(c.ref))}</div>}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={serie} margin={{ top: 18, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={C.line} vertical={false} />
            <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="l" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10, fill: C.inkSoft }} tickLine={false} axisLine={false}
              tickFormatter={(v) => `${Math.round(v * 100)}%`} />
            <Tooltip formatter={(v, n) => (n === "conversao" ? [pct(v), "Conversão"] : [num(v), n === "leads" ? "Leads" : n === "ganhos" ? "Ganhos" : "Perdidos"])} />
            <Bar yAxisId="l" dataKey="leads" fill="#E7B6BD" radius={[6, 6, 0, 0]} />
            <Bar yAxisId="l" dataKey="ganhos" fill="#1E8A5A" radius={[6, 6, 0, 0]} />
            <Line yAxisId="r" type="monotone" dataKey="conversao" stroke="#D62839" strokeWidth={2.5} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
        )}
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 14 }}>
        <Card>
          <SectionTitle sub="Números mês a mês — clique nos filtros do topo para ver uma vendedora específica">Detalhamento mensal</SectionTitle>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
              <thead><tr>
                <th style={{ ...th, textAlign: "left" }}>Mês</th>
                <th style={th}>Leads</th><th style={th}>Ganhos</th><th style={th}>Perdidos</th>
                <th style={th}>Em aberto</th><th style={th}>Conversão</th><th style={th}>Faturamento</th>
              </tr></thead>
              <tbody>
                {[...serie].reverse().map((r) => (
                  <tr key={r.key}>
                    <td style={{ ...td, fontWeight: 700 }}>{r.label}</td>
                    <td style={td}>{num(r.leads)}</td>
                    <td style={{ ...td, color: C.good, fontWeight: 700 }}>{num(r.ganhos)}</td>
                    <td style={{ ...td, color: C.lost }}>{num(r.perdidos)}</td>
                    <td style={td}>{num(r.abertos)}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{pct(r.conversao)}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{brl(r.faturamento)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <SectionTitle sub="Distribuição dos leads entre os funis do Kommo no período selecionado">Leads por funil</SectionTitle>
          {porFunil.length === 0 ? (
            <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Sem leads no período.</div>
          ) : porFunil.map((f, i) => (
            <div key={f.funil} style={{ padding: "8px 0", borderBottom: i < porFunil.length - 1 ? `1px solid ${C.line}` : "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 8 }}>
                <strong style={{ color: C.ink }}>{f.funil}</strong>
                <span style={{ color: C.inkSoft }}>{num(f.leads)} leads</span>
              </div>
              <div style={{ height: 10, background: C.areia, borderRadius: 6, overflow: "hidden", margin: "6px 0 4px" }}>
                <div style={{ width: `${(f.leads / porFunil[0].leads) * 100}%`, height: "100%", background: i === 0 ? C.turquesa : "#E7B6BD", borderRadius: 6 }} />
              </div>
              <div style={{ fontSize: 12, color: C.inkSoft }}>{num(f.vendas)} vendas · conversão <strong style={{ color: C.good }}>{pct(f.conversao)}</strong></div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   MÓDULO 6 — MOTIVOS DE PERDA (dados reais do Kommo)
   ============================================================ */
const LOSS_EXCLUDED = new Set([13272307, 13806663, 14048348, 14048364, 14048392]); // Alane, Ana Vitória
function LossReasons({ period, sellerId }) {
  const { created: createdAll } = useFiltered(period, sellerId);
  const created = useMemo(() => createdAll.filter((l) => !LOSS_EXCLUDED.has(Number(l.responsible_user_id))), [createdAll]);
  const perdidos = created.filter((l) => l.status === "lost");
  const semMotivo = perdidos.filter((l) => !l.loss_reason_id).length;

  const motivos = useMemo(() => {
    const map = new Map();
    // todas as opções atuais do campo "Motivo de perda" do Kommo aparecem, mesmo com 0
    LOSS_REASONS_KOMMO.filter((r) => Number(r.id) < 1000000).forEach((r) => map.set(r.name, 0));
    perdidos.forEach((l) => {
      const m = l.custom_fields.motivo_perda || "Sem motivo registrado";
      map.set(m, (map.get(m) || 0) + 1);
    });
    return [...map.entries()].map(([motivo, leads]) => ({ motivo, leads })).sort((a, b) => b.leads - a.leads);
  }, [created]);

  const mensal = useMemo(() => {
    const bySeller = (l) => sellerId === 0 || l.responsible_user_id === sellerId;
    return PERIODS.slice(1).map((p) => {
      const [a, b] = periodRange(p.key);
      const ps = ALL_LEADS.filter((l) => bySeller(l) && !LOSS_EXCLUDED.has(Number(l.responsible_user_id)) && l.status === "lost" && l.created_at >= a && l.created_at <= b);
      return { mes: `${p.curto}/${p.key.slice(2, 4)}`, perdidos: ps.length };
    });
  }, [sellerId]);

  const rankingPerdas = useMemo(() => {
    const lost = new Map();
    const rec = new Map();
    perdidos.forEach((l) => lost.set(l.responsible_user_id, (lost.get(l.responsible_user_id) || 0) + 1));
    created.forEach((l) => rec.set(l.responsible_user_id, (rec.get(l.responsible_user_id) || 0) + 1));
    return [...lost.entries()]
      .map(([id, leads]) => {
        const recebidos = rec.get(id) || leads;
        const taxa = recebidos ? (leads / recebidos) * 100 : 0;
        return {
          nome: SELLERS_ALL.find((s) => s.id === id)?.name || "Sem responsável",
          leads, recebidos,
          label: `${num(leads)} de ${num(recebidos)} · ${taxa.toFixed(1).replace(".", ",")}%`,
        };
      })
      .sort((a, b) => b.leads - a.leads);
  }, [created]);

  return (
    <div>
      {semMotivo > 0 && (
        <WarnBanner>
          <strong>{num(semMotivo)}</strong> de {num(perdidos.length)} leads perdidos no período estão <strong>sem motivo registrado</strong> no Kommo.
          Tornar o motivo de perda obrigatório ao mover o lead para "Venda perdida" deixa este relatório completo.
        </WarnBanner>
      )}

      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#FDE8ED", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <XCircle size={22} color={C.lost} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: C.ink }}>
              {num(perdidos.length)} leads perdidos no período
            </h2>
            <div style={{ marginTop: 4, fontSize: 12.5, color: C.inkSoft }}>
              de {num(created.length)} leads recebidos · <strong style={{ color: C.lost }}>{(created.length ? (perdidos.length / created.length) * 100 : 0).toFixed(1).replace(".", ",")}%</strong> de perda
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 13.5, color: C.inkSoft, lineHeight: 1.6, maxWidth: 720 }}>
              Motivos registrados diretamente no Kommo, sincronizados automaticamente a cada 15 minutos.
            </p>
          </div>
        </div>
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Card>
          <SectionTitle sub="Quantidade de perdas por motivo no período selecionado">Motivos de perda</SectionTitle>
          {motivos.length === 0 ? (
            <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Nenhum lead perdido no período.</div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(200, motivos.length * 34)}>
              <BarChart layout="vertical" data={motivos} margin={{ top: 0, right: 40, left: 40, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="motivo" width={260} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v) => [num(v), "Leads"]} />
                <Bar dataKey="leads" fill={C.lost} radius={[0, 6, 6, 0]}>
                  <LabelList dataKey="leads" position="right" style={{ fontSize: 11, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Card>
          <SectionTitle sub="Evolução do volume de perdas mês a mês">Perdas por mês</SectionTitle>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={mensal} margin={{ top: 18, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => [num(v), "Perdidos"]} />
              <Bar dataKey="perdidos" fill="#8F1030" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card style={{ flex: 1 }}>
          <SectionTitle sub="Leads perdidos comparados aos leads recebidos por vendedora no período">Ranking de perdas por vendedora</SectionTitle>
          {rankingPerdas.length === 0 ? (
            <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Nenhum lead perdido no período.</div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: C.inkSoft, marginBottom: 6 }}>
                <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: "#E7B6BD", marginRight: 5 }} />Recebidos</span>
                <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: C.lost, marginRight: 5 }} />Perdidos</span>
              </div>
              <ResponsiveContainer width="100%" height={Math.max(200, rankingPerdas.length * 34)}>
                <BarChart layout="vertical" data={rankingPerdas} barGap={-14} margin={{ top: 0, right: 130, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="nome" width={140} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v, n) => [num(v), n === "recebidos" ? "Recebidos" : "Perdidos"]} />
                  <Bar dataKey="recebidos" fill="#E7B6BD" barSize={14} radius={[0, 6, 6, 0]}>
                    <LabelList dataKey="label" position="right" style={{ fontSize: 11, fontWeight: 700, fill: C.ink }} />
                  </Bar>
                  <Bar dataKey="leads" fill={C.lost} barSize={14} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </>
          )}
        </Card>
        </div>
      </div>
      <LostConversations period={period} sellerId={sellerId} />
    </div>
  );
}



const fmtHoras = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1).replace(".", ",")} h` : `${(h / 24).toFixed(1).replace(".", ",")} dias`);
const CANAL = { waba: "WhatsApp", instagram: "Instagram", facebook: "Messenger", telegram: "Telegram" };
const lblStyle = { fontSize: 11.5, fontWeight: 700, color: C.inkSoft, textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 6 };

function LostConversations({ period, sellerId }) {
  const fetchLost = useServerFn(getLostLeads);
  const [limit, setLimit] = useState(10);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [fMotivo, setFMotivo] = useState("");
  const [fEtapa, setFEtapa] = useState("");
  useEffect(() => { setFMotivo(""); setFEtapa(""); }, [period, sellerId]);
  useEffect(() => {
    let off = false;
    const [a, b] = periodRange(period);
    setRows(null); setErr("");
    fetchLost({ data: { sellerId, from: a.toISOString(), to: b.toISOString(), limit, motivo: fMotivo, etapa: fEtapa } })
      .then((r) => { if (!off) setRows(r); })
      .catch((e) => { if (!off) { setErr(String(e?.message || e)); setRows({ rows: [], total: 0, motivos: [], etapas: [] }); } });
    return () => { off = true; };
  }, [period, sellerId, limit, fMotivo, fEtapa]);
  const sellerName = (id) => SELLERS_ALL.find((s) => s.id === id)?.name || "Sem responsável";

  const chip = (label, n, active, onClick) => (
    <button key={label} onClick={onClick} style={{ fontSize: 11.5, padding: "3px 10px", borderRadius: 20, cursor: "pointer", border: `1px solid ${active ? C.lost : C.line}`, background: active ? C.lost : C.card, color: active ? "#fff" : C.ink, whiteSpace: "nowrap" }}>
      {label} <strong>{num(n)}</strong>
    </button>
  );
  const strip = (title, list, val, set) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
      <span style={{ ...lblStyle, marginBottom: 0, flexShrink: 0 }}>{title}</span>
      {list.map(([k, n]) => chip(k, n, val === k, () => set(val === k ? "" : k)))}
    </div>
  );

  return (
    <>
    <LossStageFunnel stages={STAGES} counts={rows?.etapas} loading={rows === null} error={err} />
    <Card style={{ marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <SectionTitle sub="Leads do Funil de Vendas dados como perdidos no período, do mais recente ao mais antigo. Clique para expandir.">Últimas conversas perdidas</SectionTitle>
        <label style={{ fontSize: 12.5, color: C.inkSoft, display: "flex", alignItems: "center", gap: 6 }}>
          Mostrar
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: "5px 8px", fontSize: 12.5, background: C.card, color: C.ink }}>
            {[5, 10, 20, 30, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          conversas
        </label>
      </div>
      {err && <div style={{ fontSize: 12.5, color: C.lost }}>Não foi possível carregar: {err}</div>}
      {rows && (
        <>
          {strip("Motivo", rows.motivos, fMotivo, setFMotivo)}
          {strip("Etapa", rows.etapas, fEtapa, setFEtapa)}
          {(fMotivo || fEtapa) && (
            <div style={{ fontSize: 12, color: C.inkSoft, margin: "2px 0 8px" }}>
              {num(rows.total)} conversas com este filtro ·{" "}
              <button onClick={() => { setFMotivo(""); setFEtapa(""); }} style={{ border: "none", background: "none", color: C.lost, cursor: "pointer", fontSize: 12, padding: 0 }}>limpar filtros</button>
            </div>
          )}
        </>
      )}
      {rows === null ? (
        <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Carregando conversas…</div>
      ) : rows.rows.length === 0 ? (
        <div style={{ fontSize: 13, color: C.inkSoft, padding: "12px 0" }}>Nenhuma conversa perdida no período{sellerId ? " para esta vendedora" : ""}.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.rows.map((l) => <LostLeadRow key={l.id} l={l} seller={sellerName(l.responsibleId)} />)}
        </div>
      )}
    </Card>
    </>
  );
}

function LostLeadRow({ l, seller }) {
  const fetchMsgs = useServerFn(getLeadMessages);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(null);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && msgs === null) fetchMsgs({ data: { leadId: l.id } }).then(setMsgs).catch(() => setMsgs({ messages: [], retomadas: [] }));
  };
  const motivo = l.motivo && l.motivo !== "Sem motivo" ? l.motivo : l.fields.find((f) => /motivo de perda/i.test(f.name))?.value;
  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: "hidden" }}>
      <div className="flex items-center gap-2 pr-3">
      <button onClick={toggle} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: open ? "#FBF6F5" : "transparent", border: "none", cursor: "pointer", textAlign: "left", flexWrap: "wrap" }}>
        <span style={{ display: "inline-block", transform: open ? "rotate(90deg)" : "none", transition: "transform .2s", color: C.inkSoft }}>▸</span>
        <span style={{ fontWeight: 700, color: C.ink, fontSize: 13.5 }}>{l.name || "Sem nome"}</span>
        <span style={{ fontSize: 12, color: C.inkSoft }}>#{l.id}</span>
        <span style={{ fontSize: 12, color: C.inkSoft }}>· {seller}</span>
        <span style={{ fontSize: 12, color: C.inkSoft }}>· parou em <strong style={{ color: C.ink }}>{l.lostFrom}</strong></span>
        {motivo && <span style={{ fontSize: 11.5, background: "#FDE8ED", color: C.lost, borderRadius: 20, padding: "2px 9px", fontWeight: 600 }}>{motivo}</span>}
        <span style={{ marginLeft: "auto", fontSize: 12, color: C.inkSoft }}>{l.closedAt ? new Date(l.closedAt).toLocaleDateString("pt-BR") : ""}{l.price ? ` · ${brl(l.price)}` : ""}</span>
      </button>
      <Button asChild variant="ghost" size="sm" className="shrink-0 text-primary">
        <a href={`https://crmmarmaris.kommo.com/leads/detail/${l.id}/`} target="_blank" rel="noopener noreferrer" aria-label={`Abrir conversa de ${l.name || `Lead ${l.id}`} no Kommo`}>
          <ExternalLink className="size-4" />Abrir
        </a>
      </Button>
      </div>
      {open && (
        <div style={{ padding: "12px 16px 16px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, borderTop: `1px solid ${C.line}` }}>
          <div>
            <div style={lblStyle}>Campos preenchidos</div>
            {l.fields.length === 0 ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhum campo preenchido.</div> : l.fields.map((f, i) => (
              <div key={i} style={{ fontSize: 12.5, padding: "3px 0", color: C.ink }}><span style={{ color: C.inkSoft }}>{f.name}:</span> {f.value}</div>
            ))}
          </div>
          <div>
            <div style={lblStyle}>Tempo em cada etapa</div>
            {l.stages.length === 0 ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Sem histórico de etapas.</div> : l.stages.map((s, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, padding: "3px 0", borderBottom: `1px dashed ${C.line}` }}>
                <span style={{ color: C.ink }}>{s.name}</span><strong style={{ color: C.ink }}>{fmtHoras(s.hours)}</strong>
              </div>
            ))}
          </div>
          <div>
            <div style={lblStyle}>Retomadas {msgs ? `(${msgs.retomadas.length})` : ""}</div>
            <div style={{ fontSize: 11, color: C.inkSoft, marginBottom: 6 }}>Mensagens modelo aprovadas pela Meta, enviadas após fechar a janela de 24h.</div>
            {msgs === null ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Carregando…</div> : msgs.retomadas.length === 0 ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhuma retomada feita.</div> : msgs.retomadas.map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, padding: "4px 0", borderBottom: `1px dashed ${C.line}` }}>
                <span style={{ color: C.ink }}><strong>{msgs.retomadas.length - i}ª</strong> · {new Date(r.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {r.author}</span>
                <span style={{ color: C.inkSoft }}>{r.hoursSinceClient != null ? `${fmtHoras(r.hoursSinceClient)} sem resposta` : ""}</span>
              </div>
            ))}
          </div>
          <div>
            <div style={lblStyle}>Últimas mensagens</div>
            {msgs === null ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Carregando…</div> : msgs.messages.length === 0 ? <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhuma mensagem encontrada.</div> : msgs.messages.map((m, i) => (
              <div key={i} style={{ fontSize: 12.5, padding: "5px 8px", marginBottom: 4, borderRadius: 8, background: m.kind === "in" ? "#F3F1EF" : m.kind === "out" ? "#FDE8ED" : "#FFF8E6" }}>
                <div style={{ fontSize: 11, color: C.inkSoft }}>
                  {m.kind === "in" ? "← " : m.kind === "out" ? "→ " : "• "}{m.author} · {CANAL[m.channel] || m.channel} · {new Date(m.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </div>
                <div style={{ color: C.ink }}>{m.text ?? (m.kind === "in" ? "Mensagem recebida" : "Mensagem enviada")}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   MÓDULO 7 — METAS
   ============================================================ */
function Goals({ period }) {
  const { created, wonInPeriod } = useFiltered(period, 0);
  const k = kpisOf(created, wonInPeriod);
  const isThisMonth = period === CURRENT_MONTH_KEY();
  const fator = periodFator(period);
  useGoals();
  const [cfgOpen, setCfgOpen] = useState(false);
  const metaEquipe = metaEquipeDe(period) ?? METAS.faturamentoEquipe * fator;
  const metaIndPadrao = METAS.faturamentoVendedora * fator;
  const metaInd = metaIndPadrao;
  const proj = isThisMonth ? (k.faturamento / TODAY.getDate()) * 31 : k.faturamento;

  const bar = (value, meta, labelOk = "no ritmo", labelBad = "abaixo") => {
    const p = Math.min(1.15, value / meta);
    const ok = value >= meta || (isThisMonth && proj >= meta && meta === metaEquipe);
    return { p: Math.min(1, p), ok };
  };

  return (
    <div>
      {cfgOpen && <MetasConfigModal initialMonth={isMonthKey(period) ? period : CURRENT_MONTH_KEY()} onClose={() => setCfgOpen(false)} />}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <PodeEditarMetas><button onClick={() => setCfgOpen(true)} style={btnPrimario}>Configurar metas</button></PodeEditarMetas>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 14 }}>
        {[
          { t: "Faturamento da equipe", v: k.faturamento, meta: metaEquipe, fmt: brl, extra: isThisMonth ? `Projeção: ${brl(proj)}` : null },
          { t: "Conversão geral", v: k.conversao, meta: METAS.conversao, fmt: (x) => pct(x) },
        ].map((g) => {
          const reached = g.invert ? g.v <= g.meta : g.v >= g.meta;
          const p = g.invert ? Math.min(1, g.meta / Math.max(g.v, 1)) : Math.min(1, g.v / g.meta);
          return (
            <Card key={g.t}>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.inkSoft }}>{g.t}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: C.ink, margin: "6px 0 2px" }}>{g.fmt(g.v)}</div>
              <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 10 }}>meta {g.invert ? "≤ " : ""}{g.fmt(g.meta)}{g.extra ? ` · ${g.extra}` : ""}</div>
              <div style={{ height: 10, background: C.areia, borderRadius: 6, overflow: "hidden" }}>
                <div style={{ width: `${p * 100}%`, height: "100%", background: reached ? C.good : C.gold, borderRadius: 6 }} />
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <SectionTitle sub={`${isMonthKey(period) && GOALS[period] ? "Metas individuais definidas pelo nível de cada vendedora" : `Meta individual padrão: ${brl(metaInd)}`}${isThisMonth ? " · barra clara = projeção até o fim do mês" : ""}`}>
          Metas individuais
        </SectionTitle>
        {SELLERS.filter(entraNasMetas).map((s) => {
          const rev = wonInPeriod.filter((l) => l.responsible_user_id === s.id).reduce((a, l) => a + (l.price || 0), 0);
          const cfgS = metaVendDe(period, s.id);
          if (isMonthKey(period) && GOALS[period] && cfgS == null) return null;
          const metaInd = cfgS ?? metaIndPadrao;
          const projS = isThisMonth ? (rev / TODAY.getDate()) * 31 : rev;
          const p = Math.min(1, rev / metaInd);
          const pProj = Math.min(1, projS / metaInd);
          const onTrack = projS >= metaInd;
          return (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "9px 0" }}>
              <div style={{ width: 90, fontSize: 13.5, fontWeight: 700, color: C.ink }}>{s.name}</div>
              <div style={{ flex: 1, height: 16, background: C.areia, borderRadius: 8, position: "relative", overflow: "hidden" }}>
                {isThisMonth && <div style={{ position: "absolute", width: `${pProj * 100}%`, height: "100%", background: onTrack ? "#CBE7D6" : "#F6E3C6", borderRadius: 8 }} />}
                <div style={{ position: "absolute", width: `${p * 100}%`, height: "100%", background: onTrack ? C.good : C.gold, borderRadius: 8 }} />
              </div>
              <div style={{ width: 230, fontSize: 12.5, color: C.inkSoft, textAlign: "right" }}>
                <strong style={{ color: C.ink }}>{brl(rev)}</strong> de {brl(metaInd)} · {pct(rev / metaInd, 0)}
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

/* ============================================================
   CONFIGURAÇÃO DE METAS MENSAIS
   ============================================================ */
const btnPrimario = { padding: "8px 14px", borderRadius: 10, border: "none", background: C.ink, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" };
function PodeEditarMetas({ children }) {
  const { isAdmin } = useAuthProfile();
  return isAdmin ? children : null;
}
function EditarMetaBotao({ period }) {
  const [open, setOpen] = useState(false);
  return (
    <PodeEditarMetas>
      <button title="Editar meta do mês" onClick={() => setOpen(true)}
        style={{ border: `1px solid ${C.line}`, background: "#fff", borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer", color: C.inkSoft }}>✎ Editar meta</button>
      {open && <MetasConfigModal initialMonth={period} onClose={() => setOpen(false)} />}
    </PodeEditarMetas>
  );
}
function MetasConfigModal({ initialMonth, onClose }) {
  const [mes, setMes] = useState(initialMonth);
  const [equipe, setEquipe] = useState("");
  const [manual, setManual] = useState({}); // id -> valor
  const [vendCom, setVendCom] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    supabase.from("commission_data").select("data").eq("id", "default").maybeSingle()
      .then(({ data }) => setVendCom((data?.data?.vendedoras || []).filter((v) => v.ativa !== false)));
  }, []);
  useEffect(() => {
    const g = GOALS[mes];
    setEquipe(g?.equipe ? String(g.equipe) : "");
    const m = {};
    Object.keys(g?.manual || {}).forEach((id) => { if (g.vend?.[id] != null) m[id] = String(g.vend[id]); });
    setManual(m);
  }, [mes]);

  const linhas = useMemo(() => {
    if (!vendCom) return [];
    return SELLERS.filter((s) => entraNasMetas(s))
      .map((s) => ({ ...s, nivel: nivelDoVendedor(s.name, vendCom) }))
      .filter((s) => s.nivel != null);
  }, [vendCom]);

  const total = Number(String(equipe).replace(/\./g, "").replace(",", ".")) || 0;
  const parse = (v) => Number(String(v).replace(/\./g, "").replace(",", ".")) || 0;
  const somaManual = linhas.filter((l) => manual[l.id] !== undefined && manual[l.id] !== "").reduce((a, l) => a + parse(manual[l.id]), 0);
  const autos = linhas.filter((l) => manual[l.id] === undefined || manual[l.id] === "");
  const pesos = linhas.reduce((a, l) => a + PESO_NIVEL[l.nivel], 0) || 1;
  const ponto = total / pesos;
  const temAjuste = linhas.length > autos.length;
  const valorDe = (l) => (manual[l.id] !== undefined && manual[l.id] !== "") ? parse(manual[l.id]) : Math.round(ponto * PESO_NIVEL[l.nivel]);
  const soma = linhas.reduce((a, l) => a + valorDe(l), 0);

  const salvar = async () => {
    setSalvando(true); setErro("");
    try {
      const vend = {}, man = {};
      linhas.forEach((l) => { vend[l.id] = valorDe(l); if (manual[l.id] !== undefined && manual[l.id] !== "") man[l.id] = true; });
      await saveGoals({ ...GOALS, [mes]: { equipe: total || soma, vend, manual: man } });
      onClose();
    } catch (e) { setErro(e.message || "Erro ao salvar"); }
    setSalvando(false);
  };

  const inp = { padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13.5, color: C.ink, background: "#fff", boxSizing: "border-box" };
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(34,19,23,.45)", zIndex: 80, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 22, width: 560, maxWidth: "100%", maxHeight: "90vh", overflow: "auto" }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginBottom: 4 }}>Configurar metas</div>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 16 }}>A meta da equipe é dividida pelo nível de cada vendedora (Nível 1 = peso 4, 2 = 3, 3 = 2, 4 = 1). Mudar a meta da equipe redistribui todas as vendedoras pelo nível. Depois você pode ajustar qualquer valor à mão; a meta da equipe continua sendo o valor digitado.</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft }}>Mês<br /><input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} style={inp} /></label>
          <label style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft, flex: 1 }}>Meta da equipe (R$)<br /><input inputMode="numeric" value={equipe} onChange={(e) => { setEquipe(e.target.value); setManual({}); }} placeholder="ex.: 1800000" style={{ ...inp, width: "100%" }} /></label>
        </div>
        {vendCom === null ? <div style={{ fontSize: 13, color: C.inkSoft }}>Carregando níveis…</div>
          : !linhas.length ? <div style={{ fontSize: 13, color: C.lost }}>Não foi possível ler os níveis das vendedoras (cadastro em Comissões, acessível ao super admin).</div>
          : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ color: C.inkSoft, textAlign: "left" }}><th style={{ padding: 6 }}>Vendedora</th><th>Nível</th><th style={{ textAlign: "right" }}>Meta (R$)</th><th></th></tr></thead>
            <tbody>
              {linhas.map((l) => {
                const isMan = manual[l.id] !== undefined && manual[l.id] !== "";
                return (
                  <tr key={l.id} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: 6, fontWeight: 700, color: C.ink }}>{l.name}</td>
                    <td>Nível {l.nivel}</td>
                    <td style={{ textAlign: "right" }}>
                      <input inputMode="numeric" value={isMan ? manual[l.id] : String(valorDe(l))}
                        onChange={(e) => setManual((m) => ({ ...m, [l.id]: e.target.value }))}
                        style={{ ...inp, width: 130, textAlign: "right", background: isMan ? "#FFF6E5" : "#fff" }} />
                    </td>
                    <td style={{ width: 60, textAlign: "right" }}>
                      {isMan && <button onClick={() => setManual((m) => { const n = { ...m }; delete n[l.id]; return n; })} style={{ border: "none", background: "none", color: C.inkSoft, cursor: "pointer", fontSize: 11.5 }}>auto</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div style={{ marginTop: 12, fontSize: 12.5, color: C.inkSoft }}>
          {temAjuste ? (
            <>Total após as alterações: <strong style={{ color: C.ink, fontSize: 14 }}>{brl(soma)}</strong>
              {" "}<span style={{ color: soma >= total ? C.good : C.lost }}>({soma >= total ? "+" : "−"}{brl(Math.abs(soma - total))} vs. {brl(total)})</span>
              <div style={{ fontSize: 11.5, marginTop: 2 }}>Ao salvar, a meta da equipe fica com o valor digitado e cada vendedora com o valor da sua linha.</div></>
          ) : (<>Soma das metas individuais: <strong>{brl(soma)}</strong> de {brl(total)}</>)}
        </div>
        {erro && <div style={{ color: C.lost, fontSize: 12.5, marginTop: 8 }}>{erro}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
          <button onClick={onClose} style={{ ...btnPrimario, background: "#fff", color: C.ink, border: `1px solid ${C.line}` }}>Cancelar</button>
          <button disabled={salvando || !total || !linhas.length} onClick={salvar} style={{ ...btnPrimario, opacity: salvando || !total ? 0.6 : 1 }}>{salvando ? "Salvando…" : "Salvar metas"}</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   MÓDULO 8 — CONEXÃO KOMMO
   ============================================================ */
function KommoConnection() {
  const [sub, setSub] = useState("");
  const [cid, setCid] = useState("");
  const [secret, setSecret] = useState("");

  const inp = {
    width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.line}`,
    fontSize: 13.5, color: C.ink, background: "#fff", boxSizing: "border-box",
  };
  const lbl = { fontSize: 12.5, fontWeight: 700, color: C.inkSoft, display: "block", marginBottom: 6 };

  const CHECKLIST = [
    {
      t: "Padronizar o valor da venda",
      d: "Criar campo numérico obrigatório \"Valor da venda (R$)\" no card. Hoje cada vendedora escreve de um jeito, o que impede somar faturamento e calcular ticket médio automaticamente. Definir também se o valor é o total da viagem ou a margem da agência.",
      prio: "Crítico",
    },
    {
      t: "Criar campo \"Origem do lead\"",
      d: "Campo de lista (Instagram, WhatsApp direto, tráfego pago, indicação, site, outros), preenchido no primeiro atendimento. Destrava a análise de qual canal traz o lead que converte.",
      prio: "Crítico",
    },
    {
      t: "Tornar \"Motivo de perda\" obrigatório",
      d: "No Kommo, exigir a seleção do motivo ao mover o lead para \"Venda perdida\". Usar as 6 categorias sugeridas no módulo Motivos de Perda.",
      prio: "Crítico",
    },
    {
      t: "Manter os campos \"Destino\" e \"Data da viagem\" preenchidos",
      d: "Já existem e alimentam os módulos de destinos e sazonalidade — vale reforçar o preenchimento com a equipe.",
      prio: "Manter",
    },
  ];

  const ENDPOINTS = [
    ["GET /api/v4/leads", "Leads com etapa, responsável, valor e datas — alimenta funil, metas e visão geral"],
    ["GET /api/v4/leads/pipelines", "Estrutura do funil e IDs das etapas — usada no mapeamento abaixo"],
    ["GET /api/v4/users", "Vendedoras (usuárias responsáveis) — alimenta os módulos individuais"],
    ["GET /api/v4/events?filter[type]=...", "Eventos de mudança de etapa — tempos de passagem no funil"],
    ["GET /api/v4/talks ou eventos de chat", "Horário da 1ª mensagem do cliente e da 1ª resposta — módulo Tempo de Resposta"],
  ];

  return (
    <div>
      <WarnBanner>
        <strong>Status: não conectado — o sistema está exibindo dados de exemplo.</strong> A conexão real usa a API oficial do Kommo
        (OAuth 2.0) e exige um pequeno servidor intermediário para guardar as credenciais com segurança e sincronizar os dados —
        essa é a próxima etapa do projeto. Os campos abaixo já deixam tudo documentado.
      </WarnBanner>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Card>
          <SectionTitle sub="Credenciais geradas em Configurações → Integrações → Criar integração, dentro do Kommo">
            Credenciais da integração
          </SectionTitle>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <label style={lbl}>Subdomínio da conta</label>
              <input style={inp} placeholder="suaempresa (de suaempresa.kommo.com)" value={sub} onChange={(e) => setSub(e.target.value)} />
            </div>
            <div>
              <label style={lbl}>ID da integração (Client ID)</label>
              <input style={inp} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={cid} onChange={(e) => setCid(e.target.value)} />
            </div>
            <div>
              <label style={lbl}>Chave secreta (Client Secret)</label>
              <input style={inp} type="password" placeholder="••••••••••••" value={secret} onChange={(e) => setSecret(e.target.value)} />
            </div>
            <button style={{
              padding: "11px 16px", borderRadius: 10, border: "1px solid #F2C6CB", background: C.grad,
              color: C.gradInk, fontWeight: 800, fontSize: 13.5, cursor: "pointer",
              boxShadow: "0 4px 14px rgba(214,40,57,.22)", opacity: sub && cid && secret ? 1 : 0.55,
              transition: "transform .12s, box-shadow .12s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 6px 18px rgba(214,40,57,.32)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 14px rgba(214,40,57,.22)"; }}>
              Testar conexão (disponível na etapa de integração)
            </button>
          </div>
        </Card>

        <Card>
          <SectionTitle sub="O que será lido da API do Kommo e qual módulo cada dado alimenta">Dados extraídos</SectionTitle>
          {ENDPOINTS.map(([e, d], i) => (
            <div key={e} style={{ padding: "10px 0", borderBottom: i < ENDPOINTS.length - 1 ? `1px solid ${C.line}` : "none" }}>
              <code style={{ fontSize: 12, background: C.areia, padding: "3px 8px", borderRadius: 6, color: C.petrol, fontWeight: 700 }}>{e}</code>
              <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 5, lineHeight: 1.5 }}>{d}</div>
            </div>
          ))}
        </Card>
      </div>

      <Card style={{ marginTop: 14 }}>
        <SectionTitle sub="Correspondência entre as etapas do funil no Kommo e as etapas deste sistema">Mapeamento do funil</SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
          {[...STAGES, LOST_STAGE].map((s, i) => (
            <div key={s.id} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 12px", background: s.id === 142 ? "#F1F8F4" : s.id === 143 ? "#FEF5F7" : "#fff" }}>
              <div style={{ fontSize: 11, color: C.inkSoft, fontWeight: 700 }}>status_id: {s.id}{i < 8 ? ` · etapa ${i + 1}` : ""}</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: s.id === 143 ? C.lost : C.ink }}>{s.name}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionTitle sub="Ajustes no Kommo que destravam análises hoje impossíveis — vale fazer antes mesmo da integração">
          Padronizações recomendadas no Kommo
        </SectionTitle>
        {CHECKLIST.map((c, i) => (
          <div key={c.t} style={{ display: "flex", gap: 12, padding: "12px 0", borderBottom: i < CHECKLIST.length - 1 ? `1px solid ${C.line}` : "none" }}>
            <span style={{
              fontSize: 11, fontWeight: 800, padding: "3px 10px", borderRadius: 999, alignSelf: "flex-start",
              background: c.prio === "Crítico" ? "#FDE8ED" : "#F1F8F4",
              color: c.prio === "Crítico" ? C.lost : C.good, whiteSpace: "nowrap", marginTop: 2,
            }}>{c.prio}</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>{c.t}</div>
              <div style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.55, marginTop: 3 }}>{c.d}</div>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ============================================================
   MÓDULO 9 — ORGANOGRAMA
   ============================================================ */
const ORG_ROOT = {
  id: "root",
  nome: "Alberto",
  cargo: "Diretor da Operação",
  funcoes: [
    "Estratégia e crescimento da agência",
    "Gestão comercial: metas, processos e acompanhamento do funil",
    "Conteúdo e presença digital (Instagram e vídeos)",
    "Produtos e parcerias (incl. roteiros digitais Marmaris Travel)",
    "Decisões financeiras e investimentos",
  ],
};

const ORG_AREAS = [
  {
    id: "comercial", nome: "Comercial", real: true,
    descricao: "Atendimento e vendas via chat — coração da operação",
    funcoes: [
      "Atendimento de 1.200–1.500 leads/mês via chat",
      "Qualificação e envio da primeira proposta",
      "Negociação, follow-up e fechamento",
      "Registro completo no Kommo: etapa, valor, origem e motivo de perda",
    ],
    pessoas: SELLERS.map((s2) => ({ id: s2.id, nome: s2.name, cargo: "Consultora de viagens" })),
  },
  {
    id: "marketing", nome: "Marketing & Conteúdo", real: false,
    descricao: "Aquisição de leads e presença digital",
    funcoes: [
      "Conteúdo para Instagram e vídeos de destinos",
      "Tráfego pago e campanhas de captação",
      "Promoções diárias nos grupos de WhatsApp",
    ],
    pessoas: [{ id: "mk1", nome: "A definir", cargo: "Analista de marketing" }],
  },
  {
    id: "operacional", nome: "Operacional & Emissão", real: false,
    descricao: "Do fechamento à viagem",
    funcoes: [
      "Criação de reservas e emissão de bilhetes",
      "Alterações, remarcações e suporte ao viajante",
      "Pós-venda e retorno do cliente",
    ],
    pessoas: [{ id: "op1", nome: "A definir", cargo: "Agente operacional" }],
  },
  {
    id: "financeiro", nome: "Financeiro", real: false,
    descricao: "Saúde financeira da agência",
    funcoes: [
      "Contas a pagar e a receber",
      "Cálculo e pagamento de comissões das consultoras",
      "Fechamento mensal e apoio ao DRE",
    ],
    pessoas: [{ id: "fi1", nome: "A definir", cargo: "Assistente financeiro" }],
  },
];

const ORG_ROLE_LABEL = { super_admin: "Super Admin", admin: "Administrador", gestor: "Gestor(a)", vendedor: "Consultora de viagens" };

function Organograma({ period }) {
  const isMobile = useIsNarrow(900);
  const [areas, setAreas] = useState([]);
  const [root, setRoot] = useState(ORG_ROOT);
  const [loading, setLoading] = useState(true);
  const [selArea, setSelArea] = useState(null);
  const [selPessoa, setSelPessoa] = useState("root"); // null = área; "root" = diretor
  const [editando, setEditando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [draft, setDraft] = useState({ titulo: "", descricao: "", funcoes: [] });
  const { created, wonInPeriod } = useFiltered(period, 0);
  const { role: meuRoleOrg } = useAuthProfile();
  const podeEditar = meuRoleOrg === "admin" || meuRoleOrg === "super_admin";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ data: areaRows }, { data: profileRows }, { data: roleRows }, { data: cfgRow }] = await Promise.all([
        supabase.from("areas").select("id, name, description, responsibilities").order("name"),
        supabase.from("profiles").select("id, full_name, email, area_id, active").order("full_name"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("org_settings").select("value").eq("key", "root").maybeSingle(),
      ]);

      if (cancelled) return;

      const roleOf = {};
      (roleRows || []).forEach((r) => {
        const prio = { super_admin: -1, admin: 0, gestor: 1, vendedor: 2, convidado: 3 };
        if (roleOf[r.user_id] === undefined || prio[r.role] < prio[roleOf[r.user_id]]) roleOf[r.user_id] = r.role;
      });

      // Convidados (prestadores externos) e pessoas sem área não entram no organograma
      const perfis = (profileRows || []).filter(
        (p2) => p2.active !== false && roleOf[p2.id] !== "convidado"
      );
      const diretor =
        perfis.find((p2) => (p2.full_name || "").trim().toLowerCase() === "alberto") ||
        perfis.find((p2) => roleOf[p2.id] === "admin" && !p2.area_id) ||
        null;

      const cfg = cfgRow?.value || {};
      setRoot({
        ...ORG_ROOT,
        ...(diretor ? { id: diretor.id, nome: diretor.full_name || "Alberto" } : {}),
        cargo: cfg.cargo || ORG_ROOT.cargo,
        funcoes: Array.isArray(cfg.funcoes) && cfg.funcoes.length ? cfg.funcoes : ORG_ROOT.funcoes,
      });

      const pessoaDe = (p2) => ({
        id: p2.id,
        nome: p2.full_name || p2.email,
        cargo: ORG_ROLE_LABEL[roleOf[p2.id]] || "Colaborador(a)",
      });

      const lista = (areaRows || []).map((a) => {
        const base = ORG_AREAS.find((o) => o.nome.toLowerCase() === (a.name || "").toLowerCase());
        const salvas = Array.isArray(a.responsibilities) ? a.responsibilities.filter(Boolean) : [];
        return {
          id: a.id,
          nome: a.name,
          descricao: a.description || base?.descricao || "",
          funcoes: salvas.length
            ? salvas
            : base?.funcoes || (a.description ? [a.description] : ["Responsabilidades ainda não descritas."]),
          pessoas: perfis.filter((p2) => p2.area_id === a.id && p2.id !== diretor?.id).map(pessoaDe),
        };
      });



      setAreas(lista);
      setSelArea((cur) => cur ?? lista[0]?.id ?? null);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const area = areas.find((a) => a.id === selArea) || areas[0] || null;
  const pessoa = area && selPessoa && selPessoa !== "root" ? area.pessoas.find((p2) => p2.id === selPessoa) : null;
  const seller = pessoa
    ? SELLERS.find((s2) => s2.name.trim().toLowerCase() === (pessoa.nome || "").trim().toLowerCase())
    : null;

  const sellerStats = useMemo(() => {
    if (!seller) return null;
    const mine = created.filter((l) => l.responsible_user_id === seller.id);
    const wonMine = wonInPeriod.filter((l) => l.responsible_user_id === seller.id);
    return kpisOf(mine, wonMine);
  }, [seller, created, wonInPeriod]);

  const selecionar = (aid, pid) => {
    setEditando(false);
    setSelArea(aid ?? selArea);
    setSelPessoa(pid ?? null);
  };

  const alvoEdicao = selPessoa === "root" ? "root" : pessoa ? "pessoa" : area ? "area" : null;

  const abrirEdicao = () => {
    if (alvoEdicao === "root") {
      setDraft({ titulo: root.cargo || "", descricao: "", funcoes: [...(root.funcoes || [])] });
    } else if (area) {
      setDraft({ titulo: area.nome || "", descricao: area.descricao || "", funcoes: [...(area.funcoes || [])] });
    }
    setEditando(true);
  };

  const setFuncao = (i, v) =>
    setDraft((d) => ({ ...d, funcoes: d.funcoes.map((f, idx) => (idx === i ? v : f)) }));
  const addFuncao = () => setDraft((d) => ({ ...d, funcoes: [...d.funcoes, ""] }));
  const removeFuncao = (i) => setDraft((d) => ({ ...d, funcoes: d.funcoes.filter((_, idx) => idx !== i) }));

  const salvarEdicao = async () => {
    const funcoes = draft.funcoes.map((f) => f.trim()).filter(Boolean);
    setSalvando(true);
    try {
      if (alvoEdicao === "root") {
        const value = { cargo: draft.titulo.trim() || ORG_ROOT.cargo, funcoes };
        const { error } = await supabase.from("org_settings").upsert({ key: "root", value }, { onConflict: "key" });
        if (error) throw error;
        setRoot((r) => ({ ...r, cargo: value.cargo, funcoes: funcoes.length ? funcoes : r.funcoes }));
      } else if (area) {
        const { error } = await supabase
          .from("areas")
          .update({
            name: draft.titulo.trim() || area.nome,
            description: draft.descricao.trim() || null,
            responsibilities: funcoes,
          })
          .eq("id", area.id);
        if (error) throw error;
        setAreas((prev) =>
          prev.map((a) =>
            a.id === area.id
              ? {
                  ...a,
                  nome: draft.titulo.trim() || a.nome,
                  descricao: draft.descricao.trim(),
                  funcoes: funcoes.length ? funcoes : ["Responsabilidades ainda não descritas."],
                }
              : a
          )
        );
      }
      setEditando(false);
    } catch (e) {
      alert("Não foi possível salvar: " + (e?.message || "erro desconhecido"));
    } finally {
      setSalvando(false);
    }
  };


  /* ---------- estilos ---------- */
  const nodeCard = (active) => ({
    border: `1px solid ${active ? "#EBB3BA" : C.line}`,
    background: active ? "#FFFAF9" : "#fff",
    borderRadius: 12, padding: "12px 14px", cursor: "pointer", textAlign: "left",
    boxShadow: active ? "inset 0 -2px 0 0 #D62839" : "none",
    transition: "border-color .15s, background .15s, box-shadow .15s", width: "100%",
  });
  const secHead = { fontSize: 11.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", margin: "4px 0 8px" };
  const funcRow = (f, i, arr) => (
    <div key={i} style={{ display: "flex", gap: 11, padding: "9px 0", borderBottom: i < arr.length - 1 ? "1px solid #F6EDEA" : "none" }}>
      <span style={{ width: 5, height: 5, borderRadius: 99, background: "#D62839", flexShrink: 0, marginTop: 7 }} />
      <div style={{ fontSize: 13, color: C.ink, lineHeight: 1.55 }}>{f}</div>
    </div>
  );

  if (loading) {
    return <Card><div style={{ fontSize: 13, color: C.inkSoft, padding: "10px 0" }}>Carregando organograma…</div></Card>;
  }

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1fr) minmax(260px, 340px)", gap: 14, alignItems: "start" }}>
        {/* ÁRVORE */}
        <Card>
          <SectionTitle sub="Áreas e pessoas vêm do cadastro em Configurações. Para incluir, editar ou mover alguém, use Configurações › Usuários e Áreas.">
            Estrutura da Marmaris Viagens
          </SectionTitle>

          {/* Direção */}
          <div style={{ display: "flex", justifyContent: "center" }}>
            <button onClick={() => selecionar(null, "root")} style={{ ...nodeCard(selPessoa === "root"), width: 300, display: "flex", alignItems: "center", gap: 12, padding: "13px 16px" }}>
              <span style={{ width: 40, height: 40, borderRadius: 999, background: C.grad, color: C.gradInk, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 15, flexShrink: 0 }}>
                {(root.nome || "A").charAt(0).toUpperCase()}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14.5, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>{root.nome}</span>
                <span style={{ display: "block", fontSize: 10.5, color: C.inkSoft, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 2 }}>{root.cargo}</span>
              </span>
            </button>
          </div>

          <div style={{ display: "flex", justifyContent: "center", flexDirection: "column", alignItems: "center" }}>
            <div style={{ width: 1, height: 18, background: C.line }} />
            <div style={{ width: 5, height: 5, borderRadius: 99, background: "#E3D2CE" }} />
          </div>

          {/* Áreas */}
          {areas.length === 0 ? (
            <div style={{ fontSize: 13, color: C.inkSoft }}>Nenhuma área cadastrada ainda. Crie as áreas em Configurações.</div>
          ) : (
            <div style={{ display: "flex", flexWrap: "nowrap", gap: 10, overflowX: "auto", paddingBottom: 4, WebkitOverflowScrolling: "touch" }}>
              {areas.map((a) => (
                <button key={a.id} onClick={() => selecionar(a.id, null)} style={{ ...nodeCard(area?.id === a.id), flex: "1 1 0", minWidth: 150, textAlign: "left" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{a.nome}</div>
                  <div style={{ fontSize: 10, color: C.inkSoft, marginTop: 4, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                    {a.pessoas.length} {a.pessoas.length === 1 ? "pessoa" : "pessoas"}
                  </div>
                </button>
              ))}
            </div>
          )}

          {area && (
            <>
              <div style={{ display: "flex", justifyContent: "center", flexDirection: "column", alignItems: "center" }}>
                <div style={{ width: 1, height: 18, background: C.line }} />
                <div style={{ width: 5, height: 5, borderRadius: 99, background: "#E3D2CE" }} />
              </div>

              {/* Pessoas da área selecionada */}
              <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                  Equipe · {area.nome}
                </div>
                {area.pessoas.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhuma pessoa vinculada a esta área em Configurações.</div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8 }}>
                    {area.pessoas.map((p2) => (
                      <button key={p2.id} onClick={() => selecionar(null, p2.id)} style={{ ...nodeCard(selPessoa === p2.id), display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ width: 30, height: 30, borderRadius: 999, background: "#FDEDEF", color: "#9E1B2E", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 11, flexShrink: 0 }}>
                          {p2.nome.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p2.nome}</span>
                          
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </Card>

        {/* PAINEL DE DETALHE */}
        <Card>
          {podeEditar && alvoEdicao && !editando && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 6 }}>
              <button
                onClick={abrirEdicao}
                style={{ border: `1px solid ${C.line}`, background: "#fff", borderRadius: 9, padding: "5px 10px", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer" }}
              >
                ✎ Editar
              </button>
            </div>
          )}

          {editando ? (
            <>
              <div style={secHead}>{alvoEdicao === "root" ? "Editar direção" : "Editar área"}</div>
              <div style={{ display: "grid", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, marginBottom: 4 }}>
                    {alvoEdicao === "root" ? "Cargo" : "Nome da área"}
                  </div>
                  <input
                    value={draft.titulo}
                    onChange={(e) => setDraft((d) => ({ ...d, titulo: e.target.value }))}
                    style={{ width: "100%", border: `1px solid ${C.line}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, color: C.ink, background: "#fff" }}
                  />
                </div>
                {alvoEdicao !== "root" && (
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, marginBottom: 4 }}>Descrição</div>
                    <input
                      value={draft.descricao}
                      onChange={(e) => setDraft((d) => ({ ...d, descricao: e.target.value }))}
                      style={{ width: "100%", border: `1px solid ${C.line}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, color: C.ink, background: "#fff" }}
                    />
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, marginBottom: 4 }}>
                    {alvoEdicao === "root" ? "Papéis e funções" : "Responsabilidades da área"}
                  </div>
                  <div style={{ display: "grid", gap: 6 }}>
                    {draft.funcoes.map((f, i) => (
                      <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <textarea
                          value={f}
                          rows={2}
                          onChange={(e) => setFuncao(i, e.target.value)}
                          style={{ flex: 1, border: `1px solid ${C.line}`, borderRadius: 9, padding: "7px 9px", fontSize: 12.5, color: C.ink, background: "#fff", resize: "vertical", fontFamily: "inherit" }}
                        />
                        <button
                          onClick={() => removeFuncao(i)}
                          title="Remover"
                          style={{ border: `1px solid ${C.line}`, background: "#fff", borderRadius: 8, width: 28, height: 28, cursor: "pointer", color: "#9E1B2E", fontWeight: 800 }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={addFuncao}
                      style={{ border: `1px dashed ${C.line}`, background: "#fff", borderRadius: 9, padding: "7px 10px", fontSize: 12.5, fontWeight: 700, color: C.ink, cursor: "pointer" }}
                    >
                      + Adicionar item
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
                  <button
                    onClick={() => setEditando(false)}
                    disabled={salvando}
                    style={{ border: `1px solid ${C.line}`, background: "#fff", borderRadius: 9, padding: "8px 12px", fontSize: 12.5, fontWeight: 700, color: C.ink, cursor: "pointer" }}
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={salvarEdicao}
                    disabled={salvando}
                    style={{ border: "none", background: C.grad, color: C.gradInk, borderRadius: 9, padding: "8px 14px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", opacity: salvando ? 0.6 : 1 }}
                  >
                    {salvando ? "Salvando…" : "Salvar"}
                  </button>
                </div>
              </div>
            </>
          ) : selPessoa === "root" ? (
            <>
              <SectionTitle sub={root.cargo}>{root.nome}</SectionTitle>
              <div style={secHead}>Papéis e funções</div>
              {root.funcoes.map((f, i) => funcRow(f, i, root.funcoes))}
            </>
          ) : pessoa ? (
            <>
              <SectionTitle sub={`${pessoa.cargo} · ${area.nome} · reporta a ${root.nome}`}>{pessoa.nome}</SectionTitle>
              <div style={secHead}>Funções do papel</div>
              {area.funcoes.map((f, i) => funcRow(f, i, area.funcoes))}
              {sellerStats && (
                <>
                  <div style={{ ...secHead, marginTop: 14 }}>Números do mês atual</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    {[
                      ["Leads", num(sellerStats.leads)],
                      ["Vendas", num(sellerStats.vendas)],
                      ["Conversão", pct(sellerStats.conversao)],
                      ["Faturamento", brl(sellerStats.faturamento)],
                      ["Ticket médio", brl(sellerStats.ticket)],
                      ["1ª resposta", "—"],
                    ].map(([l2, v2]) => (
                      <div key={l2} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: "9px 11px", background: C.areia }}>
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em" }}>{l2}</div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginTop: 2 }}>{v2}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : area ? (
            <>
              <SectionTitle sub={area.descricao || "Sem descrição"}>{area.nome}</SectionTitle>
              <div style={secHead}>Responsabilidades da área</div>
              {area.funcoes.map((f, i) => funcRow(f, i, area.funcoes))}
              <div style={{ marginTop: 12, fontSize: 12.5, color: C.inkSoft }}>
                Clique em uma pessoa da equipe para ver o papel individual e, quando houver, os números dela no mês.
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: C.inkSoft }}>Cadastre áreas e usuários em Configurações para montar o organograma.</div>
          )}
        </Card>

      </div>
    </div>
  );
}

/* ============================================================
   MÓDULO 10 — OKRs & KPIs (ciclo trimestral, cascata empresa → áreas)
   ============================================================ */
const QUARTERS = [
  { id: "T1", label: "T1 · jan–mar", start: new Date(2026, 0, 1), end: new Date(2026, 2, 31, 23, 59), fase: "encerrado" },
  { id: "T2", label: "T2 · abr–jun", start: new Date(2026, 3, 1), end: new Date(2026, 5, 30, 23, 59), fase: "encerrado" },
  { id: "T3", label: "T3 · jul–set", start: new Date(2026, 6, 1), end: new Date(2026, 8, 30, 23, 59), fase: "atual" },
  { id: "T4", label: "T4 · out–dez", start: new Date(2026, 9, 1), end: new Date(2026, 11, 31, 23, 59), fase: "planejamento" },
];

// Objetivos da empresa com KRs por trimestre.
// tipo "auto" = medido pelo sistema (metric aponta a métrica calculada);
// tipo "manual" = valor informado manualmente (manualT3 é o valor inicial do trimestre atual).
// alvo/final: valores por trimestre; T1 e T2 encerrados carregam o resultado final de exemplo.
const OKR_TEMPLATE = [
  {
    id: "o1",
    titulo: "Crescer a receita com previsibilidade",
    krs: [
      { id: "o1k1", titulo: "Faturamento do trimestre", tipo: "auto", metric: "faturamento", fmt: "brl", dir: "up",
        alvo: { T1: 3600000, T2: 3900000, T3: 4200000, T4: 4600000 }, final: { T1: 3418000, T2: 3965000 } },
      { id: "o1k2", titulo: "Conversão geral de leads", tipo: "auto", metric: "conversao", fmt: "pct", dir: "up",
        alvo: { T1: 0.11, T2: 0.115, T3: 0.12, T4: 0.125 }, final: { T1: 0.104, T2: 0.118 } },
      { id: "o1k3", titulo: "Ticket médio", tipo: "auto", metric: "ticket", fmt: "brl", dir: "up",
        alvo: { T1: 8800, T2: 9000, T3: 9500, T4: 9800 }, final: { T1: 8650, T2: 9120 } },
    ],
    areas: {
      comercial: ["Follow-up ativo em 100% das propostas sem resposta em 48h", "Elevar a passagem negociação → reserva"],
      marketing: ["Gerar volume de leads estável (4.000+ no trimestre) sem encarecer a captação"],
      operacional: ["Emitir em até 24h após o pagamento para acelerar o ciclo"],
      financeiro: ["Mapear a margem média por venda para orientar as metas de ticket"],
    },
  },
  {
    id: "o2",
    titulo: "Ser a agência que responde mais rápido",
    krs: [
      { id: "o2k1", titulo: "Mediana da 1ª resposta", tipo: "auto", metric: "respMediana", fmt: "min", dir: "down",
        alvo: { T1: 20, T2: 18, T3: 15, T4: 12 }, final: { T1: 24, T2: 19 } },
      { id: "o2k2", titulo: "Leads respondidos em até 5 min", tipo: "auto", metric: "pct5", fmt: "pct", dir: "up",
        alvo: { T1: 0.25, T2: 0.3, T3: 0.4, T4: 0.5 }, final: { T1: 0.21, T2: 0.29 } },
    ],
    areas: {
      comercial: ["Rodízio de plantão nos horários lentos (noites e fins de semana)", "Resposta-padrão de acolhimento em até 5 min em 100% dos leads"],
      marketing: ["Distribuir campanhas para reduzir picos de lead fora do horário de atendimento"],
      operacional: ["Tirar dúvidas operacionais das consultoras em até 1h para não travar o chat"],
      financeiro: ["—"],
    },
  },
  {
    id: "o3",
    titulo: "Enxergar o negócio inteiro para decidir melhor",
    krs: [
      { id: "o3k1", titulo: "Leads com origem registrada no Kommo", tipo: "manual", fmt: "pct", dir: "up",
        alvo: { T1: 0, T2: 0.3, T3: 1.0, T4: 1.0 }, final: { T1: 0, T2: 0 }, manualT3: 0 },
      { id: "o3k2", titulo: "Perdas com motivo registrado no Kommo", tipo: "manual", fmt: "pct", dir: "up",
        alvo: { T1: 0, T2: 0.3, T3: 1.0, T4: 1.0 }, final: { T1: 0, T2: 0 }, manualT3: 0 },
      { id: "o3k3", titulo: "Vendas de roteiros Marmaris Travel", tipo: "manual", fmt: "num", dir: "up",
        alvo: { T1: 6, T2: 10, T3: 15, T4: 20 }, final: { T1: 5, T2: 8 }, manualT3: 6 },
    ],
    areas: {
      comercial: ["Preencher origem, valor e motivo de perda em todos os cards", "Oferecer o Marmaris Travel em toda venda internacional"],
      marketing: ["Divulgar o Marmaris Travel como diferencial nos conteúdos"],
      operacional: ["Entregar os roteiros digitais no prazo combinado"],
      financeiro: ["Precificar e acompanhar a receita da linha Marmaris Travel separadamente"],
    },
  },
];

// Catálogo de indicadores disponíveis para montar novos KRs
const KPI_CATALOGO = {
  auto: [
    "Faturamento (período ou trimestre)", "Vendas ganhas", "Conversão geral do funil",
    "Ticket médio", "Mediana da 1ª resposta", "% de leads respondidos em até 5 min",
    "Leads recebidos", "Taxa de passagem por etapa do funil", "Conversão por canal de origem*",
    "Faturamento por estado*",
  ],
  manual: [
    "Vendas Marmaris Travel", "% de leads com origem registrada", "% de perdas com motivo registrado",
    "NPS / satisfação pós-viagem", "Taxa de recompra de clientes", "Margem média por venda",
    "Seguidores e alcance no Instagram", "Marcos de projeto (ex.: lançar o app)",
  ],
};

function fmtKr(fmt, v) {
  if (v === null || v === undefined) return "—";
  if (fmt === "brl") return brl(v);
  if (fmt === "pct") return pct(v, 0);
  if (fmt === "min") return `${Math.round(v)} min`;
  return num(v);
}

function krProgress(kr, atual, q) {
  const alvo = kr.alvo[q];
  if (atual === null || atual === undefined || !alvo) return 0;
  if (kr.dir === "down") return atual <= alvo ? 1 : Math.min(1, alvo / atual);
  return Math.min(1, atual / alvo);
}

function OKRsModule() {
  const [quarter, setQuarter] = useState("T3");
  const [expanded, setExpanded] = useState({ o1: false, o2: false, o3: false });
  const [manuals, setManuals] = useState(() => {
    const m = {};
    OKR_TEMPLATE.forEach((o) => o.krs.forEach((k) => { if (k.tipo === "manual") m[k.id] = k.manualT3 ?? null; }));
    return m;
  });

  const q = QUARTERS.find((x) => x.id === quarter);

  // métricas automáticas calculadas dos dados do sistema, por trimestre
  const autoMetrics = useMemo(() => {
    const out = {};
    QUARTERS.forEach((qq) => {
      const created = ALL_LEADS.filter((l) => l.created_at >= qq.start && l.created_at <= qq.end);
      const won = ALL_LEADS.filter((l) => l.won_at && l.won_at >= qq.start && l.won_at <= qq.end);
      const fat = won.reduce((a, l) => a + (l.price || 0), 0);
      const wonCohort = created.filter((l) => l.status === "won").length;
      out[qq.id] = {
        faturamento: fat,
        conversao: created.length ? wonCohort / created.length : null,
        ticket: won.length ? fat / won.length : null,
        respMediana: null,
        pct5: created.length ? created.filter((l) => l.first_response_min <= 5).length / created.length : null,
      };
    });
    return out;
  }, []);

  // fração esperada do trimestre já decorrida (para colorir o status do trimestre atual)
  const elapsed = q.fase === "encerrado" ? 1 : q.fase === "planejamento" ? 0
    : Math.min(1, Math.max(0, (TODAY - q.start) / (q.end - q.start)));

  const krAtual = (kr) => {
    if (q.fase === "encerrado") return kr.final?.[quarter] ?? null;
    if (q.fase === "planejamento") return null;
    if (kr.tipo === "auto") return autoMetrics[quarter]?.[kr.metric] ?? null;
    return manuals[kr.id];
  };

  const statusOf = (p) => {
    if (q.fase === "planejamento") return { cor: C.inkSoft, bg: C.areia, label: "planejado" };
    const ref = q.fase === "encerrado" ? 1 : Math.max(elapsed, 0.05);
    const r = p / ref;
    if (r >= 0.95) return { cor: C.good, bg: "#F1F8F4", label: q.fase === "encerrado" ? "atingido" : "no ritmo" };
    if (r >= 0.7) return { cor: C.warn, bg: C.warnBg, label: "atenção" };
    return { cor: C.lost, bg: "#FDE8ED", label: q.fase === "encerrado" ? "não atingido" : "crítico" };
  };

  const objProgress = (o) => {
    const ps = o.krs.map((k) => krProgress(k, krAtual(k), quarter));
    return ps.reduce((a, b) => a + b, 0) / ps.length;
  };

  const quarterProgress = (qq) => {
    let soma = 0, n = 0;
    OKR_TEMPLATE.forEach((o) => o.krs.forEach((k) => {
      let atual;
      if (qq.fase === "encerrado") atual = k.final?.[qq.id] ?? null;
      else if (qq.fase === "planejamento") atual = null;
      else atual = k.tipo === "auto" ? autoMetrics[qq.id]?.[k.metric] : manuals[k.id];
      soma += krProgress(k, atual, qq.id); n++;
    }));
    return n ? soma / n : 0;
  };

  const areaNome = (id) => (ORG_AREAS.find((a) => a.id === id)?.nome || id);

  return (
    <div>
      {/* LINHA DO ANO — os 4 trimestres */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 16 }}>
        {QUARTERS.map((qq) => {
          const p = quarterProgress(qq);
          const active = quarter === qq.id;
          const faseLabel = qq.fase === "encerrado" ? "Encerrado" : qq.fase === "atual" ? "Trimestre atual" : "Planejamento";
          const faseCor = qq.fase === "atual" ? C.turquesaDark : qq.fase === "encerrado" ? C.inkSoft : C.gold;
          return (
            <button key={qq.id} onClick={() => setQuarter(qq.id)} style={{
              textAlign: "left", background: active ? "#FFF7F6" : "#fff",
              border: active ? "2px solid #E4899A" : `1px solid ${C.line}`,
              borderRadius: 14, padding: "14px 16px", cursor: "pointer",
              boxShadow: active ? "0 6px 18px rgba(214,40,57,.14)" : "0 1px 3px rgba(38,24,28,.05)",
              transition: "box-shadow .15s, border-color .15s",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>{qq.label}</span>
                {qq.fase === "atual" && <span style={{ width: 8, height: 8, borderRadius: 99, background: C.turquesa, boxShadow: "0 0 0 4px rgba(214,40,57,.15)" }} />}
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: faseCor, textTransform: "uppercase", letterSpacing: "0.05em", margin: "4px 0 8px" }}>{faseLabel}</div>
              <div style={{ height: 8, background: C.areia, borderRadius: 5, overflow: "hidden" }}>
                <div style={{ width: `${p * 100}%`, height: "100%", background: qq.fase === "planejamento" ? C.line : C.grad, borderRadius: 5 }} />
              </div>
              <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 5, fontWeight: 700 }}>
                {qq.fase === "planejamento" ? "alvos definidos" : `${Math.round(p * 100)}% concluído`}
              </div>
            </button>
          );
        })}
      </div>

      {q.fase === "atual" && (
        <WarnBanner>
          <strong>{Math.round(elapsed * 100)}% do trimestre decorrido.</strong> O status de cada key result compara o progresso
          com o tempo já passado: verde está no ritmo, dourado pede atenção e bordô está crítico. KRs com o selo
          <strong> manual</strong> podem ser atualizados digitando o valor direto no card.
        </WarnBanner>
      )}

      {/* OBJETIVOS DA EMPRESA */}
      {OKR_TEMPLATE.map((o, oi) => {
        const p = objProgress(o);
        const st = statusOf(p);
        const isOpen = expanded[o.id];
        return (
          <Card key={o.id} style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 260 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em" }}>Objetivo {oi + 1} · Empresa</div>
                <h2 style={{ margin: "3px 0 0", fontSize: 17, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>{o.titulo}</h2>
              </div>
              <div style={{ textAlign: "right", minWidth: 150 }}>
                <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 10px", borderRadius: 999, background: st.bg, color: st.cor, textTransform: "uppercase", letterSpacing: "0.04em" }}>{st.label}</span>
                <div style={{ fontSize: 22, fontWeight: 800, color: C.ink, marginTop: 4 }}>{Math.round(p * 100)}%</div>
              </div>
            </div>
            <div style={{ height: 9, background: C.areia, borderRadius: 6, overflow: "hidden", margin: "10px 0 14px" }}>
              <div style={{ width: `${p * 100}%`, height: "100%", background: st.cor, borderRadius: 6, transition: "width .4s" }} />
            </div>

            {/* KEY RESULTS */}
            {o.krs.map((k) => {
              const atual = krAtual(k);
              const kp = krProgress(k, atual, quarter);
              const kst = statusOf(kp);
              const editable = k.tipo === "manual" && q.fase !== "encerrado";
              return (
                <div key={k.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: `1px solid ${C.line}`, flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 240px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{k.titulo}</span>
                      {k.tipo === "auto" ? (
                        <span style={{ fontSize: 9.5, fontWeight: 800, color: C.turquesaDark, background: "#FDEDEF", padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap" }}>MEDIDO PELO SISTEMA</span>
                      ) : (
                        <span style={{ fontSize: 9.5, fontWeight: 800, color: C.warn, background: C.warnBg, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap" }}>MANUAL</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 3 }}>
                      Alvo {q.id}: <strong style={{ color: C.ink }}>{k.dir === "down" ? "≤ " : ""}{fmtKr(k.fmt, k.alvo[quarter])}</strong>
                    </div>
                  </div>
                  <div style={{ flex: "1 1 160px", minWidth: 140 }}>
                    <div style={{ height: 8, background: C.areia, borderRadius: 5, overflow: "hidden" }}>
                      <div style={{ width: `${kp * 100}%`, height: "100%", background: kst.cor, borderRadius: 5 }} />
                    </div>
                  </div>
                  <div style={{ width: 130, textAlign: "right" }}>
                    {editable ? (
                      <input
                        type="number"
                        value={manuals[k.id] === null || manuals[k.id] === undefined ? "" : (k.fmt === "pct" ? Math.round(manuals[k.id] * 100) : manuals[k.id])}
                        placeholder="valor atual"
                        onChange={(e) => {
                          const raw = e.target.value === "" ? null : Number(e.target.value);
                          setManuals((m) => ({ ...m, [k.id]: raw === null ? null : (k.fmt === "pct" ? raw / 100 : raw) }));
                        }}
                        style={{ width: 110, padding: "7px 9px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, fontWeight: 700, color: C.ink, textAlign: "right" }}
                      />
                    ) : (
                      <span style={{ fontSize: 15, fontWeight: 800, color: kst.cor }}>{fmtKr(k.fmt, atual)}</span>
                    )}
                    {editable && k.fmt === "pct" && <div style={{ fontSize: 10.5, color: C.inkSoft, marginTop: 2 }}>em %</div>}
                  </div>
                </div>
              );
            })}

            {/* DESMEMBRAMENTO POR ÁREA */}
            <button onClick={() => setExpanded((e) => ({ ...e, [o.id]: !e[o.id] }))} style={{
              marginTop: 10, padding: "9px 14px", borderRadius: 10, border: `1px solid ${C.line}`,
              background: isOpen ? C.areia : "#fff", color: C.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
            }}>
              {isOpen ? "▲ Ocultar desmembramento por área" : "▼ Ver desmembramento por área"}
            </button>
            {isOpen && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, marginTop: 12 }}>
                {Object.entries(o.areas).map(([aid, itens]) => (
                  <div key={aid} style={{ border: `1px dashed ${C.line}`, borderRadius: 12, padding: "12px 14px", background: C.areia }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.turquesaDark, marginBottom: 8 }}>{areaNome(aid)}</div>
                    {itens.map((it, i) => (
                      <div key={i} style={{ display: "flex", gap: 8, padding: "4px 0", fontSize: 12.5, color: it === "—" ? C.inkSoft : C.ink, lineHeight: 1.45 }}>
                        {it !== "—" && <CheckCircle2 size={14} color={C.good} style={{ flexShrink: 0, marginTop: 2 }} />}
                        <span>{it === "—" ? "Sem entrega direta neste objetivo" : it}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}

      {/* CATÁLOGO DE INDICADORES */}
      <Card>
        <SectionTitle sub="Menu de key results para montar os próximos ciclos. Os automáticos puxam o progresso direto do sistema; os manuais entram com atualização sua. Itens com * ficam automáticos após as padronizações no Kommo.">
          Catálogo de indicadores
        </SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {[["Medidos pelo sistema", KPI_CATALOGO.auto, C.turquesaDark, "#FDEDEF"], ["Atualização manual", KPI_CATALOGO.manual, C.warn, C.warnBg]].map(([t, itens, cor, bg]) => (
            <div key={t}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: cor, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>{t}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {itens.map((it) => (
                  <span key={it} style={{ fontSize: 12, fontWeight: 700, color: C.ink, background: bg, padding: "6px 11px", borderRadius: 999, border: `1px solid ${C.line}` }}>{it}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, fontSize: 12.5, color: C.inkSoft, lineHeight: 1.55 }}>
          Os valores digitados nos KRs manuais valem para esta sessão; a gravação permanente entra junto com o servidor
          da integração Kommo, na próxima etapa do projeto.
        </div>
      </Card>
    </div>
  );
}

/* ============================================================
   MÓDULO 11 — TAREFAS (kanban · lista · calendário)
   ============================================================ */
let __tid = 1000;
// id sempre único (o contador reiniciava a cada carregamento e colidia com ids já salvos,
// fazendo a mesma tarefa aparecer duplicada)
const uid = (p) =>
  `${p}${Date.now().toString(36)}${(++__tid).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const PRIOS = {
  1: { label: "P1 · Urgente", cor: "#8F1030", bg: "#FDE8ED" },
  2: { label: "P2 · Alta", cor: "#D62839", bg: "#FDEDEF" },
  3: { label: "P3 · Média", cor: "#B4831B", bg: "#FEF3C7" },
  4: { label: "P4 · Baixa", cor: "#8A7C7E", bg: "#F3ECEA" },
};

const RESPONSAVEIS = ["Alberto", ...SELLERS.map((s) => s.name), "A definir"];

const mkCols = () => [
  { id: uid("c"), nome: "A fazer" },
  { id: uid("c"), nome: "Em andamento" },
  { id: uid("c"), nome: "Aguardando" },
  { id: uid("c"), nome: "Concluído" },
];

function seedBoards() {
  const mk = (id, nome, tarefas) => {
    const colunas = mkCols();
    const colId = (i) => colunas[i].id;
    return {
      id, nome, colunas,
      tarefas: tarefas.map(([col, titulo, prio, prazo, resp, desc]) => ({
        id: uid("t"), titulo, prioridade: prio, prazo: prazo || "", responsavel: resp || "A definir",
        descricao: desc || "", colunaId: colId(col),
      })),
    };
  };
  return [
    mk("direcao", "Direção", [
      [0, "Criar campo 'Origem do lead' no Kommo", 1, "2026-07-17", "Alberto", "Campo de lista: Instagram, WhatsApp, tráfego pago, indicação, site, outros."],
      [0, "Tornar motivo de perda obrigatório no Kommo", 1, "2026-07-17", "Alberto", "Usar as 6 categorias sugeridas no módulo Motivos de Perda."],
      [1, "Padronizar campo numérico de valor da venda", 1, "2026-07-15", "Alberto", "Definir se registra valor total da viagem ou margem."],
      [1, "Definir OKRs do T3 com a equipe", 2, "2026-07-21", "Alberto"],
      [2, "Orçar servidor para a integração Kommo", 2, "2026-07-28", "Alberto"],
      [3, "Aprovar organograma no sistema", 3, "2026-07-10", "Alberto"],
    ]),
    mk("comercial", "Comercial", [
      [0, "Treinamento: resposta em até 5 min", 1, "2026-07-20", "Ana Paula", "Plantões nos horários lentos (noite e fim de semana)."],
      [0, "Revisar script da primeira proposta", 2, "2026-07-22", "Juliana", "Maior perda do funil está na passagem para negociação."],
      [0, "Follow-up nas propostas paradas há 48h", 2, "2026-07-16", "Bruna"],
      [1, "Mutirão de reativação de leads de junho", 3, "2026-07-24", "Camila"],
      [1, "Preencher origem nos leads novos", 2, "2026-07-31", "Daniela", "Hábito novo: registrar canal em todo card."],
      [2, "Aguardando tarifas do grupo de Cancún", 3, "2026-07-18", "Fernanda"],
      [3, "Planilha de metas individuais de julho", 3, "2026-07-08", "Larissa"],
    ]),
    mk("marketing", "Marketing & Conteúdo", [
      [0, "Gravar 3 vídeos de destinos (B-roll)", 2, "2026-07-23", "Alberto", "Roteiros: Maceió, Gramado e Cancún."],
      [0, "Campanha de promoções no WhatsApp", 2, "2026-07-19", "A definir"],
      [1, "Calendário de conteúdo de agosto", 3, "2026-07-27", "Alberto"],
      [2, "Aguardando criativos do tráfego pago", 3, "2026-07-21", "A definir"],
    ]),
    mk("operacional", "Operacional & Emissão", [
      [0, "Emitir bilhetes das vendas da semana", 1, "2026-07-15", "A definir"],
      [0, "Checklist de pós-venda (retorno do cliente)", 3, "2026-07-30", "A definir"],
      [1, "Remarcação da família Souza — Porto Seguro", 2, "2026-07-16", "A definir"],
    ]),
    mk("financeiro", "Financeiro", [
      [0, "Fechar comissões das consultoras (junho)", 1, "2026-07-15", "Alberto"],
      [0, "Conciliação de recebimentos do cartão", 2, "2026-07-18", "Alberto"],
      [1, "Levantar margem média por venda", 3, "2026-07-29", "Alberto", "Alimenta o KR de ticket médio nos OKRs."],
    ]),
  ];
}

const TODAY_STR = "2026-07-14";
const fmtPrazo = (p) => (p ? `${p.slice(8, 10)}/${p.slice(5, 7)}` : "sem prazo");
const isConcluida = (board, t) => {
  const c = board.colunas.find((c2) => c2.id === t.colunaId);
  return c ? c.nome.toLowerCase().includes("conclu") : false;
};

/* imagens coladas dentro de textos: token [img:caminho] */
const RE_IMG = /\[img:([^\]]+)\]/g;
function ImgColada({ path }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data } = await supabase.storage.from("task-files").createSignedUrl(path, 3600);
      if (vivo && data?.signedUrl) setUrl(data.signedUrl);
    })();
    return () => { vivo = false; };
  }, [path]);
  if (!url) return <div style={{ width: 180, height: 110, borderRadius: 10, background: "#F4EFEF", marginTop: 6 }} />;
  return (
    <img
      src={url}
      alt="imagem colada"
      onClick={() => window.open(url, "_blank", "noopener")}
      style={{ display: "block", maxWidth: "100%", maxHeight: 320, borderRadius: 10, border: "1px solid rgba(34,19,23,.12)", marginTop: 6, cursor: "zoom-in" }}
    />
  );
}
function TextoComImagens({ texto, render }) {
  const partes = String(texto || "").split(RE_IMG);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1
          ? <ImgColada key={`i${i}`} path={p} />
          : <span key={`t${i}`}>{render ? render(p, i) : p}</span>,
      )}
    </>
  );
}


function TasksModule() {
  const [boards, setBoards] = useState([]);
  const [boardsCarregados, setBoardsCarregados] = useState(false);

  const [boardId, setBoardId] = useState("");
  const [view, setView] = useState("kanban");
  const [busca, setBusca] = useState("");
  const [fPrio, setFPrio] = useState(0);
  const [fResp, setFResp] = useState("");
  const [fTags, setFTags] = useState([]);
  const [editing, setEditing] = useState(null); // rascunho da tarefa em edição
  const [dragId, setDragId] = useState(null);
  const [dragTask, setDragTask] = useState(null);
  const [ghostStyle, setGhostStyle] = useState(null);
  const [overCol, setOverCol] = useState(null);
  const dragRef = useRef(null);
  const [calRef, setCalRef] = useState(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1); });
  useEffect(() => {
    if (view !== "calendario") return;
    const h = new Date();
    setCalRef(new Date(h.getFullYear(), h.getMonth(), 1));
  }, [view]);
  const [novaLista, setNovaLista] = useState("");
  const [showNovaLista, setShowNovaLista] = useState(false);
  const [colEdit, setColEdit] = useState(null); // { id, nome }
  const [novoComent, setNovoComent] = useState("");
  const [mentionOpen, setMentionOpen] = useState(false);
  const [comentEditId, setComentEditId] = useState(null);
  const [comentEditTexto, setComentEditTexto] = useState("");
  const [subindo, setSubindo] = useState(false);
  const [novoItem, setNovoItem] = useState("");
  const [novaTag, setNovaTag] = useState("");
  const [tagEdit, setTagEdit] = useState(null); // { antiga, valor }

  const { profile: meuPerfil, role: meuRole, can: podeModulo } = useAuthProfile();
  const meuNome = meuPerfil?.full_name || "";
  const meuId = meuPerfil?.id || null;
  const souSuperAdmin = meuRole === "super_admin";


  const [meta, setMeta] = useState({});        // slug -> { id, owner_id, ownerName, membros: [] }
  const [pessoas, setPessoas] = useState([]);  // perfis ativos
  const [convidando, setConvidando] = useState(false);
  const [convidado, setConvidado] = useState("");
  const [overBefore, setOverBefore] = useState(null);

  const [metaCarregada, setMetaCarregada] = useState(false);

  const carregarMeta = React.useCallback(async () => {
    if (!meuId) return;
    const [{ data: quadros }, { data: perfis }] = await Promise.all([
      supabase.from("task_boards").select("id, slug, name, owner_id"),
      supabase.from("profiles").select("id, full_name, email, active"),
    ]);
    // nomes de TODOS os perfis (inclusive inativos) para o dono nunca sair errado/vazio
    const nomes = Object.fromEntries(
      (perfis || []).map((p) => [p.id, p.full_name || p.email || "—"])
    );
    const ids = (quadros || []).map((q) => q.id);
    let membros = [];
    if (ids.length) {
      const { data } = await supabase
        .from("task_board_members").select("id, board_id, user_id, status").in("board_id", ids);
      membros = data || [];
    }
    const mapa = {};
    (quadros || []).forEach((q) => {
      mapa[q.id] = {
        id: q.id, slug: q.slug, owner_id: q.owner_id, ownerName: nomes[q.owner_id] || "—",
        membros: membros.filter((m) => m.board_id === q.id)
          .map((m) => ({ ...m, nome: nomes[m.user_id] || "—" })),
      };
    });
    setPessoas((perfis || []).filter((p) => p.active));
    setMeta(mapa);

    setMetaCarregada(true);
  }, [meuId]);

  // carrega os quadros do banco (conteúdo persistido) e semeia na primeira vez
  const carregarBoards = React.useCallback(async () => {
    if (!meuId) return;
    let { data: linhas } = await supabase
      .from("task_boards").select("id, slug, name, owner_id, columns, tasks, tag_colors").order("created_at");

    // não recria nem preenche listas padrão automaticamente
    if (!linhas) linhas = [];

    // remove tarefas repetidas (mesmo id) que possam ter sido gravadas antes da correção
    const semDuplicadas = (lista) => {
      const vistos = new Set();
      return (lista || []).filter((t) => {
        if (!t?.id || vistos.has(t.id)) return false;
        vistos.add(t.id);
        return true;
      });
    };

    setBoards((linhas || []).map((l) => ({
      id: l.id, slug: l.slug, nome: l.name, colunas: l.columns || [], tarefas: semDuplicadas(l.tasks), tagCores: l.tag_colors || {},
    })));
    setBoardsCarregados(true);
  }, [meuId]);

  useEffect(() => {
    if (!meuId) return;
    (async () => { await carregarBoards(); await carregarMeta(); })();
    const onChange = () => { void carregarMeta(); void carregarBoards(); };
    window.addEventListener("marmaris:boards-changed", onChange);
    return () => { window.removeEventListener("marmaris:boards-changed", onChange); };
  }, [meuId, carregarMeta, carregarBoards]);


  // quadros próprios, compartilhados aceitos — super admin vê todos
  const boardsVisiveis = useMemo(() => {
    if (!metaCarregada) return boards;
    return boards.filter((b) => {
      const m = meta[b.id];
      if (!m) return false;
      if (souSuperAdmin) return true;
      if (m.owner_id === meuId) return true;
      return m.membros.some((x) => x.user_id === meuId && x.status === "aceito");
    });
  }, [boards, meta, metaCarregada, meuId, souSuperAdmin]);

  useEffect(() => {
    if (boardsVisiveis.length && !boardsVisiveis.some((b) => b.id === boardId)) {
      setBoardId(boardsVisiveis[0].id);
    }
  }, [boardsVisiveis, boardId]);

  const board = boardsVisiveis.find((b) => b.id === boardId) || boardsVisiveis[0];
  const metaAtual = board ? meta[board.id] : null;

  const souDono = !!metaAtual && metaAtual.owner_id === meuId;
  const participantes = (metaAtual?.membros || []).filter((m) => m.status === "aceito");
  const pendentes = (metaAtual?.membros || []).filter((m) => m.status === "pendente");

  async function convidar() {
    if (!metaAtual || !convidado) return;
    const { data: linha, error } = await supabase.from("task_board_members")
      .insert({ board_id: metaAtual.id, user_id: convidado, status: "pendente", invited_by: meuId })
      .select("id").maybeSingle();
    if (!error && linha) {
      await supabase.from("notifications").insert({
        user_id: convidado,
        kind: "convite",
        title: "Convite para um quadro de tarefas",
        body: `${meuNome || "Um colega"} convidou você para o quadro “${board.nome}”.`,
        module_key: "tasks",
        ref_id: linha.id,
      });
    }
    setConvidado(""); setConvidando(false);
    await carregarMeta();
  }

  async function removerParticipante(id) {
    await supabase.from("task_board_members").delete().eq("id", id);
    await carregarMeta();
  }

  const persistBoard = React.useCallback(async (b) => {
    const uuid = meta[b.id]?.id;
    if (!uuid) return;
    await supabase.from("task_boards")
      .update({ name: b.nome, columns: b.colunas, tasks: b.tarefas, tag_colors: b.tagCores || {} })
      .eq("id", uuid);
  }, [meta]);

  // grava com debounce (evita uma escrita por tecla digitada)
  const persistTimer = React.useRef(null);
  const persistPendente = React.useRef(null);
  const persistBoardDebounced = React.useCallback((b) => {
    persistPendente.current = b;
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      const pend = persistPendente.current;
      persistPendente.current = null;
      if (pend) void persistBoard(pend);
    }, 500);
  }, [persistBoard]);

  // garante gravação ao sair da tela / fechar
  useEffect(() => () => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    if (persistPendente.current) void persistBoard(persistPendente.current);
  }, [persistBoard]);

  const patchBoard = (fn) =>
    setBoards((bs) => bs.map((b) => {
      if (b.id !== boardId) return b;
      const novo = fn(structuredClone(b));
      void persistBoard(novo);
      return novo;
    }));

  // aplica a tarefa em edição no quadro e agenda a gravação
  const aplicarTarefaNoQuadro = (tarefa) => {
    if (!tarefa?.id) return;
    setBoards((bs) => bs.map((b) => {
      if (b.id !== boardId) return b;
      if (!(b.tarefas || []).some((t) => t.id === tarefa.id)) return b;
      const novo = { ...b, tarefas: b.tarefas.map((t) => (t.id === tarefa.id ? { ...tarefa } : t)) };
      persistBoardDebounced(novo);
      return novo;
    }));
  };



  const visiveis = (board?.tarefas || []).filter((t) => {
    if (fPrio && t.prioridade !== fPrio) return false;
    if (fResp && t.responsavel !== fResp) return false;
    if (busca && !(t.titulo + " " + (t.descricao || "")).toLowerCase().includes(busca.toLowerCase())) return false;
    if (fTags.length && !fTags.every((tg) => (t.tags || []).includes(tg))) return false;
    return true;
  });

  /* ---------- operações ---------- */
  const moveTask = (taskId, colunaId) =>
    patchBoard((b) => { const t = b.tarefas.find((x) => x.id === taskId); if (t) t.colunaId = colunaId; return b; });

  // move para uma coluna posicionando antes de `beforeId` (ou no fim se null)
  const moveTaskTo = (taskId, colunaId, beforeId) =>
    patchBoard((b) => {
      const i = b.tarefas.findIndex((x) => x.id === taskId);
      if (i < 0) return b;
      const [t] = b.tarefas.splice(i, 1);
      t.colunaId = colunaId;
      if (beforeId && beforeId !== taskId) {
        const j = b.tarefas.findIndex((x) => x.id === beforeId);
        if (j >= 0) { b.tarefas.splice(j, 0, t); return b; }
      }
      // insere no fim do bloco daquela coluna
      let last = -1;
      b.tarefas.forEach((x, k) => { if (x.colunaId === colunaId) last = k; });
      b.tarefas.splice(last + 1, 0, t);
      return b;
    });


  const nomesEquipe = useMemo(() => {
    const base = (pessoas || []).map((p) => p.full_name).filter(Boolean);
    return Array.from(new Set([...base, ...RESPONSAVEIS.filter((r) => r !== "A definir")]));
  }, [pessoas]);

  const abrirTask = (t) => {
    setNovoComent(""); setMentionOpen(false); setNovoItem("");
    setEditing({
      checklist: [], anexos: [], comentarios: [], participantes: [], tags: [], inicio: "",
      ...t,
    });
  };

  const addTask = (colunaId) => {
    const nova = {
      id: uid("t"), titulo: "Nova tarefa", prioridade: 3, inicio: "", prazo: "",
      responsavel: "A definir", descricao: "", colunaId,
      checklist: [], anexos: [], comentarios: [], participantes: [], tags: [],
    };
    patchBoard((b) => { b.tarefas.push(nova); return b; });
    abrirTask(nova);
  };

  const patchEditing = (campos) => setEditing((e) => {
    const novo = { ...e, ...campos };
    aplicarTarefaNoQuadro(novo); // salva na hora (comentários, checklist, anexos, datas…)
    return novo;
  });

  /* ----- checklist ----- */
  const addItemChecklist = () => {
    const texto = novoItem.trim(); if (!texto) return;
    patchEditing({ checklist: [...(editing.checklist || []), { id: uid("ck"), texto, feito: false }] });
    setNovoItem("");
  };
  const toggleItem = (id) =>
    patchEditing({ checklist: (editing.checklist || []).map((i) => (i.id === id ? { ...i, feito: !i.feito } : i)) });
  const removerItem = (id) =>
    patchEditing({ checklist: (editing.checklist || []).filter((i) => i.id !== id) });

  /* ----- tags ----- */
  const PALETA_TAGS = [0, 20, 40, 90, 140, 175, 200, 225, 265, 300, 330, 350];
  const hueDaTag = (nome) => {
    const custom = board?.tagCores?.[nome];
    if (typeof custom === "number") return custom;
    let h = 0; for (let i = 0; i < nome.length; i++) h = (h * 31 + nome.charCodeAt(i)) % 360;
    return h;
  };
  const corDoHue = (h) => ({ bg: `hsl(${h} 78% 95%)`, fg: `hsl(${h} 62% 32%)`, bd: `hsl(${h} 60% 82%)`, solid: `hsl(${h} 62% 45%)` });
  const corTag = (nome) => corDoHue(hueDaTag(nome));
  const definirCorTag = (nome, hue) => {
    patchBoard((b) => { b.tagCores = { ...(b.tagCores || {}), [nome]: hue }; return b; });
  };
  const tagsDoQuadro = useMemo(() => {

    const s = new Set();
    (board?.tarefas || []).forEach((t) => (t.tags || []).forEach((tg) => s.add(tg)));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [board]);

  const addTag = (valor) => {
    const nome = (valor ?? novaTag).trim();
    if (!nome) return;
    const atuais = editing.tags || [];
    if (!atuais.some((t) => t.toLowerCase() === nome.toLowerCase())) patchEditing({ tags: [...atuais, nome] });
    setNovaTag("");
  };
  const removerTag = (nome) => patchEditing({ tags: (editing.tags || []).filter((t) => t !== nome) });
  const salvarEdicaoTag = () => {
    if (!tagEdit) return;
    const novo = tagEdit.valor.trim();
    const antiga = tagEdit.antiga;
    if (novo && novo !== antiga) {
      // renomeia em todas as tarefas do quadro
      patchBoard((b) => {
        b.tarefas = b.tarefas.map((t) => ({
          ...t,
          tags: (t.tags || []).map((x) => (x === antiga ? novo : x)).filter((x, i, arr) => arr.indexOf(x) === i),
        }));
        const cores = { ...(b.tagCores || {}) };
        if (cores[antiga] !== undefined) { cores[novo] = cores[antiga]; delete cores[antiga]; b.tagCores = cores; }
        return b;
      });
      setEditing((e) => ({ ...e, tags: (e.tags || []).map((x) => (x === antiga ? novo : x)).filter((x, i, arr) => arr.indexOf(x) === i) }));
    }
    setTagEdit(null);
  };

  /* ----- participantes ----- */
  const toggleParticipante = (nome) => {
    const atuais = editing.participantes || [];
    const novos = atuais.includes(nome) ? atuais.filter((n) => n !== nome) : [...atuais, nome];
    patchEditing({ participantes: novos });
  };

  /* ----- anexos ----- */
  const anexarArquivo = async (file) => {
    if (!file) return;
    const quadroUuid = meta[boardId]?.id;
    if (!quadroUuid) return;
    setSubindo(true);
    try {
      const path = `${quadroUuid}/${editing.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
      const { error } = await supabase.storage.from("task-files").upload(path, file);
      if (!error) {
        patchEditing({ anexos: [...(editing.anexos || []), { id: uid("ax"), nome: file.name, path, tamanho: file.size }] });
      }
    } finally { setSubindo(false); }
  };
  const abrirAnexo = async (a) => {
    const { data } = await supabase.storage.from("task-files").createSignedUrl(a.path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  };
  const removerAnexo = async (a) => {
    await supabase.storage.from("task-files").remove([a.path]);
    patchEditing({ anexos: (editing.anexos || []).filter((x) => x.id !== a.id) });
  };
  // colar imagem (Ctrl+V): sobe o arquivo e insere no próprio texto
  const colarImagem = async (e, campo) => {
    const itens = Array.from(e.clipboardData?.items || []);
    const imagens = itens.filter((i) => i.kind === "file" && i.type.startsWith("image/"));
    if (imagens.length === 0) return;
    e.preventDefault();
    const quadroUuid = meta[boardId]?.id;
    if (!quadroUuid || !editing) return;
    setSubindo(true);
    try {
      for (const it of imagens) {
        const f = it.getAsFile();
        if (!f) continue;
        const ext = (f.type.split("/")[1] || "png").replace(/[^\w]/g, "");
        const nome = f.name && f.name !== "image.png" ? f.name.replace(/[^\w.\-]/g, "_") : `colado-${Date.now()}.${ext}`;
        const path = `${quadroUuid}/${editing.id}/${Date.now()}-${nome}`;
        const { error } = await supabase.storage.from("task-files").upload(path, f);
        if (error) continue;
        const token = `\n[img:${path}]\n`;
        if (campo === "descricao") patchEditing({ descricao: `${editing.descricao || ""}${token}` });
        else if (campo === "comentEdit") setComentEditTexto((v) => `${v}${token}`);
        else setNovoComent((v) => `${v}${token}`);
      }
    } finally { setSubindo(false); }
  };




  /* ----- comentários com @menção ----- */
  const inserirMencao = (nome) => {
    const base = novoComent.replace(/@[^@]*$/, "");
    setNovoComent(`${base}@${nome} `);
    setMentionOpen(false);
  };
  const enviarComentario = () => {
    const texto = novoComent.trim(); if (!texto) return;
    const mencionados = nomesEquipe.filter((n) => texto.includes(`@${n}`));
    patchEditing({
      comentarios: [...(editing.comentarios || []),
        { id: uid("cm"), autor: meuNome || "Você", texto, em: new Date().toISOString() }],
    });
    mencionados.forEach((n) => { if (n !== meuNome) void notificarMencao(n, editing.titulo, meuNome); });
    setNovoComent(""); setMentionOpen(false);
  };

  const mapComentarios = (fn) =>
    patchEditing({ comentarios: (editing.comentarios || []).map(fn).filter(Boolean) });
  const salvarEdicaoComentario = () => {
    const texto = comentEditTexto.trim(); if (!texto) return;
    mapComentarios((c) => (c.id === comentEditId ? { ...c, texto, editado: true } : c));
    setComentEditId(null); setComentEditTexto("");
  };
  const excluirComentario = (id) =>
    patchEditing({ comentarios: (editing.comentarios || []).filter((c) => c.id !== id) });
  const toggleReacao = (id, emoji) =>
    mapComentarios((c) => {
      if (c.id !== id) return c;
      const atual = (c.reacoes && c.reacoes[emoji]) || [];
      const eu = meuNome || "Você";
      const nova = atual.includes(eu) ? atual.filter((n) => n !== eu) : [...atual, eu];
      const reacoes = { ...(c.reacoes || {}) };
      if (nova.length) reacoes[emoji] = nova; else delete reacoes[emoji];
      return { ...c, reacoes };
    });
  const iniciais = (nome = "") =>
    nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
  const corAvatar = (nome = "") => {
    const paleta = ["#D62839", "#8F1030", "#2C5D63", "#7A4E2D", "#4A3B76", "#1F6F54"];
    let h = 0; for (let i = 0; i < nome.length; i++) h = (h * 31 + nome.charCodeAt(i)) % 997;
    return paleta[h % paleta.length];
  };
  const tempoRelativo = (iso) => {
    const d = new Date(iso); const s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return "agora";
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
    if (s < 604800) return `há ${Math.floor(s / 86400)} d`;
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  };
  const EMOJIS = ["👍", "❤️", "🎉", "🚀", "👀", "✅"];



  const saveTask = () => {
    const anterior = board.tarefas.find((t) => t.id === editing.id);
    if (editing.responsavel && editing.responsavel !== "A definir" &&
        (!anterior || anterior.responsavel !== editing.responsavel)) {
      void notificarMencao(editing.responsavel, editing.titulo, meuNome);
    }
    const antes = anterior?.participantes || [];
    (editing.participantes || []).forEach((n) => {
      if (!antes.includes(n) && n !== meuNome) void notificarMencao(n, editing.titulo, meuNome);
    });
    patchBoard((b) => { b.tarefas = b.tarefas.map((t) => (t.id === editing.id ? { ...editing } : t)); setEditing(null); return b; });
  };


  const deleteTask = () =>
    patchBoard((b) => { b.tarefas = b.tarefas.filter((t) => t.id !== editing.id); setEditing(null); return b; });

  const renameCol = () =>
    patchBoard((b) => { const c = b.colunas.find((x) => x.id === colEdit.id); if (c && colEdit.nome.trim()) c.nome = colEdit.nome.trim(); setColEdit(null); return b; });

  const moveCol = (id, dirn) =>
    patchBoard((b) => {
      const i = b.colunas.findIndex((c) => c.id === id); const j = i + dirn;
      if (j < 0 || j >= b.colunas.length) return b;
      [b.colunas[i], b.colunas[j]] = [b.colunas[j], b.colunas[i]];
      return b;
    });

  const addCol = () => patchBoard((b) => { b.colunas.push({ id: uid("c"), nome: "Nova coluna" }); return b; });

  const deleteCol = (id) =>
    patchBoard((b) => {
      if (b.colunas.length <= 1) return b;
      const alvo = b.colunas.find((c) => c.id !== id).id;
      b.tarefas.forEach((t) => { if (t.colunaId === id) t.colunaId = alvo; });
      b.colunas = b.colunas.filter((c) => c.id !== id);
      return b;
    });

  const criandoRef = React.useRef(false);
  const criarLista = async () => {
    const nome = novaLista.trim(); if (!nome || !meuId || criandoRef.current) return;
    criandoRef.current = true;
    try {
      const slug = `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const nb = { slug, nome, colunas: mkCols(), tarefas: [] };
      const { data: criado, error } = await supabase.from("task_boards").insert({
        slug, name: nome, owner_id: meuId, columns: nb.colunas, tasks: nb.tarefas,
      }).select("id").maybeSingle();
      if (error || !criado) return;
      nb.id = criado.id;
      setBoards((bs) => [...bs, nb]); setBoardId(nb.id); setNovaLista(""); setShowNovaLista(false);
      await carregarMeta();
    } finally {
      criandoRef.current = false;
    }
  };

  const [confirmDelBoard, setConfirmDelBoard] = useState(null);
  const excluirLista = async () => {
    if (!board || !souDono) return;
    if (confirmDelBoard !== board.id) { setConfirmDelBoard(board.id); setTimeout(() => setConfirmDelBoard(null), 4000); return; }
    const { error } = await supabase.from("task_boards").delete().eq("id", board.id).eq("owner_id", meuId);
    if (error) return;
    setConfirmDelBoard(null);
    setBoards((bs) => bs.filter((b) => b.id !== board.id));
    await carregarMeta();
  };


  /* ---------- UI helpers ---------- */
  const inp = { padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 13, fontWeight: 600 };
  const lbl = { display: "block", fontSize: 10.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: ".04em" };
  const secTit = { display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 800, color: C.ink, marginBottom: 7 };
  const pill = (active) => ({
    padding: "7px 14px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 700,
    background: active ? C.grad : "transparent", color: active ? C.gradInk : C.inkSoft,
    boxShadow: active ? "0 2px 8px rgba(214,40,57,.25)" : "none", transition: "background .15s",
  });

  /* ---------- drag & drop por ponteiro (com card fantasma) ---------- */
  const colAtPoint = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const col = el && el.closest ? el.closest("[data-col-id]") : null;
    return col ? col.getAttribute("data-col-id") : null;
  };

  // qual card deve ficar ABAIXO do ponto (id) — null = soltar no fim da coluna
  const dropTargetAtPoint = (x, y, colId, dragIdAtual) => {
    const col = document.querySelector(`[data-col-id="${colId}"]`);
    if (!col) return null;
    const cards = Array.from(col.querySelectorAll("[data-task-id]"))
      .filter((el) => el.getAttribute("data-task-id") !== dragIdAtual);
    for (const el of cards) {
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) return el.getAttribute("data-task-id");
    }
    return null;
  };

  const onCardPointerDown = (e, t) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      task: t, started: false, moved: false,
      startX: e.clientX, startY: e.clientY,
      offX: e.clientX - rect.left, offY: e.clientY - rect.top,
      w: rect.width, h: rect.height,
    };

    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dist = Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY);
      if (!d.started) {
        if (dist < 5) return;
        d.started = true; d.moved = true;
        setDragId(d.task.id);
        setDragTask(d.task);
        setGhostStyle({
          position: "fixed", zIndex: 9999, pointerEvents: "none",
          left: ev.clientX - d.offX, top: ev.clientY - d.offY,
          width: d.w, opacity: 0.95, transform: "rotate(-1.5deg) scale(1.02)",
        });
      } else {
        setGhostStyle((g) => (g ? { ...g, left: ev.clientX - d.offX, top: ev.clientY - d.offY } : g));
      }
      const alvo = colAtPoint(ev.clientX, ev.clientY);
      setOverCol(alvo);
      setOverBefore(alvo ? dropTargetAtPoint(ev.clientX, ev.clientY, alvo, d.task.id) : null);
    };

    const onUp = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const d = dragRef.current;
      if (d && d.started) {
        const alvo = colAtPoint(ev.clientX, ev.clientY);
        if (alvo) {
          const before = dropTargetAtPoint(ev.clientX, ev.clientY, alvo, d.task.id);
          moveTaskTo(d.task.id, alvo, before);
        }
      }
      setDragId(null); setDragTask(null); setGhostStyle(null); setOverCol(null); setOverBefore(null);
      setTimeout(() => { dragRef.current = null; }, 0);
    };


    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const toggleFeito = (taskId) =>
    patchBoard((b) => { const t = b.tarefas.find((x) => x.id === taskId); if (t) t.feito = !t.feito; return b; });

  const TaskCard = ({ t, ghost = false }) => {
    const feito = !!t.feito;
    const atrasada = t.prazo && t.prazo < TODAY_STR && !feito && !isConcluida(board, t);
    const arrastando = !ghost && dragId === t.id;
    return (
      <div
        data-task-id={ghost ? undefined : t.id}
        onPointerDown={ghost ? undefined : (e) => onCardPointerDown(e, t)}

        onClick={() => { if (ghost) return; if (dragRef.current && dragRef.current.moved) return; abrirTask(t); }}
        style={{
          background: feito ? "#E9F9EE" : "#fff",
          border: `1px solid ${arrastando || ghost ? "#E4899A" : feito ? "#9BE0B2" : C.line}`, borderRadius: 11,
          padding: "8px 10px", marginBottom: ghost ? 0 : 8, cursor: ghost ? "grabbing" : "grab",
          touchAction: "none", userSelect: "none",
          boxShadow: ghost ? "0 14px 32px rgba(38,24,28,.22)" : arrastando ? "0 8px 20px rgba(214,40,57,.18)" : "0 1px 3px rgba(38,24,28,.06)",
          opacity: arrastando ? 0.35 : 1,
          transition: ghost ? "none" : "background .28s ease, border-color .28s ease, box-shadow .12s",
          ...(ghost ? ghostStyle : null),
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ flex: 1, fontSize: 12, fontWeight: 700, color: feito ? "#1B7A43" : C.ink, lineHeight: 1.35 }}>{t.titulo}</div>
          {!ghost && (
            <button
              type="button"
              title={feito ? "Marcar como não concluído" : "Marcar como concluído"}
              aria-label={feito ? "Marcar como não concluído" : "Marcar como concluído"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); toggleFeito(t.id); }}
              style={{
                flexShrink: 0, width: 18, height: 18, borderRadius: 999, cursor: "pointer",
                background: feito ? "#22C55E" : "transparent",
                border: `1.5px solid ${feito ? "#22C55E" : C.line}`,
                display: "flex", alignItems: "center", justifyContent: "center", padding: 0,
                transition: "background .2s ease, border-color .2s ease, transform .15s ease",
              }}
            >
              {feito && <Check size={11} strokeWidth={3.5} color="#fff" />}
            </button>
          )}
        </div>

        {(t.tags || []).length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
            {(t.tags || []).map((tg) => {
              const c = corTag(tg);
              return (
                <span key={tg} style={{ fontSize: 8.5, fontWeight: 800, color: c.fg, background: c.bg, border: `1px solid ${c.bd}`, borderRadius: 6, padding: "2px 6px" }}>{tg}</span>
              );
            })}
          </div>
        )}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7, alignItems: "center" }}>
          <span style={{ fontSize: 9, fontWeight: 800, color: PRIOS[t.prioridade].cor, background: PRIOS[t.prioridade].bg, padding: "2px 8px", borderRadius: 999 }}>
            {PRIOS[t.prioridade].label}
          </span>
          <span style={{ fontSize: 9.5, fontWeight: 700, color: atrasada ? "#8F1030" : C.inkSoft }}>
            {atrasada ? "⚠ " : ""}{fmtPrazo(t.prazo)}
          </span>
          <span style={{ marginLeft: "auto", fontSize: 9, fontWeight: 800, color: "#fff", background: "#38232A", borderRadius: 999, padding: "3px 7px" }}>
            {t.responsavel.split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </span>
        </div>
        {((t.checklist || []).length > 0 || (t.anexos || []).length > 0 || (t.comentarios || []).length > 0 || (t.participantes || []).length > 0) && (
          <div style={{ display: "flex", gap: 10, marginTop: 7, fontSize: 9.5, fontWeight: 700, color: C.inkSoft }}>
            {(t.checklist || []).length > 0 && <span>☑ {(t.checklist || []).filter((i) => i.feito).length}/{t.checklist.length}</span>}
            {(t.anexos || []).length > 0 && <span>📎 {t.anexos.length}</span>}
            {(t.comentarios || []).length > 0 && <span>💬 {t.comentarios.length}</span>}
            {(t.participantes || []).length > 0 && <span>👥 {t.participantes.length}</span>}
          </div>
        )}
      </div>
    );
  };

  /* ---------- visões ---------- */
  const kanbanRef = useRef(null);
  const [kanbanH, setKanbanH] = useState(null);
  useEffect(() => {
    if (view !== "kanban") return;
    const calc = () => {
      const el = kanbanRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      setKanbanH(Math.max(260, window.innerHeight - top - 24));
    };
    calc();
    const t = setTimeout(calc, 120);
    window.addEventListener("resize", calc);
    return () => { clearTimeout(t); window.removeEventListener("resize", calc); };
  }, [view, board?.id, visiveis.length]);

  const Kanban = () => (
    <div ref={kanbanRef} style={{ display: "flex", gap: 12, overflowX: "auto", overflowY: "hidden", paddingBottom: 8, alignItems: "stretch", height: kanbanH ? `${kanbanH}px` : "auto" }}>

      {(board?.colunas || []).map((c, ci) => {
        const doCol = visiveis.filter((t) => t.colunaId === c.id);
        return (
          <div
            key={c.id}
            data-col-id={c.id}
            style={{
              flex: "0 0 262px", background: C.areia,
              border: `1px dashed ${overCol === c.id && dragId ? "#E4899A" : C.line}`,
              boxShadow: overCol === c.id && dragId ? "inset 0 0 0 1px #E4899A" : "none",
              borderRadius: 14, padding: 12, display: "flex", flexDirection: "column",
              height: "100%", maxHeight: "100%", minHeight: 0,
            }}
          >

            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
              {colEdit?.id === c.id ? (
                <>
                  <input autoFocus value={colEdit.nome} onChange={(e) => setColEdit({ ...colEdit, nome: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && renameCol()}
                    style={{ ...inp, padding: "5px 8px", fontSize: 12.5, flex: 1, minWidth: 0 }} />
                  <button onClick={renameCol} title="Salvar" style={{ border: "none", background: "none", cursor: "pointer", color: C.good, fontWeight: 800, fontSize: 13 }}>ok</button>
                </>
              ) : (
                <>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, flex: 1 }}>
                    {c.nome} <span style={{ color: C.inkSoft, fontWeight: 700 }}>· {doCol.length}</span>
                  </span>
                  <button title="Renomear" onClick={() => setColEdit({ id: c.id, nome: c.nome })} style={{ border: "none", background: "none", cursor: "pointer", padding: 2, color: C.inkSoft }}><Pencil size={13} /></button>
                  <button title="Mover à esquerda" disabled={ci === 0} onClick={() => moveCol(c.id, -1)} style={{ border: "none", background: "none", cursor: "pointer", padding: 1, color: ci === 0 ? C.line : C.inkSoft }}><ChevronLeft size={15} /></button>
                  <button title="Mover à direita" disabled={ci === board.colunas.length - 1} onClick={() => moveCol(c.id, 1)} style={{ border: "none", background: "none", cursor: "pointer", padding: 1, color: ci === board.colunas.length - 1 ? C.line : C.inkSoft }}><ChevronRight size={15} /></button>
                  <button title="Excluir coluna (tarefas vão para a primeira)" onClick={() => deleteCol(c.id)} style={{ border: "none", background: "none", cursor: "pointer", padding: 2, color: C.inkSoft }}><Trash2 size={13} /></button>
                </>
              )}
            </div>
            <div style={{ flex: 1, minHeight: 60, overflowY: "auto", overflowX: "hidden", paddingRight: 2 }}>
              {doCol.map((t) => (
                <React.Fragment key={t.id}>
                  {dragId && overCol === c.id && overBefore === t.id && t.id !== dragId && (
                    <div style={{ height: 3, borderRadius: 999, background: "#D62839", margin: "2px 0 7px" }} />
                  )}
                  <TaskCard t={t} />
                </React.Fragment>
              ))}
              {dragId && overCol === c.id && !overBefore && (
                <div style={{ height: 3, borderRadius: 999, background: "#D62839", margin: "2px 0 7px" }} />
              )}
            </div>

            <button onClick={() => addTask(c.id)} style={{
              width: "100%", padding: "8px 0", borderRadius: 10, border: `1px dashed ${C.line}`,
              background: "transparent", color: C.inkSoft, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, flexShrink: 0,
            }}><Plus size={14} /> Nova tarefa</button>
          </div>
        );
      })}
      <button onClick={addCol} style={{
        flex: "0 0 180px", alignSelf: "flex-start", padding: "14px 0", borderRadius: 14, border: `1px dashed ${C.line}`,
        background: "transparent", color: C.inkSoft, fontSize: 13, fontWeight: 700, cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
      }}><Plus size={15} /> Nova coluna</button>

      {dragTask && ghostStyle && <TaskCard t={dragTask} ghost />}
    </div>
  );

  const Lista = () => {
    const ordenadas = [...visiveis].sort((a, b) => a.prioridade - b.prioridade || (a.prazo || "9999").localeCompare(b.prazo || "9999"));
    const th = { textAlign: "left", padding: "9px 12px", fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `1px solid ${C.line}` };
    const td = { padding: "11px 12px", fontSize: 13, color: C.ink, borderBottom: `1px solid ${C.line}` };
    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
          <thead><tr><th style={th}>Tarefa</th><th style={th}>Prioridade</th><th style={th}>Tags</th><th style={th}>Etapa</th><th style={th}>Responsável</th><th style={th}>Prazo</th></tr></thead>
          <tbody>
            {ordenadas.map((t) => {
              const atrasada = t.prazo && t.prazo < TODAY_STR && !isConcluida(board, t);
              return (
                <tr key={t.id} onClick={() => abrirTask(t)} style={{ cursor: "pointer" }}>
                  <td style={{ ...td, fontWeight: 700 }}>{t.titulo}</td>
                  <td style={td}><span style={{ fontSize: 10.5, fontWeight: 800, color: PRIOS[t.prioridade].cor, background: PRIOS[t.prioridade].bg, padding: "3px 9px", borderRadius: 999 }}>{PRIOS[t.prioridade].label}</span></td>
                  <td style={td}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {(t.tags || []).map((tg) => {
                        const c = corTag(tg);
                        return <span key={tg} style={{ fontSize: 10, fontWeight: 800, color: c.fg, background: c.bg, border: `1px solid ${c.bd}`, borderRadius: 6, padding: "2px 7px" }}>{tg}</span>;
                      })}
                      {!(t.tags || []).length && <span style={{ color: C.inkSoft }}>—</span>}
                    </div>
                  </td>
                  <td style={td}>{board.colunas.find((c) => c.id === t.colunaId)?.nome}</td>
                  <td style={td}>{t.responsavel}</td>
                  <td style={{ ...td, fontWeight: 700, color: atrasada ? "#8F1030" : C.ink }}>{atrasada ? "⚠ " : ""}{fmtPrazo(t.prazo)}</td>
                </tr>
              );
            })}
            {!ordenadas.length && <tr><td style={{ ...td, color: C.inkSoft }} colSpan={6}>Nenhuma tarefa com os filtros atuais.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  };

  const Calendario = () => {
    const y = calRef.getFullYear(), m = calRef.getMonth();
    const first = new Date(y, m, 1); const startDow = first.getDay();
    const dias = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= dias; d++) cells.push(d);
    const key = (d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const semPrazo = visiveis.filter((t) => !t.prazo);
    return (
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button onClick={() => setCalRef(new Date(y, m - 1, 1))} style={{ ...inp, cursor: "pointer", padding: "6px 10px" }}><ChevronLeft size={15} /></button>
          <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, textTransform: "capitalize" }}>
            {calRef.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
          </div>
          <button onClick={() => setCalRef(new Date(y, m + 1, 1))} style={{ ...inp, cursor: "pointer", padding: "6px 10px" }}><ChevronRight size={15} /></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5 }}>
          {WEEKDAYS.map((d) => <div key={d} style={{ fontSize: 11, fontWeight: 800, color: C.inkSoft, textAlign: "center", padding: "4px 0" }}>{d}</div>)}
          {cells.map((d, i) => {
            const doDia = d ? visiveis.filter((t) => t.prazo === key(d)) : [];
            const hoje = d && key(d) === TODAY_STR;
            return (
              <div key={i} style={{
                minHeight: 84, borderRadius: 10, padding: 6,
                background: d ? (hoje ? "#FFF7F6" : "#fff") : "transparent",
                border: d ? (hoje ? "2px solid #E4899A" : `1px solid ${C.line}`) : "none",
              }}>
                {d && <div style={{ fontSize: 11, fontWeight: 800, color: hoje ? C.turquesaDark : C.inkSoft, marginBottom: 4 }}>{d}</div>}
                {doDia.map((t) => (
                  <div key={t.id} onClick={() => abrirTask(t)} title={t.titulo} style={{
                    fontSize: 10.5, fontWeight: 700, color: PRIOS[t.prioridade].cor, background: PRIOS[t.prioridade].bg,
                    borderRadius: 6, padding: "3px 6px", marginBottom: 3, cursor: "pointer",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  }}>{t.titulo}</div>
                ))}
              </div>
            );
          })}
        </div>
        {semPrazo.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12.5, color: C.inkSoft }}>
            <strong>Sem prazo:</strong> {semPrazo.map((t) => t.titulo).join(" · ")}
          </div>
        )}
      </div>
    );
  };

  /* ---------- render ---------- */
  if (metaCarregada && boardsCarregados && (!board || boardsVisiveis.length === 0)) {
    return (
      <Card>
        <SectionTitle sub="Crie uma lista para começar ou aguarde o convite de um colega — você só enxerga quadros seus ou compartilhados com você.">
          Nenhum quadro disponível
        </SectionTitle>
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
          <input placeholder="nome da nova lista" value={novaLista} onChange={(e) => setNovaLista(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && criarLista()} style={inp} />
          <button onClick={criarLista} style={{ ...pill(true), padding: "8px 16px" }}>Criar lista</button>
        </div>
      </Card>
    );
  }

  if (!board) {
    return (
      <Card>
        <SectionTitle sub="Buscando seus quadros de tarefas.">Carregando…</SectionTitle>
      </Card>
    );
  }



  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <PainelLateralTarefas />
      <div style={{ flex: 1, minWidth: 0 }}>

      {/* barra de listas + visões */}
      <Card style={{ marginBottom: 8, padding: 10 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select value={boardId} onChange={(e) => setBoardId(e.target.value)} style={{ ...inp, fontWeight: 800 }}>
            {boardsVisiveis.map((b) => { const dono = meta[b.id]?.owner_id === meuId ? "" : ` · ${meta[b.id]?.ownerName || ""}`; return <option key={b.id} value={b.id}>{b.nome}{dono} ({b.tarefas.length})</option>; })}
          </select>
          {souDono && (
            <button onClick={excluirLista}
              title={confirmDelBoard === board?.id ? "Clique novamente para confirmar" : "Apagar quadro"}
              style={{
                border: "none", background: "transparent", cursor: "pointer", padding: 4,
                color: confirmDelBoard === board?.id ? "#8F1030" : C.inkSoft,
                display: "flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 800,
              }}>
              <Trash2 size={14} />{confirmDelBoard === board?.id && <span>confirmar</span>}
            </button>
          )}

          {metaAtual && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12.5, color: C.inkSoft }}>
              <span style={{
                background: "#FDEDEF", color: C.turquesaDark, borderRadius: 999,
                padding: "4px 10px", fontWeight: 700,
              }}>
                dono: {metaAtual.ownerName}
              </span>
              {participantes.map((m) => (
                <span key={m.id} title={souDono ? "Clique para remover do quadro" : ""}
                  onClick={() => souDono && removerParticipante(m.id)}
                  style={{
                    background: C.areia, color: C.ink, borderRadius: 999, padding: "4px 10px",
                    fontWeight: 700, border: `1px solid ${C.line}`, cursor: souDono ? "pointer" : "default",
                  }}>
                  {m.nome}
                </span>
              ))}
              {pendentes.map((m) => (
                <span key={m.id} style={{
                  background: "#fff", color: C.inkSoft, borderRadius: 999, padding: "4px 10px",
                  fontWeight: 600, border: `1px dashed ${C.line}`,
                }}>
                  {m.nome} · convite pendente
                </span>
              ))}
              {souDono && (convidando ? (
                <>
                  <select value={convidado} onChange={(e) => setConvidado(e.target.value)} style={{ ...inp, fontSize: 12.5 }}>
                    <option value="">escolha quem convidar…</option>
                    {pessoas
                      .filter((p) => p.id !== meuId && !(metaAtual.membros || []).some((m) => m.user_id === p.id))
                      .map((p) => <option key={p.id} value={p.id}>{p.full_name || "(sem nome)"}</option>)}
                  </select>
                  <button onClick={convidar} disabled={!convidado} style={{ ...pill(true), padding: "7px 14px" }}>Convidar</button>
                  <button onClick={() => setConvidando(false)} style={pill(false)}>cancelar</button>
                </>
              ) : (
                <button onClick={() => setConvidando(true)}
                  style={{ ...pill(false), border: `1px dashed ${C.line}`, display: "flex", alignItems: "center", gap: 5 }}>
                  <UserPlus size={13} /> Convidar
                </button>
              ))}
            </div>
          )}
          {showNovaLista ? (
            <>
              <input autoFocus placeholder="nome da nova lista" value={novaLista} onChange={(e) => setNovaLista(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && criarLista()} style={inp} />
              <button onClick={criarLista} style={{ ...pill(true), padding: "8px 16px" }}>Criar</button>
              <button onClick={() => setShowNovaLista(false)} style={pill(false)}>cancelar</button>
            </>
          ) : (
            <button onClick={() => setShowNovaLista(true)} style={{ ...pill(false), border: `1px dashed ${C.line}`, display: "flex", alignItems: "center", gap: 5 }}>
              <Plus size={14} /> Nova lista
            </button>
          )}
          <div style={{ marginLeft: "auto", display: "flex", background: C.areia, borderRadius: 999, padding: 3, border: `1px solid ${C.line}` }}>
            {[["kanban", "Kanban"], ["lista", "Lista"], ["calendario", "Calendário"]].map(([k, l2]) => (
              <button key={k} onClick={() => setView(k)} style={pill(view === k)}>{l2}</button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <input placeholder="Buscar tarefa…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ ...inp, flex: "1 1 200px" }} />
          <select value={fPrio} onChange={(e) => setFPrio(Number(e.target.value))} style={inp}>
            <option value={0}>Todas as prioridades</option>
            {Object.entries(PRIOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select value={fResp} onChange={(e) => setFResp(e.target.value)} style={inp}>
            <option value="">Todos os responsáveis</option>
            {RESPONSAVEIS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          {(busca || fPrio || fResp || fTags.length > 0) && (
            <button onClick={() => { setBusca(""); setFPrio(0); setFResp(""); setFTags([]); }} style={{ ...pill(false), textDecoration: "underline" }}>limpar filtros</button>
          )}
        </div>
        {tagsDoQuadro.length > 0 && (
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 7 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: C.inkSoft, letterSpacing: 0.3 }}>ETIQUETAS</span>
            {tagsDoQuadro.map((tg) => {
              const c = corTag(tg);
              const on = fTags.includes(tg);
              return (
                <button
                  key={tg}
                  onClick={() => setFTags((prev) => (prev.includes(tg) ? prev.filter((x) => x !== tg) : [...prev, tg]))}
                  title={on ? "Remover do filtro" : "Filtrar por esta etiqueta"}
                  style={{
                    cursor: "pointer", borderRadius: 999, padding: "3px 10px", fontSize: 10.5, fontWeight: 800,
                    border: `1px solid ${on ? c.solid : c.bd}`,
                    background: on ? c.solid : c.bg,
                    color: on ? "#fff" : c.fg,
                  }}
                >
                  {tg}
                </button>
              );
            })}
            {fTags.length > 0 && (
              <button onClick={() => setFTags([])} style={{ border: "none", background: "transparent", color: C.inkSoft, fontSize: 10.5, fontWeight: 800, cursor: "pointer", textDecoration: "underline" }}>
                limpar etiquetas
              </button>
            )}
          </div>
        )}
      </Card>

      <Card>
        {view === "kanban" && <Kanban />}
        {view === "lista" && <Lista />}
        {view === "calendario" && <Calendario />}
      </Card>

      {/* editor de tarefa */}
      {editing && (
        <div onClick={() => setEditing(null)} style={{ position: "fixed", inset: 0, background: "rgba(34,19,23,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 12 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 18, width: 700, maxWidth: "100%", maxHeight: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 60px rgba(34,19,23,.3)" }}>
            <div style={{ height: 4, background: C.grad, borderRadius: 3, marginBottom: 12, flexShrink: 0 }} />
            <div style={{ overflowY: "auto", flex: 1, minHeight: 0, paddingRight: 4, marginBottom: 4 }}>
            <input value={editing.titulo} onChange={(e) => patchEditing({ titulo: e.target.value })}

              style={{ ...inp, width: "100%", fontSize: 15, fontWeight: 800, boxSizing: "border-box", marginBottom: 10 }} />
            <textarea placeholder="Descrição… (cole imagens com Ctrl+V)" value={editing.descricao || ""} onPaste={(e) => colarImagem(e, "descricao")} onChange={(e) => patchEditing({ descricao: e.target.value })}
              rows={10} style={{ ...inp, width: "100%", boxSizing: "border-box", resize: "vertical", minHeight: 220, lineHeight: 1.5, marginBottom: 12, fontWeight: 500 }} />
            {Array.from(String(editing.descricao || "").matchAll(/\[img:([^\]]+)\]/g)).map((m) => (
              <ImgColada key={m[1]} path={m[1]} />
            ))}

            {/* campos principais */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 14 }}>
              <label style={lbl}>Prioridade
                <select value={editing.prioridade} onChange={(e) => patchEditing({ prioridade: Number(e.target.value) })} style={{ ...inp, width: "100%", boxSizing: "border-box" }}>
                  {Object.entries(PRIOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
              <label style={lbl}>Status (coluna)
                <select value={editing.colunaId} onChange={(e) => patchEditing({ colunaId: e.target.value })} style={{ ...inp, width: "100%", boxSizing: "border-box" }}>
                  {board.colunas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
              <label style={lbl}>Responsável
                <select value={editing.responsavel} onChange={(e) => patchEditing({ responsavel: e.target.value })} style={{ ...inp, width: "100%", boxSizing: "border-box" }}>
                  {Array.from(new Set([...nomesEquipe, "A definir"])).map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label style={lbl}>Data de início
                <input type="date" value={editing.inicio || ""} onChange={(e) => patchEditing({ inicio: e.target.value })} style={{ ...inp, width: "100%", boxSizing: "border-box" }} />
              </label>
              <label style={lbl}>Prazo
                <input type="date" value={editing.prazo || ""} onChange={(e) => patchEditing({ prazo: e.target.value })} style={{ ...inp, width: "100%", boxSizing: "border-box" }} />
              </label>
            </div>

            {/* tags */}
            <div style={{ marginBottom: 14 }}>
              <div style={secTit}>🏷 Tags</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                {(editing.tags || []).map((tg) => {
                  const c = corTag(tg);
                  if (tagEdit?.antiga === tg) {
                    return (
                      <span key={tg} style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "6px 8px" }}>
                        <input autoFocus value={tagEdit.valor} onChange={(e) => setTagEdit({ ...tagEdit, valor: e.target.value })}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); salvarEdicaoTag(); } if (e.key === "Escape") setTagEdit(null); }}
                          style={{ ...inp, padding: "4px 8px", fontSize: 11.5, width: 130 }} />
                        <span style={{ display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
                          {PALETA_TAGS.map((h) => (
                            <button key={h} title="Escolher cor" onClick={() => definirCorTag(tg, h)}
                              style={{
                                width: 16, height: 16, borderRadius: "50%", cursor: "pointer", padding: 0,
                                background: corDoHue(h).solid,
                                border: hueDaTag(tg) === h ? `2px solid ${C.ink}` : "1px solid rgba(0,0,0,.15)",
                              }} />
                          ))}
                        </span>
                        <button onClick={salvarEdicaoTag} style={{ border: "none", background: "none", cursor: "pointer", color: C.good, fontWeight: 800, fontSize: 12 }}>ok</button>
                      </span>
                    );

                  }
                  return (
                    <span key={tg} style={{
                      display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 800,
                      color: c.fg, background: c.bg, border: `1px solid ${c.bd}`, borderRadius: 999, padding: "4px 9px",
                    }}>
                      {tg}
                      <button title="Editar tag" onClick={() => setTagEdit({ antiga: tg, valor: tg })} style={{ border: "none", background: "none", cursor: "pointer", padding: 0, color: c.fg, display: "flex" }}><Pencil size={11} /></button>
                      <button title="Remover tag" onClick={() => removerTag(tg)} style={{ border: "none", background: "none", cursor: "pointer", padding: 0, color: c.fg, fontWeight: 900 }}>×</button>
                    </span>
                  );
                })}
                {!(editing.tags || []).length && <span style={{ fontSize: 11.5, color: C.inkSoft, fontWeight: 600 }}>Nenhuma tag nesta tarefa.</span>}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <input value={novaTag} onChange={(e) => setNovaTag(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
                  placeholder="Nova tag…" list="tags-do-quadro" style={{ ...inp, flex: 1, minWidth: 140, fontWeight: 500 }} />
                <datalist id="tags-do-quadro">{tagsDoQuadro.map((tg) => <option key={tg} value={tg} />)}</datalist>
                <button onClick={() => addTag()} style={{ ...inp, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}><Plus size={13} /> Adicionar</button>
              </div>
              {tagsDoQuadro.filter((tg) => !(editing.tags || []).includes(tg)).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 8 }}>
                  {tagsDoQuadro.filter((tg) => !(editing.tags || []).includes(tg)).map((tg) => {
                    const c = corTag(tg);
                    return <button key={tg} onClick={() => addTag(tg)} style={{ fontSize: 11, fontWeight: 700, color: c.fg, background: "#fff", border: `1px dashed ${c.bd}`, borderRadius: 999, padding: "3px 9px", cursor: "pointer" }}>+ {tg}</button>;
                  })}
                </div>
              )}
            </div>

            {/* participantes */}
            <div style={{ marginBottom: 14 }}>
              <div style={secTit}><Users size={14} /> Participantes</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {nomesEquipe.map((n) => {
                  const on = (editing.participantes || []).includes(n);
                  return (
                    <button key={n} onClick={() => toggleParticipante(n)} style={{
                      padding: "5px 11px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: "pointer",
                      border: `1px solid ${on ? "#E4899A" : C.line}`, background: on ? "#FDEDEF" : "#fff",
                      color: on ? "#8F1030" : C.inkSoft,
                    }}>{on ? "✓ " : ""}{n}</button>
                  );
                })}
              </div>
            </div>

            {/* checklist */}
            <div style={{ marginBottom: 14 }}>
              <div style={secTit}>
                <CheckCircle2 size={14} /> Checklist
                {(editing.checklist || []).length > 0 && (
                  <span style={{ marginLeft: 6, fontSize: 11, color: C.inkSoft, fontWeight: 700 }}>
                    {(editing.checklist || []).filter((i) => i.feito).length}/{(editing.checklist || []).length}
                  </span>
                )}
              </div>
              {(editing.checklist || []).map((i) => (
                <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                  <input type="checkbox" checked={i.feito} onChange={() => toggleItem(i.id)} />
                  <span style={{ flex: 1, fontSize: 13, color: i.feito ? C.inkSoft : C.ink, textDecoration: i.feito ? "line-through" : "none" }}>{i.texto}</span>
                  <button onClick={() => removerItem(i.id)} style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}><Trash2 size={13} /></button>
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                <input value={novoItem} onChange={(e) => setNovoItem(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItemChecklist(); } }}
                  placeholder="Novo item do checklist…" style={{ ...inp, flex: 1, fontWeight: 500 }} />
                <button onClick={addItemChecklist} style={{ ...inp, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}><Plus size={13} /> Adicionar</button>
              </div>
            </div>

            {/* anexos */}
            <div style={{ marginBottom: 14 }}>
              <div style={secTit}><Copy size={14} /> Anexos</div>
              {(editing.anexos || []).map((a) => (
                <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                  <button onClick={() => abrirAnexo(a)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#9E1B2E", fontSize: 13, fontWeight: 700, padding: 0 }}>{a.nome}</button>
                  <span style={{ fontSize: 11, color: C.inkSoft }}>{Math.max(1, Math.round((a.tamanho || 0) / 1024))} KB</span>
                  <button onClick={() => removerAnexo(a)} style={{ marginLeft: "auto", border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}><Trash2 size={13} /></button>
                </div>
              ))}
              <label style={{ ...inp, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", marginTop: 6 }}>
                <Plus size={13} /> {subindo ? "Enviando…" : "Anexar arquivo"}
                <input type="file" style={{ display: "none" }} onChange={(e) => { void anexarArquivo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>

            {/* comentários */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ ...secTit, display: "flex", alignItems: "center", gap: 6 }}>
                <Bell size={14} /> Comentários
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "#9E1B2E", background: "#FDE8ED", border: "1px solid #F6C9D2", borderRadius: 999, padding: "1px 8px" }}>
                  {(editing.comentarios || []).length}
                </span>
              </div>

              {(editing.comentarios || []).length === 0 && (
                <div style={{ border: `1px dashed ${C.line}`, borderRadius: 12, padding: "14px 12px", textAlign: "center", fontSize: 12.5, color: C.inkSoft, marginBottom: 10 }}>
                  Nenhum comentário ainda — comece a conversa 💬
                </div>
              )}

              <div style={{ display: "grid", gap: 10, marginBottom: 12 }}>
                {(editing.comentarios || []).map((c) => {
                  const meu = (c.autor || "") === (meuNome || "Você");
                  const editandoEste = comentEditId === c.id;
                  return (
                    <div key={c.id} style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                      <div style={{
                        width: 30, height: 30, borderRadius: 999, flexShrink: 0, background: corAvatar(c.autor || ""),
                        color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
                        boxShadow: "0 2px 8px rgba(34,19,23,.16)",
                      }}>{iniciais(c.autor)}</div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          background: meu ? "#FFF6F7" : "#fff", border: `1px solid ${meu ? "#F6C9D2" : C.line}`,
                          borderRadius: 12, borderTopLeftRadius: 4, padding: "9px 12px",
                          boxShadow: "0 2px 10px rgba(34,19,23,.05)",
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{c.autor}</span>
                            <span style={{ fontSize: 11, color: C.inkSoft, fontWeight: 600 }} title={new Date(c.em).toLocaleString("pt-BR")}>
                              {tempoRelativo(c.em)}{c.editado ? " · editado" : ""}
                            </span>
                            {meu && !editandoEste && (
                              <span style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                                <button onClick={() => { setComentEditId(c.id); setComentEditTexto(c.texto); }}
                                  title="Editar" style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft, padding: 2, display: "flex" }}>
                                  <Pencil size={12} />
                                </button>
                                <button onClick={() => excluirComentario(c.id)}
                                  title="Excluir" style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft, padding: 2, display: "flex" }}>
                                  <Trash2 size={12} />
                                </button>
                              </span>
                            )}
                          </div>

                          {editandoEste ? (
                            <div style={{ marginTop: 6 }}>
                              <textarea rows={2} value={comentEditTexto} onPaste={(e) => colarImagem(e, "comentEdit")} onChange={(e) => setComentEditTexto(e.target.value)}
                                style={{ ...inp, width: "100%", boxSizing: "border-box", resize: "vertical", fontWeight: 500 }} />
                              <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", marginTop: 6 }}>
                                <button onClick={() => { setComentEditId(null); setComentEditTexto(""); }} style={{ ...inp, cursor: "pointer", fontSize: 12 }}>Cancelar</button>
                                <button onClick={salvarEdicaoComentario} style={{ ...inp, cursor: "pointer", fontSize: 12, fontWeight: 800, color: "#9E1B2E" }}>Salvar</button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: 13, color: C.ink, marginTop: 4, whiteSpace: "pre-wrap", lineHeight: 1.5, wordBreak: "break-word" }}>
                              <TextoComImagens
                                texto={c.texto}
                                render={(trecho, idx) => trecho.split(/(@[\wÀ-ÿ]+(?:\s[\wÀ-ÿ]+)?)/g).map((parte, i) =>
                                  parte.startsWith("@") && nomesEquipe.some((n) => parte.startsWith(`@${n}`))
                                    ? <strong key={`${idx}-${i}`} style={{ color: "#9E1B2E", background: "#FDE8ED", borderRadius: 6, padding: "1px 4px" }}>{parte}</strong>
                                    : <span key={`${idx}-${i}`}>{parte}</span>)}
                              />
                            </div>

                          )}
                        </div>

                        {!editandoEste && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 5 }}>
                            {Object.entries(c.reacoes || {}).map(([emoji, quem]) => {
                              const ativo = quem.includes(meuNome || "Você");
                              return (
                                <button key={emoji} onClick={() => toggleReacao(c.id, emoji)} title={quem.join(", ")}
                                  style={{
                                    display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12,
                                    background: ativo ? "#FDE8ED" : "#fff", border: `1px solid ${ativo ? "#E9909F" : C.line}`,
                                    borderRadius: 999, padding: "2px 8px", cursor: "pointer", fontWeight: 800,
                                    color: ativo ? "#9E1B2E" : C.inkSoft,
                                  }}>{emoji} {quem.length}</button>
                              );
                            })}
                            <div style={{ display: "inline-flex", gap: 2, alignItems: "center", background: C.areia, border: `1px solid ${C.line}`, borderRadius: 999, padding: "1px 5px" }}>
                              {EMOJIS.map((e) => (
                                <button key={e} onClick={() => toggleReacao(c.id, e)} title={`Reagir ${e}`}
                                  style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 12.5, lineHeight: 1, padding: "3px 2px", opacity: 0.65 }}
                                  onMouseEnter={(ev) => { ev.currentTarget.style.opacity = "1"; ev.currentTarget.style.transform = "scale(1.25)"; }}
                                  onMouseLeave={(ev) => { ev.currentTarget.style.opacity = "0.65"; ev.currentTarget.style.transform = "scale(1)"; }}
                                >{e}</button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ position: "relative", display: "flex", gap: 9, alignItems: "flex-start" }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 999, flexShrink: 0, background: corAvatar(meuNome || "Você"),
                  color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
                }}>{iniciais(meuNome || "Você")}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <textarea
                    onPaste={(e) => colarImagem(e, "comentario")}
                    value={novoComent}
                    onChange={(e) => {
                      setNovoComent(e.target.value);
                      setMentionOpen(/@[^@\s]*$/.test(e.target.value));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); enviarComentario(); }
                    }}
                    placeholder="Escreva um comentário… use @ para mencionar alguém"
                    rows={2}
                    style={{ ...inp, width: "100%", boxSizing: "border-box", resize: "vertical", fontWeight: 500 }} />
                  {mentionOpen && (
                    <div style={{ position: "absolute", left: 40, bottom: 52, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 12px 30px rgba(34,19,23,.16)", maxHeight: 180, overflowY: "auto", zIndex: 5, minWidth: 200 }}>
                      {nomesEquipe
                        .filter((n) => {
                          const termo = (novoComent.match(/@([^@\s]*)$/) || [])[1] || "";
                          return n.toLowerCase().startsWith(termo.toLowerCase());
                        })
                        .slice(0, 8)
                        .map((n) => (
                          <button key={n} onClick={() => inserirMencao(n)} style={{
                            display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", padding: "7px 12px", border: "none",
                            background: "transparent", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: C.ink,
                          }}>
                            <span style={{ width: 20, height: 20, borderRadius: 999, background: corAvatar(n), color: "#fff", fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{iniciais(n)}</span>
                            @{n}
                          </button>
                        ))}
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, gap: 8 }}>
                    <span style={{ fontSize: 10.5, color: C.inkSoft }}>Ctrl/⌘ + Enter para enviar</span>
                    <button onClick={enviarComentario} disabled={!novoComent.trim()} style={{
                      padding: "8px 16px", borderRadius: 10, border: "1px solid #F2C6CB", background: C.grad, color: C.gradInk,
                      fontWeight: 800, fontSize: 12.5, cursor: novoComent.trim() ? "pointer" : "not-allowed",
                      opacity: novoComent.trim() ? 1 : 0.5, boxShadow: "0 4px 14px rgba(214,40,57,.18)",
                    }}>Comentar</button>
                  </div>
                </div>

              </div>
            </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #F2E4E7", background: "#fff" }}>

              <button onClick={deleteTask} style={{ ...inp, cursor: "pointer", color: "#8F1030", fontWeight: 800, display: "flex", alignItems: "center", gap: 5 }}><Trash2 size={14} /> Excluir</button>
              <button onClick={() => setEditing(null)} style={{ ...inp, cursor: "pointer" }}>Cancelar</button>
              <button onClick={saveTask} style={{
                padding: "9px 20px", borderRadius: 10, border: "1px solid #F2C6CB", background: C.grad, color: C.gradInk,
                fontWeight: 800, fontSize: 13.5, cursor: "pointer", boxShadow: "0 4px 14px rgba(214,40,57,.22)",
              }}>Salvar</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}


/* ============================================================
   MÓDULO 12 — VIAGENS EM GRUPO (vagas · vendas · cadastro de clientes)
   ============================================================ */
const RESP_GRUPO = ["Alberto", ...SELLERS.map((s2) => s2.name)];
const PAGTOS = {
  reserva: { label: "Reserva (sinal)", cor: C.gold, bg: "#FEF3C7", valor: (preco) => 500 },
  parcial: { label: "Parcial (50%)", cor: "#9E1B2E", bg: "#FDEDEF", valor: (preco) => preco * 0.5 },
  quitado: { label: "Quitado", cor: "#1E8A5A", bg: "#F1F8F4", valor: (preco) => preco },
};

function seedGrupos() {
  const FIRST = ["Maria", "José", "Ana", "Carlos", "Fernanda", "Paulo", "Juliana", "Ricardo", "Camila", "Eduardo", "Patrícia", "Marcos", "Luciana", "André", "Beatriz", "Rodrigo", "Sandra", "Felipe", "Vanessa", "Gustavo", "Renata", "Diego", "Aline", "Sérgio", "Tatiane", "Bruno", "Cristiane", "Leandro", "Simone", "Vinícius"];
  const LAST = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Almeida", "Ferreira", "Ribeiro", "Martins", "Carvalho", "Gomes"];
  const clientes = (n, offset) => Array.from({ length: n }, (_, i) => {
    const k = i + offset;
    return {
      id: uid("gc"),
      nome: `${FIRST[k % FIRST.length]} ${LAST[(k * 7) % LAST.length]}`,
      contato: `(46) 99${String(100 + k * 37).slice(-3)}-${String(1000 + k * 91).slice(-4)}`,
      vendedora: SELLERS[k % SELLERS.length].name,
      pagamento: k % 5 === 0 ? "reserva" : k % 3 === 0 ? "parcial" : "quitado",
      cpf: "", nascimento: "", obs: "",
      comentarios: k === 0 ? [
        { autor: "Ana Paula", texto: "Cliente pediu quarto no térreo — mobilidade reduzida da mãe.", quando: "10/07 09:12" },
        { autor: "Alberto", texto: "Confirmado com o hotel, sem custo extra.", quando: "11/07 15:40" },
      ] : [],
    };
  });
  return [
    { id: uid("g"), nome: "Natal Luz em Gramado", destino: "Gramado/RS", saida: "2026-12-03", retorno: "2026-12-08", vagas: 40, preco: 3490, responsavel: "Ana Paula", situacao: "vendas", clientes: clientes(28, 0) },
    { id: uid("g"), nome: "Réveillon em Maceió", destino: "Maceió/AL", saida: "2026-12-28", retorno: "2027-01-03", vagas: 30, preco: 4980, responsavel: "Juliana", situacao: "vendas", clientes: clientes(27, 40) },
    { id: uid("g"), nome: "Cancún All Inclusive", destino: "Cancún/México", saida: "2026-09-12", retorno: "2026-09-19", vagas: 24, preco: 8900, responsavel: "Bruna", situacao: "vendas", clientes: clientes(24, 80) },
    { id: uid("g"), nome: "Buenos Aires — grupo de outubro", destino: "Buenos Aires/AR", saida: "2026-10-15", retorno: "2026-10-20", vagas: 20, preco: 4200, responsavel: "Camila", situacao: "planejamento", clientes: [] },
  ];
}

const fmtData = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");

function situacaoDe(g) {
  if (g.situacao === "planejamento") return { label: "Planejamento", cor: C.gold, bg: C.warnBg };
  if (g.situacao === "encerrado") return { label: "Encerrado", cor: C.inkSoft, bg: C.areia };
  const oc = g.clientes.length / g.vagas;
  if (oc >= 1) return { label: "Lotado", cor: "#1E8A5A", bg: "#F1F8F4" };
  if (oc >= 0.85) return { label: "Últimas vagas", cor: "#9E1B2E", bg: "#FDEDEF" };
  return { label: "Vendas abertas", cor: C.turquesaDark, bg: "#FDEDEF" };
}

function ViagensGrupo() {
  const [grupos, setGrupos] = useState(seedGrupos);
  const [selId, setSelId] = useState(null);
  const [draft, setDraft] = useState(null);        // edição/criação da viagem
  const [novoCli, setNovoCli] = useState(null);    // formulário de novo cliente
  const [buscaCli, setBuscaCli] = useState("");
  const [fPag, setFPag] = useState("");
  const [confirmDel, setConfirmDel] = useState(null); // id da viagem ou do cliente
  const [cliEdit, setCliEdit] = useState(null);       // ficha do cliente aberta na janela
  const [comAutor, setComAutor] = useState("Alberto");
  const [comTexto, setComTexto] = useState("");

  const grupo = grupos.find((g) => g.id === selId) || null;

  const patch = (fn) => setGrupos((gs) => gs.map((g) => (g.id === selId ? fn(structuredClone(g)) : g)));

  /* ---------- operações ---------- */
  const novaViagem = () => {
    const g = { id: uid("g"), nome: "Nova viagem em grupo", destino: "", saida: "", retorno: "", vagas: 20, preco: 0, responsavel: "Alberto", situacao: "planejamento", clientes: [] };
    setGrupos((gs) => [...gs, g]); setSelId(g.id); setConfirmDel(null);
    setDraft({ ...g });
  };
  const salvarViagem = () => {
    patch((g) => ({ ...g, ...draft, vagas: Math.max(g.clientes.length, Number(draft.vagas) || 1), preco: Number(draft.preco) || 0 }));
    setDraft(null);
  };
  const excluirViagem = () => {
    if (confirmDel !== grupo.id) { setConfirmDel(grupo.id); return; }
    setGrupos((gs) => gs.filter((g) => g.id !== grupo.id)); setSelId(null); setConfirmDel(null);
  };
  const addCliente = () => {
    if (!novoCli.nome.trim()) return;
    patch((g) => ({ ...g, clientes: [...g.clientes, { ...novoCli, id: uid("gc"), nome: novoCli.nome.trim() }] }));
    setNovoCli(null);
  };
  const delCliente = (cid) => {
    if (confirmDel !== cid) { setConfirmDel(cid); return; }
    patch((g) => ({ ...g, clientes: g.clientes.filter((c) => c.id !== cid) }));
    setConfirmDel(null);
  };
  const setPag = (cid, v) => patch((g) => ({ ...g, clientes: g.clientes.map((c) => (c.id === cid ? { ...c, pagamento: v } : c)) }));
  const salvarCliente = () => {
    patch((g) => ({ ...g, clientes: g.clientes.map((c) => (c.id === cliEdit.id ? { ...cliEdit, nome: cliEdit.nome.trim() || c.nome } : c)) }));
    setCliEdit(null); setConfirmDel(null);
  };
  const excluirClienteFicha = () => {
    if (confirmDel !== "ficha-" + cliEdit.id) { setConfirmDel("ficha-" + cliEdit.id); return; }
    patch((g) => ({ ...g, clientes: g.clientes.filter((c) => c.id !== cliEdit.id) }));
    setCliEdit(null); setConfirmDel(null);
  };
  const comentar = () => {
    const texto = comTexto.trim(); if (!texto) return;
    const novo = { autor: comAutor, texto, quando: new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) };
    patch((g) => ({ ...g, clientes: g.clientes.map((c) => (c.id === cliEdit.id ? { ...c, comentarios: [...(c.comentarios || []), novo] } : c)) }));
    setCliEdit((ce) => ({ ...ce, comentarios: [...(ce.comentarios || []), novo] }));
    setComTexto("");
  };

  /* ---------- estilos ---------- */
  const inp = { padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 13, fontWeight: 600, boxSizing: "border-box" };
  const label = { fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 5 };
  const primary = { padding: "9px 18px", borderRadius: 10, border: "1px solid #F2C6CB", background: C.grad, color: C.gradInk, fontWeight: 800, fontSize: 13, cursor: "pointer", boxShadow: "0 4px 14px rgba(214,40,57,.22)" };
  const act = { padding: "8px 14px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, color: C.ink, cursor: "pointer" };
  const iconBtn = { border: "none", background: "transparent", padding: 6, borderRadius: 8, cursor: "pointer", color: C.inkSoft, display: "inline-flex", alignItems: "center", gap: 4 };
  const th = { textAlign: "left", padding: "9px 12px", fontSize: 11, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `1px solid ${C.line}` };
  const td = { padding: "10px 12px", fontSize: 13, color: C.ink, borderBottom: `1px solid ${C.line}` };

  const receitaDe = (g) => {
    const vendida = g.clientes.length * g.preco;
    const recebida = g.clientes.reduce((a, c) => a + PAGTOS[c.pagamento].valor(g.preco), 0);
    return { potencial: g.vagas * g.preco, vendida, recebida };
  };

  /* ---------- KPIs gerais ---------- */
  const ativas = grupos.filter((g) => g.situacao !== "encerrado");
  const vagasTot = ativas.reduce((a, g) => a + g.vagas, 0);
  const vendidasTot = ativas.reduce((a, g) => a + g.clientes.length, 0);
  const recebidaTot = ativas.reduce((a, g) => a + receitaDe(g).recebida, 0);
  const vendidaTot = ativas.reduce((a, g) => a + receitaDe(g).vendida, 0);

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 16 }}>
        <Kpi label="Viagens ativas" value={num(ativas.length)} hint="grupos em venda ou planejamento" />
        <Kpi label="Vagas vendidas" value={`${num(vendidasTot)} / ${num(vagasTot)}`} hint={`ocupação ${pct(vagasTot ? vendidasTot / vagasTot : 0, 0)}`} />
        <Kpi label="Receita vendida" value={brl(vendidaTot)} hint="contratos dos grupos ativos" />
        <Kpi label="Receita recebida" value={brl(recebidaTot)} hint="sinal + parcelas + quitações" />
      </div>

      {/* catálogo de grupos */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 12, marginBottom: 14 }}>
        {grupos.map((g) => {
          const st = situacaoDe(g);
          const oc = g.vagas ? g.clientes.length / g.vagas : 0;
          const ativo = selId === g.id;
          return (
            <button key={g.id} onClick={() => { setSelId(g.id); setDraft(null); setNovoCli(null); setConfirmDel(null); setBuscaCli(""); setFPag(""); }}
              style={{
                textAlign: "left", background: ativo ? "#FFF7F6" : "#fff",
                border: ativo ? "2px solid #E4899A" : `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px",
                cursor: "pointer", boxShadow: ativo ? "0 6px 18px rgba(214,40,57,.14)" : "0 1px 3px rgba(38,24,28,.05)",
                transition: "box-shadow .15s, border-color .15s",
              }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.3 }}>{g.nome}</div>
                <span style={{ fontSize: 9.5, fontWeight: 800, color: st.cor, background: st.bg, padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" }}>{st.label.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: 12, color: C.inkSoft, margin: "4px 0 10px" }}>
                {g.destino || "destino a definir"} · {fmtData(g.saida)} → {fmtData(g.retorno)} · {brl(g.preco)}/pessoa
              </div>
              <div style={{ height: 8, background: C.areia, borderRadius: 5, overflow: "hidden" }}>
                <div style={{ width: `${Math.min(1, oc) * 100}%`, height: "100%", borderRadius: 5, background: oc >= 1 ? C.good : C.grad }} />
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: C.inkSoft, marginTop: 5 }}>
                {num(g.clientes.length)} de {num(g.vagas)} vagas · {num(Math.max(0, g.vagas - g.clientes.length))} disponíveis
              </div>
            </button>
          );
        })}
        <button onClick={novaViagem} style={{
          border: `1px dashed ${C.line}`, borderRadius: 14, padding: 16, background: "transparent",
          color: C.inkSoft, fontSize: 13, fontWeight: 700, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 120,
        }}><Plus size={16} /> Nova viagem em grupo</button>
      </div>

      {/* detalhe do grupo */}
      {grupo && (() => {
        const st = situacaoDe(grupo);
        const rec = receitaDe(grupo);
        const disponiveis = Math.max(0, grupo.vagas - grupo.clientes.length);
        const lotado = disponiveis === 0 && grupo.situacao === "vendas";
        const clientesVisiveis = grupo.clientes.filter((c) => {
          if (fPag && c.pagamento !== fPag) return false;
          if (buscaCli && !(c.nome + " " + c.contato).toLowerCase().includes(buscaCli.toLowerCase())) return false;
          return true;
        });
        return (
          <Card>
            {/* cabeçalho */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <SectionTitle sub={`${grupo.destino || "destino a definir"} · ${fmtData(grupo.saida)} → ${fmtData(grupo.retorno)} · ${brl(grupo.preco)}/pessoa · responsável: ${grupo.responsavel}`}>
                {grupo.nome} <span style={{ fontSize: 10, fontWeight: 800, color: st.cor, background: st.bg, padding: "3px 10px", borderRadius: 999, marginLeft: 8, verticalAlign: "middle" }}>{st.label.toUpperCase()}</span>
              </SectionTitle>
              <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                <button title="Editar viagem" onClick={() => { setDraft({ ...grupo }); setConfirmDel(null); }} style={iconBtn}
                  onMouseEnter={(e) => { e.currentTarget.style.background = C.areia; e.currentTarget.style.color = C.ink; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = C.inkSoft; }}>
                  <Pencil size={15} />
                </button>
                <button title={confirmDel === grupo.id ? "Clique novamente para confirmar" : "Excluir viagem"} onClick={excluirViagem}
                  style={{ ...iconBtn, ...(confirmDel === grupo.id ? { background: "#FDE8ED", color: "#8F1030" } : {}) }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "#FDE8ED"; e.currentTarget.style.color = "#8F1030"; }}
                  onMouseLeave={(e) => { if (confirmDel !== grupo.id) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = C.inkSoft; } }}>
                  <Trash2 size={15} />{confirmDel === grupo.id && <span style={{ fontSize: 10, fontWeight: 800 }}>confirmar</span>}
                </button>
              </div>
            </div>

            {/* edição da viagem */}
            {draft && (
              <div style={{ border: `1px dashed ${C.line}`, borderRadius: 12, padding: 14, background: C.areia, margin: "8px 0 14px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
                  <div style={{ gridColumn: "1 / -1" }}><span style={label}>Nome da viagem</span>
                    <input value={draft.nome} onChange={(e) => setDraft({ ...draft, nome: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Destino</span>
                    <input value={draft.destino} onChange={(e) => setDraft({ ...draft, destino: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Saída</span>
                    <input type="date" value={draft.saida} onChange={(e) => setDraft({ ...draft, saida: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Retorno</span>
                    <input type="date" value={draft.retorno} onChange={(e) => setDraft({ ...draft, retorno: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Vagas</span>
                    <input type="number" min={1} value={draft.vagas} onChange={(e) => setDraft({ ...draft, vagas: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Preço por pessoa (R$)</span>
                    <input type="number" min={0} value={draft.preco} onChange={(e) => setDraft({ ...draft, preco: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Responsável</span>
                    <select value={draft.responsavel} onChange={(e) => setDraft({ ...draft, responsavel: e.target.value })} style={{ ...inp, width: "100%" }}>
                      {RESP_GRUPO.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select></div>
                  <div><span style={label}>Situação</span>
                    <select value={draft.situacao} onChange={(e) => setDraft({ ...draft, situacao: e.target.value })} style={{ ...inp, width: "100%" }}>
                      <option value="planejamento">Planejamento</option>
                      <option value="vendas">Vendas abertas</option>
                      <option value="encerrado">Encerrado</option>
                    </select></div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
                  <button onClick={() => setDraft(null)} style={act}>Cancelar</button>
                  <button onClick={salvarViagem} style={primary}>Salvar viagem</button>
                </div>
                <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 8 }}>
                  As vagas não podem ficar abaixo do nº de clientes já cadastrados ({grupo.clientes.length}).
                </div>
              </div>
            )}

            {/* vagas + receita */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, margin: "10px 0 16px" }}>
              {[
                ["Vagas vendidas", `${num(grupo.clientes.length)} / ${num(grupo.vagas)}`, `${num(disponiveis)} disponíveis`],
                ["Ocupação", pct(grupo.vagas ? grupo.clientes.length / grupo.vagas : 0, 0), null],
                ["Receita potencial", brl(rec.potencial), "vagas × preço"],
                ["Receita vendida", brl(rec.vendida), "clientes cadastrados"],
                ["Receita recebida", brl(rec.recebida), "conforme pagamentos"],
              ].map(([l2, v2, h2]) => (
                <div key={l2} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "11px 13px", background: "#fff" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.04em" }}>{l2}</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, margin: "3px 0 1px" }}>{v2}</div>
                  {h2 && <div style={{ fontSize: 11, color: C.inkSoft }}>{h2}</div>}
                </div>
              ))}
            </div>

            {lotado && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", background: "#F1F8F4", border: "1px solid #BFE0CD", color: "#166B46", borderRadius: 12, padding: "11px 14px", fontSize: 13, fontWeight: 700, marginBottom: 14 }}>
                <CheckCircle2 size={17} /> Grupo lotado — todas as {num(grupo.vagas)} vagas vendidas. Considere abrir lista de espera ou um novo grupo.
              </div>
            )}
            {!lotado && disponiveis > 0 && grupo.clientes.length / grupo.vagas >= 0.85 && grupo.situacao === "vendas" && (
              <WarnBanner><strong>Últimas {num(disponiveis)} vagas.</strong> Bom momento para campanha de urgência com as consultoras e nos canais.</WarnBanner>
            )}

            {/* cadastro de clientes */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Clientes cadastrados · {num(grupo.clientes.length)}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input placeholder="Buscar cliente…" value={buscaCli} onChange={(e) => setBuscaCli(e.target.value)} style={{ ...inp, padding: "7px 11px" }} />
                <select value={fPag} onChange={(e) => setFPag(e.target.value)} style={{ ...inp, padding: "7px 11px" }}>
                  <option value="">Todos os pagamentos</option>
                  {Object.entries(PAGTOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <button disabled={disponiveis === 0} onClick={() => setNovoCli({ nome: "", contato: "", vendedora: SELLERS[0].name, pagamento: "reserva", cpf: "", nascimento: "", obs: "", comentarios: [] })}
                  style={{ ...primary, opacity: disponiveis === 0 ? 0.5 : 1, display: "inline-flex", alignItems: "center", gap: 6 }}
                  title={disponiveis === 0 ? "Sem vagas disponíveis" : "Cadastrar cliente"}>
                  <UserPlus size={14} /> Cadastrar cliente
                </button>
              </div>
            </div>

            {novoCli && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", border: `1px dashed ${C.line}`, borderRadius: 12, padding: 12, background: C.areia, marginBottom: 12 }}>
                <div style={{ flex: "2 1 180px" }}><span style={label}>Nome completo</span>
                  <input autoFocus value={novoCli.nome} onChange={(e) => setNovoCli({ ...novoCli, nome: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                <div style={{ flex: "1 1 140px" }}><span style={label}>Contato (WhatsApp)</span>
                  <input value={novoCli.contato} onChange={(e) => setNovoCli({ ...novoCli, contato: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                <div style={{ flex: "1 1 130px" }}><span style={label}>Vendedora</span>
                  <select value={novoCli.vendedora} onChange={(e) => setNovoCli({ ...novoCli, vendedora: e.target.value })} style={{ ...inp, width: "100%" }}>
                    {SELLERS.map((s2) => <option key={s2.id} value={s2.name}>{s2.name}</option>)}
                  </select></div>
                <div style={{ flex: "1 1 130px" }}><span style={label}>Pagamento</span>
                  <select value={novoCli.pagamento} onChange={(e) => setNovoCli({ ...novoCli, pagamento: e.target.value })} style={{ ...inp, width: "100%" }}>
                    {Object.entries(PAGTOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select></div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setNovoCli(null)} style={act}>Cancelar</button>
                  <button onClick={addCliente} style={primary}>Salvar</button>
                </div>
              </div>
            )}

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
                <thead><tr><th style={th}>#</th><th style={th}>Cliente</th><th style={th}>Contato</th><th style={th}>Vendedora</th><th style={th}>Pagamento</th><th style={th}>Recebido</th><th style={th} /></tr></thead>
                <tbody>
                  {clientesVisiveis.map((c, i) => (
                    <tr key={c.id} onClick={() => { setCliEdit(structuredClone(c)); setConfirmDel(null); setComTexto(""); }} style={{ cursor: "pointer" }}>
                      <td style={{ ...td, color: C.inkSoft, fontWeight: 700 }}>{i + 1}</td>
                      <td style={{ ...td, fontWeight: 700 }}>{c.nome}</td>
                      <td style={td}>{c.contato || "—"}</td>
                      <td style={td}>{c.vendedora}</td>
                      <td style={td}>
                        <select value={c.pagamento} onClick={(e) => e.stopPropagation()} onChange={(e) => setPag(c.id, e.target.value)}
                          style={{ padding: "5px 9px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 11.5, fontWeight: 800, color: PAGTOS[c.pagamento].cor, background: PAGTOS[c.pagamento].bg }}>
                          {Object.entries(PAGTOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                      </td>
                      <td style={{ ...td, fontWeight: 700 }}>{brl(PAGTOS[c.pagamento].valor(grupo.preco))}</td>
                      <td style={{ ...td, textAlign: "right" }}>
                        <button title={confirmDel === c.id ? "Clique novamente para confirmar" : "Remover cliente"} onClick={(e) => { e.stopPropagation(); delCliente(c.id); }}
                          style={{ ...iconBtn, padding: 4, ...(confirmDel === c.id ? { background: "#FDE8ED", color: "#8F1030" } : {}) }}>
                          <Trash2 size={14} />{confirmDel === c.id && <span style={{ fontSize: 10, fontWeight: 800 }}>confirmar</span>}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!clientesVisiveis.length && (
                    <tr><td style={{ ...td, color: C.inkSoft }} colSpan={7}>
                      {grupo.clientes.length ? "Nenhum cliente com os filtros atuais." : "Nenhum cliente cadastrado ainda — use \u201CCadastrar cliente\u201D acima."}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 12, fontSize: 12, color: C.inkSoft }}>
              Clique num cliente para abrir a ficha completa com comentários. Reserva = sinal de R$ 500 · Parcial = 50% do valor · Quitado = valor cheio. Alterações valem para esta sessão
              (a gravação permanente entra com o servidor da integração Kommo).
            </div>
          </Card>
        );
      })()}

      {grupo && cliEdit && (
        <div onClick={() => setCliEdit(null)} style={{ position: "fixed", inset: 0, background: "rgba(34,19,23,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 22, width: 780, maxWidth: "100%", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 24px 60px rgba(34,19,23,.3)" }}>
            <div style={{ height: 4, background: C.grad, borderRadius: 3, marginBottom: 14 }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>
                Ficha do cliente <span style={{ color: C.inkSoft, fontWeight: 600 }}>· {grupo.nome}</span>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: PAGTOS[cliEdit.pagamento].cor, background: PAGTOS[cliEdit.pagamento].bg, padding: "4px 12px", borderRadius: 999 }}>
                {PAGTOS[cliEdit.pagamento].label.toUpperCase()} · {brl(PAGTOS[cliEdit.pagamento].valor(grupo.preco))}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18 }}>
              {/* dados do cliente */}
              <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
                <div><span style={label}>Nome completo</span>
                  <input value={cliEdit.nome} onChange={(e) => setCliEdit({ ...cliEdit, nome: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div><span style={label}>Contato (WhatsApp)</span>
                    <input value={cliEdit.contato} onChange={(e) => setCliEdit({ ...cliEdit, contato: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>CPF</span>
                    <input value={cliEdit.cpf || ""} placeholder="000.000.000-00" onChange={(e) => setCliEdit({ ...cliEdit, cpf: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Nascimento</span>
                    <input type="date" value={cliEdit.nascimento || ""} onChange={(e) => setCliEdit({ ...cliEdit, nascimento: e.target.value })} style={{ ...inp, width: "100%" }} /></div>
                  <div><span style={label}>Vendedora</span>
                    <select value={cliEdit.vendedora} onChange={(e) => setCliEdit({ ...cliEdit, vendedora: e.target.value })} style={{ ...inp, width: "100%" }}>
                      {SELLERS.map((s2) => <option key={s2.id} value={s2.name}>{s2.name}</option>)}
                    </select></div>
                </div>
                <div><span style={label}>Pagamento</span>
                  <select value={cliEdit.pagamento} onChange={(e) => setCliEdit({ ...cliEdit, pagamento: e.target.value })} style={{ ...inp, width: "100%" }}>
                    {Object.entries(PAGTOS).map(([k, v]) => <option key={k} value={k}>{v.label} — {brl(v.valor(grupo.preco))}</option>)}
                  </select></div>
                <div><span style={label}>Observações</span>
                  <textarea rows={3} value={cliEdit.obs || ""} placeholder="Preferências, restrições, documentos pendentes…"
                    onChange={(e) => setCliEdit({ ...cliEdit, obs: e.target.value })} style={{ ...inp, width: "100%", resize: "vertical", fontWeight: 500 }} /></div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button onClick={excluirClienteFicha}
                    style={{ ...act, color: "#8F1030", borderColor: confirmDel === "ficha-" + cliEdit.id ? "#8F1030" : C.line, background: confirmDel === "ficha-" + cliEdit.id ? "#FDE8ED" : "#fff", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Trash2 size={13} /> {confirmDel === "ficha-" + cliEdit.id ? "Confirmar exclusão" : "Excluir"}
                  </button>
                  <button onClick={() => setCliEdit(null)} style={act}>Cancelar</button>
                  <button onClick={salvarCliente} style={primary}>Salvar</button>
                </div>
              </div>

              {/* comentários */}
              <div style={{ display: "flex", flexDirection: "column", border: `1px solid ${C.line}`, borderRadius: 14, background: C.areia, padding: 14, minHeight: 340 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: C.inkSoft, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>
                  Comentários · {(cliEdit.comentarios || []).length}
                </div>
                <div style={{ flex: 1, overflowY: "auto", marginBottom: 10 }}>
                  {(cliEdit.comentarios || []).length === 0 && (
                    <div style={{ fontSize: 12.5, color: C.inkSoft, padding: "10px 2px" }}>Sem comentários ainda — registre o primeiro abaixo.</div>
                  )}
                  {(cliEdit.comentarios || []).map((cm, i) => (
                    <div key={i} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 11, padding: "9px 12px", marginBottom: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: "#9E1B2E" }}>{cm.autor}</span>
                        <span style={{ fontSize: 10.5, color: C.inkSoft, fontWeight: 700 }}>{cm.quando}</span>
                      </div>
                      <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.55, marginTop: 3 }}>{cm.texto}</div>
                    </div>
                  ))}
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <select value={comAutor} onChange={(e) => setComAutor(e.target.value)} style={{ ...inp, padding: "7px 11px" }}>
                    {RESP_GRUPO.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <textarea rows={2} value={comTexto} placeholder="Escreva um comentário…"
                    onChange={(e) => setComTexto(e.target.value)} style={{ ...inp, width: "100%", resize: "vertical", fontWeight: 500 }} />
                  <button onClick={comentar} disabled={!comTexto.trim()} style={{ ...primary, opacity: comTexto.trim() ? 1 : 0.5, justifySelf: "end" }}>
                    Comentar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {!grupo && (
        <Card>
          <div style={{ fontSize: 13, color: C.inkSoft, textAlign: "center", padding: "18px 0" }}>
            Selecione uma viagem acima para gerenciar vagas, vendas e o cadastro de clientes — ou crie uma nova.
          </div>
        </Card>
      )}
    </div>
  );
}

/* ============================================================
   MARKETING & ANÚNCIOS — Reportei (Meta Ads) × Kommo (origem "Anúncios")
   ============================================================ */
const ORIGEM_ADS = "Anúncios";
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ADS_CACHE = new Map();
function useReporteiAds(ranges) {
  const load = useServerFn(getReporteiAds);
  const sig = ranges.map((r) => `${r.key}|${r.start}|${r.end}`).join(",");
  const [st, setSt] = useState({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    const falta = ranges.filter((r) => !ADS_CACHE.has(`${r.start}|${r.end}`));
    const montar = () => Object.fromEntries(ranges.map((r) => [r.key, ADS_CACHE.get(`${r.start}|${r.end}`) ?? null]));
    if (!falta.length) { setSt({ data: montar(), error: null }); return; }
    setSt((s) => ({ data: s.data, error: null }));
    load({ data: { ranges: falta } })
      .then((res) => {
        for (const r of falta) ADS_CACHE.set(`${r.start}|${r.end}`, res[r.key] ?? null);
        if (alive) setSt({ data: montar(), error: null });
      })
      .catch((e) => { if (alive) setSt({ data: null, error: e?.message || "Falha ao consultar o Reportei" }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, load]);
  return st;
}

function cruzarAds(a, b) {
  const leads = ALL_LEADS.filter((l) => l.origem === ORIGEM_ADS && l.created_at >= a && l.created_at <= b);
  const vendas = ALL_LEADS.filter((l) => l.origem === ORIGEM_ADS && l.won_at && l.won_at >= a && l.won_at <= b);
  const fatTotal = ALL_LEADS.filter((l) => l.won_at && l.won_at >= a && l.won_at <= b).reduce((x, l) => x + (l.price || 0), 0);
  return { leads: leads.length, vendas: vendas.length, faturamento: vendas.reduce((x, l) => x + (l.price || 0), 0), fatTotal };
}

const div0 = (a, b) => (b ? a / b : null);
const brlOu = (v) => (v == null ? "—" : brl(v));
const roasTxt = (v) => (v == null ? "—" : `${v.toFixed(1).replace(".", ",")}x`);

function AdsResumo({ period }) {
  const [a, b] = periodRange(period);
  const { data, error } = useReporteiAds([{ key: "p", start: ymd(a), end: ymd(b) }]);
  const ads = data?.p;
  const cx = useMemo(() => cruzarAds(a, b), [period]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card style={{ marginTop: 14 }}>
      <SectionTitle sub="Investimento no Meta Ads (via Reportei) cruzado com os leads de origem Anúncios no Kommo">
        Retorno dos anúncios
      </SectionTitle>
      {error ? (
        <div style={{ fontSize: 13, color: C.lost }}>Não foi possível consultar o Reportei: {error}</div>
      ) : !ads ? (
        <div style={{ fontSize: 13, color: C.inkSoft }}>Carregando dados do Reportei…</div>
      ) : (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <Kpi label="Investimento" value={brl(ads.spend)} hint="Meta Ads" />
          <Kpi label="Conversas iniciadas" value={num(ads.conversas)} hint={`${brlOu(div0(ads.spend, ads.conversas))} por conversa`} />
          <Kpi label="Custo por venda" value={brlOu(div0(ads.spend, cx.vendas))} hint={`${num(cx.vendas)} vendas de Anúncios`} />
          <Kpi label="Retorno (ROAS)" value={roasTxt(div0(cx.faturamento, ads.spend))} hint={`${brl(cx.faturamento)} vendidos`} />
          <Kpi label="Investimento / faturamento" value={cx.fatTotal ? pct(ads.spend / cx.fatTotal) : "—"} hint="sobre o faturamento total" />
        </div>
      )}
    </Card>
  );
}

function MarketingModule({ period }) {
  const meses = overviewPeriods();
  const ranges = meses.map((p) => { const [a, b] = periodRange(p.key); return { key: p.key, start: ymd(a), end: ymd(b) }; });
  const [pa, pb] = periodRange(period);
  const atual = { key: "__atual", start: ymd(pa), end: ymd(pb) };
  const { data, error } = useReporteiAds([...ranges, atual]);
  const ads = data?.__atual;
  const cx = useMemo(() => cruzarAds(pa, pb), [period]); // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = useMemo(() => meses.map((p) => {
    const [a, b] = periodRange(p.key);
    const c = cruzarAds(a, b);
    const g = data?.[p.key];
    return { mes: `${p.curto}/${p.key.slice(2, 4)}`, ...c, spend: g?.spend ?? null, conversas: g?.conversas ?? null,
      roas: g ? div0(c.faturamento, g.spend) : null };
  }), [data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Card><div style={{ fontSize: 13, color: C.lost, padding: 10 }}>Não foi possível consultar o Reportei: {error}</div></Card>;
  if (!data) return <Card><div style={{ fontSize: 13, color: C.inkSoft, padding: 10, textAlign: "center" }}>Carregando dados do Reportei…</div></Card>;

  const th = { textAlign: "right", padding: "8px 10px", fontSize: 11, color: C.inkSoft, fontWeight: 600, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };
  const td = { textAlign: "right", padding: "8px 10px", fontSize: 13, color: C.ink, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };
  return (
    <div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 14 }}>
        <Kpi label="Investimento" value={brl(ads?.spend || 0)} hint="Meta Ads no período" />
        <Kpi label="Impressões" value={num(ads?.impressions || 0)} hint={`CPM ${brlOu(div0((ads?.spend || 0) * 1000, ads?.impressions))}`} />
        <Kpi label="Cliques no link" value={num(ads?.linkClicks || 0)} hint={`${brlOu(div0(ads?.spend || 0, ads?.linkClicks))} por clique`} />
        <Kpi label="Conversas iniciadas" value={num(ads?.conversas || 0)} hint={`${brlOu(div0(ads?.spend || 0, ads?.conversas))} por conversa`} />
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 14 }}>
        <Kpi label="Leads de Anúncios (Kommo)" value={num(cx.leads)} hint={`${brlOu(div0(ads?.spend || 0, cx.leads))} por lead`} />
        <Kpi label="Vendas de Anúncios" value={num(cx.vendas)} hint={`${brlOu(div0(ads?.spend || 0, cx.vendas))} por venda`} />
        <Kpi label="Faturamento de Anúncios" value={brl(cx.faturamento)} hint={cx.fatTotal ? `${pct(cx.faturamento / cx.fatTotal)} do total` : undefined} />
        <Kpi label="Retorno (ROAS)" value={roasTxt(div0(cx.faturamento, ads?.spend))} hint="faturamento ÷ investimento" />
      </div>

      <Card>
        <SectionTitle sub="Investimento x faturamento gerado pelos leads de origem Anúncios, mês a mês">Investimento e retorno por mês</SectionTitle>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={linhas} margin={{ top: 10, right: 8, left: 10, bottom: 0 }}>
            <CartesianGrid stroke={C.line} vertical={false} />
            <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.inkSoft }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: C.inkSoft }} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
            <Tooltip formatter={(v, n) => [brl(v), n === "spend" ? "Investimento" : "Faturamento de Anúncios"]} />
            <Bar dataKey="spend" fill="#D98A94" radius={[6, 6, 0, 0]} />
            <Bar dataKey="faturamento" fill="#9E1B2F" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <SectionTitle sub="Meta Ads (Reportei) cruzado com o Kommo">Detalhe mensal</SectionTitle>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={{ ...th, textAlign: "left" }}>Mês</th><th style={th}>Investimento</th><th style={th}>Conversas</th>
              <th style={th}>Leads Anúncios</th><th style={th}>Custo/lead</th><th style={th}>Vendas</th><th style={th}>Custo/venda</th>
              <th style={th}>Faturamento</th><th style={th}>ROAS</th>
            </tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.mes}>
                  <td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{l.mes}</td>
                  <td style={td}>{brlOu(l.spend)}</td><td style={td}>{l.conversas == null ? "—" : num(l.conversas)}</td>
                  <td style={td}>{num(l.leads)}</td><td style={td}>{brlOu(l.spend == null ? null : div0(l.spend, l.leads))}</td>
                  <td style={td}>{num(l.vendas)}</td><td style={td}>{brlOu(l.spend == null ? null : div0(l.spend, l.vendas))}</td>
                  <td style={td}>{brl(l.faturamento)}</td><td style={td}>{roasTxt(l.roas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.5, marginTop: 10 }}>
          Leads e vendas contam apenas os cards com Origem = Anúncios no Kommo. Como a origem só é obrigatória a partir da 1ª Proposta,
          o custo por lead tende a parecer maior até o preenchimento ficar completo. Meses antes de junho/2026 não têm a conta de anúncios ligada no Reportei.
        </div>
      </Card>
    </div>
  );
}

/* ============================================================
   APP
   ============================================================ */
const ROLE_LABEL = { super_admin: "Super Admin", admin: "Administrador", gestor: "Gestor", vendedor: "Vendedor" };

const ANALYTIC_MODULES = ["overview", "funnel", "sellers", "leads", "loss", "goals", "okrs", "marketing"];

export default function GestaoComercialMarmaris() {
  const [collapsed, setCollapsed] = useState(false);
  const [active, setActive] = useState("overview");
  const [period, setPeriod] = useState("all");
  const [year, setYear] = useState(new Date().getFullYear());
  setSelectedYear(year);
  const [sellerId, setSellerId] = useState(0);
  const navigate = useNavigate();
  const { profile, role, permissions, loading, can } = useAuthProfile();

  // ---- dados reais do Kommo ----
  const loadKommo = useServerFn(getKommoDashboard);
  const [kommo, setKommo] = useState({ ready: false, error: null });

  const visibleModules = useMemo(() => {
    if (loading || permissions.length === 0) return MODULES;
    const known = new Set(permissions.map((p) => p.module_key));
    return MODULES.filter((m) =>
      m.key === "kommo" ? (can("kommo_ajustes", "view") || can("kommo_automacoes", "view"))
        : known.has(m.key) ? can(m.key, "view") : true
    );
  }, [loading, permissions, can]);

  // só carrega os dados analíticos do Kommo depois de saber as permissões
  // e apenas se o usuário tiver acesso a algum módulo analítico
  const precisaKommo = !loading && visibleModules.some((m) => ANALYTIC_MODULES.includes(m.key));
  useEffect(() => {
    if (!precisaKommo) return;
    let alive = true;
    loadKommo()
      .then((d) => { if (!alive) return; applyKommoData(d); setKommo({ ready: true, error: null }); })
      .catch((e) => { if (alive) setKommo({ ready: false, error: e?.message || "Falha ao carregar dados do Kommo" }); });
    return () => { alive = false; };
  }, [loadKommo, precisaKommo]);

  useEffect(() => {
    if (loading) return;
    if (!visibleModules.some((m) => m.key === active) && visibleModules.length > 0) {
      setActive(visibleModules[0].key);
    }
  }, [loading, visibleModules, active]);

  const podeVerAtivo = !loading && visibleModules.some((m) => m.key === active || (active.startsWith("fin_") && m.key === "financeiro"));

  async function handleSignOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const title = MODULES.find((m) => m.key === active)?.label || "";
  const isMobile = useIsNarrow(900);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { if (!isMobile) setDrawer(false); }, [isMobile]);

  const selectModule = (k) => { setActive(k); if (isMobile) setDrawer(false); };

  // clicar numa notificação leva ao módulo de origem (e abre o item, quando houver)
  useEffect(() => {
    const ir = (e) => {
      const { module, refId } = e.detail || {};
      if (!module) return;
      if (module === "kommo_ajustes" || module === "kommo_automacoes") {
        window.__kommoTab = module === "kommo_automacoes" ? "automacoes" : "ajustes";
        setActive("kommo");
      } else setActive(module);
      setDrawer(false);
      if (refId) {
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent("marmaris:abrir-item", { detail: { module, refId } }));
        }, 350);
      }
    };
    window.addEventListener("marmaris:ir", ir);
    return () => window.removeEventListener("marmaris:ir", ir);
  }, []);

  return (
    <div className="gcm-root" style={{
      display: "flex", minHeight: "100vh", background: C.areia,
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
    }}>
      <Sidebar collapsed={isMobile ? false : collapsed} setCollapsed={setCollapsed} active={active} setActive={selectModule}
          modules={visibleModules} profile={profile} roleLabel={ROLE_LABEL[role] || ""} onSignOut={handleSignOut}
          isMobile={isMobile} open={drawer} />
      {isMobile && drawer && (
        <div onClick={() => setDrawer(false)} style={{ position: "fixed", inset: 0, background: "rgba(34,19,23,.45)", zIndex: 55 }} />
      )}
      <main style={{ flex: 1, minWidth: 0 }}>
        <div style={{ height: 4, background: "linear-gradient(90deg, #FBEAE7, #D62839 55%, #9E1B2E)" }} />
        {!(active === "conteudo" && !isMobile) && (
          <Header year={year} setYear={(y) => { setSelectedYear(y); setYear(y); setPeriod("all"); }} period={period} setPeriod={setPeriod} sellerId={sellerId} setSellerId={setSellerId} title={title} hideLossExcluded={active === "loss"}
            profile={profile} isAdmin={role === "admin" || role === "super_admin"}
            isMobile={isMobile} onMenu={() => setDrawer(true)}
            showFilters={active !== "tasks" && active !== "chat" && active !== "org" && active !== "sellers" && active !== "grupos" && active !== "settings" && active !== "kommo" && active !== "conteudo" && active !== "maturidade" && active !== "tempo_etapas" && active !== "financeiro" && !active.startsWith("fin_")} />
        )}
        <div style={{ padding: isMobile ? "14px 14px 40px" : "22px 28px 40px", maxWidth: "100%", margin: "0 auto" }}>
          {!podeVerAtivo ? (
            <Card>
              <div style={{ padding: "26px 4px", textAlign: "center", fontSize: 14, color: C.inkSoft }}>Carregando…</div>
            </Card>
          ) : (<>


          {ANALYTIC_MODULES.includes(active) && !kommo.ready && (
            <Card>
              <div style={{ padding: "26px 4px", textAlign: "center", fontSize: 14, color: kommo.error ? C.lost : C.inkSoft }}>
                {kommo.error
                  ? `Não foi possível carregar os dados do Kommo: ${kommo.error}`
                  : "Carregando dados sincronizados do Kommo..."}
              </div>
            </Card>
          )}
          {kommo.ready && active === "overview" && <Overview key={year} period={period} sellerId={sellerId} />}
          {kommo.ready && active === "funnel" && <Funnel key={year} period={period} sellerId={sellerId} />}
          {kommo.ready && active === "sellers" && <VendasModule key={year} />}
          {kommo.ready && active === "leads" && <LeadsOrigins key={year} period={period} sellerId={sellerId} />}
          {kommo.ready && active === "loss" && <LossReasons key={year} period={period} sellerId={sellerId} />}
          {kommo.ready && active === "goals" && (sellerId !== 0
            ? <div>
                <WarnBanner>O módulo Metas mostra a equipe completa — o filtro individual não se aplica aqui.</WarnBanner>
                <Goals key={year} period={period} />
              </div>
            : <Goals key={year} period={period} />
          )}
          {kommo.ready && active === "okrs" && <OKRsModule />}
          {kommo.ready && active === "marketing" && <MarketingModule key={year} period={period} />}
          {active === "tasks" && <TasksModule />}
          {active === "chat" && <ChatInterno />}
          {active === "conteudo" && <Conteudo />}
          {active === "programa_pontos" && profile?.id && <ProgramaPontos userId={profile.id} />}
          {active === "maturidade" && <Maturidade />}
          {(active === "financeiro" || active.startsWith("fin_")) && <GestaoFinanceira view={active === "financeiro" ? "dashboard" : active.slice(4)} />}
          {active === "tempo_etapas" && <TempoEtapas />}
          {active === "grupos" && <ViagensGrupo />}
          {active === "org" && <Organograma period={CURRENT_MONTH_KEY()} />}
          
          {active === "kommo" && <KommoHub can={can} />}
          {active === "settings" && <Configuracoes />}
          </>)}
        </div>
      </main>
    </div>
  );
}