import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import {
  Clapperboard, Film, Images, Image as ImageIcon, CircleDot, CheckCircle2, Clock,
  Plus, Trash2, Upload, X, LayoutGrid, List as ListIcon, MessageSquare, Pencil,
  ChevronDown, ChevronRight, ChevronLeft, CalendarPlus, Columns3,
  ChevronsUp, ChevronsDown, Minus, Pin, Square, CheckSquare,
} from "lucide-react";

type ChecklistItem = { t: string; d: boolean };

const C = {
  vinho: "#9E1B2E",
  vermelho: "#D62839",
  areia: "#FAF7F5",
  borda: "#EFE3E1",
  texto: "#221317",
  suave: "#7B6B6F",
};

type Pessoa = { id: string; full_name: string };

/** Extrai os usuários mencionados com "@" dentro de um texto. */
function extrairMencoes(texto: string, pessoas: Pessoa[]): Pessoa[] {
  const t = (texto || "").toLowerCase();
  return pessoas.filter((p) => {
    const nomeCompleto = (p.full_name || "").trim().toLowerCase();
    if (!nomeCompleto) return false;
    const primeiro = nomeCompleto.split(" ")[0]!;
    return t.includes(`@${nomeCompleto}`) || new RegExp(`@${primeiro}\\b`, "i").test(t);
  });
}

/** Campo de texto com digitação local, salvamento automático e menções com "@". */
function CampoTexto({
  id, value, onSave, multiline, rows, style, placeholder, pessoas = [], salvarAoDigitar = true, onEnter,
}: {
  id: string;
  value: string;
  onSave: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  style?: React.CSSProperties;
  placeholder?: string;
  pessoas?: Pessoa[];
  salvarAoDigitar?: boolean;
  onEnter?: (v: string) => void;
}) {
  const [texto, setTexto] = useState(value);
  const [busca, setBusca] = useState<string | null>(null);
  const [destaque, setDestaque] = useState(0);
  const ref = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const timer = useRef<number | null>(null);
  const salvar = useRef(onSave);
  salvar.current = onSave;

  useEffect(() => { setTexto(value); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const sugestoes = busca === null ? [] : pessoas
    .filter((p) => p.full_name.toLowerCase().includes(busca.toLowerCase()))
    .slice(0, 6);

  const detectar = (el: HTMLTextAreaElement | HTMLInputElement) => {
    const caret = el.selectionStart ?? el.value.length;
    const antes = el.value.slice(0, caret);
    const m = /@([\p{L}\s]{0,24})$/u.exec(antes);
    setBusca(m ? (m[1] ?? "") : null);
    setDestaque(0);
  };

  const mudar = (el: HTMLTextAreaElement | HTMLInputElement) => {
    const v = el.value;
    setTexto(v);
    detectar(el);
    if (!salvarAoDigitar) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => salvar.current(v), 600);
  };

  const escolher = (p: Pessoa) => {
    const el = ref.current;
    const caret = el?.selectionStart ?? texto.length;
    const antes = texto.slice(0, caret).replace(/@([\p{L}\s]{0,24})$/u, `@${p.full_name} `);
    const novo = antes + texto.slice(caret);
    setTexto(novo);
    setBusca(null);
    if (salvarAoDigitar) {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => salvar.current(novo), 400);
    }
    window.setTimeout(() => {
      el?.focus();
      const pos = antes.length;
      el?.setSelectionRange?.(pos, pos);
    }, 0);
  };

  const aoSair = () => {
    window.setTimeout(() => setBusca(null), 150);
    if (timer.current) window.clearTimeout(timer.current);
    if (salvarAoDigitar && texto !== value) salvar.current(texto);
  };

  const teclas = (e: React.KeyboardEvent) => {
    if (sugestoes.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setDestaque((d) => (d + 1) % sugestoes.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setDestaque((d) => (d - 1 + sugestoes.length) % sugestoes.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); escolher(sugestoes[destaque]!); return; }
      if (e.key === "Escape") { setBusca(null); return; }
    }
    if (e.key === "Enter" && !multiline && onEnter) { e.preventDefault(); onEnter(texto); setTexto(""); }
  };

  const comuns = {
    value: texto,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => mudar(e.target),
    onKeyDown: teclas,
    onBlur: aoSair,
    onClick: (e: React.MouseEvent) => detectar(e.currentTarget as HTMLInputElement),
    style,
  };

  return (
    <div style={{ position: "relative", flex: style?.flex as number | undefined, width: style?.width === "100%" ? "100%" : undefined }}>
      {multiline
        ? <textarea ref={ref as React.RefObject<HTMLTextAreaElement>} rows={rows} {...comuns} />
        : <input ref={ref as React.RefObject<HTMLInputElement>} {...comuns} />}
      {sugestoes.length > 0 && (
        <div style={{
          position: "absolute", top: "100%", left: 0, zIndex: 120, minWidth: 200,
          background: "#fff", border: `1px solid ${C.borda}`, borderRadius: 10,
          boxShadow: "0 12px 28px rgba(38,24,28,.16)", overflow: "hidden", marginTop: 3,
        }}>
          {sugestoes.map((p, i) => (
            <div key={p.id} onMouseDown={(e) => { e.preventDefault(); escolher(p); }}
              onMouseEnter={() => setDestaque(i)}
              style={{
                padding: "7px 11px", fontSize: 13, cursor: "pointer",
                background: i === destaque ? "#FDEDEF" : "#fff", color: C.texto,
              }}>@{p.full_name}</div>
          ))}
        </div>
      )}
    </div>
  );
}

const FORMATOS = [
  { key: "video", label: "Vídeo", icon: Film, color: "#7C3AED", bg: "#EDE9FE" },
  { key: "carrossel", label: "Carrossel", icon: Images, color: "#1D4ED8", bg: "#DBEAFE" },
  { key: "imagem", label: "Imagem única", icon: ImageIcon, color: "#0F766E", bg: "#CCFBF1" },
  { key: "story", label: "Story", icon: CircleDot, color: "#B45309", bg: "#FEF3C7" },
];

const FUNIL = [
  { key: "topo", label: "Topo", color: "#0F766E", bg: "#CCFBF1" },
  { key: "meio", label: "Meio", color: "#1D4ED8", bg: "#DBEAFE" },
  { key: "fundo", label: "Fundo", color: "#9E1B2E", bg: "#FDE8EA" },
];

const CANAIS = [
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "tiktok", label: "TikTok" },
];

type StatusDef = { key: string; label: string; color: string; bg: string; hiBg?: string | undefined; hiBorder?: string | undefined };

const STATUS_PADRAO: StatusDef[] = [
  { key: "rascunho", label: "Rascunho", color: "#57534E", bg: "#E7E5E4" },
  { key: "em_revisao", label: "Em revisão", color: "#B45309", bg: "#FEF3C7" },
  { key: "alteracao", label: "Alteração", color: "#854D0E", bg: "#FDE68A", hiBg: "#FDE047", hiBorder: "#EAB308" },
  { key: "aprovado", label: "Aprovado", color: "#15803D", bg: "#DCFCE7", hiBg: "#D8F5DF", hiBorder: "#4ADE80" },
  { key: "reprovado", label: "Reprovado", color: C.vermelho, bg: "#FDE8EA", hiBg: "#FCDCDC", hiBorder: "#F87171" },
  { key: "publicado", label: "Publicado", color: "#1D4ED8", bg: "#DBEAFE", hiBg: "#D9E8FD", hiBorder: "#60A5FA" },
];

/** Lista viva de status (padrão + personalizados salvos nas configurações). */
const STATUS: StatusDef[] = STATUS_PADRAO.map((s) => ({ ...s }));
const aplicarStatus = (lista: StatusDef[]) => {
  STATUS.length = 0;
  lista.forEach((s) => STATUS.push({ ...s }));
};
const slugStatus = (label: string) =>
  label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `status_${Date.now()}`;

const EMOJIS = ["👍", "🔥", "👏", "❤️", "🎯", "😍"];

const URGENCIA = [
  { key: "alta", label: "Alta", icon: ChevronsUp, color: "#B42318", bg: "#FEE4E2" },
  { key: "media", label: "Média", icon: Minus, color: "#B54708", bg: "#FEF0C7" },
  { key: "baixa", label: "Baixa", icon: ChevronsDown, color: "#027A48", bg: "#D1FADF" },
] as const;
const urgInfo = (k?: string | null) => URGENCIA.find((u) => u.key === k) ?? URGENCIA[1];

