import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Clock, RefreshCw, Timer, Users } from "lucide-react";

const C = {
  petrol: "#0B3B4A",
  ink: "#12232B",
  inkSoft: "#5B7078",
  line: "#E3EAEC",
  card: "#FFFFFF",
  bgSoft: "#F5F8F9",
  red: "#D62839",
  good: "#1E8A5A",
  warn: "#C9821A",
};

type Pipeline = { id: number; name: string; is_main: boolean; sort: number };
type Status = { id: number; name: string; sort: number; pipeline_id: number };
type Passo = {
  pos: number;
  from_status_id: number;
  from_name: string;
  to_status_id: number;
  to_name: string;
  leads: number;
  avg_hours: number;
  median_hours: number;
};
type PorUsuario = {
  user_id: number | null;
  user_name: string;
  leads: number;
  avg_hours: number;
  median_hours: number;
};
type Parado = {
  lead_id: number;
  lead_name: string;
  user_name: string;
  entered_at: string | null;
  days: number;
};

const PERIODOS = [
  { key: "semana", label: "Semana atual" },
  { key: "semana_ant", label: "Última semana" },
  { key: "mes", label: "Este mês" },
  { key: "mes_ant", label: "Mês anterior" },
  { key: "90", label: "Últimos 90 dias" },
  { key: "180", label: "Últimos 6 meses" },
  { key: "365", label: "Últimos 12 meses" },
  { key: "0", label: "Todo o histórico" },
  { key: "custom", label: "Período personalizado" },
];

const inicioSemana = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dia = (x.getDay() + 6) % 7; // segunda = 0
  x.setDate(x.getDate() - dia);
  return x;
};

function calcularIntervalo(periodo: string, de: string, ate: string) {
  const agora = new Date();
  const fim = new Date();
  let ini: Date;
  switch (periodo) {
    case "semana":
      ini = inicioSemana(agora);
      break;
    case "semana_ant": {
      const iniAtual = inicioSemana(agora);
      ini = new Date(iniAtual.getTime() - 7 * 86400000);
      return { de: ini.toISOString(), ate: iniAtual.toISOString() };
    }
    case "mes":
      ini = new Date(agora.getFullYear(), agora.getMonth(), 1);
      break;
    case "mes_ant": {
      ini = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
      const f = new Date(agora.getFullYear(), agora.getMonth(), 1);
      return { de: ini.toISOString(), ate: f.toISOString() };
    }
    case "custom": {
      const d = de ? new Date(`${de}T00:00:00`) : new Date("2000-01-01");
      const a = ate ? new Date(`${ate}T23:59:59`) : new Date();
      return { de: d.toISOString(), ate: a.toISOString() };
    }
    case "0":
      ini = new Date("2000-01-01");
      break;
    default:
      ini = new Date(Date.now() - Number(periodo) * 86400000);
  }
  return { de: ini.toISOString(), ate: fim.toISOString() };
}

const fmtDur = (h: number | null | undefined) => {
  const v = Number(h ?? 0);
  if (!v || v <= 0) return "—";
  if (v < 1) return `${Math.round(v * 60)} min`;
  if (v < 48) return `${v.toFixed(1).replace(".", ",")} h`;
  const d = v / 24;
  return `${d.toFixed(d < 10 ? 1 : 0).replace(".", ",")} dias`;
};

const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Pós-vendas: não entram na análise de tempo do funil comercial
const POS_VENDAS = ["alane", "ana vitoria"];
const ehPosVendas = (nome: string) => {
  const n = norm(nome);
  return POS_VENDAS.some((p) => n.includes(p));
};

