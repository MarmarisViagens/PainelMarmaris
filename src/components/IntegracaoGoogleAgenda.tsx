import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  startGoogleCalendarConnect,
  completeGoogleCalendarConnection,
  getGoogleCalendarStatus,
  disconnectGoogleCalendar,
  syncGoogleCalendar,
} from "@/lib/googleCalendar.functions";

const C = {
  ink: "#26181C",
  inkSoft: "#84706F",
  line: "#F0E2DF",
  grad: "linear-gradient(115deg, #FFFDFC 0%, #FBEAE7 42%, #F3B7BC 74%, #D62839 110%)",
  gradInk: "#7A1226",
  good: "#1E8A5A",
};

const card: React.CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.line}`,
  borderRadius: 14,
  padding: 18,
};

function waitForOAuthCompletion(popup: Window) {
  return new Promise<string | null>((resolve, reject) => {
    let poll: number | undefined;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      if (poll !== undefined) window.clearInterval(poll);
    };
    const onMessage = (event: MessageEvent) => {
      const type = (event.data as { type?: string } | null)?.type;
      if (
        event.origin !== window.location.origin ||
        event.source !== popup ||
        (event.data as { connectorId?: string } | null)?.connectorId !== "google_calendar" ||
        (type !== "appUserConnectorOAuthComplete" && type !== "appUserConnectorOAuthFailed")
      )
        return;
      cleanup();
      if (type === "appUserConnectorOAuthComplete") {
        const code = (event.data as { code?: unknown }).code;
        resolve(typeof code === "string" ? code : null);
        return;
      }
      popup.close();
      reject(new Error("A autorização do Google não foi concluída."));
    };
    window.addEventListener("message", onMessage);
    poll = window.setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      reject(new Error("A janela do Google foi fechada antes de concluir."));
    }, 500);
  });
}

export default function IntegracaoGoogleAgenda() {
  const startFn = useServerFn(startGoogleCalendarConnect);
  const completeFn = useServerFn(completeGoogleCalendarConnection);
  const statusFn = useServerFn(getGoogleCalendarStatus);
  const disconnectFn = useServerFn(disconnectGoogleCalendar);
  const syncFn = useServerFn(syncGoogleCalendar);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const [conta, setConta] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await statusFn({});
      setConnected(!!s.connected);
      setReconnect(!!s.reconnectRequired);
      setConta(s.email ?? null);
      setErro(s.aviso ?? null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível verificar a conexão.");
    } finally {
      setLoading(false);
    }
  }, [statusFn]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function conectar() {
    setErro(null);
    setMsg(null);
    const popup = window.open("", "google-agenda-oauth", "width=600,height=720");
    if (!popup) {
      setErro("O navegador bloqueou a janela do Google. Libere os pop-ups e tente de novo.");
      return;
    }
    setBusy(true);
    try {
      const { authorizationUrl } = await startFn({});
      const completion = waitForOAuthCompletion(popup);
      popup.location.href = authorizationUrl;
      const code = await completion;
      if (code) await completeFn({ data: { code } });
      await refresh();
      const s = await statusFn({});
      if (s.connected) {
        setMsg("Google Agenda conectado com sucesso.");
        void sincronizar(true);
      }
    } catch (e) {
      popup.close();
      setErro(e instanceof Error ? e.message : "Não foi possível conectar o Google Agenda.");
    } finally {
      setBusy(false);
    }
  }

  async function sincronizar(silencioso = false) {
    if (!silencioso) {
      setBusy(true);
      setErro(null);
      setMsg(null);
    }
    try {
      const r = await syncFn({});
      if (r.reconnectRequired) {
        setReconnect(true);
        setConnected(false);
        setErro("Seu acesso ao Google Agenda precisa ser renovado.");
        return;
      }
      setMsg(`Sincronizado: ${r.reunioes} reunião(ões) e ${r.tarefas} tarefa(s) enviadas para a sua agenda.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao sincronizar com o Google Agenda.");
    } finally {
      if (!silencioso) setBusy(false);
    }
  }

  async function desconectar() {
    setBusy(true);
    setErro(null);
    setMsg(null);
    try {
      await disconnectFn({});
      await refresh();
      setMsg("Google Agenda desconectado.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao desconectar.");
    } finally {
      setBusy(false);
    }
  }

  const btn: React.CSSProperties = {
    padding: "9px 15px",
    borderRadius: 10,
    border: "none",
    background: C.grad,
    color: C.gradInk,
    fontWeight: 800,
    fontSize: 13.5,
    cursor: busy ? "wait" : "pointer",
    opacity: busy ? 0.65 : 1,
  };
  const btnGhost: React.CSSProperties = {
    ...btn,
    background: "#fff",
    border: `1px solid ${C.line}`,
    color: C.ink,
    fontWeight: 700,
  };

  return (
    <div style={card}>
      <div style={{ fontWeight: 800, fontSize: 15, color: C.ink, marginBottom: 4 }}>Google Agenda</div>
      <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 14, lineHeight: 1.5 }}>
        Conecte a sua conta do Google para que as reuniões marcadas aqui e as tarefas com prazo apareçam
        também na sua agenda pessoal. Os compromissos da sua agenda do Google aparecem no painel de
        Tarefas. Cada pessoa conecta a própria conta.
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: C.inkSoft }}>Verificando a conexão…</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 99,
                background: connected ? C.good : "#D1C6C4",
                display: "inline-block",
              }}
            />
            <span style={{ fontSize: 13.5, color: C.ink, fontWeight: 700 }}>
              {connected ? "Conectado" : reconnect ? "Precisa renovar o acesso" : "Não conectado"}
            </span>
            {connected && conta && <span style={{ fontSize: 12.5, color: C.inkSoft }}>({conta})</span>}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {connected ? (
              <>
                <button style={btn} disabled={busy} onClick={() => void sincronizar()}>
                  Sincronizar agora
                </button>
                <button style={btnGhost} disabled={busy} onClick={() => void desconectar()}>
                  Desconectar
                </button>
              </>
            ) : (
              <button style={btn} disabled={busy} onClick={() => void conectar()}>
                {reconnect ? "Reconectar Google Agenda" : "Conectar Google Agenda"}
              </button>
            )}
          </div>
        </>
      )}

      {msg && <div style={{ marginTop: 12, fontSize: 13, color: C.good, fontWeight: 700 }}>{msg}</div>}
      {erro && <div style={{ marginTop: 12, fontSize: 13, color: "#B4232F", fontWeight: 700 }}>{erro}</div>}
    </div>
  );
}
