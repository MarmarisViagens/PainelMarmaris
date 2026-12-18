import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const C = { ink: "#26181C", inkSoft: "#84706F", line: "#F0E2DF", red: "#D62839", good: "#1E8A5A", areia: "#FAF6F4" };

type Setor = "vendas" | "pos_venda" | "gestao" | "outro";
type Cfg = { setor: Setor; visivel: boolean; ranking: boolean; metas: boolean };
type KUser = { id: number; name: string; email: string };
type Stat = { leads: number; abertos: number; vendas: number; ultimo: number };

const SETORES: { key: Setor; label: string }[] = [
  { key: "vendas", label: "Vendas (comercial)" },
  { key: "pos_venda", label: "Pós-venda" },
  { key: "gestao", label: "Gestão / MKT" },
  { key: "outro", label: "Outro setor / inativo" },
];
const KEY = "kommo_users_config";

function padrao(nome: string, stat?: Stat): Cfg {
  const n = nome.trim().toLowerCase();
  if (n.startsWith("ana") || n.startsWith("alane")) return { setor: "pos_venda", visivel: true, ranking: false, metas: false };
  if (!stat?.leads) return { setor: "gestao", visivel: true, ranking: false, metas: false };
  return { setor: "vendas", visivel: true, ranking: true, metas: true };
}

export default function SincronizacaoKommo({ isAdmin }: { isAdmin: boolean }) {
  const [users, setUsers] = useState<KUser[]>([]);
  const [stats, setStats] = useState<Record<number, Stat>>({});
  const [cfg, setCfg] = useState<Record<string, Cfg>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const [u, c] = await Promise.all([
        supabase.from("kommo_users").select("id,name,email"),
        supabase.from("org_settings").select("value").eq("key", KEY).maybeSingle(),
      ]);
      setUsers(((u.data ?? []) as KUser[]).map((x) => ({ ...x, id: Number(x.id) })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
      setCfg((c.data?.value as Record<string, Cfg>) ?? {});
      const st: Record<number, Stat> = {};
      for (let p = 0; p < 60; p++) {
        const { data } = await supabase.from("kommo_leads")
          .select("responsible_user_id,is_won,is_lost,updated_at_kommo")
          .range(p * 1000, p * 1000 + 999);
        for (const l of data ?? []) {
          const id = Number(l.responsible_user_id);
          const s = (st[id] ??= { leads: 0, abertos: 0, vendas: 0, ultimo: 0 });
          s.leads++;
          if (l.is_won) s.vendas++;
          else if (!l.is_lost) s.abertos++;
          const t = l.updated_at_kommo ? Date.parse(l.updated_at_kommo) : 0;
          if (t > s.ultimo) s.ultimo = t;
        }
        if (!data || data.length < 1000) break;
      }
      setStats(st);
      setLoading(false);
    })();
  }, []);

  const get = (u: KUser): Cfg => cfg[u.id] ?? padrao(u.name, stats[u.id]);

  async function salvar(u: KUser, patch: Partial<Cfg>) {
    let next = { ...get(u), ...patch };
    if (patch.setor && patch.setor !== "vendas") next = { ...next, ranking: false, metas: false };
    if (patch.setor === "vendas") next = { ...next, ranking: true, metas: true };
    const all = { ...cfg, [u.id]: next };
    setCfg(all);
    const { error } = await supabase.from("org_settings").upsert({ key: KEY, value: all as never, updated_at: new Date().toISOString() });
    setMsg(error ? "Erro ao salvar: " + error.message : `${u.name} atualizado. Recarregue as telas de vendas para ver a mudança.`);
    setTimeout(() => setMsg(""), 3500);
  }

  const lista = useMemo(() => users, [users]);
  const th: React.CSSProperties = { textAlign: "left", fontSize: 11, textTransform: "uppercase", letterSpacing: ".06em", color: C.inkSoft, padding: "10px 8px", borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "10px 8px", borderBottom: `1px solid ${C.line}`, fontSize: 13, color: C.ink, verticalAlign: "middle" };

  if (loading) return <div style={{ color: C.inkSoft, fontSize: 14 }}>Carregando usuários do Kommo…</div>;

  const Check = ({ on, dis, onChange }: { on: boolean; dis?: boolean; onChange: (v: boolean) => void }) => (
    <input type="checkbox" checked={on} disabled={!isAdmin || dis} onChange={(e) => onChange(e.target.checked)} style={{ width: 16, height: 16, accentColor: C.red, cursor: "pointer" }} />
  );

  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>Usuários sincronizados do Kommo</div>
      <div style={{ fontSize: 12.5, color: C.inkSoft, margin: "4px 0 14px" }}>
        Defina o setor de cada pessoa e onde ela aparece. Desligar não apaga o histórico: as vendas passadas continuam somando no total da equipe.
      </div>
      {msg && <div style={{ fontSize: 12.5, color: C.good, marginBottom: 10 }}>{msg}</div>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={th}>Usuário</th><th style={th}>Leads</th><th style={th}>Em aberto</th><th style={th}>Vendas</th>
              <th style={th}>Última movimentação</th><th style={th}>Setor</th>
              <th style={th} title="Aparece no filtro de vendedoras e listas">Visível</th>
              <th style={th} title="Entra no ranking e desempenho por vendedora">Ranking</th>
              <th style={th} title="Recebe meta individual (distribuída por nível)">Metas</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((u) => {
              const c = get(u);
              const s = stats[u.id];
              return (
                <tr key={u.id} style={{ opacity: c.visivel ? 1 : 0.55 }}>
                  <td style={td}><div style={{ fontWeight: 700 }}>{u.name}</div><div style={{ fontSize: 11.5, color: C.inkSoft }}>{u.email} · #{u.id}</div></td>
                  <td style={td}>{(s?.leads ?? 0).toLocaleString("pt-BR")}</td>
                  <td style={td}>{(s?.abertos ?? 0).toLocaleString("pt-BR")}</td>
                  <td style={td}>{(s?.vendas ?? 0).toLocaleString("pt-BR")}</td>
                  <td style={td}>{s?.ultimo ? new Date(s.ultimo).toLocaleDateString("pt-BR") : "—"}</td>
                  <td style={td}>
                    <select value={c.setor} disabled={!isAdmin} onChange={(e) => salvar(u, { setor: e.target.value as Setor })}
                      style={{ padding: "6px 8px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5, background: "#fff", color: C.ink }}>
                      {SETORES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </select>
                  </td>
                  <td style={td}><Check on={c.visivel} onChange={(v) => salvar(u, { visivel: v })} /></td>
                  <td style={td}><Check on={c.ranking} dis={c.setor !== "vendas"} onChange={(v) => salvar(u, { ranking: v })} /></td>
                  <td style={td}><Check on={c.metas} dis={c.setor !== "vendas"} onChange={(v) => salvar(u, { metas: v })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 12, lineHeight: 1.6 }}>
        <b>Visível:</b> aparece nos filtros e listas de vendedoras. <b>Ranking:</b> entra no desempenho por vendedora da Visão Geral. <b>Metas:</b> recebe meta individual e entra na divisão por nível. Só o setor "Vendas" pode entrar em ranking e metas.
      </div>
    </div>
  );
}
