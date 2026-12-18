import { useEffect, useState } from "react";
import { Download, Share, Plus, X, MoreVertical } from "lucide-react";
import {
  getDeferredPrompt,
  onDeferredPromptChange,
  triggerInstall,
  type BIPEvent,
} from "../lib/pwa-install";

const DISMISS_KEY = "pwa-install-dismissed-v3";
const DISMISS_DAYS = 3;

function recentlyDismissed() {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function detectIOS() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const touch = (navigator.maxTouchPoints ?? 0) > 1;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touch);
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // @ts-expect-error propriedade específica do iOS
    window.navigator.standalone === true
  );
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    if (isStandalone() || recentlyDismissed()) return;

    const ua = navigator.userAgent || "";
    const ios = detectIOS();
    const isMobileLike = ios || /Android/i.test(ua) || window.innerWidth < 900;
    if (!isMobileLike) return;

    setIsIOS(ios);
    setDeferred(getDeferredPrompt());
    const off = onDeferredPromptChange((e) => {
      setDeferred(e);
      if (e) setVisible(true);
      else setVisible(false);
    });

    const timer = setTimeout(() => {
      if (!isStandalone()) setVisible(true);
    }, ios ? 1200 : 2500);

    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    setShowHelp(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* noop */
    }
  };

  const install = async () => {
    const result = await triggerInstall();
    if (result === "unavailable") {
      // Sem prompt nativo disponível: mostra o passo a passo manual.
      setShowHelp(true);
      return;
    }
    if (result === "accepted") setVisible(false);
    else dismiss();
  };

  if (!visible) return null;

  const canPrompt = !isIOS && !!deferred;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[100] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xl">
        <img
          src="/icon-192.png"
          alt="Ícone do sistema Marmaris"
          className="h-11 w-11 shrink-0 rounded-xl border border-border"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Instalar na tela de início</p>

          {isIOS ? (
            <div className="mt-1 space-y-1.5 text-xs text-muted-foreground">
              <p>Para instalar no iPhone/iPad é preciso usar o menu do Safari:</p>
              <p className="flex flex-wrap items-center gap-1">
                1. Toque em <Share className="inline h-3.5 w-3.5" /> Compartilhar (barra inferior do
                Safari).
              </p>
              <p className="flex flex-wrap items-center gap-1">
                2. Escolha <Plus className="inline h-3.5 w-3.5" /> "Adicionar à Tela de Início".
              </p>
              <p>3. Confirme em "Adicionar".</p>
            </div>
          ) : showHelp || !canPrompt ? (
            <div className="mt-1 space-y-1.5 text-xs text-muted-foreground">
              <p className="flex flex-wrap items-center gap-1">
                1. Abra o menu do navegador <MoreVertical className="inline h-3.5 w-3.5" /> (canto
                superior direito).
              </p>
              <p>2. Toque em "Instalar app" ou "Adicionar à tela inicial".</p>
              <p>3. Confirme em "Instalar".</p>
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              Acesse o sistema como um app, direto da tela do celular.
            </p>
          )}

          {canPrompt && !showHelp && (
            <button
              type="button"
              onClick={install}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
            >
              <Download className="h-4 w-4" />
              Instalar agora
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar aviso de instalação"
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