type Item = {
  id: string;
  title: string;
  objective: string;
  format: string;
  funnel: string;
  channels: string[];
  publish_date: string | null;
  publish_time: string | null;
  status: string;
  is_idea?: boolean;
  urgency?: string;
  pinned?: boolean;
  checklist?: ChecklistItem[];
  media_url: string | null;
  media_urls: string[];
  media_type: string | null;
  thumb_url: string | null;
  created_by: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type Comentario = { id: string; item_id: string; author_id: string; content: string; created_at: string };
type Reacao = { id: string; item_id: string; user_id: string; emoji: string };
type Person = { id: string; full_name: string };

const fmtInfo = (k: string) => FORMATOS.find((f) => f.key === k) ?? FORMATOS[0]!;
const funInfo = (k: string) => FUNIL.find((f) => f.key === k) ?? FUNIL[0]!;
const stInfo = (k: string) => STATUS.find((s) => s.key === k) ?? STATUS[0]!;
const canalLabel = (k: string) => CANAIS.find((c) => c.key === k)?.label ?? k;
const fmtData = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
const fmtDataHora = (iso: string | null, hora: string | null) =>
  hora ? `${fmtData(iso)} ${hora.slice(0, 5)}` : fmtData(iso);
/** Cor de fundo do card conforme o status (quando o status define destaque). */
const destaqueStatus = (status: string): { background: string; border: string } | null => {
  const s = STATUS.find((x) => x.key === status);
  if (!s?.hiBg) return null;
  return { background: s.hiBg, border: `1px solid ${s.hiBorder ?? s.color}` };
};
const fmtHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const mesAtual = () => new Date().toISOString().slice(0, 7);

const card: React.CSSProperties = { background: "#fff", border: `1px solid ${C.borda}`, borderRadius: 14, padding: 16 };
const input: React.CSSProperties = {
  width: "100%", padding: "8px 10px", borderRadius: 9, border: `1px solid ${C.borda}`,
  fontSize: 13, color: C.texto, background: "#fff", outline: "none", fontFamily: "inherit",
};
const btn = (filled = false): React.CSSProperties => ({
  padding: "8px 13px", borderRadius: 9, border: `1px solid ${filled ? C.vinho : C.borda}`,
  background: filled ? C.vinho : "#fff", color: filled ? "#fff" : C.texto,
  fontSize: 13, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6,
});

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return <span style={{ background: bg, color, borderRadius: 999, padding: "2px 7px", fontSize: 9.5, fontWeight: 700 }}>{label}</span>;
}

