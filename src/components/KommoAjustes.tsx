import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import { AlertTriangle, MessageSquare, Plus, Trash2, User } from "lucide-react";

const C = {
  vinho: "#9E1B2E",
  vermelho: "#D62839",
  areia: "#FAF7F5",
  borda: "#EFE3E1",
  texto: "#221317",
  suave: "#7B6B6F",
};

const STATUS = [
  { key: "aberto", label: "Aberto", color: "#B45309", bg: "#FEF3C7" },
  { key: "em_analise", label: "Em análise", color: "#1D4ED8", bg: "#DBEAFE" },
  { key: "em_correcao", label: "Em correção", color: "#7C3AED", bg: "#EDE9FE" },
  { key: "aguardando_validacao", label: "Aguardando validação", color: "#0F766E", bg: "#CCFBF1" },
  { key: "resolvido", label: "Resolvido", color: "#15803D", bg: "#DCFCE7" },
  { key: "cancelado", label: "Cancelado", color: "#57534E", bg: "#E7E5E4" },
];

const PRIORIDADES = [
  { key: "baixa", label: "Baixa", color: "#15803D" },
  { key: "media", label: "Média", color: "#B45309" },
  { key: "alta", label: "Alta", color: "#C2410C" },
  { key: "critica", label: "Crítica", color: C.vermelho },
];

type Issue = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee_id: string | null;
  created_by: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

type Comment = { id: string; issue_id: string; author_id: string; content: string; created_at: string };
type Occurrence = { id: string; issue_id: string; reported_by: string; description: string; occurred_at: string };
type Person = { id: string; full_name: string };

const statusInfo = (k: string) => STATUS.find((s) => s.key === k) ?? STATUS[0]!;
const prioInfo = (k: string) => PRIORIDADES.find((p) => p.key === k) ?? PRIORIDADES[1]!;
const fmt = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