export default function TempoEtapas() {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [pipelineId, setPipelineId] = useState<number | null>(null);
  const [periodo, setPeriodo] = useState("365");
  const [dataDe, setDataDe] = useState("");
  const [dataAte, setDataAte] = useState("");
  const [passos, setPassos] = useState<Passo[]>([]);
  const [porUsuario, setPorUsuario] = useState<PorUsuario[]>([]);
  const [parados, setParados] = useState<Parado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [totalEventos, setTotalEventos] = useState<number | null>(null);
  const [desdeEvento, setDesdeEvento] = useState<string | null>(null);

  // ---- referências ----
  useEffect(() => {
    (async () => {
      const [{ data: pl }, { data: st }] = await Promise.all([
        supabase.from("kommo_pipelines").select("id,name,is_main,sort").order("sort"),
        supabase.from("kommo_statuses").select("id,name,sort,pipeline_id").order("sort"),
      ]);
      const pls = (pl ?? []) as Pipeline[];
      setPipelines(pls);
      setStatuses((st ?? []) as Status[]);
      const vendas =
        pls.find((p) => norm(p.name).includes("funil de vendas")) ??
        pls.find((p) => p.is_main) ??
        pls[0];
      setPipelineId(vendas?.id ?? null);
    })();
  }, []);

  const etapasFunil = useMemo(
    () =>
      statuses
        .filter((s) => s.pipeline_id === pipelineId && s.sort < 10000)
        .sort((a, b) => a.sort - b.sort),
    [statuses, pipelineId],
  );

  // par em destaque: Qualificado -> 1ª Proposta (ou o primeiro par do funil)
  const destaque = useMemo(() => {
    const q = etapasFunil.find((s) => norm(s.name).includes("qualificado"));
    const p = etapasFunil.find((s) => norm(s.name).includes("proposta"));
    if (q && p) return { a: q, b: p };
    if (etapasFunil.length >= 2) return { a: etapasFunil[0]!, b: etapasFunil[1]! };
    return null;
  }, [etapasFunil]);

  const intervalo = useMemo(
    () => calcularIntervalo(periodo, dataDe, dataAte),
    [periodo, dataDe, dataAte],
  );

  const carregar = useCallback(async () => {
    if (!pipelineId) return;
    setCarregando(true);
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown }>;

    const [tempos, evt] = await Promise.all([
      rpc("kommo_stage_times", {
        _pipeline: pipelineId,
        _from: intervalo.de,
        _to: intervalo.ate,
      }),
      supabase
        .from("kommo_lead_stage_events")
        .select("changed_at", { count: "exact" })
        .order("changed_at", { ascending: true })
        .limit(1),
    ]);
    setPassos(((tempos.data ?? []) as Passo[]) || []);
    setTotalEventos(evt.count ?? 0);
    setDesdeEvento(((evt.data ?? [])[0] as { changed_at?: string })?.changed_at ?? null);

    if (destaque) {
      const [usr, stk] = await Promise.all([
        rpc("kommo_stage_times_by_user", {
          _a: destaque.a.id,
          _b: destaque.b.id,
          _from: intervalo.de,
          _to: intervalo.ate,
        }),
        rpc("kommo_stage_stuck", { _status: destaque.a.id, _limit: 15 }),
      ]);
      setPorUsuario(
        (((usr.data ?? []) as PorUsuario[]) || []).filter((u) => !ehPosVendas(u.user_name)),
      );
      setParados((((stk.data ?? []) as Parado[]) || []).filter((p) => !ehPosVendas(p.user_name)));
    } else {
      setPorUsuario([]);
      setParados([]);
    }
    setCarregando(false);
  }, [pipelineId, intervalo, destaque]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const passoDestaque = useMemo(
    () =>
      destaque
        ? passos.find(
            (p) => p.from_status_id === destaque.a.id && p.to_status_id === destaque.b.id,
          )
        : undefined,
    [passos, destaque],
  );

  const maisLento = useMemo(
    () =>
      passos.reduce<Passo | null>(
        (acc, p) => (!acc || Number(p.median_hours) > Number(acc.median_hours) ? p : acc),
        null,
      ),
    [passos],
  );

  const maxMediana = useMemo(
    () => Math.max(1, ...passos.map((p) => Number(p.median_hours) || 0)),
    [passos],
  );

  const semDados = !carregando && passos.length === 0;

  return (
    <div style={{ padding: 20, background: C.bgSoft, minHeight: "100%" }}>
      {/* cabeçalho */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div style={{ flex: 1, minWidth: 240 }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: C.ink }}>
            Tempo por Etapa
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.inkSoft }}>
            Quanto tempo os leads levam para avançar de uma etapa para a outra.
          </p>
        </div>
        <select
          value={pipelineId ?? ""}
          onChange={(e) => setPipelineId(Number(e.target.value))}
          style={selStyle}
        >
          {pipelines.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={periodo} onChange={(e) => setPeriodo(e.target.value)} style={selStyle}>
          {PERIODOS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            type="date"
            value={dataDe}
            onChange={(e) => {
              setDataDe(e.target.value);
              setPeriodo("custom");
            }}
            style={selStyle}
            aria-label="Data inicial"
          />
          <span style={{ fontSize: 12, color: C.inkSoft }}>até</span>
          <input
            type="date"
            value={dataAte}
            onChange={(e) => {
              setDataAte(e.target.value);
              setPeriodo("custom");
            }}
            style={selStyle}
            aria-label="Data final"
          />
        </div>
        <button onClick={() => void carregar()} style={btnStyle} disabled={carregando}>
          <RefreshCw size={14} style={{ animation: carregando ? "spin 1s linear infinite" : undefined }} />
          Atualizar
        </button>
      </div>

      {/* destaque */}
      {destaque && (
        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Timer size={16} color={C.petrol} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>
              {destaque.a.name} → {destaque.b.name}
            </span>
          </div>
          <div style={{ display: "flex", gap: 28, flexWrap: "wrap" }}>
            <Metric label="Tempo médio" valor={fmtDur(passoDestaque?.avg_hours)} />
            <Metric label="Mediana" valor={fmtDur(passoDestaque?.median_hours)} destaque />
            <Metric label="Leads considerados" valor={String(passoDestaque?.leads ?? 0)} />
            <Metric
              label={`Parados em ${destaque.a.name}`}
              valor={String(parados.length ? parados.length : 0)}
            />
          </div>
        </div>
      )}

      {semDados && (
        <div style={{ ...cardStyle, marginBottom: 16, color: C.inkSoft, fontSize: 13 }}>
          Ainda não há histórico de mudanças de etapa para este funil no período. O histórico é
          trazido do Kommo a cada sincronização — assim que a primeira carga terminar, os tempos
          aparecem aqui.
        </div>
      )}

      {/* etapa a etapa */}
      <div style={{ ...cardStyle, marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Clock size={16} color={C.petrol} />
          <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>Etapa a etapa</span>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          {passos.map((p) => {
            const lento = maisLento?.pos === p.pos && passos.length > 1;
            const largura = Math.max(
              2,
              (Number(p.median_hours) / maxMediana) * 100,
            );
            return (
              <div key={`${p.from_status_id}-${p.to_status_id}`}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 12,
                    color: C.ink,
                    marginBottom: 4,
                    gap: 12,
                  }}
                >
                  <span style={{ fontWeight: lento ? 700 : 500 }}>
                    {p.from_name} → {p.to_name}
                    {lento && (
                      <span style={{ color: C.red, marginLeft: 6, fontSize: 11 }}>mais lento</span>
                    )}
                  </span>
                  <span style={{ color: C.inkSoft, whiteSpace: "nowrap" }}>
                    mediana <b style={{ color: C.ink }}>{fmtDur(p.median_hours)}</b> · média{" "}
                    {fmtDur(p.avg_hours)} · {p.leads} leads
                  </span>
                </div>
                <div style={{ height: 6, background: C.line, borderRadius: 999 }}>
                  <div
                    style={{
                      width: `${largura}%`,
                      height: "100%",
                      borderRadius: 999,
                      background: lento ? C.red : C.petrol,
                      transition: "width .4s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
          {!passos.length && !carregando && (
            <span style={{ fontSize: 12, color: C.inkSoft }}>Sem passagens registradas.</span>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 16 }}>
        {/* por vendedora */}
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <Users size={16} color={C.petrol} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>
              Por responsável {destaque ? `(${destaque.a.name} → ${destaque.b.name})` : ""}
            </span>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ color: C.inkSoft, textAlign: "left" }}>
                <th style={thStyle}>Responsável</th>
                <th style={thStyle}>Mediana</th>
                <th style={thStyle}>Média</th>
                <th style={thStyle}>Leads</th>
              </tr>
            </thead>
            <tbody>
              {porUsuario.map((u) => (
                <tr key={`${u.user_id ?? "n"}-${u.user_name}`}>
                  <td style={tdStyle}>{u.user_name}</td>
                  <td style={{ ...tdStyle, fontWeight: 600 }}>{fmtDur(u.median_hours)}</td>
                  <td style={tdStyle}>{fmtDur(u.avg_hours)}</td>
                  <td style={tdStyle}>{u.leads}</td>
                </tr>
              ))}
              {!porUsuario.length && (
                <tr>
                  <td style={{ ...tdStyle, color: C.inkSoft }} colSpan={4}>
                    Sem dados no período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* parados */}
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <Clock size={16} color={C.warn} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>
              Parados agora {destaque ? `em ${destaque.a.name}` : ""}
            </span>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ color: C.inkSoft, textAlign: "left" }}>
                <th style={thStyle}>Lead</th>
                <th style={thStyle}>Responsável</th>
                <th style={thStyle}>Dias parado</th>
              </tr>
            </thead>
            <tbody>
              {parados.map((p) => (
                <tr key={p.lead_id}>
                  <td style={tdStyle}>{p.lead_name}</td>
                  <td style={tdStyle}>{p.user_name}</td>
                  <td
                    style={{
                      ...tdStyle,
                      fontWeight: 600,
                      color: Number(p.days) > 15 ? C.red : Number(p.days) > 7 ? C.warn : C.ink,
                    }}
                  >
                    {String(p.days).replace(".", ",")}
                  </td>
                </tr>
              ))}
              {!parados.length && (
                <tr>
                  <td style={{ ...tdStyle, color: C.inkSoft }} colSpan={3}>
                    Nenhum lead parado nesta etapa.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ fontSize: 11, color: C.inkSoft, marginTop: 14 }}>
        {totalEventos
          ? `Baseado em ${totalEventos.toLocaleString("pt-BR")} mudanças de etapa registradas${
              desdeEvento
                ? ` desde ${new Date(desdeEvento).toLocaleDateString("pt-BR")}`
                : ""
            }. Cada passagem considera a primeira entrada em cada etapa.`
          : "O histórico de mudanças de etapa ainda está sendo trazido do Kommo."}
      </p>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

function Metric({ label, valor, destaque }: { label: string; valor: string; destaque?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: C.inkSoft, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: destaque ? 24 : 20, fontWeight: 700, color: destaque ? C.petrol : C.ink }}>
        {valor}
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 12,
  padding: 16,
};
const selStyle: React.CSSProperties = {
  height: 34,
  padding: "0 10px",
  borderRadius: 8,
  border: `1px solid ${C.line}`,
  background: C.card,
  color: C.ink,
  fontSize: 13,
};
const btnStyle: React.CSSProperties = {
  height: 34,
  padding: "0 12px",
  borderRadius: 8,
  border: `1px solid ${C.line}`,
  background: C.card,
  color: C.ink,
  fontSize: 13,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  cursor: "pointer",
};
const thStyle: React.CSSProperties = {
  fontWeight: 500,
  padding: "6px 4px",
  borderBottom: `1px solid ${C.line}`,
};
const tdStyle: React.CSSProperties = {
  padding: "6px 4px",
  borderBottom: `1px solid ${C.line}`,
  color: C.ink,
};
