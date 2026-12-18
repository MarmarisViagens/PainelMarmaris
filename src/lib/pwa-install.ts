export type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredEvent: BIPEvent | null = null;
const listeners = new Set<(e: BIPEvent | null) => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredEvent = e as BIPEvent;
    listeners.forEach((l) => l(deferredEvent));
  });
  window.addEventListener("appinstalled", () => {
    deferredEvent = null;
    listeners.forEach((l) => l(null));
  });
}

export function getDeferredPrompt() {
  return deferredEvent;
}

export function onDeferredPromptChange(cb: (e: BIPEvent | null) => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function triggerInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredEvent) return "unavailable";
  try {
    await deferredEvent.prompt();
    const { outcome } = await deferredEvent.userChoice;
    deferredEvent = null;
    listeners.forEach((l) => l(null));
    return outcome;
  } catch {
    return "unavailable";
  }
}
