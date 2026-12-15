"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AtSign,
  Bell,
  Check,
  CheckCheck,
  Eye,
  Globe,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  NotebookPen,
  Quote,
  Repeat2,
  Sparkles,
  UserPlus,
  Users,
  VenetianMask,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  acceptGroupInvite,
  declineGroupInvite,
  getGroupColorMeta,
} from "@/lib/group-actions";
import { formatRelativeTime, getProfileDisplayName } from "@/lib/utils";
import {
  NOTIFICATION_SELECT_FIELDS,
  normalizeNotificationRow,
  type NotificationType,
  type NotificationWithActor,
  type Profile,
  type RawNotificationRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { PushNotificationsToggle } from "@/components/PushNotificationsToggle";

interface NotificationsClientProps {
  initialNotifications: NotificationWithActor[];
  currentProfile: Profile;
}

const NOTIFICATION_COPY: Record<
  NotificationType,
  { text: string; iconBg: string }
> = {
  like: {
    text: "le dio me gusta a tu publicación",
    iconBg: "bg-rose-500/15 text-rose-500",
  },
  reply: {
    text: "respondió a tu publicación",
    iconBg: "bg-[#1d9bf0]/15 text-[#1d9bf0]",
  },
  retweet: {
    text: "retuiteó tu publicación",
    iconBg: "bg-emerald-500/15 text-emerald-400",
  },
  quote: {
    text: "citó tu publicación",
    iconBg: "bg-emerald-500/15 text-emerald-400",
  },
  follow: {
    text: "empezó a seguirte",
    iconBg: "bg-[#1d9bf0]/15 text-[#1d9bf0]",
  },
  eyes: {
    text: "reaccionó con 👀 (salseo) a tu post",
    iconBg: "bg-amber-500/15 text-amber-400",
  },
  wall_note: {
    text: "dejó una firma en tu muro",
    iconBg: "bg-purple-500/15 text-purple-300",
  },
  mention: {
    text: "te mencionó con @ en una publicación",
    iconBg: "bg-[#1d9bf0]/15 text-[#1d9bf0]",
  },
  anon_question: {
    text: "te envió una pregunta o recado anónimo",
    iconBg: "bg-purple-500/15 text-purple-300",
  },
  new_post: {
    text: "publicó un nuevo post",
    iconBg: "bg-[#1d9bf0]/15 text-[#1d9bf0]",
  },
  group_invite: {
    text: "te invitó a unirte a un grupo",
    iconBg: "bg-[#1d9bf0]/15 text-[#1d9bf0]",
  },
};

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case "like":
      return <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />;
    case "reply":
      return <MessageCircle className="h-4 w-4" />;
    case "retweet":
      return <Repeat2 className="h-4 w-4" />;
    case "quote":
      return <Quote className="h-4 w-4" />;
    case "follow":
      return <UserPlus className="h-4 w-4" />;
    case "eyes":
      return <Eye className="h-4 w-4" />;
    case "wall_note":
      return <NotebookPen className="h-4 w-4" />;
    case "mention":
      return <AtSign className="h-4 w-4" />;
    case "anon_question":
      return <VenetianMask className="h-4 w-4" />;
    case "new_post":
      return <Sparkles className="h-4 w-4" />;
    case "group_invite":
      return <Users className="h-4 w-4" />;
  }
}

