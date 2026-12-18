import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export type PresenceStatus = "online" | "idle" | "offline";

const CHANNEL = "presence-global";
const IDLE_MS = 3 * 60 * 1000;

type Entry = { user_id: string; last_active: number };

/**
 * Mantém a presença do usuário atual publicada no canal global e devolve
 * o mapa de presença de todos os usuários conectados.
 */
export function usePresence(meId: string | null) {
  const [map, setMap] = useState<Record<string, number>>({});
  const [, setTick] = useState(0);
  const chanRef = useRef<RealtimeChannel | null>(null);
  const lastActiveRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!meId) return;
    const channel = supabase.channel(CHANNEL, { config: { presence: { key: meId } } });
    chanRef.current = channel;

    const sync = () => {
      const state = channel.presenceState<Entry>();
      const next: Record<string, number> = {};
      for (const key of Object.keys(state)) {
        const metas = state[key] ?? [];
        let best = 0;
        for (const m of metas) {
          const v = typeof m.last_active === "number" ? m.last_active : 0;
          if (v > best) best = v;
        }
        next[key] = best;
      }
      setMap(next);
    };

    channel
      .on("presence", { event: "sync" }, sync)
      .on("presence", { event: "join" }, sync)
      .on("presence", { event: "leave" }, sync)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          lastActiveRef.current = Date.now();
          void channel.track({ user_id: meId, last_active: lastActiveRef.current });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
      chanRef.current = null;
    };
  }, [meId]);

  // registra atividade do usuário na tela
  useEffect(() => {
    if (!meId) return;
    const mark = () => {
      if (document.visibilityState === "visible") lastActiveRef.current = Date.now();
    };
    const evs = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "focus"] as const;
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    document.addEventListener("visibilitychange", mark);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, mark));
      document.removeEventListener("visibilitychange", mark);
    };
  }, [meId]);

  // heartbeat: republica a presença e força recálculo dos status
  useEffect(() => {
    if (!meId) return;
    const id = setInterval(() => {
      const ch = chanRef.current;
      if (ch) void ch.track({ user_id: meId, last_active: lastActiveRef.current });
      setTick((t) => t + 1);
    }, 20000);
    return () => clearInterval(id);
  }, [meId]);

  const statusOf = useCallback(
    (userId: string): PresenceStatus => {
      const last = map[userId];
      if (!last) return "offline";
      return Date.now() - last > IDLE_MS ? "idle" : "online";
    },
    [map],
  );

  return { statusOf };
}
