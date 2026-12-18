import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, ExternalLink, RefreshCw, Search, Webhook, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import { listarAutomacoesKommo, type KommoAutomacoes, type KommoBot } from "@/lib/kommoAutomacoes.functions";

const C = {
  vinho: "#9E1B2E",
  areia: "#FAF7F5",
  borda: "#EFE3E1",
  texto: "#221317",
  suave: "#7B6B6F",
};

const card: React.CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.borda}`,
  borderRadius: 14,
  padding: 14,
};

const TIPOS: Record<string, string> = {
  regular: "Robô de conversa",
  nps: "Pesquisa NPS",
  greeting: "Saudação",
  autoreply: "Resposta automática",
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

export default function KommoAutomacoes() {
  const buscar = useServerFn(listarAutomacoesKommo);
  const [dados, setDados] = useState<KommoAutomacoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "ativas" | "inativas">("todas");
  const [aberta, setAberta] = useState<KommoBot | null>(null);
  const [notas, setNotas] = useState<Record<number, string>>({});
  const [rascunho, setRascunho] = useState("");
  const [salvando, setSalvando] = useState(false);
  const { user, isAdmin } = useAuthProfile();

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("kommo_automation_notes").select("bot_id, description");
      const mapa: Record<number, string> = {};
      for (const n of data ?? []) mapa[Number(n.bot_id)] = n.description ?? "";
      setNotas(mapa);
    })();
  }, []);

  useEffect(() => {
    setRascunho(aberta ? (notas[aberta.id] ?? "") : "");
  }, [aberta, notas]);

  async function salvarDescricao() {
    if (!aberta) return;
    setSalvando(true);
    await supabase
      .from("kommo_automation_notes")
      .upsert({ bot_id: aberta.id, description: rascunho, updated_by: user?.id ?? null, updated_at: new Date().toISOString() });
    setNotas((n) => ({ ...n, [aberta.id]: rascunho }));
    setSalvando(false);
  }

  async function carregar() {
    setCarregando(true);
    setErro(null);
    try {
      setDados(await buscar());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao consultar o Kommo");
    }
    setCarregando(false);
  }

  useEffect(() => {
    void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bots = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (dados?.bots ?? []).filter(
      (b) =>
        (filtro === "todas" || (filtro === "ativas" ? b.ativo : !b.ativo)) &&
        (!t || b.name.toLowerCase().includes(t)),
    );
  }, [dados, busca, filtro]);

  const ativos = (dados?.bots ?? []).filter((b) => b.ativo).length;
  const inativos = (dados?.bots ?? []).length - ativos;

  if (carregando) return <div style={{ color: C.suave, fontSize: 13 }}>Carregando automações do Kommo…</div>;
  if (erro)
    return (
      <div style={{ ...card, color: C.vinho, fontSize: 13 }}>
        {erro}
        <button onClick={() => void carregar()} style={{ marginLeft: 10, ...card, padding: "5px 10px", cursor: "pointer" }}>
          Tentar de novo
        </button>
      </div>
    );

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(["todas", "ativas", "inativas"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFiltro(f)}
              style={{
                padding: "7px 12px",
                borderRadius: 9,
                border: `1px solid ${filtro === f ? C.vinho : C.borda}`,
                background: filtro === f ? C.vinho : "#fff",
                color: filtro === f ? "#fff" : C.texto,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {f === "todas" ? `Todas (${dados?.bots.length ?? 0})` : f === "ativas" ? `Ativas (${ativos})` : `Inativas (${inativos})`}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, ...card, padding: "6px 10px" }}>
            <Search size={14} color={C.suave} />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar automação"
              style={{ border: "none", outline: "none", fontSize: 13, fontFamily: "inherit", color: C.texto, width: 170 }}
            />
          </div>
          <button onClick={() => void carregar()} style={{ ...card, padding: "8px 12px", cursor: "pointer", display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600 }}>
            <RefreshCw size={14} /> Atualizar
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        {bots.length === 0 && <div style={{ ...card, color: C.suave, fontSize: 13 }}>Nenhuma automação encontrada.</div>}
        {bots.map((b) => (
          <div
            key={b.id}
            onClick={() => setAberta(b)}
            style={{ ...card, display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
          >
            <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
              <span style={{ background: C.areia, borderRadius: 10, padding: 8, display: "flex" }}>
                <Bot size={16} color={C.vinho} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: C.texto, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {b.name}
                </div>
                <div style={{ fontSize: 12, color: C.suave }}>
                  {TIPOS[b.tipo] ?? b.tipo} · ID {b.id}
                </div>
              </div>
            </div>
            <span
              style={{
                borderRadius: 999,
                padding: "3px 10px",
                fontSize: 11,
                fontWeight: 700,
                background: b.ativo ? "#DCFCE7" : "#E7E5E4",
                color: b.ativo ? "#15803D" : "#57534E",
              }}
            >
              {b.ativo ? "Ativa" : "Inativa"}
            </span>
          </div>
        ))}
      </div>

      {(dados?.webhooks.length ?? 0) > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.texto, display: "flex", gap: 6, alignItems: "center" }}>
            <Webhook size={15} color={C.vinho} /> Integrações automáticas (webhooks)
          </div>
          {dados?.webhooks.map((w) => (
            <div key={w.id} style={{ ...card, display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, color: C.texto, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.destino}</div>
                <div style={{ fontSize: 12, color: C.suave }}>
                  {w.eventos.join(", ") || "sem eventos"} · desde {fmt(w.criadoEm)}
                </div>
              </div>
              <span
                style={{
                  borderRadius: 999,
                  padding: "3px 10px",
                  fontSize: 11,
                  fontWeight: 700,
                  background: w.desativado ? "#E7E5E4" : "#DCFCE7",
                  color: w.desativado ? "#57534E" : "#15803D",
                }}
              >
                {w.desativado ? "Inativa" : "Ativa"}
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ fontSize: 11, color: C.suave }}>
        Dados lidos direto do Kommo em {dados ? new Date(dados.atualizadoEm).toLocaleString("pt-BR") : "—"}.
      </div>

      {aberta && (
        <div
          onClick={() => setAberta(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(20,10,14,.42)", zIndex: 3000, display: "flex", justifyContent: "flex-end" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(420px, 92vw)", height: "100%", background: "#fff", padding: 20, overflowY: "auto", display: "grid", gap: 14, alignContent: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 700, color: C.texto }}>{aberta.name}</div>
                <div style={{ fontSize: 12, color: C.suave, marginTop: 2 }}>
                  {TIPOS[aberta.tipo] ?? aberta.tipo} · ID {aberta.id}
                </div>
              </div>
              <button onClick={() => setAberta(null)} style={{ border: "none", background: "transparent", cursor: "pointer", color: C.suave }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "grid", gap: 8 }}>
              {[
                ["Situação", aberta.ativo ? "Ativa" : "Inativa"],
                ["Tipo", TIPOS[aberta.tipo] ?? aberta.tipo],
                ["Editor visual", aberta.visual ? "Sim" : "Não"],
              ].map(([k, v]) => (
                <div key={k as string} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, borderBottom: `1px solid ${C.borda}`, paddingBottom: 6 }}>
                  <span style={{ color: C.suave }}>{k}</span>
                  <span style={{ color: C.texto, fontWeight: 600 }}>{v}</span>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.texto }}>Detalhamento</div>
              {isAdmin ? (
                <>
                  <textarea
                    value={rascunho}
                    onChange={(e) => setRascunho(e.target.value)}
                    placeholder="Descreva o que essa automação faz, quando dispara e quem cuida dela."
                    style={{ minHeight: 160, padding: 10, borderRadius: 10, border: `1px solid ${C.borda}`, fontSize: 13, fontFamily: "inherit", color: C.texto, resize: "vertical", outline: "none" }}
                  />
                  <button
                    onClick={() => void salvarDescricao()}
                    disabled={salvando}
                    style={{ justifySelf: "start", padding: "8px 14px", borderRadius: 9, border: `1px solid ${C.vinho}`, background: C.vinho, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                  >
                    {salvando ? "Salvando…" : "Salvar detalhamento"}
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 13, color: rascunho ? C.texto : C.suave, whiteSpace: "pre-wrap" }}>
                  {rascunho || "Ainda sem detalhamento registrado."}
                </div>
              )}
            </div>

            <a
              href={`https://crmmarmaris.kommo.com/settings/bots/edit/${aberta.id}`}
              target="_blank"
              rel="noreferrer"
              style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600, color: C.vinho, textDecoration: "none" }}
            >
              <ExternalLink size={14} /> Abrir fluxo no Kommo
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
