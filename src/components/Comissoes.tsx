import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import html from "./comissoes.html?raw";

// Sistema de comissionamento (portado do HTML original) rodando isolado num iframe.
// O iframe pede os dados com "com-ready" e envia alterações com "com-save".
export default function Comissoes() {
  const ref = useRef<HTMLIFrameElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      const win = ref.current?.contentWindow;
      if (!win || e.source !== win) return;
      const m = e.data as { type?: string; data?: unknown };
      if (m?.type === "com-ready") {
        const { data } = await supabase.from("commission_data").select("data").eq("id", "default").maybeSingle();
        win.postMessage({ type: "com-data", data: data?.data ?? null }, "*");
      }
      if (m?.type === "com-save") {
        if (timer.current) clearTimeout(timer.current);
        const payload = m.data;
        timer.current = setTimeout(async () => {
          const { data: u } = await supabase.auth.getUser();
          await supabase.from("commission_data").upsert({
            id: "default",
            data: payload as never,
            updated_by: u.user?.id ?? null,
            updated_at: new Date().toISOString(),
          });
        }, 300);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  return (
    <iframe
      ref={ref}
      title="Comissões"
      srcDoc={html}
      style={{ width: "100%", height: "calc(100vh - 150px)", border: "1px solid #F0E2DF", borderRadius: 14, background: "#FAF6F4" }}
    />
  );
}
