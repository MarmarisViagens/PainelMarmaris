import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  MapPin,
  Mic,
  Pencil,
  Plus,
  Square,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { interpretarReuniaoPorVoz } from "@/lib/voiceMeeting.functions";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { syncGoogleCalendar } from "@/lib/googleCalendar.functions";
import { useAuthProfile } from "@/hooks/useAuthProfile";

/* paleta alinhada ao painel principal */
const C = {
  turquesa: "#D62839",
  turquesaDark: "#9E1B2E",
  areia: "#FAF6F4",
  ink: "#26181C",
  inkSoft: "#84706F",
  card: "#FFFFFF",
  line: "#F0E2DF",
  good: "#1E8A5A",
};

type Pessoa = { id: string; full_name: string | null };
type Participante = { id: string; user_id: string; status: string };
type Reuniao = {
  id: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
  created_by: string;
  meeting_participants: Participante[];
};
type Nota = { id: string; title: string; content: string; updated_at: string };
type PreReuniao = {
  titulo: string; descricao: string; local: string;
  data: string; inicio: string; fim: string; convidados: string[];
};

const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

const chave = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

const inp: React.CSSProperties = {
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  padding: "7px 10px",
  fontSize: 12.5,
  color: C.ink,
  background: "#fff",
  outline: "none",
  fontWeight: 600,
  width: "100%",
  boxSizing: "border-box",
};

