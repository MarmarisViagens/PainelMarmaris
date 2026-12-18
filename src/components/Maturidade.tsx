import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import { ChevronLeft, ChevronRight, Save, TrendingDown, TrendingUp, Minus } from "lucide-react";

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

const CRITERIOS = [
  { key: "processos", label: "Processos", hint: "Rotinas documentadas, padronizadas e seguidas" },
  { key: "pessoas", label: "Pessoas", hint: "Time completo, treinado e com papéis claros" },
  { key: "dados", label: "Dados", hint: "Indicadores confiáveis e acompanhados" },
  { key: "ferramentas", label: "Ferramentas", hint: "Sistemas adequados e bem utilizados" },
  { key: "resultados", label: "Resultados", hint: "Metas atingidas com consistência" },
] as const;

const NIVEL = ["—", "Inicial", "Em desenvolvimento", "Definido", "Gerenciado", "Otimizado"];

type Scores = Record<string, number>;
type Registro = {
  area_id: string;
  month: string;
  scores: Scores;
  strengths: string;
  weaknesses: string;
  action_plan: string;
};

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
const parseMonth = (iso: string): [number, number] => {
  const parts = iso.split("-");
  return [Number(parts[0] ?? 0), Number(parts[1] ?? 1)];
};
const monthLabel = (iso: string) => {
  const [y, m] = parseMonth(iso);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
};
const shift = (iso: string, delta: number) => {
  const [y, m] = parseMonth(iso);
  return monthKey(new Date(y, m - 1 + delta, 1));
};

const media = (s: Scores) => {
  const vals = CRITERIOS.map((c) => Number(s?.[c.key] || 0)).filter((v) => v > 0);
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
};

const corNota = (n: number) => (n >= 4 ? C.good : n >= 3 ? C.warn : n > 0 ? C.red : C.inkSoft);

const ORDEM_AREAS = ["comercial", "pos-venda", "pós-venda", "marketing", "operac", "financ"];
const ordemArea = (nome: string) => {
  const n = (nome || "").toLowerCase();
  const i = ORDEM_AREAS.findIndex((k) => n.includes(k));
  if (i < 0) return 99;
  // pós-vendas com ou sem acento ocupam a mesma posição
  return i >= 2 ? i - 1 : i;
};

const emptyReg = (area_id: string, month: string): Registro => ({
  area_id,
  month,
  scores: {},
  strengths: "",
  weaknesses: "",
  action_plan: "",
});