export function NotificationsClient({
  initialNotifications,
  currentProfile,
}: NotificationsClientProps) {
  const router = useRouter();
  const [notifications, setNotifications] =
    useState<NotificationWithActor[]>(initialNotifications);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [markingAll, setMarkingAll] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("pulso:notifications-updated", {
        detail: { unreadCount },
      })
    );
  }, [unreadCount]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`notifications-list-${currentProfile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${currentProfile.id}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;

          const { data } = await supabase
            .from("notifications")
            .select(NOTIFICATION_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();

          if (!data) return;
          const full = normalizeNotificationRow(
            data as unknown as RawNotificationRow
          );

          setNotifications((prev) => {
            if (prev.some((item) => item.id === full.id)) return prev;
            return [full, ...prev];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentProfile.id]);

  async function handleMarkAllRead() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));

    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", currentProfile.id)
      .eq("is_read", false);

    setMarkingAll(false);
  }

  async function handleOpenNotification(notification: NotificationWithActor) {
    if (!notification.is_read) {
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, is_read: true } : n
        )
      );

      const supabase = createClient();
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notification.id)
        .eq("user_id", currentProfile.id);
    }

    if (notification.post_id) {
      router.push(`/post/${notification.post_id}`);
      return;
    }

    if (notification.type === "anon_question") {
      router.push(`/profile/${currentProfile.id}?tab=questions`);
      return;
    }

    if (notification.type === "wall_note") {
      router.push(`/profile/${currentProfile.id}?tab=wall`);
      return;
    }

    if (
      notification.type === "group_invite" &&
      notification.group_id &&
      notification.group_invite?.status === "accepted"
    ) {
      router.push(`/chat?group=${notification.group_id}`);
      return;
    }

    if (notification.actor_id) {
      router.push(`/profile/${notification.actor_id}`);
    }
  }

  async function handleAcceptInviteNotification(
    notification: NotificationWithActor
  ) {
    const inviteId = notification.invite_id ?? notification.group_invite?.id;
    const groupId = notification.group_id ?? notification.group?.id;
    if (!inviteId || !groupId || busyInviteId) return;

    setBusyInviteId(inviteId);
    setInviteFeedback(null);

    const supabase = createClient();
    const { error } = await acceptGroupInvite({
      supabase,
      inviteId,
      groupId,
      currentUserId: currentProfile.id,
    });

    setBusyInviteId(null);

    if (error) {
      setInviteFeedback(error);
      return;
    }

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notification.id
          ? {
              ...n,
              is_read: true,
              group_invite: { id: inviteId, status: "accepted" },
            }
          : n
      )
    );

    router.push(`/chat?group=${groupId}`);
  }

  async function handleDeclineInviteNotification(
    notification: NotificationWithActor
  ) {
    const inviteId = notification.invite_id ?? notification.group_invite?.id;
    if (!inviteId || busyInviteId) return;

    setBusyInviteId(inviteId);
    setInviteFeedback(null);

    const supabase = createClient();
    const { error } = await declineGroupInvite({
      supabase,
      inviteId,
      currentUserId: currentProfile.id,
    });

    setBusyInviteId(null);

    if (error) {
      setInviteFeedback(error);
      return;
    }

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notification.id
          ? {
              ...n,
              is_read: true,
              group_invite: { id: inviteId, status: "declined" },
            }
          : n
      )
    );
  }

  const visibleNotifications =
    filter === "unread"
      ? notifications.filter((n) => !n.is_read)
      : notifications;

  return (
    <div>
      <header className="sticky top-0 z-20 border-b border-[#2f3336] bg-[#000000]/85 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-3.5">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-white">
              Notificaciones
            </h1>
            <p className="text-xs text-[#71767b]">
              {unreadCount > 0
                ? `${unreadCount} sin leer`
                : "Estás al día con tu comunidad"}
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] px-3 py-1.5 text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c] disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5 text-[#1d9bf0]" />
              <span>Marcar todo leído</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 border-t border-[#2f3336] text-sm font-semibold">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`relative py-3 text-center transition hover:bg-white/[0.03] ${
              filter === "all" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Todas
            {filter === "all" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`relative py-3 text-center transition hover:bg-white/[0.03] ${
              filter === "unread" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Sin leer {unreadCount > 0 ? `(${unreadCount})` : ""}
            {filter === "unread" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>
        </div>
      </header>

      <PushNotificationsToggle />

      {inviteFeedback && (
        <div className="border-b border-[#2f3336] bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
          {inviteFeedback}
        </div>
      )}

      {visibleNotifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-white">
            {filter === "unread"
              ? "No tienes notificaciones pendientes"
              : "Aún no hay notificaciones"}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#71767b]">
            Cuando alguien dé me gusta, responda, retuitee, te siga o firme tu
            muro, aparecerá aquí al instante.
          </p>
        </div>
      ) : (
        <div>
          {visibleNotifications.map((item) => {
            const actorName = item.actor
              ? getProfileDisplayName(item.actor)
              : "Alguien anónimo";
            const meta = NOTIFICATION_COPY[item.type];

            if (item.type === "group_invite") {
              const group = item.group;
              const inviteStatus = item.group_invite?.status ?? "pending";
              const inviteId = item.invite_id ?? item.group_invite?.id ?? null;
              const groupId = item.group_id ?? group?.id ?? null;
              const isBusy = inviteId !== null && busyInviteId === inviteId;
              const colorMeta = getGroupColorMeta(group?.color ?? "blue");

              return (
                <div
                  key={item.id}
                  className={`flex w-full items-start gap-3 border-b border-[#2f3336] px-4 py-3.5 text-left transition ${
                    item.is_read ? "" : "bg-[#1d9bf0]/[0.05]"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.iconBg}`}
                  >
                    <NotificationIcon type={item.type} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {item.actor && (
                          <Avatar
                            src={item.actor.avatar_url}
                            alt={actorName}
                            size="sm"
                          />
                        )}
                        <span className="text-xs text-[#71767b]">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                      {!item.is_read && (
                        <span
                          title="Sin leer"
                          className="h-2 w-2 shrink-0 rounded-full bg-[#1d9bf0]"
                        />
                      )}
                    </div>

                    <p className="mt-1.5 text-sm text-[#e7e9ea]">
                      <span className="font-bold text-white">{actorName}</span>{" "}
                      {item.actor && (
                        <span className="text-[#71767b]">
                          @{item.actor.username}{" "}
                        </span>
                      )}
                      {meta.text}
                    </p>

                    {group ? (
                      <div className="mt-2.5 rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
                          >
                            {group.emoji}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-bold text-white">
                                {group.name}
                              </p>
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#2f3336] bg-[#000000]/70 px-2 py-0.5 text-[10px] font-semibold text-[#e7e9ea]">
                                {group.is_private ? (
                                  <>
                                    <Lock className="h-2.5 w-2.5 text-[#71767b]" />
                                    Privado
                                  </>
                                ) : (
                                  <>
                                    <Globe className="h-2.5 w-2.5 text-[#1d9bf0]" />
                                    Público
                                  </>
                                )}
                              </span>
                            </div>
                            {group.description && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-[#71767b]">
                                {group.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {inviteStatus === "pending" && inviteId && groupId ? (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleAcceptInviteNotification(item)
                              }
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>Aceptar y entrar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeclineInviteNotification(item)
                              }
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] px-3.5 py-1.5 text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c] disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Rechazar</span>
                            </button>
                          </div>
                        ) : inviteStatus === "accepted" && groupId ? (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                              Invitación aceptada
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                router.push(`/chat?group=${groupId}`)
                              }
                              className="rounded-full border border-[#1d9bf0]/40 bg-[#1d9bf0]/15 px-3 py-1 text-xs font-bold text-[#1d9bf0] transition hover:bg-[#1d9bf0] hover:text-white"
                            >
                              Abrir grupo
                            </button>
                          </div>
                        ) : (
                          <p className="mt-2.5 text-xs font-medium text-[#71767b]">
                            Invitación rechazada
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#71767b]">
                        Este grupo ya no está disponible.
                      </p>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleOpenNotification(item)}
                className={`flex w-full items-start gap-3 border-b border-[#2f3336] px-4 py-3.5 text-left transition hover:bg-white/[0.03] ${
                  item.is_read ? "" : "bg-[#1d9bf0]/[0.05]"
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.iconBg}`}
                >
                  <NotificationIcon type={item.type} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.actor ? (
                        <Avatar
                          src={item.actor.avatar_url}
                          alt={actorName}
                          size="sm"
                        />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-600/20 text-purple-300 ring-1 ring-purple-500/40">
                          <VenetianMask className="h-4 w-4" />
                        </div>
                      )}
                      <span className="text-xs text-[#71767b]">
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                    {!item.is_read && (
                      <span
                        title="Sin leer"
                        className="h-2 w-2 shrink-0 rounded-full bg-[#1d9bf0]"
                      />
                    )}
                  </div>

                  <p className="mt-1.5 text-sm text-[#e7e9ea]">
                    <span
                      className={`font-bold ${
                        item.actor ? "text-white" : "text-purple-200"
                      }`}
                    >
                      {actorName}
                    </span>{" "}
                    {item.actor && (
                      <span className="text-[#71767b]">
                        @{item.actor.username}{" "}
                      </span>
                    )}
                    {meta.text}
                  </p>

                  {item.post_snippet && (
                    <p className="mt-1 line-clamp-2 rounded-xl border border-[#2f3336] bg-[#16181c]/50 px-3 py-2 text-xs text-[#71767b]">
                      {item.post_snippet}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