function Carrossel({ imagens, alt }: { imagens: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const idx = Math.min(i, imagens.length - 1);
  const ir = (e: React.MouseEvent, d: number) => {
    e.stopPropagation();
    setI((p) => (p + d + imagens.length) % imagens.length);
  };
  return (
    <div style={{ position: "relative" }}>
      <img src={imagens[idx]} alt={alt} draggable={false} style={{ width: "100%", aspectRatio: "1080 / 1350", height: "auto", objectFit: "cover", borderRadius: 10, display: "block" }} />
      <button onClick={(e) => ir(e, -1)} aria-label="Anterior" style={navBtn("left")}><ChevronLeft size={15} /></button>
      <button onClick={(e) => ir(e, 1)} aria-label="Próxima" style={navBtn("right")}><ChevronRight size={15} /></button>
      <div style={{
        position: "absolute", bottom: 7, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 4,
      }}>
        {imagens.map((_, n) => (
          <span key={n} style={{
            width: 5, height: 5, borderRadius: 999,
            background: n === idx ? "#fff" : "rgba(255,255,255,.5)",
          }} />
        ))}
      </div>
      <span style={{
        position: "absolute", top: 7, right: 7, background: "rgba(0,0,0,.55)", color: "#fff",
        borderRadius: 999, padding: "1px 7px", fontSize: 10, fontWeight: 700,
      }}>{idx + 1}/{imagens.length}</span>
    </div>
  );
}

const navBtn = (lado: "left" | "right"): React.CSSProperties => ({
  position: "absolute", top: "50%", transform: "translateY(-50%)", [lado]: 6,
  width: 24, height: 24, borderRadius: 999, border: "none", cursor: "pointer",
  background: "rgba(0,0,0,.5)", color: "#fff", display: "grid", placeItems: "center",
});

function Kpi({ label, value, icon: Icon, tone }: { label: string; value: number; icon: any; tone: string }) {
  return (
    <div style={{
      flex: "1 1 140px", minWidth: 140, background: "#fff", border: `1px solid ${C.borda}`,
      borderRadius: 12, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10,
    }}>
      <div style={{ width: 32, height: 32, borderRadius: 9, background: `${tone}18`, display: "grid", placeItems: "center", flexShrink: 0 }}>
        <Icon size={16} color={tone} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: C.texto, lineHeight: 1.1 }}>{value}</div>
        <div style={{ fontSize: 10.5, fontWeight: 600, color: C.suave, textTransform: "uppercase", letterSpacing: ".04em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      </div>
    </div>
  );
}

/** true quando a tela é estreita (celular). */
function useIsNarrow(bp = 768) {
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

export default function Conteudo() {

  const { user, profile, isAdmin } = useAuthProfile();
  const [items, setItems] = useState<Item[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [comentarios, setComentarios] = useState<Comentario[]>([]);
  const [reacoes, setReacoes] = useState<Reacao[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const urlsRef = useRef<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [vis, setVis] = useState<"grade" | "lista" | "kanban">("grade");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [colunaAlvo, setColunaAlvo] = useState<string | null>(null);
  const isNarrow = useIsNarrow(768);
  const [arrastandoToque, setArrastandoToque] = useState<string | null>(null);
  const [fantasma, setFantasma] = useState<{ x: number; y: number; label: string } | null>(null);
  const toqueRef = useRef<{ timer: number | null; x: number; y: number; arrastou: boolean }>({ timer: null, x: 0, y: 0, arrastou: false });
  const colunaAlvoRef = useRef<string | null>(null);
  colunaAlvoRef.current = colunaAlvo;

  const [selected, setSelected] = useState<string | null>(null);
  const [statusAberto, setStatusAberto] = useState<string | null>(null);
  const [statusPos, setStatusPos] = useState<{ top: number; left: number } | null>(null);
  const [novoComentario, setNovoComentario] = useState("");
  const [editandoComentario, setEditandoComentario] = useState<{ id: string; texto: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const mencionadosRef = useRef<Set<string>>(new Set());
  type Confete = {
    key: string;
    rect: { top: number; left: number; width: number; height: number };
    pecas: { id: number; dx: number; dy: number; cor: string; rot: number; atraso: number; tam: number }[];
  };
  const [confetes, setConfetes] = useState<Confete[]>([]);

  // arrastar com o dedo (celular) no kanban
  useEffect(() => {
    if (!arrastandoToque) return;
    const mover = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.touches[0];
      if (!t) return;
      setFantasma((f) => (f ? { ...f, x: t.clientX, y: t.clientY } : f));
      const el = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null;
      const col = el?.closest("[data-col]") as HTMLElement | null;
      setColunaAlvo(col?.getAttribute("data-col") ?? null);
    };
    const fim = () => {
      const alvo = colunaAlvoRef.current;
      const id = arrastandoToque;
      setArrastandoToque(null);
      setFantasma(null);
      setColunaAlvo(null);
      const novo = alvo?.split(":")[1];
      const atual = items.find((i) => i.id === id);
      if (id && novo && atual && atual.status !== novo) void atualizar(id, { status: novo } as Partial<Item>);
    };
    document.addEventListener("touchmove", mover, { passive: false });
    document.addEventListener("touchend", fim);
    document.addEventListener("touchcancel", fim);
    return () => {
      document.removeEventListener("touchmove", mover);
      document.removeEventListener("touchend", fim);
      document.removeEventListener("touchcancel", fim);
    };
  }, [arrastandoToque, items]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelarToque = () => {
    if (toqueRef.current.timer) window.clearTimeout(toqueRef.current.timer);
    toqueRef.current.timer = null;
  };
  const toqueCard = (it: Item) => ({
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      toqueRef.current.x = t.clientX;
      toqueRef.current.y = t.clientY;
      toqueRef.current.arrastou = false;
      cancelarToque();
      toqueRef.current.timer = window.setTimeout(() => {
        toqueRef.current.arrastou = true;
        setArrastandoToque(it.id);
        setFantasma({ x: toqueRef.current.x, y: toqueRef.current.y, label: it.title });
        if (navigator.vibrate) navigator.vibrate(15);
      }, 300);
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (arrastandoToque) return;
      const t = e.touches[0];
      if (!t) return;
      if (Math.abs(t.clientX - toqueRef.current.x) > 8 || Math.abs(t.clientY - toqueRef.current.y) > 8) cancelarToque();
    },
    onTouchEnd: () => { cancelarToque(); },
  });



  // status configuráveis
  const [statusVer, setStatusVer] = useState(0);
  const [statusEdit, setStatusEdit] = useState<StatusDef[] | null>(null);
  const [salvandoStatus, setSalvandoStatus] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("org_settings").select("value").eq("key", "content_status").maybeSingle();
      const lista = (data?.value as unknown as StatusDef[] | null) ?? null;
      if (Array.isArray(lista) && lista.length) {
        aplicarStatus(lista);
        setStatusVer((v) => v + 1);
      }
    })();
  }, []);

  async function salvarStatusLista(lista: StatusDef[]) {
    setSalvandoStatus(true);
    const { error } = await supabase.from("org_settings").upsert(
      { key: "content_status", value: lista as unknown as never }, { onConflict: "key" },
    );
    setSalvandoStatus(false);
    if (error) { alert("Você não tem permissão para editar os status."); return; }
    aplicarStatus(lista);
    setStatusVer((v) => v + 1);
    setStatusEdit(null);
  }


  const [f, setF] = useState({ mes: mesAtual(), formato: "todos", funil: "todos", canal: "todos", status: "todos", responsavel: "todos" });
  const [mesesExtras, setMesesExtras] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem("conteudo_meses_extras") || "[]") as string[]; } catch { return []; }
  });
  const [expandidos, setExpandidos] = useState<string[]>(() => [mesAtual()]);

  const [form, setForm] = useState<{
    open: boolean; title: string; objective: string; format: string; funnel: string;
    channels: string[]; publish_date: string; publish_time: string; status: string; files: File[]; is_idea: boolean; urgency: string;
  }>({
    open: false, title: "", objective: "", format: "video", funnel: "topo",
    channels: ["instagram"], publish_date: new Date().toISOString().slice(0, 10), publish_time: "", status: "rascunho", files: [], is_idea: false, urgency: "media",
  });

  const nome = (id: string | null) => {
    if (!id) return "—";
    if (user && id === user.id) return profile?.full_name || user.email || "Você";
    return people.find((p) => p.id === id)?.full_name || "Usuário";
  };

  async function carregar() {
    const [{ data: rows }, { data: dir }, { data: cms }, { data: rcs }] = await Promise.all([
      supabase.from("content_items").select("*").order("publish_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.rpc("chat_directory"),
      supabase.from("content_comments").select("*").order("created_at", { ascending: true }),
      supabase.from("content_reactions").select("*"),
    ]);
    const list = (rows as Item[]) ?? [];
    setItems(list);
    setPeople((dir as Person[]) ?? []);
    setComentarios((cms as Comentario[]) ?? []);
    setReacoes((rcs as Reacao[]) ?? []);
    setLoading(false);

    const paths = Array.from(new Set(
      list.flatMap((i) => [i.media_url, ...(i.media_urls ?? [])]).filter(Boolean) as string[],
    ));
    // Só assina caminhos ainda sem URL, para não trocar o src das imagens já exibidas (evita piscar)
    const novos = paths.filter((p) => !urlsRef.current[p]);
    if (novos.length) {
      const { data } = await supabase.storage.from("content-files").createSignedUrls(novos, 3600);
      const map: Record<string, string> = { ...urlsRef.current };
      (data ?? []).forEach((s) => { if (s.path && s.signedUrl) map[s.path] = s.signedUrl; });
      urlsRef.current = map;
      setUrls(map);
    }
  }

  useEffect(() => { void carregar(); }, []);

  // abre o material quando o usuário clica numa notificação de conteúdo
  useEffect(() => {
    const abrir = (e: Event) => {
      const det = (e as CustomEvent<{ module?: string; refId?: string }>).detail;
      if (!det?.refId || (det.module && det.module !== "conteudo")) return;
      setSelected(det.refId);
    };
    window.addEventListener("marmaris:abrir-item", abrir);
    return () => window.removeEventListener("marmaris:abrir-item", abrir);
  }, []);

  const responsaveis = useMemo(() => {
    const ids = Array.from(new Set(items.map((i) => i.created_by)));
    return ids.map((id) => ({ id, nome: nome(id) }));
  }, [items, people, user, profile]);

  const doMes = useMemo(
    () => items.filter((i) => {
      if (i.is_idea) return false;
      const ref = (i.publish_date ?? i.created_at).slice(0, 7);
      return ref === f.mes;
    }),
    [items, f.mes],
  );

  const kpis = useMemo(() => {
    const conta = (k: string) => doMes.filter((i) => i.format === k).length;
    return {
      video: conta("video"),
      carrossel: conta("carrossel"),
      imagem: conta("imagem"),
      story: conta("story"),
      publicados: doMes.filter((i) => i.status === "publicado").length,
      pendentes: doMes.filter((i) => i.status === "em_revisao" || i.status === "rascunho").length,
    };
  }, [doMes]);

  const filtrados = useMemo(
    () => doMes.filter((i) =>
      (f.formato === "todos" || i.format === f.formato) &&
      (f.funil === "todos" || i.funnel === f.funil) &&
      (f.canal === "todos" || (i.channels ?? []).includes(f.canal)) &&
      (f.status === "todos" || i.status === f.status) &&
      (f.responsavel === "todos" || i.created_by === f.responsavel)),
    [doMes, f],
  );

  const filtradosSemMes = useMemo(
    () => items.filter((i) =>
      (f.formato === "todos" || i.format === f.formato) &&
      (f.funil === "todos" || i.funnel === f.funil) &&
      (f.canal === "todos" || (i.channels ?? []).includes(f.canal)) &&
      (f.status === "todos" || i.status === f.status) &&
      (f.responsavel === "todos" || i.created_by === f.responsavel)),
    [items, f],
  );

  const ideias = useMemo(
    () => filtradosSemMes.filter((i) => i.is_idea)
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)),
    [filtradosSemMes],
  );

  const boards = useMemo(() => {
    const grupos = new Map<string, Item[]>();
    for (const m of [mesAtual(), f.mes, ...mesesExtras]) if (m) grupos.set(m, []);
    for (const i of filtradosSemMes) {
      if (i.is_idea) continue;
      const k = (i.publish_date ?? i.created_at).slice(0, 7);
      grupos.set(k, [...(grupos.get(k) ?? []), i]);
    }
    return Array.from(grupos.entries())
      .map(([mes, itens]) => ({ mes, itens }))
      .sort((a, b) => (a.mes < b.mes ? 1 : -1));
  }, [filtradosSemMes, mesesExtras, f.mes]);

  function toggleMes(mes: string) {
    setExpandidos((prev) => (prev.includes(mes) ? prev.filter((m) => m !== mes) : [...prev, mes]));
  }

  function novoMes() {
    const sugestao = window.prompt("Informe o mês do novo board (AAAA-MM):", mesAtual());
    if (!sugestao || !/^\d{4}-\d{2}$/.test(sugestao.trim())) return;
    const mes = sugestao.trim();
    setMesesExtras((prev) => {
      const next = prev.includes(mes) ? prev : [...prev, mes];
      try { localStorage.setItem("conteudo_meses_extras", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setExpandidos((prev) => (prev.includes(mes) ? prev : [...prev, mes]));
  }

  function mesLabel(mes: string) {
    const [a, m] = mes.split("-").map(Number);
    if (!a || !m) return mes;
    return new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }

  const item = items.find((i) => i.id === selected) ?? null;

  async function notificar(destino: string, title: string, body: string, refId?: string) {
    if (!user || destino === user.id) return;
    await supabase.from("notifications").insert({
      user_id: destino, kind: "mencao", title, body, module_key: "conteudo", ref_id: refId ?? null,
    });
  }

  /** Avisa todos os usuários citados com "@" dentro de um texto (sem repetir avisos). */
  async function notificarMencoes(texto: string, alvo: Item, acao: string) {
    if (!user) return;
    const citados = extrairMencoes(texto, people).filter((p) => p.id !== user.id);
    for (const p of citados) {
      const chave = `${alvo.id}:${p.id}:${acao}:${texto.trim()}`;
      if (mencionadosRef.current.has(chave)) continue;
      mencionadosRef.current.add(chave);
      await notificar(p.id, "Você foi mencionado em um conteúdo",
        `${profile?.full_name || "Alguém"} ${acao} “${alvo.title}”.`, alvo.id);
    }
  }

  async function salvarNovo() {
    if (!user || !form.title.trim()) return;
    setSalvando(true);
    const enviados: string[] = [];
    let media_type: string | null = null;
    for (const file of form.files) {
      const ext = file.name.split(".").pop() || "bin";
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("content-files").upload(path, file, { contentType: file.type });
      if (!error) { enviados.push(path); if (!media_type) media_type = file.type; }
    }
    const media_url = enviados[0] ?? null;
    await supabase.from("content_items").insert({
      title: form.title.trim(),
      objective: form.objective.trim(),
      format: form.format,
      funnel: form.funnel,
      channels: form.channels,
      publish_date: form.is_idea ? null : (form.publish_date || null),
      publish_time: form.is_idea ? null : (form.publish_time || null),
      status: form.status,
      is_idea: form.is_idea,
      urgency: form.urgency,
      media_url, media_urls: enviados, media_type,
      created_by: user.id,
    });
    setForm({
      open: false, title: "", objective: "", format: "video", funnel: "topo",
      channels: ["instagram"], publish_date: new Date().toISOString().slice(0, 10), publish_time: "", status: "rascunho", files: [], is_idea: false, urgency: "media",
    });
    setSalvando(false);
    await carregar();
  }

  function dispararConfete(id: string) {
    const el = document.querySelector(`[data-conteudo-card="${id}"]`) as HTMLElement | null;
    const r = el?.getBoundingClientRect();
    const rect = r
      ? { top: r.top, left: r.left, width: r.width, height: r.height }
      : { top: window.innerHeight / 2 - 80, left: window.innerWidth / 2 - 120, width: 240, height: 160 };
    const cores = ["#F43F5E", "#FBBF24", "#34D399", "#60A5FA", "#A78BFA", "#FB923C"];
    const pecas = Array.from({ length: 34 }, (_, i) => {
      const ang = (Math.PI * 2 * i) / 34 + Math.random() * 0.3;
      const dist = 70 + Math.random() * 110;
      return {
        id: i,
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        cor: cores[i % cores.length]!,
        rot: Math.random() * 720 - 360,
        atraso: Math.random() * 90,
        tam: 5 + Math.random() * 6,
      };
    });
    const key = `${id}-${Date.now()}`;
    setConfetes((prev) => [...prev, { key, rect, pecas }]);
    window.setTimeout(() => setConfetes((prev) => prev.filter((c) => c.key !== key)), 1300);
  }

  async function atualizar(id: string, patch: Partial<Item>) {
    if (patch.status === "publicado" && items.find((i) => i.id === id)?.status !== "publicado") dispararConfete(id);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } as Item : i)));
    await supabase.from("content_items").update(patch).eq("id", id);
    if (patch.status) {
      const alvo = items.find((i) => i.id === id);
      if (alvo) {
        await notificar(alvo.created_by, "Status de conteúdo atualizado",
          `${profile?.full_name || "Alguém"} mudou "${alvo.title}" para ${stInfo(patch.status).label}.`);
      }
    }
    await carregar();
  }

  function UrgenciaInline({ it }: { it: Item }) {
    const u = urgInfo(it.urgency);
    const Icon = u.icon;
    const proximo = () => {
      const i = URGENCIA.findIndex((x) => x.key === u.key);
      return URGENCIA[(i + 1) % URGENCIA.length]!.key;
    };
    return (
      <span
        onClick={(e) => { e.stopPropagation(); void atualizar(it.id, { urgency: proximo() } as Partial<Item>); }}
        title={`Urgência: ${u.label} (clique para alterar)`}
        style={{
          background: u.bg, color: u.color, borderRadius: 999, padding: "2px 7px",
          fontSize: 9.5, fontWeight: 700, cursor: "pointer",
          display: "inline-flex", alignItems: "center", gap: 3,
        }}
      >
        <Icon size={11} /> {u.label}
      </span>
    );
  }


  function StatusInline({ it }: { it: Item }) {
    const aberto = statusAberto === it.id;
    const atual = stInfo(it.status);
    const pos = aberto ? statusPos : null;
    const abrir = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (aberto) { setStatusAberto(null); return; }
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const larg = 190;
      const altEstim = 42 + STATUS.length * 28;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - larg - 8));
      const top = r.bottom + 5 + altEstim > window.innerHeight
        ? Math.max(8, r.top - altEstim - 5)
        : r.bottom + 5;
      setStatusPos({ top, left });
      setStatusAberto(it.id);
    };
    return (
      <span style={{ display: "inline-flex", alignItems: "center" }}>
        <span
          onClick={abrir}
          title="Alterar status"
          style={{
            background: atual.bg, color: atual.color, borderRadius: 999, padding: isNarrow ? "4px 10px" : "2px 7px",
            fontSize: isNarrow ? 11 : 9.5, fontWeight: 700, cursor: "pointer",
            border: aberto ? `1.5px solid ${atual.color}` : "1.5px solid transparent",
          }}
        >
          {atual.label}
        </span>

        {aberto && pos && (
          <span
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed", top: pos.top, left: pos.left, zIndex: 3000,
              display: "flex", flexDirection: "column", gap: 4, padding: 6,
              minWidth: isNarrow ? 170 : undefined, maxHeight: "60vh", overflowY: "auto",
              background: "#fff", borderRadius: 10, border: `1px solid ${C.borda}`,
              boxShadow: "0 10px 26px rgba(0,0,0,.16)", whiteSpace: "nowrap",
              transformOrigin: "top left",
              animation: "conteudoStatusIn .18s cubic-bezier(.16,1,.3,1)",
            }}
          >
            {STATUS.map((s) => {
              const ativo = s.key === it.status;
              return (
                <span
                  key={s.key}
                  onClick={(e) => {
                    e.stopPropagation();
                    setStatusAberto(null);
                    if (!ativo) void atualizar(it.id, { status: s.key } as Partial<Item>);
                  }}
                  title={`Marcar como ${s.label}`}
                  style={{
                    background: s.bg, color: s.color, borderRadius: 999,
                    padding: isNarrow ? "8px 12px" : "3px 9px",
                    fontSize: isNarrow ? 12.5 : 10.5, fontWeight: 700, cursor: "pointer", textAlign: "center",
                    border: ativo ? `1.5px solid ${s.color}` : "1.5px solid transparent",
                  }}
                >

                  {s.label}
                </span>
              );
            })}
          </span>
        )}
      </span>
    );
  }



  async function enviarArquivos(id: string, files: File[], modo: "substituir" | "adicionar") {
    if (!user || !files.length) return;
    const paths: string[] = [];
    let tipo: string | null = null;
    for (const file of files) {
      const ext = file.name.split(".").pop() || "bin";
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("content-files").upload(path, file, { contentType: file.type });
      if (!error) { paths.push(path); if (!tipo) tipo = file.type; }
    }
    if (!paths.length) return;
    const atual = items.find((i) => i.id === id);
    const existentes = modo === "adicionar"
      ? (atual?.media_urls?.length ? atual.media_urls : atual?.media_url ? [atual.media_url] : [])
      : [];
    const todas = [...existentes, ...paths];
    await atualizar(id, { media_url: todas[0] ?? null, media_urls: todas, media_type: modo === "adicionar" ? (atual?.media_type ?? tipo) : tipo });
  }

  async function removerImagem(id: string, path: string) {
    const atual = items.find((i) => i.id === id);
    if (!atual) return;
    const base = atual.media_urls?.length ? atual.media_urls : atual.media_url ? [atual.media_url] : [];
    const todas = base.filter((p) => p !== path);
    await atualizar(id, { media_url: todas[0] ?? null, media_urls: todas });
  }


  async function excluir(id: string) {
    if (!confirm("Excluir este material?")) return;
    await supabase.from("content_items").delete().eq("id", id);
    setSelected(null);
    await carregar();
  }

  async function comentar(textoDireto?: string) {
    const texto = (textoDireto ?? novoComentario).trim();
    if (!user || !item || !texto) return;
    await supabase.from("content_comments").insert({ item_id: item.id, author_id: user.id, content: texto });
    await notificar(item.created_by, "Novo comentário em conteúdo", `${profile?.full_name || "Alguém"} comentou em "${item.title}".`, item.id);
    await notificarMencoes(texto, item, "comentou mencionando você em");
    setNovoComentario("");
    await carregar();
  }

  async function toggleReacao(emoji: string) {
    if (!user || !item) return;
    const existente = reacoes.find((r) => r.item_id === item.id && r.user_id === user.id && r.emoji === emoji);
    if (existente) await supabase.from("content_reactions").delete().eq("id", existente.id);
    else await supabase.from("content_reactions").insert({ item_id: item.id, user_id: user.id, emoji });
    await carregar();
  }

  function Preview({ it, altura }: { it: Item; altura: number }) {
    const paths = (it.media_urls?.length ? it.media_urls : it.media_url ? [it.media_url] : []);
    const lista = paths.map((p) => urls[p]).filter(Boolean) as string[];
    const h = altura;
    const imgBox: React.CSSProperties = { width: "100%", aspectRatio: "1080 / 1350", height: "auto", objectFit: "cover", borderRadius: 10, display: "block" };
    if (!lista.length) {
      if (it.is_idea) return null;
      const Icon = fmtInfo(it.format).icon;
      return (
        <div style={{ height: h, background: C.areia, borderRadius: 10, display: "grid", placeItems: "center", border: `1px dashed ${C.borda}` }}>
          <Icon size={22} color={C.suave} />
        </div>
      );
    }
    if ((it.media_type ?? "").startsWith("video")) {
      return <video src={lista[0]} controls draggable={false} style={{ width: "100%", height: h, objectFit: "cover", borderRadius: 10, background: "#000" }} />;
    }
    if (lista.length > 1) {
      return <Carrossel imagens={lista} alt={it.title} />;
    }
    return <img src={lista[0]} alt={it.title} draggable={false} style={imgBox} />;
  }

  function Checklist({ it }: { it: Item }) {
    const lista: ChecklistItem[] = Array.isArray(it.checklist) ? it.checklist : [];
    const feitos = lista.filter((c) => c.d).length;
    const pct = lista.length ? Math.round((feitos / lista.length) * 100) : 0;
    const [novo, setNovo] = useState("");
    const salvar = (l: ChecklistItem[]) => atualizar(it.id, { checklist: l });
    return (
      <div onClick={(e) => e.stopPropagation()} style={{ marginBottom: 8 }}>
        {lista.length > 0 && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <div style={{ flex: 1, height: 5, borderRadius: 99, background: C.borda, overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", background: pct === 100 ? "#22C55E" : C.vinho, transition: "width .25s" }} />
              </div>
              <span style={{ fontSize: 10.5, color: C.suave, fontWeight: 700 }}>{feitos}/{lista.length}</span>
            </div>
            <div style={{ display: "grid", gap: 2, marginBottom: 4 }}>
              {lista.map((c, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <button
                    onClick={() => salvar(lista.map((x, j) => (j === i ? { ...x, d: !x.d } : x)))}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: c.d ? "#22C55E" : C.suave, display: "flex" }}
                    aria-label={c.d ? "Desmarcar" : "Marcar"}
                  >
                    {c.d ? <CheckSquare size={13} /> : <Square size={13} />}
                  </button>
                  <span style={{ fontSize: 11.5, flex: 1, color: c.d ? C.suave : C.texto, textDecoration: c.d ? "line-through" : "none" }}>{c.t}</span>
                  <button
                    onClick={() => salvar(lista.filter((_, j) => j !== i))}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.suave, display: "flex" }}
                    aria-label="Remover item"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && novo.trim()) {
              salvar([...lista, { t: novo.trim(), d: false }]);
              setNovo("");
            }
          }}
          placeholder="+ item da checklist"
          style={{ width: "100%", fontSize: 11.5, padding: "4px 6px", border: `1px solid ${C.borda}`, borderRadius: 7, outline: "none", background: "#fff" }}
        />
      </div>
    );
  }

  function CardGrade({ it }: { it: Item }) {
    return (
      <div data-conteudo-card={it.id} onClick={() => setSelected(it.id)} style={{
        ...card, padding: 10, cursor: "pointer", position: "relative",
        ...destaqueStatus(it.status),
      }}>
        <Preview it={it} altura={140} />
        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "8px 0 4px" }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: C.texto, flex: 1, minWidth: 0 }}>{it.title}</div>
          {it.is_idea && (
            <button
              onClick={(e) => { e.stopPropagation(); atualizar(it.id, { pinned: !it.pinned }); }}
              title={it.pinned ? "Desafixar" : "Fixar no topo"}
              aria-label={it.pinned ? "Desafixar card" : "Fixar card no topo"}
              style={{
                flexShrink: 0,
                width: 22, height: 22, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center",
                border: `1px solid ${it.pinned ? C.vinho : C.borda}`, cursor: "pointer",
                background: it.pinned ? C.vinho : "#fff", color: it.pinned ? "#fff" : C.suave,
              }}
            >
              <Pin size={12} style={{ transform: it.pinned ? "none" : "rotate(45deg)" }} />
            </button>
          )}
        </div>
        {it.is_idea && it.objective ? (
          <div style={{ fontSize: 12, color: C.suave, marginBottom: 6, whiteSpace: "pre-wrap" }}>{it.objective}</div>
        ) : null}
        {it.is_idea || (it.checklist ?? []).length > 0 ? <Checklist it={it} /> : null}
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 6 }}>
          <Badge label={fmtInfo(it.format).label} color={fmtInfo(it.format).color} bg={fmtInfo(it.format).bg} />
          <Badge label={funInfo(it.funnel).label} color={funInfo(it.funnel).color} bg={funInfo(it.funnel).bg} />
          <StatusInline it={it} />
          <UrgenciaInline it={it} />
        </div>
        <div style={{ fontSize: 11, color: C.suave }}>
          {(it.channels ?? []).map(canalLabel).join(" · ") || "sem canal"}
          {it.is_idea ? "" : ` · ${fmtDataHora(it.publish_date, it.publish_time)}`}
        </div>
        <div style={{ fontSize: 11, color: C.suave, marginTop: 3, display: "flex", gap: 8 }}>
          <span>{nome(it.created_by)}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <MessageSquare size={11} />{comentarios.filter((c) => c.item_id === it.id).length}
          </span>
          <span>{reacoes.filter((r) => r.item_id === it.id).length ? `${reacoes.filter((r) => r.item_id === it.id).length} reações` : ""}</span>
        </div>
      </div>
    );
  }





  const sel = (value: string, onChange: (v: string) => void, options: { key: string; label: string }[], todosLabel: string) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ ...input, width: isNarrow ? "100%" : "auto", minWidth: isNarrow ? 0 : 130, flex: isNarrow ? "1 1 46%" : undefined }}>
      <option value="todos">{todosLabel}</option>
      {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
    </select>
  );

  return (
    <div>
      <style>{`@keyframes conteudoStatusIn{from{opacity:0;transform:translateY(-4px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes conteudoConfete{0%{opacity:1;transform:translate(0,0) rotate(0deg) scale(1)}70%{opacity:1}100%{opacity:0;transform:translate(var(--dx),calc(var(--dy) + 60px)) rotate(var(--rot)) scale(.7)}}`}</style>
      {fantasma && (
        <div style={{
          position: "fixed", top: fantasma.y - 22, left: fantasma.x - 70, width: 140,
          pointerEvents: "none", zIndex: 5000, background: "#fff", color: C.texto,
          border: `1px solid ${C.vinho}`, borderRadius: 10, padding: "8px 10px",
          fontSize: 12, fontWeight: 700, boxShadow: "0 12px 28px rgba(0,0,0,.22)",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: .95,
        }}>{fantasma.label}</div>
      )}
      {confetes.map((c) => (

        <div key={c.key} style={{ position: "fixed", top: c.rect.top, left: c.rect.left, width: c.rect.width, height: c.rect.height, pointerEvents: "none", zIndex: 4000 }}>
          {c.pecas.map((p) => (
            <span key={p.id} style={{
              position: "absolute", top: "50%", left: "50%", width: p.tam, height: p.tam * 1.6,
              background: p.cor, borderRadius: 2,
              ["--dx" as any]: `${p.dx}px`, ["--dy" as any]: `${p.dy}px`, ["--rot" as any]: `${p.rot}deg`,
              animation: `conteudoConfete 1.1s cubic-bezier(.2,.7,.3,1) ${p.atraso}ms forwards`,
            }} />
          ))}
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <Clapperboard size={20} color={C.vinho} />
          <h2 style={{ fontSize: isNarrow ? 17 : 19, fontWeight: 800, color: C.texto, margin: 0 }}>Conteúdo</h2>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", width: isNarrow ? "100%" : "auto" }}>
          <div style={{ display: "inline-flex", gap: 4, background: C.areia, border: `1px solid ${C.borda}`, borderRadius: 10, padding: 3, flex: isNarrow ? "1 1 100%" : "0 0 auto" }}>
            {([
              { k: "grade", label: "Grade", Icon: LayoutGrid },
              { k: "lista", label: "Lista", Icon: ListIcon },
              { k: "kanban", label: "Kanban", Icon: Columns3 },
            ] as const).map(({ k, label, Icon }) => (
              <button
                key={k}
                onClick={() => setVis(k)}
                style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 10px",
                  borderRadius: 8, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
                  flex: isNarrow ? 1 : "0 0 auto",
                  background: vis === k ? "#fff" : "transparent",
                  color: vis === k ? C.vinho : C.suave,
                  boxShadow: vis === k ? "0 1px 4px rgba(0,0,0,.08)" : "none",
                }}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <button onClick={novoMes} style={{ ...btn(), flex: isNarrow ? "1 1 45%" : undefined, justifyContent: "center" }}><CalendarPlus size={14} /> Novo mês</button>
          <button onClick={() => setStatusEdit(STATUS.map((s) => ({ ...s })))} style={{ ...btn(), flex: isNarrow ? "1 1 45%" : undefined, justifyContent: "center" }} data-sv={statusVer}>
            <Pencil size={14} /> Status
          </button>

          <button onClick={() => setForm((s) => ({ ...s, open: true, is_idea: false }))} style={{ ...btn(true), flex: isNarrow ? "1 1 100%" : undefined, justifyContent: "center" }}><Plus size={14} /> Novo material</button>
        </div>
      </div>

      {/* BI */}
      <div style={{
        display: "flex", gap: 10, marginBottom: 14,
        flexWrap: isNarrow ? "nowrap" : "wrap",
        overflowX: isNarrow ? "auto" : "visible",
        paddingBottom: isNarrow ? 4 : 0,
        scrollSnapType: isNarrow ? "x mandatory" : undefined,
      }}>
        <Kpi label="Aguardando aprovação" value={kpis.pendentes} icon={Clock} tone={C.vermelho} />
        <Kpi label="Vídeos" value={kpis.video} icon={Film} tone="#7C3AED" />
        <Kpi label="Carrosséis" value={kpis.carrossel} icon={Images} tone="#1D4ED8" />
        <Kpi label="Imagens" value={kpis.imagem} icon={ImageIcon} tone="#0F766E" />
        <Kpi label="Stories" value={kpis.story} icon={CircleDot} tone="#B45309" />
        <Kpi label="Publicados no mês" value={kpis.publicados} icon={CheckCircle2} tone="#15803D" />

      </div>


      {/* filtros */}
      <div style={{ ...card, padding: 12, marginBottom: 14, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input type="month" value={f.mes} onChange={(e) => setF({ ...f, mes: e.target.value })} style={{ ...input, width: "auto" }} />
        {sel(f.formato, (v) => setF({ ...f, formato: v }), FORMATOS, "Todos os formatos")}
        {sel(f.funil, (v) => setF({ ...f, funil: v }), FUNIL, "Todo o funil")}
        {sel(f.canal, (v) => setF({ ...f, canal: v }), CANAIS, "Todos os canais")}
        {sel(f.status, (v) => setF({ ...f, status: v }), STATUS, "Todos os status")}
        {sel(f.responsavel, (v) => setF({ ...f, responsavel: v }), responsaveis.map((r) => ({ key: r.id, label: r.nome })), "Todos os responsáveis")}
        <button
          onClick={() => setF({ mes: f.mes, formato: "todos", funil: "todos", canal: "todos", status: "todos", responsavel: "todos" })}
          style={{ ...btn(), color: C.vermelho }}
        >
          <X size={13} /> Limpar
        </button>
        <span style={{ marginLeft: "auto", fontSize: 12, color: C.suave }}>{filtrados.length} material(is)</span>
      </div>




      {loading ? (
        <div style={{ ...card, color: C.suave, fontSize: 13 }}>Carregando…</div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {(() => {
            const aberto = expandidos.includes("ideias");
            return (
              <div style={{ ...card, padding: 0, overflow: "hidden" }}>
                <div style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "7px 14px",
                  background: aberto ? C.areia : "transparent",
                }}>
                  <button
                    onClick={() => toggleMes("ideias")}
                    style={{
                      flex: 1, display: "flex", alignItems: "center", gap: 10,
                      background: "transparent", border: "none", cursor: "pointer", textAlign: "left", padding: 0,
                    }}
                  >
                    {aberto ? <ChevronDown size={16} color={C.vinho} /> : <ChevronRight size={16} color={C.suave} />}
                    <span style={{ fontSize: 14.5, fontWeight: 800, color: C.texto }}>Ideias</span>
                    <span style={{ fontSize: 11.5, color: C.suave }}>{ideias.length} ideia(s)</span>
                  </button>
                  <button
                    title="Nova ideia"
                    aria-label="Nova ideia"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!aberto) toggleMes("ideias");
                      setForm((s) => ({ ...s, open: true, is_idea: true, files: [] }));
                    }}
                    style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      width: 26, height: 26, borderRadius: 8, cursor: "pointer",
                      border: `1px solid ${C.borda}`, background: "#fff", color: C.vinho,
                    }}
                  >
                    <Plus size={15} />
                  </button>
                </div>
                <div style={{
                  display: "grid",
                  gridTemplateRows: aberto ? "1fr" : "0fr",
                  opacity: aberto ? 1 : 0,
                  transition: "grid-template-rows .32s cubic-bezier(.4,0,.2,1), opacity .25s ease",
                }}>
                  <div style={{ overflow: "hidden", minHeight: 0 }}>
                    <div style={{ padding: 12, borderTop: `1px solid ${C.borda}` }}>
                      {ideias.length === 0 ? (
                        <div style={{ fontSize: 13, color: C.suave }}>Nenhuma ideia registrada.</div>
                      ) : (
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${isNarrow ? 150 : 230}px, 1fr))`, gap: isNarrow ? 8 : 12 }}>

                          {ideias.map((it) => <CardGrade key={it.id} it={it} />)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          {boards.map((b) => {
            const aberto = expandidos.includes(b.mes);
            return (
              <div key={b.mes} style={{ ...card, padding: 0, overflow: "hidden" }}>
                <div style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "7px 14px",
                  background: aberto ? C.areia : "transparent",
                }}>
                  <button
                    onClick={() => toggleMes(b.mes)}
                    style={{
                      flex: 1, display: "flex", alignItems: "center", gap: 10,
                      background: "transparent", border: "none", cursor: "pointer", textAlign: "left", padding: 0,
                    }}
                  >
                    {aberto ? <ChevronDown size={16} color={C.vinho} /> : <ChevronRight size={16} color={C.suave} />}
                    <span style={{ fontSize: 14.5, fontWeight: 800, color: C.texto, textTransform: "capitalize" }}>{mesLabel(b.mes)}</span>
                    <span style={{ fontSize: 11.5, color: C.suave }}>{b.itens.length} material(is)</span>
                  </button>
                  <button
                    title="Novo material neste mês"
                    aria-label="Novo material neste mês"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!aberto) toggleMes(b.mes);
                      setForm((s) => ({ ...s, open: true, is_idea: false, publish_date: `${b.mes}-01` }));
                    }}
                    style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      width: 26, height: 26, borderRadius: 8, cursor: "pointer",
                      border: `1px solid ${C.borda}`, background: "#fff", color: C.vinho,
                    }}
                  >
                    <Plus size={15} />
                  </button>
                  <span style={{ fontSize: 11.5, color: C.suave }}>
                    {b.itens.filter((i) => i.status === "publicado").length} publicados
                  </span>
                </div>


                <div style={{
                  display: "grid",
                  gridTemplateRows: aberto ? "1fr" : "0fr",
                  opacity: aberto ? 1 : 0,
                  transition: "grid-template-rows .32s cubic-bezier(.4,0,.2,1), opacity .25s ease",
                }}>
                  <div style={{ overflow: aberto ? "visible" : "hidden", minHeight: 0 }}>
                  <div style={{ padding: 12, borderTop: `1px solid ${C.borda}` }}>
                    {b.itens.length === 0 ? (
                      <div style={{ fontSize: 13, color: C.suave }}>Nenhum material neste mês.</div>
                    ) : vis === "grade" ? (
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${isNarrow ? 150 : 230}px, 1fr))`, gap: isNarrow ? 8 : 12 }}>
                        {b.itens.map((it) => <CardGrade key={it.id} it={it} />)}
                      </div>
                    ) : vis === "kanban" ? (
                      <div style={{
                        display: "flex", gap: 10, alignItems: "flex-start", paddingBottom: 4,
                        flexWrap: isNarrow ? "nowrap" : "wrap",
                        overflowX: isNarrow ? "auto" : "visible",
                        maxWidth: "100%", minWidth: 0, width: isNarrow ? "calc(100vw - 52px)" : undefined,
                        scrollSnapType: isNarrow ? "x mandatory" : undefined,
                        touchAction: arrastandoToque ? "none" : undefined,
                      }}>

                        {STATUS.map((s) => {
                          const col = b.itens.filter((i) => i.status === s.key);
                          const alvo = colunaAlvo === `${b.mes}:${s.key}`;
                          return (
                            <div
                              key={s.key}
                              data-col={`${b.mes}:${s.key}`}
                              onDragOver={(e) => { e.preventDefault(); setColunaAlvo(`${b.mes}:${s.key}`); }}
                              onDragLeave={() => setColunaAlvo((c) => (c === `${b.mes}:${s.key}` ? null : c))}
                              onDrop={(e) => {
                                e.preventDefault();
                                setColunaAlvo(null);
                                const id = arrastando || e.dataTransfer.getData("text/plain");
                                setArrastando(null);
                                const item = items.find((i) => i.id === id);
                                if (item && item.status !== s.key) void atualizar(id, { status: s.key } as Partial<Item>);
                              }}
                              style={{
                                minWidth: isNarrow ? 250 : 240,
                                flex: isNarrow ? "0 0 250px" : "1 1 240px",
                                scrollSnapAlign: isNarrow ? "start" : undefined,

                                background: alvo ? s.bg : C.areia,
                                border: `1px solid ${alvo ? s.color : C.borda}`,
                                borderRadius: 12, padding: 8, transition: "background .18s ease, border-color .18s ease",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, padding: "6px 2px", position: "sticky", top: 0, zIndex: 3, background: alvo ? s.bg : C.areia, borderRadius: 8 }}>
                                <span style={{ background: s.bg, color: s.color, borderRadius: 999, padding: "3px 9px", fontSize: 10.5, fontWeight: 700 }}>{s.label}</span>
                                <span style={{ fontSize: 11, color: C.suave, fontWeight: 700 }}>{col.length}</span>
                              </div>
                              <div style={{ display: "grid", gap: 8, minHeight: 60 }}>
                                {col.length === 0 && (
                                  <div style={{ fontSize: 11.5, color: C.suave, padding: "10px 4px" }}>
                                    {isNarrow ? "Segure um card e arraste para cá." : "Arraste materiais para cá."}
                                  </div>
                                )}
                                {col.map((it) => (
                                  <div
                                    key={it.id}
                                    data-conteudo-card={it.id}
                                    draggable
                                    onDragStart={(e) => { setArrastando(it.id); e.dataTransfer.setData("text/plain", it.id); e.dataTransfer.effectAllowed = "move"; }}
                                    onDragEnd={() => { setArrastando(null); setColunaAlvo(null); }}
                                    {...toqueCard(it)}
                                    onClick={() => { if (toqueRef.current.arrastou) { toqueRef.current.arrastou = false; return; } setSelected(it.id); }}
                                    style={{
                                      background: "#fff", border: `1px solid ${C.borda}`,
                                      ...destaqueStatus(it.status), borderRadius: 10, padding: 8,
                                      cursor: "pointer",
                                      opacity: arrastando === it.id || arrastandoToque === it.id ? 0.5 : 1,
                                      touchAction: arrastandoToque ? "none" : "pan-y",
                                      WebkitUserSelect: "none", userSelect: "none",
                                    }}
                                  >

                                    <Preview it={it} altura={110} />
                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.texto, margin: "7px 0 4px" }}>{it.title}</div>
                                    <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 5 }}>
                                      <Badge label={fmtInfo(it.format).label} color={fmtInfo(it.format).color} bg={fmtInfo(it.format).bg} />
                                       <Badge label={funInfo(it.funnel).label} color={funInfo(it.funnel).color} bg={funInfo(it.funnel).bg} />
                                       <UrgenciaInline it={it} />
                                    </div>
                                    <div style={{ fontSize: 10.5, color: C.suave, display: "flex", gap: 8, flexWrap: "wrap" }}>
                                      <span>{fmtDataHora(it.publish_date, it.publish_time)}</span>
                                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                                        <MessageSquare size={10} />{comentarios.filter((c) => c.item_id === it.id).length}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: C.areia, color: C.suave, textAlign: "left" }}>
                              {["Material", "Formato", "Funil", "Urgência", "Canais", "Data", "Status", "Responsável"].map((h) => (
                                <th key={h} style={{ padding: "9px 12px", fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: ".04em" }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {b.itens.map((it) => (
                              <tr key={it.id} data-conteudo-card={it.id} onClick={() => setSelected(it.id)} style={{ borderTop: `1px solid ${C.borda}`, cursor: "pointer" }}>
                                <td style={{ padding: "9px 12px", fontWeight: 600, color: C.texto }}>{it.title}</td>
                                <td style={{ padding: "9px 12px" }}><Badge label={fmtInfo(it.format).label} color={fmtInfo(it.format).color} bg={fmtInfo(it.format).bg} /></td>
                                <td style={{ padding: "9px 12px" }}><Badge label={funInfo(it.funnel).label} color={funInfo(it.funnel).color} bg={funInfo(it.funnel).bg} /></td>
                                <td style={{ padding: "9px 12px" }}><UrgenciaInline it={it} /></td>
                                <td style={{ padding: "9px 12px", color: C.suave }}>{(it.channels ?? []).map(canalLabel).join(", ") || "—"}</td>
                                <td style={{ padding: "9px 12px", color: C.suave }}>{fmtDataHora(it.publish_date, it.publish_time)}</td>
                                <td style={{ padding: "9px 12px" }}><StatusInline it={it} /></td>
                                <td style={{ padding: "9px 12px", color: C.suave }}>{nome(it.created_by)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* modal de status */}
      {statusEdit && (
        <div onClick={() => setStatusEdit(null)} style={{
          position: "fixed", inset: 0, background: "rgba(20,10,14,.45)", zIndex: 90,
          display: "grid", placeItems: "center", padding: isNarrow ? 8 : 16,
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 520, maxWidth: "100%", maxHeight: isNarrow ? "94dvh" : "90vh", overflowY: "auto", padding: isNarrow ? 12 : 16 }}>

            <div style={{ fontSize: 15, fontWeight: 800, color: C.texto, marginBottom: 12 }}>Status dos materiais</div>
            <div style={{ display: "grid", gap: 8 }}>
              {statusEdit.map((s, i) => (
                <div key={s.key} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    value={s.label}
                    onChange={(e) => setStatusEdit(statusEdit.map((x, n) => n === i ? { ...x, label: e.target.value } : x))}
                    style={{ ...input, flex: 1 }}
                  />
                  <input
                    type="color" value={s.bg} title="Cor de fundo"
                    onChange={(e) => setStatusEdit(statusEdit.map((x, n) => n === i ? { ...x, bg: e.target.value, hiBg: x.hiBg ? e.target.value : x.hiBg } : x))}
                    style={{ width: 38, height: 34, padding: 2, borderRadius: 8, border: `1px solid ${C.borda}`, background: "#fff", cursor: "pointer" }}
                  />
                  <input
                    type="color" value={s.color} title="Cor do texto"
                    onChange={(e) => setStatusEdit(statusEdit.map((x, n) => n === i ? { ...x, color: e.target.value, hiBorder: x.hiBorder ? e.target.value : x.hiBorder } : x))}
                    style={{ width: 38, height: 34, padding: 2, borderRadius: 8, border: `1px solid ${C.borda}`, background: "#fff", cursor: "pointer" }}
                  />
                  <label title="Destacar o card com esta cor" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, color: C.suave, whiteSpace: "nowrap" }}>
                    <input
                      type="checkbox" checked={!!s.hiBg}
                      onChange={(e) => setStatusEdit(statusEdit.map((x, n) => n === i
                        ? (e.target.checked ? { ...x, hiBg: x.hiBg ?? x.bg, hiBorder: x.hiBorder ?? x.color } : { ...x, hiBg: undefined, hiBorder: undefined })
                        : x))}
                    />
                    destaque
                  </label>
                  <button
                    onClick={() => setStatusEdit(statusEdit.filter((_, n) => n !== i))}
                    disabled={statusEdit.length <= 1}
                    title="Remover status"
                    style={{ ...btn(), padding: "6px 8px", color: C.vermelho, opacity: statusEdit.length <= 1 ? .4 : 1 }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button
                onClick={() => setStatusEdit([...statusEdit, { key: `st_${Date.now()}`, label: "Novo status", color: "#57534E", bg: "#E7E5E4" }])}
                style={{ ...btn(), justifyContent: "center" }}
              >
                <Plus size={14} /> Adicionar status
              </button>
              <div style={{ fontSize: 11.5, color: C.suave }}>
                Materiais já marcados com um status removido continuam com ele até serem alterados.
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
                <button onClick={() => setStatusEdit(null)} style={btn()}>Cancelar</button>
                <button
                  onClick={() => void salvarStatusLista(statusEdit.map((s) => ({
                    ...s, label: s.label.trim() || "Sem nome",
                    key: s.key.startsWith("st_") ? slugStatus(s.label) : s.key,
                  })))}
                  disabled={salvandoStatus}
                  style={{ ...btn(true), opacity: salvandoStatus ? .6 : 1 }}
                >
                  {salvandoStatus ? "Salvando…" : "Salvar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* modal novo */}
      {form.open && (
        <div onClick={() => setForm((s) => ({ ...s, open: false }))} style={{
          position: "fixed", inset: 0, background: "rgba(20,10,14,.45)", zIndex: 80,
          display: "grid", placeItems: "center", padding: isNarrow ? 8 : 16,
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: 520, maxWidth: "100%", maxHeight: isNarrow ? "94dvh" : "90vh", overflowY: "auto", padding: isNarrow ? 12 : 16 }}>

            <div style={{ fontSize: 15, fontWeight: 800, color: C.texto, marginBottom: 12 }}>{form.is_idea ? "Nova ideia" : "Novo material"}</div>
            <div style={{ display: "grid", gap: 10 }}>
              <input placeholder="Título" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={input} />
              <textarea placeholder="Objetivo do material" value={form.objective} rows={3}
                onChange={(e) => setForm({ ...form, objective: e.target.value })} style={{ ...input, resize: "vertical" }} />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })} style={{ ...input, width: "auto" }}>
                  {FORMATOS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
                <select value={form.funnel} onChange={(e) => setForm({ ...form, funnel: e.target.value })} style={{ ...input, width: "auto" }}>
                  {FUNIL.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} style={{ ...input, width: "auto" }}>
                  {STATUS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
                <select value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })} style={{ ...input, width: "auto" }}>
                  {URGENCIA.map((o) => <option key={o.key} value={o.key}>Urgência: {o.label}</option>)}
                </select>
                {!form.is_idea && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "nowrap", alignItems: "center" }}>
                    <input type="date" value={form.publish_date} onChange={(e) => setForm({ ...form, publish_date: e.target.value })} style={{ ...input, width: "auto" }} />
                    <input type="time" value={form.publish_time} onChange={(e) => setForm({ ...form, publish_time: e.target.value })} style={{ ...input, width: "auto" }} />
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {CANAIS.map((c) => {
                  const on = form.channels.includes(c.key);
                  return (
                    <button key={c.key} onClick={() => setForm({
                      ...form, channels: on ? form.channels.filter((x) => x !== c.key) : [...form.channels, c.key],
                    })} style={{
                      ...btn(on), padding: "6px 11px", fontSize: 12,
                    }}>{c.label}</button>
                  );
                })}
              </div>
              <label style={{ ...btn(), justifyContent: "center", cursor: "pointer" }}>
                <Upload size={14} /> {form.files.length
                  ? (form.files.length === 1 ? form.files[0]!.name : `${form.files.length} arquivos selecionados`)
                  : (form.format === "carrossel" ? "Escolher várias imagens" : "Escolher imagem ou vídeo")}
                <input type="file" accept="image/*,video/*" hidden multiple
                  onChange={(e) => setForm({ ...form, files: Array.from(e.target.files ?? []) })} />
              </label>

              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button onClick={() => setForm((s) => ({ ...s, open: false }))} style={btn()}>Cancelar</button>
                <button onClick={() => void salvarNovo()} disabled={salvando || !form.title.trim()} style={{ ...btn(true), opacity: salvando || !form.title.trim() ? .6 : 1 }}>
                  {salvando ? "Salvando…" : "Salvar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* detalhe */}
      {item && (
        <div onClick={() => setSelected(null)} style={{
          position: "fixed", inset: 0, background: "rgba(20,10,14,.45)", zIndex: 80,
          display: "grid", placeItems: "center", padding: isNarrow ? 8 : 16, boxSizing: "border-box", overflow: "hidden",
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: "100%", maxWidth: 620, minWidth: 0, boxSizing: "border-box", maxHeight: isNarrow ? "94dvh" : "92vh", overflowY: "auto", overflowX: "hidden", padding: isNarrow ? 12 : 16 }}>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
              <CampoTexto id={`tit-${item.id}`} value={item.title ?? ""}
                onSave={(v) => void atualizar(item.id, { title: v })}
                style={{ ...input, fontSize: 15, fontWeight: 700, border: "1px solid transparent", padding: "4px 6px", flex: 1 }} />
              <button onClick={() => setSelected(null)} style={{ ...btn(), padding: "6px 8px" }}><X size={14} /></button>
            </div>

            <Preview it={item} altura={240} />

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
              <select value={item.format} onChange={(e) => atualizar(item.id, { format: e.target.value })} style={{ ...input, width: "auto" }}>
                {FORMATOS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              <select value={item.funnel} onChange={(e) => atualizar(item.id, { funnel: e.target.value })} style={{ ...input, width: "auto" }}>
                {FUNIL.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              <select value={item.status} onChange={(e) => atualizar(item.id, { status: e.target.value })} style={{ ...input, width: "auto" }}>
                {STATUS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              <select value={item.urgency ?? "media"} onChange={(e) => atualizar(item.id, { urgency: e.target.value })} style={{ ...input, width: "auto" }}>
                {URGENCIA.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              <UrgenciaInline it={item} />
              <input type="date" value={item.publish_date ?? ""} onChange={(e) => atualizar(item.id, { publish_date: e.target.value || null })}
                style={{ ...input, width: "auto" }} />
              <input type="time" value={(item.publish_time ?? "").slice(0, 5)} onChange={(e) => atualizar(item.id, { publish_time: e.target.value || null })}
                style={{ ...input, width: "auto" }} />
              <label style={{ ...btn(), cursor: "pointer" }}>
                <Upload size={13} /> Trocar arquivo
                <input ref={fileRef} type="file" accept="image/*,video/*" hidden multiple
                  onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) void enviarArquivos(item.id, fs, "substituir"); }} />
              </label>
              <label style={{ ...btn(), cursor: "pointer" }}>
                <Plus size={13} /> Adicionar imagens
                <input type="file" accept="image/*" hidden multiple
                  onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) void enviarArquivos(item.id, fs, "adicionar"); }} />
              </label>
            </div>

            {(() => {
              const lista = item.media_urls?.length ? item.media_urls : item.media_url ? [item.media_url] : [];
              if (lista.length < 2) return null;
              return (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                  {lista.map((p) => (
                    <div key={p} style={{ position: "relative" }}>
                      <img src={urls[p]} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.borda}` }} />
                      <button onClick={() => void removerImagem(item.id, p)} title="Remover imagem" style={{
                        position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: 999,
                        border: "none", background: C.vermelho, color: "#fff", cursor: "pointer",
                        display: "grid", placeItems: "center",
                      }}><X size={11} /></button>
                    </div>
                  ))}
                </div>
              );
            })()}


            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {CANAIS.map((c) => {
                const on = (item.channels ?? []).includes(c.key);
                return (
                  <button key={c.key} onClick={() => atualizar(item.id, {
                    channels: on ? (item.channels ?? []).filter((x) => x !== c.key) : [...(item.channels ?? []), c.key],
                  })} style={{ ...btn(on), padding: "5px 10px", fontSize: 12 }}>{c.label}</button>
                );
              })}
            </div>

            <div style={{ fontSize: 11, fontWeight: 700, color: C.suave, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 4 }}>Objetivo</div>
            <CampoTexto multiline rows={3} id={`obj-${item.id}`} value={item.objective ?? ""}
              pessoas={people} placeholder="Objetivo do material… use @ para mencionar"
              onSave={(v) => { void atualizar(item.id, { objective: v }); void notificarMencoes(v, item, "mencionou você no objetivo de"); }}
              style={{ ...input, resize: "vertical", marginBottom: 10 }} />

            <div style={{ fontSize: 11, fontWeight: 700, color: C.suave, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 4 }}>Checklist</div>
            <div style={{ marginBottom: 10 }}>
              <Checklist it={item} />
            </div>

            <div style={{ fontSize: 11.5, color: C.suave, marginBottom: 10 }}>
              Criado por {nome(item.created_by)}
              {item.published_at ? ` · publicado em ${fmtHora(item.published_at)}` : ""}
            </div>

            {/* reações */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
              {EMOJIS.map((e) => {
                const list = reacoes.filter((r) => r.item_id === item.id && r.emoji === e);
                const mine = !!user && list.some((r) => r.user_id === user.id);
                return (
                  <button key={e} onClick={() => void toggleReacao(e)}
                    title={list.map((r) => nome(r.user_id)).join(", ")}
                    style={{
                      padding: "4px 9px", borderRadius: 999, fontSize: 13, cursor: "pointer",
                      border: `1px solid ${mine ? C.vinho : C.borda}`, background: mine ? "#FDE8EA" : "#fff",
                    }}>
                    {e}{list.length ? ` ${list.length}` : ""}
                  </button>
                );
              })}
            </div>

            {/* comentários */}
            <div style={{ fontSize: 11, fontWeight: 700, color: C.suave, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>Comentários</div>
            <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
              {comentarios.filter((c) => c.item_id === item.id).map((c) => (
                <div key={c.id} style={{ background: C.areia, borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11, color: C.suave, marginBottom: 3 }}>
                    <span style={{ fontWeight: 700, color: C.texto }}>{nome(c.author_id)}</span>
                    <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {fmtHora(c.created_at)}
                      {user?.id === c.author_id && (
                        <>
                          <Pencil size={12} color={C.vermelho} style={{ cursor: "pointer" }}
                            onClick={() => setEditandoComentario({ id: c.id, texto: c.content })} />
                          <Trash2 size={12} color={C.vermelho} style={{ cursor: "pointer" }}
                            onClick={async () => { await supabase.from("content_comments").delete().eq("id", c.id); await carregar(); }} />
                        </>
                      )}
                    </span>
                  </div>
                  {editandoComentario?.id === c.id ? (
                    <div style={{ display: "flex", gap: 6 }}>
                      <input value={editandoComentario.texto} style={input}
                        onChange={(e) => setEditandoComentario({ id: c.id, texto: e.target.value })} />
                      <button style={btn(true)} onClick={async () => {
                        await supabase.from("content_comments").update({ content: editandoComentario.texto }).eq("id", c.id);
                        setEditandoComentario(null); await carregar();
                      }}>OK</button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: C.texto, whiteSpace: "pre-wrap" }}>{c.content}</div>
                  )}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: isNarrow ? "wrap" : "nowrap" }}>
              <div style={{ flex: isNarrow ? "1 1 100%" : 1, minWidth: 0 }}>

                <CampoTexto id={`novo-com-${item.id}-${comentarios.length}`} value={novoComentario}
                  placeholder="Escreva um comentário… use @ para mencionar"
                  pessoas={people}
                  multiline rows={5}
                  onSave={(v) => setNovoComentario(v)}
                  style={{ ...input, minHeight: 112, resize: "vertical", lineHeight: 1.45, padding: "10px 12px" }} />
              </div>
              <button onClick={() => void comentar()} style={btn(true)}>Enviar</button>
            </div>

            {(user?.id === item.created_by || isAdmin) && (
              <div style={{ marginTop: 14, textAlign: "right" }}>
                <button onClick={() => void excluir(item.id)} style={{ ...btn(), color: C.vermelho, borderColor: "#F3C9CF" }}>
                  <Trash2 size={13} /> Excluir material
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