export default function Maturidade() {
  const { role } = useAuthProfile();
  const podeEditar = role === "super_admin";
  const [mes, setMes] = useState(() => monthKey(new Date()));
  const [areas, setAreas] = useState<Array<{ id: string; name: string }>>([]);
  const [regs, setRegs] = useState<Record<string, Registro>>({});
  const [anterior, setAnterior] = useState<Record<string, Registro>>({});
  const [serie, setSerie] = useState<Record<string, number[]>>({});
  const [aberta, setAberta] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    supabase
      .from("areas")
      .select("id, name")
      .order("name")
      .then(({ data }) =>
        setAreas(
          (data || [])
            .map((a) => ({ id: a.id, name: a.name }))
            .sort((x, y) => ordemArea(x.name) - ordemArea(y.name) || x.name.localeCompare(y.name)),
        ),
      );
  }, []);

  const carregar = useCallback(async () => {
    setLoading(true);
    const ano = parseMonth(mes)[0];
    const [cur, prev, anoRows] = await Promise.all([
      supabase.from("area_maturity").select("*").eq("month", mes),
      supabase.from("area_maturity").select("*").eq("month", shift(mes, -1)),
      supabase
        .from("area_maturity")
        .select("area_id, month, scores")
        .gte("month", `${ano}-01-01`)
        .lte("month", `${ano}-12-01`),
    ]);
    const serieMap: Record<string, number[]> = {};
    (anoRows.data || []).forEach((r: any) => {
      const idx = parseMonth(r.month)[1] - 1;
      if (idx < 0 || idx > 11) return;
      if (!serieMap[r.area_id]) serieMap[r.area_id] = Array(12).fill(0);
      serieMap[r.area_id]![idx] = media((r.scores || {}) as Scores);
    });
    setSerie(serieMap);
    const map = (rows: any[] | null) => {
      const out: Record<string, Registro> = {};
      (rows || []).forEach((r) => {
        out[r.area_id] = {
          area_id: r.area_id,
          month: r.month,
          scores: (r.scores || {}) as Scores,
          strengths: r.strengths || "",
          weaknesses: r.weaknesses || "",
          action_plan: r.action_plan || "",
        };
      });
      return out;
    };
    setRegs(map(cur.data as any[]));
    setAnterior(map(prev.data as any[]));
    setLoading(false);
  }, [mes]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const get = (areaId: string) => regs[areaId] || emptyReg(areaId, mes);

  const patch = (areaId: string, campo: Partial<Registro>) => {
    setRegs((r) => ({ ...r, [areaId]: { ...get(areaId), ...campo } }));
  };

  const setNota = (areaId: string, criterio: string, nota: number) => {
    const atual = get(areaId);
    const scores = { ...atual.scores };
    if (scores[criterio] === nota) delete scores[criterio];
    else scores[criterio] = nota;
    patch(areaId, { scores });
  };

  const salvar = async (areaId: string) => {
    const reg = get(areaId);
    setSalvando(areaId);
    setAviso("");
    const { error } = await supabase.from("area_maturity").upsert(
      {
        area_id: areaId,
        month: mes,
        scores: reg.scores,
        strengths: reg.strengths,
        weaknesses: reg.weaknesses,
        action_plan: reg.action_plan,
      },
      { onConflict: "area_id,month" },
    );
    setSalvando(null);
    setAviso(error ? `Não foi possível salvar: ${error.message}` : "Avaliação salva.");
    if (!error) carregar();
    setTimeout(() => setAviso(""), 3500);
  };

  const resumo = useMemo(() => {
    const notas = areas.map((a) => ({ area: a, nota: media(get(a.id).scores) }));
    const avaliadas = notas.filter((n) => n.nota > 0);
    const geral = avaliadas.length ? avaliadas.reduce((s, n) => s + n.nota, 0) / avaliadas.length : 0;
    const ordenadas = [...avaliadas].sort((a, b) => b.nota - a.nota);
    return {
      geral,
      avaliadas: avaliadas.length,
      total: areas.length,
      melhor: ordenadas[0] || null,
      pior: ordenadas[ordenadas.length - 1] || null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas, regs]);

  const cardStyle: React.CSSProperties = {
    background: C.card,
    border: `1px solid ${C.line}`,
    borderRadius: 14,
    padding: 14,
  };

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: C.ink }}>Maturidade das áreas</div>
          <div style={{ fontSize: 12.5, color: C.inkSoft }}>
            Avaliação mensal de 1 a 5 por critério, com pontos fortes, fracos e plano de ação.
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
          <button onClick={() => setMes((m) => shift(m, -1))} style={navBtn}>
            <ChevronLeft size={16} />
          </button>
          <div style={{ minWidth: 150, textAlign: "center", fontWeight: 700, fontSize: 13, color: C.ink, textTransform: "capitalize" }}>
            {monthLabel(mes)}
          </div>
          <button onClick={() => setMes((m) => shift(m, 1))} style={navBtn}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {!podeEditar && (
        <div style={{ ...cardStyle, marginBottom: 12, fontSize: 12.5, color: C.inkSoft }}>
          Somente o super admin pode lançar ou editar as avaliações. Você está no modo leitura.
        </div>
      )}
      {aviso && (
        <div style={{ ...cardStyle, marginBottom: 12, fontSize: 12.5, color: C.ink }}>{aviso}</div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 14 }}>
        <Kpi titulo="Maturidade média" valor={resumo.geral ? resumo.geral.toFixed(1) : "—"} sub={`${resumo.avaliadas}/${resumo.total} áreas avaliadas`} cor={corNota(resumo.geral)} />
        <Kpi titulo="Maior maturidade" valor={resumo.melhor ? resumo.melhor.area.name : "—"} sub={resumo.melhor ? `${resumo.melhor.nota.toFixed(1)} / 5` : "sem avaliação"} cor={C.good} />
        <Kpi titulo="Menor maturidade" valor={resumo.pior ? resumo.pior.area.name : "—"} sub={resumo.pior ? `${resumo.pior.nota.toFixed(1)} / 5` : "sem avaliação"} cor={C.red} />
        <Kpi titulo="Nível médio" valor={NIVEL[Math.round(resumo.geral)] || "—"} sub="escala de maturidade" cor={C.petrol} />
      </div>

      {loading ? (
        <div style={{ ...cardStyle, color: C.inkSoft, fontSize: 13 }}>Carregando avaliações…</div>
      ) : areas.length === 0 ? (
        <div style={{ ...cardStyle, color: C.inkSoft, fontSize: 13 }}>
          Cadastre as áreas em Configurações para avaliar a maturidade.
        </div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {areas.map((a) => {
            const reg = get(a.id);
            const nota = media(reg.scores);
            const notaAnt = media(anterior[a.id]?.scores || {});
            const delta = nota && notaAnt ? nota - notaAnt : 0;
            const open = aberta === a.id;
            return (
              <div key={a.id} style={cardStyle}>
                <div
                  onClick={() => setAberta(open ? null : a.id)}
                  style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: C.ink }}>{a.name}</div>
                    <div style={{ fontSize: 11.5, color: C.inkSoft }}>
                      {nota ? NIVEL[Math.round(nota)] : "Sem avaliação neste mês"}
                    </div>
                  </div>
                  {!!notaAnt && !!nota && (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: delta > 0 ? C.good : delta < 0 ? C.red : C.inkSoft }}>
                      {delta > 0 ? <TrendingUp size={14} /> : delta < 0 ? <TrendingDown size={14} /> : <Minus size={14} />}
                      {delta === 0 ? "estável" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "baseline", gap: 3, color: corNota(nota), fontWeight: 800 }}>
                    <span style={{ fontSize: 18 }}>{nota ? nota.toFixed(1) : "—"}</span>
                    <span style={{ fontSize: 11, color: C.inkSoft }}>/5</span>
                  </div>
                  <div style={{ width: 90, height: 6, borderRadius: 99, background: C.bgSoft, overflow: "hidden" }}>
                    <div style={{ width: `${(nota / 5) * 100}%`, height: "100%", background: corNota(nota), transition: "width .25s ease" }} />
                  </div>
                  {open ? <ChevronRight size={16} style={{ transform: "rotate(90deg)", color: C.inkSoft }} /> : <ChevronRight size={16} style={{ color: C.inkSoft }} />}
                </div>

                <GraficoAno
                  dados={(serie[a.id] || Array(12).fill(0)).map((v, i) =>
                    i === parseMonth(mes)[1] - 1 ? nota : v,
                  )}
                  ano={parseMonth(mes)[0]}
                  mesAtual={parseMonth(mes)[1] - 1}
                />


                <div
                  style={{
                    display: "grid",
                    gridTemplateRows: open ? "1fr" : "0fr",
                    opacity: open ? 1 : 0,
                    transition: "grid-template-rows .25s ease, opacity .2s ease",
                  }}
                >
                  <div style={{ overflow: "hidden" }}>
                    <div style={{ paddingTop: 12, display: "grid", gap: 10 }}>
                      {CRITERIOS.map((c) => (
                        <div key={c.key} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                          <div style={{ minWidth: 190 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, color: C.ink }}>{c.label}</div>
                            <div style={{ fontSize: 11, color: C.inkSoft }}>{c.hint}</div>
                          </div>
                          <div style={{ display: "flex", gap: 5 }}>
                            {[1, 2, 3, 4, 5].map((n) => {
                              const sel = Number(reg.scores?.[c.key] || 0) === n;
                              return (
                                <button
                                  key={n}
                                  disabled={!podeEditar}
                                  onClick={() => setNota(a.id, c.key, n)}
                                  title={NIVEL[n]}
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 9,
                                    border: `1px solid ${sel ? corNota(n) : C.line}`,
                                    background: sel ? corNota(n) : "#fff",
                                    color: sel ? "#fff" : C.inkSoft,
                                    fontWeight: 700,
                                    fontSize: 12.5,
                                    cursor: podeEditar ? "pointer" : "default",
                                  }}
                                >
                                  {n}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
                        <Checklist label="Pontos fortes" value={reg.strengths} disabled={!podeEditar} onChange={(v) => patch(a.id, { strengths: v })} />
                        <Checklist label="Pontos fracos" value={reg.weaknesses} disabled={!podeEditar} onChange={(v) => patch(a.id, { weaknesses: v })} />
                        <Checklist label="Plano de ação" value={reg.action_plan} disabled={!podeEditar} onChange={(v) => patch(a.id, { action_plan: v })} />
                      </div>

                      {podeEditar && (
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button
                            onClick={() => salvar(a.id)}
                            disabled={salvando === a.id}
                            style={{
                              display: "flex", alignItems: "center", gap: 7, padding: "8px 14px",
                              borderRadius: 10, border: "none", background: C.red, color: "#fff",
                              fontWeight: 700, fontSize: 12.5, cursor: "pointer",
                            }}
                          >
                            <Save size={15} /> {salvando === a.id ? "Salvando…" : "Salvar avaliação"}
                          </button>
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
    </div>
  );
}

const navBtn: React.CSSProperties = {
  width: 30, height: 30, borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff",
  color: C.ink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
};

const MESES_CURTOS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MESES_LONGOS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function GraficoAno({ dados, ano, mesAtual }: { dados: number[]; ano: number; mesAtual: number }) {
  const W = 640, H = 72, padL = 18, padR = 8, padT = 6, padB = 14;
  const x = (i: number) => padL + (i * (W - padL - padR)) / 11;
  const y = (v: number) => padT + (1 - v / 5) * (H - padT - padB);

  const pontos = dados.map((v, i) => ({ i, v })).filter((p) => p.v > 0);
  const segmentos: Array<Array<{ i: number; v: number }>> = [];
  pontos.forEach((p) => {
    const ultimo = segmentos[segmentos.length - 1];
    if (ultimo && ultimo[ultimo.length - 1]!.i === p.i - 1) ultimo.push(p);
    else segmentos.push([p]);
  });

  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${C.line}` }}>
      <div style={{ fontSize: 10.5, color: C.inkSoft, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 4 }}>
        Evolução {ano}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height: 72, display: "block" }}>
        <defs>
          <linearGradient id="matFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.petrol} stopOpacity={0.16} />
            <stop offset="100%" stopColor={C.petrol} stopOpacity={0} />
          </linearGradient>
        </defs>

        {segmentos.map((seg, si) =>
          seg.length > 1 ? (
            <g key={si}>
              <polygon
                points={`${x(seg[0]!.i)},${y(0)} ${seg.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} ${x(seg[seg.length - 1]!.i)},${y(0)}`}
                fill="url(#matFade)"
              />
              <polyline
                points={seg.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")}
                fill="none"
                stroke={C.petrol}
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ) : (
            <circle key={si} cx={x(seg[0]!.i)} cy={y(seg[0]!.v)} r={1.8} fill={C.petrol} />
          ),
        )}

        {pontos.map((p) => (
          <rect key={p.i} x={x(p.i) - 10} y={0} width={20} height={H - 12} fill="transparent">
            <title>{`${MESES_LONGOS[p.i]}: ${p.v.toFixed(1)}`}</title>
          </rect>
        ))}


        {MESES_CURTOS.map((m, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 5}
            textAnchor="middle"
            fontSize={8.5}
            fill={i === mesAtual ? C.ink : C.inkSoft}
            fontWeight={i === mesAtual ? 700 : 400}
          >
            {m}
          </text>
        ))}
      </svg>
    </div>
  );
}

function Kpi({ titulo, valor, sub, cor }: { titulo: string; valor: string; sub: string; cor: string }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 12px" }}>
      <div style={{ fontSize: 11, color: C.inkSoft, textTransform: "uppercase", letterSpacing: ".05em" }}>{titulo}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: cor, marginTop: 2 }}>{valor}</div>
      <div style={{ fontSize: 11.5, color: C.inkSoft }}>{sub}</div>
    </div>
  );
}

type Item = { done: boolean; text: string };

const parseItens = (raw: string): Item[] =>
  (raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^\[( |x|X)\]\s?(.*)$/);
      if (m) return { done: m[1]!.toLowerCase() === "x", text: m[2] ?? "" };
      return { done: false, text: l.replace(/^[-•]\s?/, "") };
    });

const serializeItens = (itens: Item[]) =>
  itens.filter((i) => i.text.trim()).map((i) => `[${i.done ? "x" : " "}] ${i.text.trim()}`).join("\n");

function Checklist({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const itens = parseItens(value);
  const [novo, setNovo] = useState("");
  const feitos = itens.filter((i) => i.done).length;

  const aplicar = (next: Item[]) => onChange(serializeItens(next));

  const adicionar = () => {
    const t = novo.trim();
    if (!t) return;
    aplicar([...itens, { done: false, text: t }]);
    setNovo("");
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5 }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.ink }}>{label}</div>
        {itens.length > 0 && (
          <div style={{ fontSize: 11, color: C.inkSoft }}>{feitos}/{itens.length}</div>
        )}
      </div>
      <div
        style={{
          border: `1px solid ${C.line}`, borderRadius: 10, padding: 8,
          background: disabled ? C.bgSoft : "#fff", minHeight: 78, display: "grid", gap: 5, alignContent: "start",
        }}
      >
        {itens.length === 0 && (
          <div style={{ fontSize: 12, color: C.inkSoft }}>{disabled ? "—" : "Nenhum item ainda."}</div>
        )}
        {itens.map((it, idx) => (
          <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
            <input
              type="checkbox"
              checked={it.done}
              disabled={disabled}
              onChange={() => aplicar(itens.map((x, i) => (i === idx ? { ...x, done: !x.done } : x)))}
              style={{ marginTop: 3, accentColor: C.good, cursor: disabled ? "default" : "pointer" }}
            />
            <input
              value={it.text}
              disabled={disabled}
              onChange={(e) => aplicar(itens.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)))}
              style={{
                flex: 1, border: "none", outline: "none", background: "transparent",
                fontSize: 12.5, color: it.done ? C.inkSoft : C.ink,
                textDecoration: it.done ? "line-through" : "none", fontFamily: "inherit", padding: 0,
              }}
            />
            {!disabled && (
              <button
                onClick={() => aplicar(itens.filter((_, i) => i !== idx))}
                title="Remover item"
                style={{ border: "none", background: "transparent", color: C.red, cursor: "pointer", fontSize: 13, lineHeight: 1, padding: 0 }}
              >
                ×
              </button>
            )}
          </div>
        ))}
        {!disabled && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, borderTop: `1px dashed ${C.line}`, paddingTop: 6 }}>
            <span style={{ color: C.inkSoft, fontSize: 13, lineHeight: 1 }}>+</span>
            <input
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  adicionar();
                }
              }}
              onBlur={adicionar}
              placeholder="Novo item…"
              style={{
                flex: 1, border: "none", outline: "none", background: "transparent",
                fontSize: 12.5, color: C.ink, fontFamily: "inherit", padding: 0,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
