import { createFileRoute } from "@tanstack/react-router";
import GestaoComercialMarmaris from "@/components/GestaoComercialMarmaris.jsx";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Painel — Gestão Comercial Marmaris" },
      {
        name: "description",
        content:
          "Funil, metas, OKRs, tarefas e performance de vendas da Marmaris Viagens em um só painel.",
      },
      { property: "og:title", content: "Painel — Gestão Comercial Marmaris" },
      {
        property: "og:description",
        content: "Acompanhe a performance comercial da Marmaris Viagens.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  return <GestaoComercialMarmaris />;
}
