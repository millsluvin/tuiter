"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Send, Smartphone } from "lucide-react";
import {
  getCurrentPushSubscription,
  isIosDevice,
  isPushSupported,
  isStandalonePwa,
  sendTestPush,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push-client";

interface PushNotificationsToggleProps {
  compact?: boolean;
}

export function PushNotificationsToggle({
  compact = false,
}: PushNotificationsToggleProps) {
  const [supported, setSupported] = useState(true);
  const [needsIosInstall, setNeedsIosInstall] = useState(false);
  const [checking, setChecking] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] =
    useState<NotificationPermission>("default");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkState() {
      const iosNeedsInstall = isIosDevice() && !isStandalonePwa();
      if (!isPushSupported()) {
        if (!active) return;
        setNeedsIosInstall(iosNeedsInstall);
        setSupported(false);
        setChecking(false);
        return;
      }

      setPermission(Notification.permission);
      const sub = await getCurrentPushSubscription();
      if (!active) return;

      setNeedsIosInstall(iosNeedsInstall);
      setSubscribed(Boolean(sub));
      setChecking(false);
    }

    void checkState();
    return () => {
      active = false;
    };
  }, []);

  async function handleToggle() {
    if (busy || checking) return;
    setBusy(true);
    setError(null);
    setFeedback(null);

    try {
      if (subscribed) {
        await unsubscribeFromPush();
        setSubscribed(false);
        setFeedback("Avisos push desactivados en este dispositivo.");
      } else {
        await subscribeToPush();
        setSubscribed(true);
        setPermission("granted");
        setFeedback("Avisos push activados en este dispositivo.");
      }
    } catch (err) {
      if (typeof Notification !== "undefined") {
        setPermission(Notification.permission);
      }
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron configurar los avisos push."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    if (testing || !subscribed) return;
    setTesting(true);
    setError(null);
    setFeedback(null);

    const res = await sendTestPush();
    setTesting(false);

    if (!res.ok) {
      setError(res.message || "No se pudo enviar el aviso de prueba.");
      return;
    }

    setFeedback(res.message || "Aviso de prueba enviado a tu dispositivo.");
  }

  return (
    <div
      className={
        compact
          ? "rounded-xl border border-[#2f3336] bg-black/35 px-3 py-2.5"
          : "border-b border-[#2f3336] bg-[#16181c]/45 px-4 py-3"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1d9bf0]/15 text-[#1d9bf0]">
            {subscribed ? (
              <Bell className="h-4 w-4" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white sm:text-sm">
              Activar notificaciones en el móvil
            </p>
            <p className="text-[11px] leading-snug text-[#71767b]">
              {!supported
                ? needsIosInstall
                  ? "En iPhone/iPad, añade Tuiter a la pantalla de inicio para activar avisos."
                  : "Este navegador no admite notificaciones Web Push."
                : permission === "denied"
                  ? "Permiso bloqueado en los ajustes del navegador."
                  : subscribed
                    ? "Activadas en este dispositivo (posts, chats, menciones y reacciones)."
                    : "Recibe avisos en la pantalla aunque tengas la app cerrada."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {subscribed && (
            <button
              type="button"
              onClick={() => void handleTestPush()}
              disabled={testing}
              title="Enviar notificación de prueba"
              className="inline-flex items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1.5 text-[11px] font-semibold text-[#e7e9ea] transition hover:border-[#1d9bf0]/50 hover:text-white disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Send className="h-3 w-3 text-[#1d9bf0]" />
              )}
              <span className="hidden sm:inline">Probar</span>
            </button>
          )}

          {supported && (
            <button
              type="button"
              onClick={() => void handleToggle()}
              disabled={busy || checking}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                subscribed
                  ? "border border-[#2f3336] bg-[#16181c] text-[#e7e9ea] hover:border-red-500/50 hover:text-red-400"
                  : "bg-[#1d9bf0] text-white hover:bg-[#1a8cd8]"
              }`}
            >
              {busy || checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : subscribed ? (
                <BellOff className="h-3.5 w-3.5" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              <span>
                {checking
                  ? "..."
                  : subscribed
                    ? "Desactivar"
                    : "Activar"}
              </span>
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-2 text-[11px] text-red-400">{error}</p>}
      {feedback && (
        <p className="mt-2 text-[11px] text-[#1d9bf0]">{feedback}</p>
      )}
    </div>
  );
}
