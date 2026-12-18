import { useMemo } from "react";
import html from "./calibrador-pontos.html?raw";

export default function ProgramaPontos({ userId }: { userId: string }) {
  const document = useMemo(() => {
    const prefix = JSON.stringify(`marmaris-pontos:${userId}:`).replace(/</g, "\\u003c");
    const storage = `<script>
      window.storage = {
        get: async (key) => ({ value: localStorage.getItem(${prefix} + key) }),
        set: async (key, value) => { localStorage.setItem(${prefix} + key, value); return true; }
      };
    </script>`;
    return html.replace("<script>", `${storage}<script>`);
  }, [userId]);

  return (
    <iframe
      title="Calibrador do programa de pontos Marmaris"
      srcDoc={document}
      className="block h-[calc(100dvh-160px)] min-h-[640px] w-full max-w-full border-0 bg-background"
      allow="clipboard-write"
    />
  );
}