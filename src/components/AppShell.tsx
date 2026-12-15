"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Camera,
  Home,
  LogOut,
  MessagesSquare,
  User,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getProfileDisplayName } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { FollowButton } from "@/components/FollowButton";
import { SantaHatIcon } from "@/components/SantaHatIcon";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

interface AppShellProps {
  currentProfile: Profile | null;
  members: Profile[];
  unreadNotificationsCount?: number;
  followingIds?: string[];
  children: React.ReactNode;
}

export function AppShell({
  currentProfile,
  members,
  unreadNotificationsCount = 0,
  followingIds = [],
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(unreadNotificationsCount);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const isChat = pathname === "/chat";
  const isReal = pathname === "/real";
  const isHome = pathname === "/";
  const isNotifications = pathname === "/notifications";
  const currentUserId = currentProfile?.id ?? null;

  useEffect(() => {
    setUnreadCount(unreadNotificationsCount);
  }, [unreadNotificationsCount]);

  useEffect(() => {
    function handleChatRead() {
      setUnreadChatCount(0);
    }

    window.addEventListener("tuiter:chat-read", handleChatRead);
    return () => {
      window.removeEventListener("tuiter:chat-read", handleChatRead);
    };
  }, []);

  useEffect(() => {
    if (isChat) {
      setUnreadChatCount(0);
      try {
        localStorage.setItem("tuiter:chat-last-seen", new Date().toISOString());
      } catch {
        // Ignorar si localStorage no está disponible
      }
      return;
    }

    const supabase = createClient();
    let cancelled = false;

    async function loadUnreadChatCount() {
      let lastSeen: string | null = null;
      try {
        lastSeen = localStorage.getItem("tuiter:chat-last-seen");
        if (!lastSeen) {
          lastSeen = new Date().toISOString();
          localStorage.setItem("tuiter:chat-last-seen", lastSeen);
          return;
        }
      } catch {
        return;
      }

      let query = supabase
        .from("chat_messages")
        .select("id", { count: "exact", head: true })
        .gt("created_at", lastSeen);

      if (currentUserId) {
        query = query.neq("user_id", currentUserId);
      }

      const { count } = await query;
      if (!cancelled && typeof count === "number") {
        setUnreadChatCount(count);
      }
    }

    loadUnreadChatCount();

    const chatBadgeChannel = supabase
      .channel(`shell-chat-unread-${Date.now()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => {
          const senderId = (payload.new as { user_id?: string }).user_id;
          if (currentUserId && senderId === currentUserId) return;
          setUnreadChatCount((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(chatBadgeChannel);
    };
  }, [currentUserId, isChat]);

  useEffect(() => {
    function handleCustomUpdate(event: Event) {
      const detail = (event as CustomEvent<{ unreadCount?: number }>).detail;
      if (typeof detail?.unreadCount === "number") {
        setUnreadCount(detail.unreadCount);
      }
    }

    window.addEventListener("pulso:notifications-updated", handleCustomUpdate);
    return () => {
      window.removeEventListener(
        "pulso:notifications-updated",
        handleCustomUpdate
      );
    };
  }, []);

  useEffect(() => {
    if (!currentUserId || isNotifications) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`shell-notifications-${currentUserId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${currentUserId}`,
        },
        () => {
          setUnreadCount((prev) => prev + 1);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${currentUserId}`,
        },
        async () => {
          const { count } = await supabase
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", currentUserId)
            .eq("is_read", false);
          if (typeof count === "number") {
            setUnreadCount(count);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, isNotifications]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const isOwnProfile =
    currentProfile !== null && pathname === `/profile/${currentProfile.id}`;
  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);

  const hasCurrentMood =
    Boolean(currentProfile?.mood_emoji) || Boolean(currentProfile?.mood_text);

  return (
    <div className="min-h-screen bg-[#000000] text-[#e7e9ea]">
      <div
        className={`mx-auto flex ${
          isChat ? "max-w-[1440px] justify-start" : "max-w-[1260px] justify-center"
        }`}
      >
        {/* Barra lateral izquierda (Desktop / Tablet) */}
        <aside className="sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col justify-between px-2 py-4 md:flex xl:w-[260px] xl:px-4">
          <div className="flex flex-col items-center gap-2 xl:items-stretch">
            <Link
              href="/"
              prefetch={true}
              className="touch-manipulation mb-2 flex items-center gap-3 self-center rounded-full p-3 transition hover:bg-[#16181c] xl:self-start"
              title="Tuiter"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2f3336] bg-[#16181c] shadow-sm shadow-black/50">
                <SantaHatIcon className="h-6 w-6" />
              </div>
              <span className="hidden text-xl font-extrabold tracking-tight text-white xl:inline">
                Tuiter
              </span>
            </Link>

            <nav className="flex flex-col gap-1" aria-label="Navegación principal">
              <Link
                href="/"
                prefetch={true}
                className={`touch-manipulation flex items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] transition hover:bg-[#16181c] xl:justify-start ${
                  isHome ? "font-bold text-white" : "font-normal text-[#e7e9ea]"
                }`}
              >
                <Home className={`h-6 w-6 ${isHome ? "text-[#1d9bf0]" : ""}`} />
                <span className="hidden xl:inline">Inicio</span>
              </Link>

              {currentProfile && (
                <>
                  <Link
                    href="/notifications"
                    prefetch={true}
                    className={`touch-manipulation flex items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] transition hover:bg-[#16181c] xl:justify-start ${
                      isNotifications
                        ? "font-bold text-white"
                        : "font-normal text-[#e7e9ea]"
                    }`}
                  >
                    <div className="relative">
                      <Bell
                        className={`h-6 w-6 ${
                          isNotifications ? "text-[#1d9bf0]" : ""
                        }`}
                      />
                      {unreadCount > 0 && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1d9bf0] px-1 text-[10px] font-bold text-white">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </div>
                    <span className="hidden xl:inline">Notificaciones</span>
                  </Link>

                  <Link
                    href={`/profile/${currentProfile.id}`}
                    prefetch={true}
                    className={`touch-manipulation flex items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] transition hover:bg-[#16181c] xl:justify-start ${
                      isOwnProfile
                        ? "font-bold text-white"
                        : "font-normal text-[#e7e9ea]"
                    }`}
                  >
                    <User
                      className={`h-6 w-6 ${
                        isOwnProfile ? "text-[#1d9bf0]" : ""
                      }`}
                    />
                    <span className="hidden xl:inline">Mi perfil</span>
                  </Link>
                </>
              )}

              <Link
                href="/chat"
                prefetch={true}
                className={`touch-manipulation flex items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] transition hover:bg-[#16181c] xl:justify-start ${
                  isChat ? "font-bold text-white" : "font-normal text-[#e7e9ea]"
                }`}
              >
                <div className="relative">
                  <MessagesSquare
                    className={`h-6 w-6 ${isChat ? "text-[#1d9bf0]" : ""}`}
                  />
                  {unreadChatCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1d9bf0] px-1 text-[10px] font-bold text-white">
                      {unreadChatCount > 99 ? "99+" : unreadChatCount}
                    </span>
                  )}
                </div>
                <span className="hidden xl:inline">Chat</span>
              </Link>

              <Link
                href="/real"
                prefetch={true}
                className={`touch-manipulation flex items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] transition hover:bg-[#16181c] xl:justify-start ${
                  isReal ? "font-bold text-white" : "font-normal text-[#e7e9ea]"
                }`}
              >
                <Camera className={`h-6 w-6 ${isReal ? "text-[#1d9bf0]" : ""}`} />
                <span className="hidden xl:inline">Tuiter Real</span>
              </Link>

              <ThemeSwitcher variant="sidebar" />
            </nav>
          </div>

          <div className="flex flex-col items-center gap-3 xl:items-stretch">
            {currentProfile ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-2 xl:p-3">
                <Link
                  href={`/profile/${currentProfile.id}`}
                  prefetch={true}
                  className="touch-manipulation flex items-center justify-center gap-3 rounded-xl p-1 transition hover:bg-white/5 xl:justify-start"
                >
                  <Avatar
                    src={currentProfile.avatar_url}
                    alt={getProfileDisplayName(currentProfile)}
                    size="md"
                  />
                  <div className="hidden min-w-0 flex-1 xl:block">
                    <p className="truncate text-sm font-bold text-white">
                      {getProfileDisplayName(currentProfile)}
                    </p>
                    <p className="truncate text-xs text-[#71767b]">
                      @{currentProfile.username}
                    </p>
                    {hasCurrentMood && (
                      <p className="mt-0.5 truncate text-[11px] text-[#e7e9ea]/90">
                        {currentProfile.mood_emoji}{" "}
                        {currentProfile.mood_text}
                      </p>
                    )}
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  title="Cerrar sesión"
                  className="flex items-center justify-center gap-2 rounded-full border border-[#2f3336] px-3 py-2 text-xs font-semibold text-[#e7e9ea] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">
                    {signingOut ? "Saliendo..." : "Cerrar sesión"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="w-full">
                <div className="hidden xl:block">
                  <DiscordLoginButton fullWidth />
                </div>
                <div className="flex justify-center xl:hidden">
                  <DiscordLoginButton compact />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Columna central */}
        <main
          className={`min-h-screen w-full border-x-0 bg-[#000000] ${
            isChat
              ? "min-w-0 flex-1 pb-0 md:border-l md:border-[#2f3336]"
              : "max-w-none pb-20 md:max-w-[600px] md:border-x md:border-[#2f3336] md:pb-0"
          }`}
        >
          {children}
        </main>

        {/* Barra lateral derecha (Desktop XL) - oculta en Chat para layout ancho */}
        {!isChat && (
          <aside className="sticky top-0 hidden h-screen w-[320px] shrink-0 flex-col gap-4 overflow-y-auto px-5 py-4 xl:flex">
          <div className="rounded-2xl border border-[#2f3336] bg-[#16181c] p-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
              <h2 className="text-sm font-bold text-white">En tiempo real</h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#71767b]">
              Publicaciones, retuits, salseo 👀 y notificaciones de tus amigos
              al instante sin recargar.
            </p>
          </div>

          <div className="rounded-2xl border border-[#2f3336] bg-[#16181c] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-[#1d9bf0]" />
                Comunidad
              </h2>
              <span className="text-xs text-[#71767b]">
                {members.length} recientes
              </span>
            </div>

            {members.length === 0 ? (
              <p className="text-xs text-[#71767b]">
                Aún no hay miembros registrados. Inicia sesión con Discord para
                estrenar la comunidad.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {members.map((member) => {
                  const hasMood =
                    Boolean(member.mood_emoji) || Boolean(member.mood_text);
                  return (
                    <li
                      key={member.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <Link
                        href={`/profile/${member.id}`}
                        prefetch={true}
                        className="touch-manipulation flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 transition hover:bg-white/5"
                      >
                        <Avatar
                          src={member.avatar_url}
                          alt={getProfileDisplayName(member)}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white">
                            {getProfileDisplayName(member)}
                          </p>
                          <p className="truncate text-xs text-[#71767b]">
                            @{member.username}
                          </p>
                          {hasMood && (
                            <p className="truncate text-[11px] text-[#e7e9ea]/80">
                              {member.mood_emoji} {member.mood_text}
                            </p>
                          )}
                        </div>
                      </Link>

                      {currentProfile && currentProfile.id !== member.id && (
                        <FollowButton
                          targetUserId={member.id}
                          currentUserId={currentProfile.id}
                          initialFollowing={followingSet.has(member.id)}
                          size="sm"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
        )}
      </div>

      {/* Navegación inferior fija para móvil */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-zinc-800/80 bg-[#000000]/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <Link
          href="/"
          prefetch={true}
          className={`touch-manipulation flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] ${
            isHome ? "font-semibold text-[#1d9bf0]" : "text-[#71767b]"
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Inicio</span>
        </Link>

        <Link
          href="/real"
          prefetch={true}
          className={`touch-manipulation flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] ${
            isReal ? "font-semibold text-[#1d9bf0]" : "text-[#71767b]"
          }`}
        >
          <Camera className="h-5 w-5" />
          <span>Real</span>
        </Link>

        <Link
          href="/chat"
          prefetch={true}
          className={`touch-manipulation relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] ${
            isChat ? "font-semibold text-[#1d9bf0]" : "text-[#71767b]"
          }`}
        >
          <div className="relative">
            <MessagesSquare className="h-5 w-5" />
            {unreadChatCount > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#1d9bf0] px-1 text-[9px] font-bold text-white">
                {unreadChatCount > 9 ? "9+" : unreadChatCount}
              </span>
            )}
          </div>
          <span>Chat</span>
        </Link>

        {currentProfile ? (
          <>
            <Link
              href="/notifications"
              prefetch={true}
              className={`touch-manipulation relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] ${
                isNotifications
                  ? "font-semibold text-[#1d9bf0]"
                  : "text-[#71767b]"
              }`}
            >
              <div className="relative">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#1d9bf0] px-1 text-[9px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </div>
              <span>Avisos</span>
            </Link>

            <Link
              href={`/profile/${currentProfile.id}`}
              prefetch={true}
              className={`touch-manipulation flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] ${
                isOwnProfile
                  ? "font-semibold text-[#1d9bf0]"
                  : "text-[#71767b]"
              }`}
            >
              <User className="h-5 w-5" />
              <span>Perfil</span>
            </Link>
          </>
        ) : (
          <DiscordLoginButton compact />
        )}
      </nav>
    </div>
  );
}