function Bloco({
  titulo,
  icone,
  acao,
  children,
  maxH,
}: {
  titulo: string;
  icone: React.ReactNode;
  acao?: React.ReactNode;
  children: React.ReactNode;
  maxH?: number;
}) {
  return (
    <div
      style={{
        background: C.card,
        border: `1px solid ${C.line}`,
        borderRadius: 14,
        padding: 12,
        boxShadow: "0 6px 18px rgba(34,19,23,.05)",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
        <span style={{ color: C.turquesa, display: "flex" }}>{icone}</span>
        <strong style={{ fontSize: 12.5, color: C.ink, flex: 1, minWidth: 0 }}>{titulo}</strong>
        {acao}
      </div>
      <div style={maxH ? { overflowY: "auto", maxHeight: maxH, minHeight: 0, scrollbarGutter: "stable" } : { minHeight: 0 }}>{children}</div>
    </div>
  );
}

export default function PainelLateralTarefas() {
  const { profile } = useAuthProfile();
  const meuId = profile?.id || null;

  const [recolhido, setRecolhido] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("mm_painel_tarefas_recolhido") === "1";
  });
  useEffect(() => {
    try {
      window.localStorage.setItem("mm_painel_tarefas_recolhido", recolhido ? "1" : "0");
    } catch { /* ignora */ }
  }, [recolhido]);

  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [reunioes, setReunioes] = useState<Reuniao[]>([]);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [mesRef, setMesRef] = useState(() => {
    const h = new Date();
    return new Date(h.getFullYear(), h.getMonth(), 1);
  });
  const [diaSel, setDiaSel] = useState<string>(() => chave(new Date()));
  const [modal, setModal] = useState<null | { id?: string; pre?: PreReuniao }>(null);

  const sincronizarGoogleFn = useServerFn(syncGoogleCalendar);

  useEffect(() => {
    if (!meuId) return;
    // envia reuniões e tarefas com prazo para a agenda pessoal (somente ida)
    void sincronizarGoogleFn({}).catch(() => null);
  }, [meuId, sincronizarGoogleFn]);



  const carregarReunioes = useCallback(async () => {
    const { data } = await supabase
      .from("meetings")
      .select("id,title,description,location,starts_at,ends_at,created_by,meeting_participants(id,user_id,status)")
      .order("starts_at", { ascending: true });
    setReunioes((data as unknown as Reuniao[]) || []);
  }, []);

  const carregarNotas = useCallback(async () => {
    const { data } = await supabase
      .from("notes")
      .select("id,title,content,updated_at")
      .order("updated_at", { ascending: false });
    setNotas((data as Nota[]) || []);
  }, []);

  useEffect(() => {
    if (!meuId) return;
    void (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("active", true)
        .order("full_name");
      setPessoas((data as Pessoa[]) || []);
    })();
    void carregarReunioes();
    void carregarNotas();
  }, [meuId, carregarReunioes, carregarNotas]);

  const nomeDe = useCallback(
    (id: string) => pessoas.find((p) => p.id === id)?.full_name || "colaborador",
    [pessoas],
  );

  const minhaSituacao = useCallback(
    (r: Reuniao) => {
      if (r.created_by === meuId) return "aceito";
      return (r.meeting_participants || []).find((p) => p.user_id === meuId)?.status || "pendente";
    },
    [meuId],
  );

  const confirmadas = useMemo(
    () => reunioes.filter((r) => minhaSituacao(r) === "aceito"),
    [reunioes, minhaSituacao],
  );
  const pendentes = useMemo(
    () => reunioes.filter((r) => minhaSituacao(r) === "pendente"),
    [reunioes, minhaSituacao],
  );

  const porDia = useMemo(() => {
    const m: Record<string, Reuniao[]> = {};
    confirmadas.forEach((r) => {
      const k = chave(new Date(r.starts_at));
      (m[k] = m[k] || []).push(r);
    });
    return m;
  }, [confirmadas]);

  const proximas = useMemo(() => {
    const agora = Date.now() - 60 * 60 * 1000;
    return confirmadas
      .filter((r) => new Date(r.starts_at).getTime() >= agora)
      .slice(0, 8);
  }, [confirmadas]);

  /* ---------- calendário ---------- */
  const grade = useMemo(() => {
    const inicio = new Date(mesRef.getFullYear(), mesRef.getMonth(), 1);
    const offset = inicio.getDay();
    const dias = new Date(mesRef.getFullYear(), mesRef.getMonth() + 1, 0).getDate();
    const celulas: (Date | null)[] = [];
    for (let i = 0; i < offset; i++) celulas.push(null);
    for (let d = 1; d <= dias; d++) celulas.push(new Date(mesRef.getFullYear(), mesRef.getMonth(), d));
    while (celulas.length % 7 !== 0) celulas.push(null);
    return celulas;
  }, [mesRef]);

  /* ---------- responder convite ---------- */
  async function responder(r: Reuniao, status: "aceito" | "recusado") {
    const linha = (r.meeting_participants || []).find((p) => p.user_id === meuId);
    if (!linha) return;
    await supabase.from("meeting_participants").update({ status }).eq("id", linha.id);
    await carregarReunioes();
    if (status === "aceito") {
      try {
        await sincronizarGoogleFn({});
      } catch (e) {
        console.error("Falha ao enviar a reunião para o Google Agenda:", e);
      }
    }
  }

  async function excluirReuniao(r: Reuniao) {
    await supabase.from("meetings").delete().eq("id", r.id);
    await carregarReunioes();
  }

  /* ---------- notas ---------- */
  const [notaAberta, setNotaAberta] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function novaNota() {
    if (!meuId) return;
    const { data } = await supabase
      .from("notes")
      .insert({ user_id: meuId, title: "", content: "" })
      .select("id,title,content,updated_at")
      .single();
    if (data) {
      setNotas((n) => [data as Nota, ...n]);
      setNotaAberta((data as Nota).id);
      setRascunho("");
    }
  }

  function editarNota(texto: string) {
    setRascunho(texto);
    if (!notaAberta) return;
    const id = notaAberta;
    const titulo = (texto.split("\n")[0] || "").slice(0, 80);
    setNotas((ns) => ns.map((n) => (n.id === id ? { ...n, title: titulo, content: texto } : n)));
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void supabase.from("notes").update({ title: titulo, content: texto }).eq("id", id);
    }, 700);
  }

  async function excluirNota(id: string) {
    await supabase.from("notes").delete().eq("id", id);
    setNotas((ns) => ns.filter((n) => n.id !== id));
    if (notaAberta === id) {
      setNotaAberta(null);
      setRascunho("");
    }
  }

  /* ---------- agendamento por voz ---------- */
  const interpretarVozFn = useServerFn(interpretarReuniaoPorVoz);
  const [gravando, setGravando] = useState(false);
  const [processandoVoz, setProcessandoVoz] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const vozRef = useRef<{
    stream: MediaStream;
    ctx: AudioContext;
    node: ScriptProcessorNode;
    source: MediaStreamAudioSourceNode;
    pcm: Float32Array[];
  } | null>(null);

  function montarWav(pcm: Float32Array[], sampleRate: number) {
    let total = 0;
    for (const c of pcm) total += c.length;
    const alvo = 16000;
    const passo = sampleRate / alvo;
    const n = Math.floor(total / passo);
    const flat = new Float32Array(total);
    let off = 0;
    for (const c of pcm) { flat.set(c, off); off += c.length; }
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const txt = (p: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); };
    txt(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); txt(8, "WAVEfmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, alvo, true); dv.setUint32(28, alvo * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    txt(36, "data"); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const v = flat[Math.floor(i * passo)] ?? 0;
      const s = Math.max(-1, Math.min(1, v));
      dv.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return { blob: new Blob([buf], { type: "audio/wav" }), amostras: n };
  }

  async function iniciarVoz() {
    setErroVoz(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      if (ctx.state === "suspended") await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createScriptProcessor(4096, 1, 1);
      const pcm: Float32Array[] = [];
      node.onaudioprocess = (e) => { pcm.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      source.connect(node);
      node.connect(ctx.destination);
      vozRef.current = { stream, ctx, node, source, pcm };
      setGravando(true);
    } catch {
      setErroVoz("permita o microfone");
    }
  }

  async function pararVoz() {
    const v = vozRef.current;
    vozRef.current = null;
    setGravando(false);
    if (!v) return;
    try { v.node.disconnect(); v.source.disconnect(); } catch { /* ignora */ }
    v.stream.getTracks().forEach((t) => t.stop());
    const taxa = v.ctx.sampleRate;
    const { blob, amostras } = montarWav(v.pcm, taxa);
    try { await v.ctx.close(); } catch { /* ignora */ }
    if (amostras < 8000) { setErroVoz("fale por pelo menos 1 segundo"); return; }
    setProcessandoVoz(true);
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const res = await interpretarVozFn({
        data: {
          audioBase64: btoa(bin),
          mimeType: "audio/wav",
          hoje: chave(new Date()),
          pessoas: pessoas
            .filter((p) => p.id !== meuId)
            .map((p) => ({ id: p.id, nome: p.full_name || "sem nome" })),
        },
      });
      if (res.erro) { setErroVoz(res.erro); return; }
      if (!meuId || !res.titulo.trim() || !res.data) { setErroVoz("não entendi o agendamento"); return; }
      const startsAt = new Date(`${res.data}T${res.inicio || "09:00"}:00`).toISOString();
      const endsAt = res.fim ? new Date(`${res.data}T${res.fim}:00`).toISOString() : null;
      const { data: nova, error } = await supabase
        .from("meetings")
        .insert({
          title: res.titulo.trim(),
          description: res.descricao,
          location: res.local,
          starts_at: startsAt,
          ends_at: endsAt,
          created_by: meuId,
        })
        .select("id")
        .single();
      if (error || !nova) { setErroVoz("não consegui salvar a reunião"); return; }
      if (res.convidados.length) {
        await supabase.from("meeting_participants").insert(
          res.convidados.map((uid) => ({ meeting_id: nova.id, user_id: uid, invited_by: meuId, status: "pendente" })),
        );
        await supabase.from("notifications").insert(
          res.convidados.map((uid) => ({
            user_id: uid,
            kind: "convite",
            title: "Convite de reunião",
            body: `${profile?.full_name || "Alguém"} convidou você para “${res.titulo.trim()}” em ${new Date(startsAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Responda na agenda em Tarefas.`,
            module_key: "tasks",
            ref_id: nova.id,
          })),
        );
      }
      setDiaSel(res.data);
      await carregarReunioes();
      try { await sincronizarGoogleFn({}); } catch (e) { console.error("Falha ao enviar ao Google Agenda:", e); }
    } catch {
      setErroVoz("não consegui processar o áudio");
    } finally {
      setProcessandoVoz(false);
    }
  }


  if (recolhido) {
    return (
      <div style={{ flexShrink: 0, width: 40, position: "sticky", top: 12, alignSelf: "flex-start" }}>
        <button
          onClick={() => setRecolhido(false)}
          title="Expandir agenda e notas"
          style={{
            width: 40, height: 96, borderRadius: 12, cursor: "pointer",
            border: `1px solid ${C.line}`, background: C.card, color: C.turquesa,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6,
          }}
        >
          <ChevronsRight size={16} />
          <CalendarDays size={15} />
          <StickyNote size={15} />
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        style={{
          flexShrink: 0,
          width: 320,
          maxWidth: "100%",
          position: "sticky",
          top: 12,
          alignSelf: "flex-start",
          maxHeight: "calc(100vh - 24px)",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={() => setRecolhido(true)}
            style={{
              border: `1px solid ${C.line}`, background: C.card, color: C.inkSoft, cursor: "pointer",
              borderRadius: 999, padding: "6px 12px", fontSize: 11.5, fontWeight: 800,
              display: "flex", alignItems: "center", gap: 6,
            }}
          >
            <ChevronsLeft size={14} /> Recolher painel
          </button>
          <button
            onClick={gravando ? pararVoz : iniciarVoz}
            disabled={processandoVoz}
            title={gravando ? "Parar e criar agendamento" : "Agendar por voz"}
            style={{
              width: 30, height: 30, borderRadius: 999, cursor: processandoVoz ? "wait" : "pointer",
              border: `1px solid ${gravando ? C.turquesa : C.line}`,
              background: gravando ? C.turquesa : C.card,
              color: gravando ? "#fff" : C.turquesa,
              display: "flex", alignItems: "center", justifyContent: "center",
              animation: gravando ? "mmPulse 1s ease-in-out infinite" : "none",
            }}
          >
            {gravando ? <Square size={13} /> : <Mic size={15} />}
          </button>
          {(gravando || processandoVoz || erroVoz) && (
            <span style={{ fontSize: 10.5, fontWeight: 800, color: erroVoz ? C.turquesaDark : C.inkSoft }}>
              {erroVoz || (gravando ? "ouvindo…" : "interpretando…")}
            </span>
          )}
          <style>{"@keyframes mmPulse{0%,100%{opacity:1}50%{opacity:.55}}"}</style>
        </div>

        {/* 1 · calendário */}
        <Bloco
          titulo="Agenda de reuniões"
          icone={<CalendarDays size={15} />}
          acao={
            <button
              onClick={() => setModal({})}
              title="Nova reunião"
              style={{
                border: "none", background: C.turquesa, color: "#fff", cursor: "pointer",
                width: 24, height: 24, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              <Plus size={14} />
            </button>
          }
          
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <button onClick={() => setMesRef(new Date(mesRef.getFullYear(), mesRef.getMonth() - 1, 1))}
              style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}>
              <ChevronLeft size={15} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
              {MESES[mesRef.getMonth()]} {mesRef.getFullYear()}
            </span>
            <button onClick={() => setMesRef(new Date(mesRef.getFullYear(), mesRef.getMonth() + 1, 1))}
              style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}>
              <ChevronRight size={15} />
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2, marginBottom: 4 }}>
            {DIAS.map((d, i) => (
              <div key={i} style={{ textAlign: "center", fontSize: 10, fontWeight: 800, color: C.inkSoft }}>{d}</div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
            {grade.map((d, i) => {
              if (!d) return <div key={i} />;
              const k = chave(d);
              const tem = (porDia[k] || []).length;
              const sel = k === diaSel;
              const hoje = k === chave(new Date());
              return (
                <button key={i} onClick={() => setDiaSel(k)}
                  style={{
                    aspectRatio: "1 / 1", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                    border: hoje ? `1px solid ${C.turquesa}` : `1px solid transparent`,
                    background: sel ? C.turquesa : tem ? "#FDEDEF" : "transparent",
                    color: sel ? "#fff" : C.ink,
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1,
                  }}>
                  {d.getDate()}
                  <span style={{
                    width: 4, height: 4, borderRadius: "50%",
                    background: tem ? (sel ? "#fff" : C.turquesa) : "transparent",
                  }} />
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: 10, borderTop: `1px solid ${C.line}`, paddingTop: 8, height: 132, overflowY: "auto", scrollbarGutter: "stable" }}>
            {(porDia[diaSel] || []).length === 0 ? (
              <div style={{ fontSize: 11.5, color: C.inkSoft }}>Nenhuma reunião neste dia.</div>
            ) : (
              (porDia[diaSel] || []).map((r) => (
                <div key={r.id} style={{ marginBottom: 8, fontSize: 11.5 }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <strong style={{ color: C.ink, flex: 1, minWidth: 0 }}>{r.title}</strong>
                    {r.created_by === meuId && (
                      <button onClick={() => excluirReuniao(r)} title="Cancelar reunião"
                        style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft }}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                  <div style={{ color: C.inkSoft, display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={11} /> {hora(r.starts_at)}{r.ends_at ? ` – ${hora(r.ends_at)}` : ""}
                  </div>
                  {r.location && (
                    <div style={{ color: C.inkSoft, display: "flex", alignItems: "center", gap: 4 }}>
                      <MapPin size={11} /> {r.location}
                    </div>
                  )}
                  {(r.meeting_participants || []).length > 0 && (
                    <div style={{ color: C.inkSoft, display: "flex", alignItems: "center", gap: 4 }}>
                      <Users size={11} />
                      {(r.meeting_participants || [])
                        .map((p) => `${nomeDe(p.user_id)}${p.status === "aceito" ? "" : p.status === "recusado" ? " (recusou)" : " (pendente)"}`)
                        .join(", ")}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Bloco>

        {/* 2 · minhas reuniões e convites */}
        <Bloco titulo="Minhas reuniões" icone={<Users size={15} />} maxH={220}>
          {pendentes.map((r) => (
            <div key={r.id} style={{
              border: `1px dashed ${C.turquesa}`, borderRadius: 10, padding: 8, marginBottom: 8, background: "#FFF7F8",
            }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>{r.title}</div>
              <div style={{ fontSize: 11.5, color: C.inkSoft, marginBottom: 6 }}>
                {dataCurta(r.starts_at)} · {hora(r.starts_at)} · convite de {nomeDe(r.created_by)}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => responder(r, "aceito")}
                  style={{ border: "none", background: C.good, color: "#fff", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
                  <Check size={12} /> Aceitar
                </button>
                <button onClick={() => responder(r, "recusado")}
                  style={{ border: `1px solid ${C.line}`, background: "#fff", color: C.inkSoft, borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
                  <X size={12} /> Recusar
                </button>
              </div>
            </div>
          ))}
          {proximas.length === 0 && pendentes.length === 0 && (
            <div style={{ fontSize: 11.5, color: C.inkSoft }}>Nenhuma reunião por vir.</div>
          )}
          {proximas.map((r) => (
            <div key={r.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8 }}>
              <div style={{
                background: C.areia, border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 6px",
                fontSize: 10.5, fontWeight: 800, color: C.turquesaDark, textAlign: "center", minWidth: 42,
              }}>
                {dataCurta(r.starts_at)}<br />{hora(r.starts_at)}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>{r.title}</div>
                {r.location && <div style={{ fontSize: 11, color: C.inkSoft }}>{r.location}</div>}
              </div>
            </div>
          ))}
        </Bloco>

        {/* 3 · notas */}
        <Bloco
          titulo="Notas"
          icone={<StickyNote size={15} />}
          acao={
            <button onClick={novaNota} title="Nova nota"
              style={{
                border: "none", background: C.turquesa, color: "#fff", cursor: "pointer",
                width: 24, height: 24, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
              }}>
              <Plus size={14} />
            </button>
          }
          maxH={300}
        >
          {notaAberta ? (
            <div>
              <button onClick={() => setNotaAberta(null)}
                style={{ border: "none", background: "transparent", color: C.turquesa, cursor: "pointer", fontSize: 11.5, fontWeight: 800, padding: 0, marginBottom: 6, display: "flex", alignItems: "center", gap: 4 }}>
                <ChevronLeft size={13} /> Todas as notas
              </button>
              <textarea
                autoFocus
                value={rascunho}
                onChange={(e) => editarNota(e.target.value)}
                placeholder="Escreva sua nota…"
                rows={9}
                style={{ ...inp, resize: "vertical", fontWeight: 500, lineHeight: 1.45 }}
              />
              <button onClick={() => excluirNota(notaAberta)}
                style={{ border: "none", background: "transparent", color: C.inkSoft, cursor: "pointer", fontSize: 11, fontWeight: 700, marginTop: 6, display: "flex", alignItems: "center", gap: 4, padding: 0 }}>
                <Trash2 size={12} /> Excluir nota
              </button>
            </div>
          ) : notas.length === 0 ? (
            <div style={{ fontSize: 11.5, color: C.inkSoft }}>Nenhuma nota ainda. Use o + para criar.</div>
          ) : (
            notas.map((n) => (
              <div key={n.id}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  borderBottom: `1px solid ${C.line}`, padding: "8px 2px",
                }}>
                <button
                  onClick={() => { setNotaAberta(n.id); setRascunho(n.content || ""); }}
                  style={{
                    flex: 1, minWidth: 0, textAlign: "left", cursor: "pointer",
                    border: "none", background: "transparent", padding: 0,
                  }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {n.title || "Nova nota"}
                  </div>
                  <div style={{ fontSize: 11, color: C.inkSoft, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {(n.content || "").split("\n").slice(1).join(" ").trim() || "sem texto adicional"}
                  </div>
                </button>
                <button
                  title="Editar nota"
                  onClick={() => { setNotaAberta(n.id); setRascunho(n.content || ""); }}
                  style={{ border: "none", background: "transparent", color: "#dc2626", cursor: "pointer", padding: 2, lineHeight: 0, opacity: 0.8 }}>
                  <Pencil size={13} />
                </button>
                <button
                  title="Excluir nota"
                  onClick={() => { void excluirNota(n.id); }}
                  style={{ border: "none", background: "transparent", color: "#dc2626", cursor: "pointer", padding: 2, lineHeight: 0, opacity: 0.8 }}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </Bloco>
      </div>

      {modal && (
        <NovaReuniaoModal
          pessoas={pessoas.filter((p) => p.id !== meuId)}
          meuId={meuId}
          meuNome={profile?.full_name || "Alguém"}
          diaInicial={diaSel}
          pre={modal.pre}
          onFechar={() => setModal(null)}
          onSalvo={async () => {
            setModal(null);
            await carregarReunioes();
            try {
              await sincronizarGoogleFn({});
            } catch (e) {
              console.error("Falha ao enviar a reunião para o Google Agenda:", e);
            }
          }}
        />
      )}
    </>
  );
}

function NovaReuniaoModal({
  pessoas, meuId, meuNome, diaInicial, pre, onFechar, onSalvo,
}: {
  pessoas: Pessoa[];
  meuId: string | null;
  meuNome: string;
  diaInicial: string;
  pre?: PreReuniao | undefined;
  onFechar: () => void;
  onSalvo: () => void | Promise<void>;
}) {
  const [titulo, setTitulo] = useState(pre?.titulo || "");
  const [descricao, setDescricao] = useState(pre?.descricao || "");
  const [local, setLocal] = useState(pre?.local || "");
  const [data, setData] = useState(pre?.data || diaInicial);
  const [inicio, setInicio] = useState(pre?.inicio || "09:00");
  const [fim, setFim] = useState(pre?.fim || "10:00");
  const [convidados, setConvidados] = useState<string[]>(pre?.convidados || []);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!meuId || !titulo.trim() || !data) return;
    setSalvando(true);
    try {
      const startsAt = new Date(`${data}T${inicio || "09:00"}:00`).toISOString();
      const endsAt = fim ? new Date(`${data}T${fim}:00`).toISOString() : null;
      const { data: nova, error } = await supabase
        .from("meetings")
        .insert({
          title: titulo.trim(),
          description: descricao,
          location: local,
          starts_at: startsAt,
          ends_at: endsAt,
          created_by: meuId,
        })
        .select("id")
        .single();
      if (error || !nova) return;
      if (convidados.length) {
        await supabase.from("meeting_participants").insert(
          convidados.map((uid) => ({ meeting_id: nova.id, user_id: uid, invited_by: meuId, status: "pendente" })),
        );
        await supabase.from("notifications").insert(
          convidados.map((uid) => ({
            user_id: uid,
            kind: "convite",
            title: "Convite de reunião",
            body: `${meuNome} convidou você para “${titulo.trim()}” em ${new Date(startsAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Responda na agenda em Tarefas.`,
            module_key: "tasks",
            ref_id: nova.id,
          })),
        );
      }
      await onSalvo();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div onClick={onFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(34,19,23,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 12 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 16, padding: 18, width: 460, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 24px 60px rgba(34,19,23,.3)" }}>
        <div style={{ fontSize: 15, fontWeight: 900, color: C.ink, marginBottom: 12 }}>Nova reunião</div>
        <input autoFocus placeholder="Título da reunião" value={titulo} onChange={(e) => setTitulo(e.target.value)}
          style={{ ...inp, marginBottom: 8, fontSize: 14, fontWeight: 800 }} />
        <textarea placeholder="Descrição / pauta" value={descricao} onChange={(e) => setDescricao(e.target.value)}
          rows={3} style={{ ...inp, marginBottom: 8, resize: "vertical", fontWeight: 500 }} />
        <input placeholder="Local ou link da chamada" value={local} onChange={(e) => setLocal(e.target.value)}
          style={{ ...inp, marginBottom: 8 }} />
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} style={inp} />
          <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} style={inp} />
          <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} style={inp} />
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, color: C.ink, marginBottom: 6 }}>Convidar colaboradores</div>
        <div style={{ maxHeight: 170, overflowY: "auto", border: `1px solid ${C.line}`, borderRadius: 10, padding: 8, marginBottom: 14 }}>
          {pessoas.map((p) => (
            <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: C.ink, padding: "3px 0", cursor: "pointer" }}>
              <input type="checkbox" checked={convidados.includes(p.id)}
                onChange={(e) => setConvidados((c) => (e.target.checked ? [...c, p.id] : c.filter((x) => x !== p.id)))} />
              {p.full_name || "(sem nome)"}
            </label>
          ))}
          {pessoas.length === 0 && <div style={{ fontSize: 11.5, color: C.inkSoft }}>Nenhum colaborador disponível.</div>}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onFechar}
            style={{ border: `1px solid ${C.line}`, background: "#fff", color: C.inkSoft, borderRadius: 999, padding: "8px 16px", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>
            Cancelar
          </button>
          <button onClick={salvar} disabled={!titulo.trim() || salvando}
            style={{ border: "none", background: C.turquesa, color: "#fff", borderRadius: 999, padding: "8px 18px", fontWeight: 800, fontSize: 12.5, cursor: "pointer", opacity: !titulo.trim() || salvando ? 0.6 : 1 }}>
            {salvando ? "Salvando…" : "Criar e convidar"}
          </button>
        </div>
      </div>
    </div>
  );
}
