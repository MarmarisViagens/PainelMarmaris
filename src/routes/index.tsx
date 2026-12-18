import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Gestão Comercial Marmaris Viagens" },
      {
        name: "description",
        content:
          "Sistema de gestão comercial da Marmaris Viagens: funil, metas, OKRs, tarefas e performance de vendas integrada ao Kommo.",
      },
      { property: "og:title", content: "Gestão Comercial Marmaris Viagens" },
      {
        property: "og:description",
        content: "Acompanhe funil, metas, OKRs e performance de vendas em um só sistema.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      navigate({ to: data.session ? "/dashboard" : "/auth", replace: true });
    });
  }, [navigate]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#FAF6F4",
        color: "#84706F",
        fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
        fontSize: 14,
      }}
    >
      Carregando…
    </div>
  );
}
