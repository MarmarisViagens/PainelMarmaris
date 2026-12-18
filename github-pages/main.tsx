// Entrada da versão estática (GitHub Pages).
import { HeadContent, RouterProvider } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { getRouter } from "@/router";
import { Route as rootRoute } from "@/routes/__root";
import "@/styles.css";

// O <html> já vem do index.html; aqui só entram o título e as descrições de cada página.
const opcoes = rootRoute.options as unknown as {
  shellComponent: (p: { children: ReactNode }) => ReactNode;
  head: () => object;
};
opcoes.shellComponent = ({ children }) => (
  <>
    <HeadContent />
    {children}
  </>
);
opcoes.head = () => ({ meta: [{ title: "Gestão Comercial Marmaris Viagens" }] });

const router = getRouter();
router.update({ ...router.options, basepath: import.meta.env.BASE_URL } as Parameters<typeof router.update>[0]);

createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
