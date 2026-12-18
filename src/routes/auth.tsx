import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Entrar — Gestão Comercial Marmaris" },
      {
        name: "description",
        content:
          "Acesse o painel de gestão comercial da Marmaris Viagens com seu e-mail corporativo.",
      },
      { property: "og:title", content: "Entrar — Gestão Comercial Marmaris" },
      {
        property: "og:description",
        content: "Acesso restrito ao time da Marmaris Viagens.",
      },
    ],
  }),
  component: AuthPage,
});

const C = {
  petrol: "#221317",
  turquesa: "#D62839",
  areia: "#FAF6F4",
  ink: "#26181C",
  inkSoft: "#84706F",
  line: "#F0E2DF",
  grad: "linear-gradient(115deg, #FFFDFC 0%, #FBEAE7 42%, #F3B7BC 74%, #D62839 110%)",
  gradInk: "#7A1226",
};

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      setMsg({ type: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 13px",
    borderRadius: 10,
    border: `1px solid ${C.line}`,
    fontSize: 14,
    color: C.ink,
    background: "#fff",
    outline: "none",
    marginTop: 6,
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: C.areia,
        padding: 20,
        fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "#fff",
          border: `1px solid ${C.line}`,
          borderRadius: 18,
          padding: 28,
          boxShadow: "0 18px 40px rgba(38,24,28,.08)",
        }}
      >
        <div style={{ height: 4, background: C.grad, borderRadius: 4, marginBottom: 20 }} />
        <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: C.ink }}>
          Marmaris <span style={{ color: C.turquesa }}>Viagens</span>
        </h1>
        <p style={{ margin: "6px 0 22px", fontSize: 13, color: C.inkSoft }}>
          Entre para acessar a gestão comercial.
        </p>

        <form onSubmit={handleSubmit}>
          <label style={{ display: "block", marginBottom: 14, fontSize: 13, fontWeight: 600, color: C.ink }}>
            E-mail
            <input
              style={inputStyle}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="voce@marmaris.com.br"
            />
          </label>
          <label style={{ display: "block", marginBottom: 18, fontSize: 13, fontWeight: 600, color: C.ink }}>
            Senha
            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••••"
            />
          </label>

          {msg && (
            <div
              style={{
                marginBottom: 14,
                padding: "10px 12px",
                borderRadius: 10,
                fontSize: 12.5,
                background: msg.type === "error" ? "#FDECEE" : "#E8F5EF",
                color: msg.type === "error" ? "#9E1B2E" : "#1E8A5A",
              }}
            >
              {msg.text}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            style={{
              width: "100%",
              padding: "12px 0",
              borderRadius: 10,
              border: "none",
              background: C.grad,
              color: C.gradInk,
              fontWeight: 800,
              fontSize: 14,
              cursor: busy ? "wait" : "pointer",
              boxShadow: "0 6px 16px rgba(214,40,57,.28)",
            }}
          >
            Entrar
          </button>
        </form>

        <div style={{ marginTop: 18, fontSize: 12.5, color: C.inkSoft, textAlign: "center" }}>
          Acesso restrito. Os acessos são criados pelo administrador do sistema.
        </div>
      </div>
    </div>
  );
}