const card: React.CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.borda}`,
  borderRadius: 14,
  padding: 16,
};
const input: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 9,
  border: `1px solid ${C.borda}`,
  fontSize: 13,
  color: C.texto,
  background: "#fff",
  outline: "none",
  fontFamily: "inherit",
};
const btn = (filled = false): React.CSSProperties => ({
  padding: "9px 14px",
  borderRadius: 9,
  border: `1px solid ${filled ? C.vinho : C.borda}`,
  background: filled ? C.vinho : "#fff",
  color: filled ? "#fff" : C.texto,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
});

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span style={{ background: bg, color, borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 700 }}>{label}</span>
  );
}

export default function KommoAjustes() {
  const { user, profile, isAdmin } = useAuthProfile();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("todos");
  const [novo, setNovo] = useState<{ open: boolean; title: string; description: string; priority: string; assignee_id: string }>({
    open: false, title: "", description: "", priority: "media", assignee_id: "",
  });
  const [comentario, setComentario] = useState("");
  const [ocorrencia, setOcorrencia] = useState("");

  const nome = (id: string | null) => {
    if (!id) return "Sem responsável";
    if (user && id === user.id) return profile?.full_name || user.email || "Você";
    return people.find((p) => p.id === id)?.full_name || "Usuário";
  };

  async function carregar() {
    const [{ data: rows }, { data: dir }] = await Promise.all([
      supabase.from("kommo_issues").select("*").order("created_at", { ascending: false }),
      supabase.rpc("chat_directory"),
    ]);
    setIssues((rows as Issue[]) ?? []);
    const dirList = ((dir as Person[]) ?? []).slice();
    setPeople(dirList);
    setLoading(false);
  }

  useEffect(() => { void carregar(); }, []);

  useEffect(() => {
    if (!selected) { setComments([]); setOccurrences([]); return; }
    let cancel = false;
    (async () => {
      const [{ data: c }, { data: o }] = await Promise.all([
        supabase.from("kommo_issue_comments").select("*").eq("issue_id", selected).order("created_at"),
        supabase.from("kommo_issue_occurrences").select("*").eq("issue_id", selected).order("occurred_at", { ascending: false }),
      ]);
      if (cancel) return;
      setComments((c as Comment[]) ?? []);
      setOccurrences((o as Occurrence[]) ?? []);
    })();
    return () => { cancel = true; };
  }, [selected]);

  const lista = useMemo(
    () => (filtro === "todos" ? issues : issues.filter((i) => i.status === filtro)),
    [issues, filtro],
  );
  const atual = issues.find((i) => i.id === selected) ?? null;

  const contagem = useMemo(() => {
    const m: Record<string, number> = {};
    for (const i of issues) m[i.status] = (m[i.status] ?? 0) + 1;
    return m;
  }, [issues]);

  async function criar() {
    if (!user || !novo.title.trim()) return;
    const { data, error } = await supabase
      .from("kommo_issues")
      .insert({
        title: novo.title.trim(),
        description: novo.description.trim(),
        priority: novo.priority,
        assignee_id: novo.assignee_id || null,
        created_by: user.id,
      })
      .select()
      .single();
    if (error || !data) return;
    setIssues((prev) => [data as Issue, ...prev]);
    setSelected((data as Issue).id);
    setNovo({ open: false, title: "", description: "", priority: "media", assignee_id: "" });
    if (novo.assignee_id && novo.assignee_id !== user.id) {
      await supabase.from("notifications").insert({
        user_id: novo.assignee_id,
        kind: "mencao",
        title: "Você é o responsável por um ajuste do Kommo",
        body: novo.title.trim(),
        module_key: "kommo_ajustes",
        ref_id: (data as Issue).id,
      });
    }
  }

  async function atualizar(patch: Partial<Issue>) {
    if (!atual) return;
    const next = { ...patch } as Partial<Issue>;
    if (patch.status) next.resolved_at = patch.status === "resolvido" ? new Date().toISOString() : null;
    setIssues((prev) => prev.map((i) => (i.id === atual.id ? { ...i, ...next } as Issue : i)));
    await supabase.from("kommo_issues").update(next).eq("id", atual.id);
    if (patch.assignee_id && user && patch.assignee_id !== user.id) {
      await supabase.from("notifications").insert({
        user_id: patch.assignee_id,
        kind: "mencao",
        title: "Você é o responsável por um ajuste do Kommo",
        body: atual.title,
        module_key: "kommo_ajustes",
        ref_id: atual.id,
      });
    }
  }

  async function apagar(id: string) {
    setIssues((prev) => prev.filter((i) => i.id !== id));
    if (selected === id) setSelected(null);
    await supabase.from("kommo_issues").delete().eq("id", id);
  }

  async function comentar() {
    if (!user || !atual || !comentario.trim()) return;
    const { data } = await supabase
      .from("kommo_issue_comments")
      .insert({ issue_id: atual.id, author_id: user.id, content: comentario.trim() })
      .select()
      .single();
    if (data) setComments((prev) => [...prev, data as Comment]);
    setComentario("");
  }

  async function registrarOcorrencia() {
    if (!user || !atual || !ocorrencia.trim()) return;
    const { data } = await supabase
      .from("kommo_issue_occurrences")
      .insert({ issue_id: atual.id, reported_by: user.id, description: ocorrencia.trim() })
      .select()
      .single();
    if (data) setOccurrences((prev) => [data as Occurrence, ...prev]);
    setOcorrencia("");
  }

  if (loading) return <div style={{ color: C.suave, fontSize: 13 }}>Carregando ajustes…</div>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => setFiltro("todos")} style={{ ...btn(filtro === "todos"), padding: "7px 12px" }}>
            Todos ({issues.length})
          </button>
          {STATUS.map((s) => (
            <button key={s.key} onClick={() => setFiltro(s.key)} style={{ ...btn(filtro === s.key), padding: "7px 12px" }}>
              {s.label} ({contagem[s.key] ?? 0})
            </button>
          ))}
        </div>
        <button onClick={() => setNovo((n) => ({ ...n, open: !n.open }))} style={{ ...btn(true), display: "flex", gap: 6, alignItems: "center" }}>
          <Plus size={15} /> Novo ajuste
        </button>
      </div>

      {novo.open && (
        <div style={{ ...card, display: "grid", gap: 10 }}>
          <input style={input} placeholder="Título do problema" value={novo.title}
            onChange={(e) => setNovo({ ...novo, title: e.target.value })} />
          <textarea style={{ ...input, minHeight: 80, resize: "vertical" }} placeholder="Descreva o problema, impacto e como reproduzir"
            value={novo.description} onChange={(e) => setNovo({ ...novo, description: e.target.value })} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <select style={{ ...input, width: 180 }} value={novo.priority} onChange={(e) => setNovo({ ...novo, priority: e.target.value })}>
              {PRIORIDADES.map((p) => <option key={p.key} value={p.key}>Prioridade: {p.label}</option>)}
            </select>
            <select style={{ ...input, width: 240 }} value={novo.assignee_id} onChange={(e) => setNovo({ ...novo, assignee_id: e.target.value })}>
              <option value="">Sem responsável</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
            <button onClick={() => void criar()} style={btn(true)}>Criar ajuste</button>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) minmax(300px, 1.2fr)", gap: 16 }} className="kommo-ajustes-grid">
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          {lista.length === 0 && (
            <div style={{ ...card, color: C.suave, fontSize: 13, display: "flex", gap: 8 }}>
              <AlertTriangle size={16} /> Nenhum ajuste nesse status.
            </div>
          )}
          {lista.map((i) => {
            const s = statusInfo(i.status);
            const p = prioInfo(i.priority);
            const ativo = i.id === selected;
            return (
              <button key={i.id} onClick={() => setSelected(ativo ? null : i.id)}
                style={{ ...card, textAlign: "left", cursor: "pointer", borderColor: ativo ? C.vermelho : C.borda, boxShadow: ativo ? "0 2px 12px rgba(214,40,57,.12)" : "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}>
                  <strong style={{ fontSize: 14, color: C.texto }}>{i.title}</strong>
                  <Badge label={s.label} color={s.color} bg={s.bg} />
                </div>
                <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, color: C.suave, alignItems: "center" }}>
                  <span style={{ display: "flex", gap: 4, alignItems: "center" }}><User size={13} /> {nome(i.assignee_id)}</span>
                  <span style={{ color: p.color, fontWeight: 700 }}>{p.label}</span>
                  <span>{fmt(i.created_at)}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          {!atual && (
            <div style={{ ...card, color: C.suave, fontSize: 13 }}>Selecione um ajuste para ver detalhes, comentários e ocorrências.</div>
          )}
          {atual && (
            <>
              <div style={{ ...card, display: "grid", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong style={{ fontSize: 16, color: C.vinho }}>{atual.title}</strong>
                  {(isAdmin || atual.created_by === user?.id) && (
                    <button onClick={() => void apagar(atual.id)} title="Apagar ajuste"
                      style={{ background: "none", border: "none", cursor: "pointer", color: C.suave }}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                {atual.description && <p style={{ margin: 0, fontSize: 13, color: C.texto, whiteSpace: "pre-wrap" }}>{atual.description}</p>}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <select style={{ ...input, width: 210 }} value={atual.status} onChange={(e) => void atualizar({ status: e.target.value })}>
                    {STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                  <select style={{ ...input, width: 170 }} value={atual.priority} onChange={(e) => void atualizar({ priority: e.target.value })}>
                    {PRIORIDADES.map((p) => <option key={p.key} value={p.key}>Prioridade: {p.label}</option>)}
                  </select>
                  <select style={{ ...input, width: 230 }} value={atual.assignee_id ?? ""} onChange={(e) => void atualizar({ assignee_id: e.target.value || null })}>
                    <option value="">Sem responsável</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </div>
                <div style={{ fontSize: 12, color: C.suave }}>
                  Aberto por {nome(atual.created_by)} em {fmt(atual.created_at)}
                  {atual.resolved_at ? ` • resolvido em ${fmt(atual.resolved_at)}` : ""}
                </div>
              </div>

              <div style={{ ...card, display: "grid", gap: 10 }}>
                <strong style={{ fontSize: 13, color: C.texto }}>Ocorrências associadas ({occurrences.length})</strong>
                <div style={{ display: "flex", gap: 8 }}>
                  <input style={input} placeholder="Nova ocorrência (ex.: erro repetiu hoje às 14h no funil X)"
                    value={ocorrencia} onChange={(e) => setOcorrencia(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void registrarOcorrencia(); }} />
                  <button onClick={() => void registrarOcorrencia()} style={btn()}>Registrar</button>
                </div>
                {occurrences.map((o) => (
                  <div key={o.id} style={{ borderLeft: `3px solid ${C.vermelho}`, paddingLeft: 10, fontSize: 13, color: C.texto }}>
                    {o.description}
                    <div style={{ fontSize: 11, color: C.suave }}>{nome(o.reported_by)} • {fmt(o.occurred_at)}</div>
                  </div>
                ))}
                {occurrences.length === 0 && <span style={{ fontSize: 12, color: C.suave }}>Nenhuma ocorrência registrada.</span>}
              </div>

              <div style={{ ...card, display: "grid", gap: 10 }}>
                <strong style={{ fontSize: 13, color: C.texto, display: "flex", gap: 6, alignItems: "center" }}>
                  <MessageSquare size={15} /> Comentários ({comments.length})
                </strong>
                {comments.map((c) => (
                  <div key={c.id} style={{ background: C.areia, borderRadius: 10, padding: "9px 11px" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.vinho }}>{nome(c.author_id)}
                      <span style={{ fontWeight: 400, color: C.suave, marginLeft: 6 }}>{fmt(c.created_at)}</span>
                    </div>
                    <div style={{ fontSize: 13, color: C.texto, whiteSpace: "pre-wrap" }}>{c.content}</div>
                  </div>
                ))}
                <div style={{ display: "flex", gap: 8 }}>
                  <input style={input} placeholder="Escreva um comentário" value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void comentar(); }} />
                  <button onClick={() => void comentar()} style={btn(true)}>Enviar</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`@media (max-width: 900px){ .kommo-ajustes-grid{ grid-template-columns: 1fr !important; } }`}</style>
    </div>
  );
}
