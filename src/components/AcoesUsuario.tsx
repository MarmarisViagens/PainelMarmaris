import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { undoActivity } from "@/lib/activity.functions";

const C = {
  turquesa: "#D62839",
  ink: "#26181C",
  inkSoft: "#84706F",
  line: "#F0E2DF",
  good: "#1E8A5A",
};

const AREA_LABELS: Record<string, string> = {
  task_boards: "Tarefas — quadro",
  task_board_members: "Tarefas — convite",
  content_items: "Conteúdo — material",
  content_comments: "Conteúdo — comentário",
  meetings: "Agenda — reunião",
  meeting_participants: "Agenda — participante",
  notes: "Notas",
  kommo_issues: "Kommo ajustes — chamado",
  kommo_issue_comments: "Kommo ajustes — comentário",
  kommo_issue_occurrences: "Kommo ajustes — ocorrência",
  area_maturity: "Maturidade",
  areas: "Configurações — área",
  profiles: "Configurações — usuário",
  user_roles: "Configurações — perfil de acesso",
  role_permissions: "Configurações — permissões",
  notifications: "Notificações",
};

const ACTION_LABELS: Record<string, string> = {
  insert: "Criou",
  update: "Alterou",
  delete: "Excluiu",
};

const UNDOABLE = new Set(Object.keys(AREA_LABELS).filter((k) => k !== "notifications"));

type LogRow = {
  id: string;
  table_name: string;
  record_id: string | null;
  action: string;
  summary: string;
  undone_at: string | null;
  created_at: string;
};

const PAGE = 50;

export default function AcoesUsuario({
  userId,
  userName,
  onClose,
}: {
  userId: string;
  userName: string;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [area, setArea] = useState("");
  const [dias, setDias] = useState("30");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const undoFn = useServerFn(undoActivity);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("activity_log")
      .select("id, table_name, record_id, action, summary, undone_at, created_at")
      .eq("actor_id", userId)
      .order("created_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (area) q = q.eq("table_name", area);
    if (dias !== "todos") {
      const d = new Date(Date.now() - Number(dias) * 86400000).toISOString();
      q = q.gte("created_at", d);
    }
    const { data } = await q;
    setRows((data as LogRow[]) ?? []);
    setLoading(false);
  }, [userId, page, area, dias]);

  useEffect(() => {
    void load();
  }, [load]);

  const desfazer = async (row: LogRow) => {
    if (!window.confirm("Desfazer esta ação e restaurar o estado anterior?")) return;
    setBusy(row.id);
    try {
      const res = await undoFn({ data: { log_id: row.id } });
      if (res && "conflict" in res && res.conflict) {
        if (
          window.confirm(
            "Este item foi alterado por outra pessoa depois desta ação. Restaurar mesmo assim?",
          )
        ) {
          await undoFn({ data: { log_id: row.id, force: true } });
        } else {
          setBusy(null);
          return;
        }
      }
      setMsg("Ação desfeita.");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível desfazer.");
    }
    setBusy(null);
    setTimeout(() => setMsg(null), 3200);
  };

  const sel: React.CSSProperties = {
    padding: "7px 10px",
    borderRadius: 9,
    border: `1px solid ${C.line}`,
    fontSize: 13,
    color: C.ink,
    background: "#fff",
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(38,24,28,0.45)",
        zIndex: 4000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: 16,
          width: "min(860px, 100%)",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          border: `1px solid ${C.line}`,
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            borderBottom: `1px solid ${C.line}`,
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontWeight: 800, color: C.ink, fontSize: 15, flex: 1 }}>
            Ações de {userName}
          </div>
          <select value={dias} onChange={(e) => { setPage(0); setDias(e.target.value); }} style={sel}>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="todos">Todo o período</option>
          </select>
          <select value={area} onChange={(e) => { setPage(0); setArea(e.target.value); }} style={sel}>
            <option value="">Todas as áreas</option>
            {Object.entries(AREA_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            onClick={onClose}
            style={{
              padding: "7px 14px",
              borderRadius: 9,
              border: `1px solid ${C.line}`,
              background: "#fff",
              color: C.ink,
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Fechar
          </button>
        </div>

        {msg && (
          <div style={{ padding: "8px 18px", fontSize: 13, color: C.turquesa, fontWeight: 600 }}>{msg}</div>
        )}

        <div style={{ overflowY: "auto", padding: "6px 10px 12px" }}>
          {loading && <div style={{ padding: 18, color: C.inkSoft, fontSize: 13.5 }}>Carregando…</div>}
          {!loading && rows.length === 0 && (
            <div style={{ padding: 18, color: C.inkSoft, fontSize: 13.5 }}>
              Nenhuma ação registrada nesse período.
            </div>
          )}
          {!loading &&
            rows.map((r) => {
              const podeDesfazer = !r.undone_at && UNDOABLE.has(r.table_name) && !!r.record_id;
              return (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 8px",
                    borderBottom: `1px solid ${C.line}`,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, color: C.ink, fontWeight: 600 }}>
                      {ACTION_LABELS[r.action] ?? r.action} · {AREA_LABELS[r.table_name] ?? r.table_name}
                      {r.summary ? ` — ${r.summary}` : ""}
                    </div>
                    <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 2 }}>
                      {new Date(r.created_at).toLocaleString("pt-BR")}
                      {r.undone_at ? " · desfeita" : ""}
                    </div>
                  </div>
                  {r.undone_at ? (
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.good }}>Desfeita</span>
                  ) : podeDesfazer ? (
                    <button
                      disabled={busy === r.id}
                      onClick={() => void desfazer(r)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 8,
                        border: `1px solid ${C.line}`,
                        background: "#fff",
                        color: C.turquesa,
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: busy === r.id ? "wait" : "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {busy === r.id ? "…" : "Desfazer"}
                    </button>
                  ) : (
                    <span style={{ fontSize: 11.5, color: C.inkSoft }}>sem retorno</span>
                  )}
                </div>
              );
            })}
        </div>

        <div
          style={{
            padding: "10px 18px",
            borderTop: `1px solid ${C.line}`,
            display: "flex",
            gap: 8,
            justifyContent: "flex-end",
          }}
        >
          <button
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: `1px solid ${C.line}`,
              background: "#fff",
              color: page === 0 ? C.inkSoft : C.ink,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: page === 0 ? "default" : "pointer",
            }}
          >
            Anterior
          </button>
          <button
            disabled={rows.length < PAGE}
            onClick={() => setPage((p) => p + 1)}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: `1px solid ${C.line}`,
              background: "#fff",
              color: rows.length < PAGE ? C.inkSoft : C.ink,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: rows.length < PAGE ? "default" : "pointer",
            }}
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}
