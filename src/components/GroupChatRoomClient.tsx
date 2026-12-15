"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  CornerDownRight,
  Globe,
  Loader2,
  Lock,
  Reply,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { triggerPushEvent } from "@/lib/push-client";
import {
  fetchGroupMessages,
  getGroupColorMeta,
  joinPublicGroup,
} from "@/lib/group-actions";
import {
  MAX_CHAT_MESSAGE_LENGTH,
  formatChatDateDivider,
  formatChatShortTime,
  formatChatTime,
  getLocalDateKey,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  CHAT_GROUP_MESSAGE_SELECT_FIELDS,
  normalizeChatGroupMessageRow,
  type ChatGroupMessageWithMeta,
  type ChatGroupReplySummary,
  type ChatGroupWithMeta,
  type Profile,
  type RawChatGroupMessageRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { MentionText } from "@/components/MentionText";
import { GroupInfoModal } from "@/components/GroupInfoModal";

interface GroupChatRoomClientProps {
  group: ChatGroupWithMeta;
  currentProfile: Profile | null;
  allMembers: Profile[];
  onBackMobile?: () => void;
  onGroupUpdated: () => Promise<void> | void;
  onGroupLeftOrDeleted: (groupId: string) => void;
  onMessageSent?: (
    groupId: string,
    lastMessage: ChatGroupWithMeta["last_message"]
  ) => void;
}

interface TypingPayload {
  userId?: string;
  name?: string;
  isTyping?: boolean;
}

const GROUPING_WINDOW_MS = 2 * 60 * 1000;
const groupMessagesCache = new Map<string, ChatGroupMessageWithMeta[]>();

export function seedEmptyGroupMessagesCache(groupId: string) {
  if (!groupMessagesCache.has(groupId)) {
    groupMessagesCache.set(groupId, []);
  }
}

function formatTypingBanner(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} está escribiendo...`;
  if (names.length === 2) return `${names[0]} y ${names[1]} están escribiendo...`;
  return `${names[0]}, ${names[1]} y ${names.length - 2} más están escribiendo...`;
}

export function GroupChatRoomClient({
  group,
  currentProfile,
  allMembers,
  onBackMobile,
  onGroupUpdated,
  onGroupLeftOrDeleted,
  onMessageSent,
}: GroupChatRoomClientProps) {
  const [messages, setMessages] = useState<ChatGroupMessageWithMeta[]>(
    () => groupMessagesCache.get(group.id) ?? []
  );
  const [loading, setLoading] = useState(
    () => !groupMessagesCache.has(group.id) && group.last_message !== null
  );
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] =
    useState<ChatGroupMessageWithMeta | null>(null);
  const [sending, setSending] = useState(false);
  const [joining, setJoining] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  const listRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const selfTypingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const selfTypingActiveRef = useRef(false);

  const currentUserId = currentProfile?.id ?? null;
  const colorMeta = getGroupColorMeta(group.color);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = listRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior });
    }
    setShowScrollBottom(false);
    isNearBottomRef.current = true;
  }, []);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = dist <= 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  }

  const hasLastMessageRef = useRef(group.last_message !== null);
  hasLastMessageRef.current = group.last_message !== null;

  useEffect(() => {
    let active = true;
    const cached = groupMessagesCache.get(group.id);
    if (cached) {
      setMessages(cached);
      setLoading(false);
      requestAnimationFrame(() => scrollToBottom("auto"));
    } else {
      setMessages([]);
      setLoading(hasLastMessageRef.current);
    }

    setFeedback(null);
    setReplyingTo(null);
    setTypingUsers({});

    async function load() {
      const supabase = createClient();
      const loaded = await fetchGroupMessages(supabase, group.id);
      if (!active) return;
      groupMessagesCache.set(group.id, loaded);
      setMessages(loaded);
      setLoading(false);
      requestAnimationFrame(() => scrollToBottom("auto"));
    }

    void load();

    return () => {
      active = false;
    };
  }, [group.id, scrollToBottom]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`tuiter-group-room-${group.id}`);
    channelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_group_messages",
          filter: `group_id=eq.${group.id}`,
        },
        async (payload) => {
          const newId = (payload.new as { id?: string } | null)?.id;
          if (!newId) return;

          const { data } = await supabase
            .from("chat_group_messages")
            .select(CHAT_GROUP_MESSAGE_SELECT_FIELDS)
            .eq("id", newId)
            .maybeSingle();

          if (!data) return;

          const rawRow = data as unknown as RawChatGroupMessageRow;
          setMessages((prev) => {
            if (prev.some((m) => m.id === rawRow.id)) return prev;
            const replyMap = new Map<string, ChatGroupReplySummary>();
            for (const m of prev) {
              replyMap.set(m.id, {
                id: m.id,
                content: m.content,
                author: m.author,
              });
            }
            const nextMsg = normalizeChatGroupMessageRow(rawRow, replyMap);
            const nextList = [...prev, nextMsg];
            groupMessagesCache.set(group.id, nextList);
            return nextList;
          });

          if (isNearBottomRef.current) {
            requestAnimationFrame(() => scrollToBottom("smooth"));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "chat_group_messages",
          filter: `group_id=eq.${group.id}`,
        },
        (payload) => {
          const oldId = (payload.old as { id?: string } | null)?.id;
          if (!oldId) return;
          setMessages((prev) => {
            const nextList = prev
              .filter((m) => m.id !== oldId)
              .map((m) =>
                m.reply_to_id === oldId
                  ? { ...m, reply_to_id: null, reply_to: null }
                  : m
              );
            groupMessagesCache.set(group.id, nextList);
            return nextList;
          });
        }
      )
      .on("broadcast", { event: "typing" }, (payload) => {
        const body = (payload.payload ?? {}) as TypingPayload;
        if (!body.userId || body.userId === currentUserId) return;
        const senderId = body.userId;

        if (typingTimersRef.current[senderId]) {
          clearTimeout(typingTimersRef.current[senderId]);
          delete typingTimersRef.current[senderId];
        }

        if (!body.isTyping) {
          setTypingUsers((prev) => {
            if (!(senderId in prev)) return prev;
            const next = { ...prev };
            delete next[senderId];
            return next;
          });
          return;
        }

        const label = body.name || "Alguien";
        setTypingUsers((prev) => ({ ...prev, [senderId]: label }));

        typingTimersRef.current[senderId] = setTimeout(() => {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[senderId];
            return next;
          });
          delete typingTimersRef.current[senderId];
        }, 3000);
      })
      .subscribe();

    const timersMap = typingTimersRef;
    return () => {
      Object.values(timersMap.current).forEach((t) => clearTimeout(t));
      timersMap.current = {};
      if (selfTypingStopTimerRef.current) {
        clearTimeout(selfTypingStopTimerRef.current);
      }
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [group.id, currentUserId, scrollToBottom]);

  function broadcastTyping(isTyping: boolean) {
    if (!currentProfile || !channelRef.current) return;
    void channelRef.current.send({
      type: "broadcast",
      event: "typing",
      payload: {
        userId: currentProfile.id,
        name: getProfileDisplayName(currentProfile),
        isTyping,
      },
    });
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    if (!currentProfile || !group.is_member) return;

    if (value.trim().length === 0) {
      if (selfTypingActiveRef.current) {
        selfTypingActiveRef.current = false;
        broadcastTyping(false);
      }
      if (selfTypingStopTimerRef.current) {
        clearTimeout(selfTypingStopTimerRef.current);
        selfTypingStopTimerRef.current = null;
      }
      return;
    }

    if (!selfTypingActiveRef.current) {
      selfTypingActiveRef.current = true;
      broadcastTyping(true);
    }

    if (selfTypingStopTimerRef.current) {
      clearTimeout(selfTypingStopTimerRef.current);
    }

    selfTypingStopTimerRef.current = setTimeout(() => {
      selfTypingActiveRef.current = false;
      broadcastTyping(false);
      selfTypingStopTimerRef.current = null;
    }, 2400);
  }

  async function handleJoinGroup() {
    if (!currentProfile || joining) return;
    setJoining(true);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await joinPublicGroup({
      supabase,
      groupId: group.id,
      currentUserId: currentProfile.id,
    });

    setJoining(false);

    if (error) {
      setFeedback(error);
      return;
    }

    await onGroupUpdated();
  }

  async function handleSend() {
    if (!currentProfile || !group.is_member || sending) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setFeedback(null);
    setDraft("");

    if (selfTypingActiveRef.current) {
      selfTypingActiveRef.current = false;
      broadcastTyping(false);
    }

    const replyTarget = replyingTo;
    setReplyingTo(null);

    const supabase = createClient();
    const { data, error } = await supabase
      .from("chat_group_messages")
      .insert({
        group_id: group.id,
        user_id: currentProfile.id,
        content: text,
        reply_to_id: replyTarget?.id ?? null,
      })
      .select(CHAT_GROUP_MESSAGE_SELECT_FIELDS)
      .single();

    setSending(false);

    if (error || !data) {
      setDraft(text);
      setReplyingTo(replyTarget);
      setFeedback(
        error?.message
          ? `No se pudo enviar el mensaje: ${error.message}`
          : "No se pudo enviar el mensaje."
      );
      return;
    }

    const replyMap = new Map<string, ChatGroupReplySummary>();
    if (replyTarget) {
      replyMap.set(replyTarget.id, {
        id: replyTarget.id,
        content: replyTarget.content,
        author: replyTarget.author,
      });
    }

    const sentMsg = normalizeChatGroupMessageRow(
      data as unknown as RawChatGroupMessageRow,
      replyMap
    );

    setMessages((prev) => {
      if (prev.some((m) => m.id === sentMsg.id)) return prev;
      const nextList = [...prev, sentMsg];
      groupMessagesCache.set(group.id, nextList);
      return nextList;
    });

    onMessageSent?.(group.id, {
      id: sentMsg.id,
      user_id: sentMsg.user_id,
      content: sentMsg.content,
      created_at: sentMsg.created_at,
      sender_name: getProfileDisplayName(currentProfile),
    });

    triggerPushEvent({
      type: "chat_group",
      groupId: group.id,
      messageId: sentMsg.id,
    });

    requestAnimationFrame(() => scrollToBottom("smooth"));
  }

  async function handleDeleteMessage(messageId: string) {
    if (!currentUserId || deletingId) return;
    setDeletingId(messageId);

    const supabase = createClient();
    const { error } = await supabase
      .from("chat_group_messages")
      .delete()
      .eq("id", messageId);

    setDeletingId(null);

    if (error) {
      setFeedback("No se pudo borrar el mensaje.");
      return;
    }

    setMessages((prev) => {
      const nextList = prev
        .filter((m) => m.id !== messageId)
        .map((m) =>
          m.reply_to_id === messageId
            ? { ...m, reply_to_id: null, reply_to: null }
            : m
        );
      groupMessagesCache.set(group.id, nextList);
      return nextList;
    });
  }

  function scrollToReferenced(messageId: string) {
    const el = document.getElementById(`group-msg-${messageId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const typingNames = useMemo(() => Object.values(typingUsers), [typingUsers]);
  const typingBanner = formatTypingBanner(typingNames);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Cabecera de sala */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#2f3336] bg-[#000000]/90 px-3 py-3 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Volver a la lista de chats"
              className="touch-manipulation rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c] md:hidden"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}

          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
          >
            {group.emoji}
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-extrabold text-white">
                {group.name}
              </h2>
              <span
                title={group.is_private ? "Grupo privado" : "Grupo público"}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2 py-0.5 text-[10px] font-semibold text-[#e7e9ea]"
              >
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
            <p className="truncate text-xs text-[#71767b]">
              {group.description
                ? `${group.description} · ${group.member_count} miembro${
                    group.member_count === 1 ? "" : "s"
                  }`
                : `${group.member_count} miembro${
                    group.member_count === 1 ? "" : "s"
                  }`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!group.is_member && !group.is_private && currentProfile && (
            <button
              type="button"
              onClick={handleJoinGroup}
              disabled={joining}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
            >
              {joining ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span>Unirse</span>
            </button>
          )}

          {currentProfile && (
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3 py-1.5 text-xs font-semibold text-[#e7e9ea] transition hover:border-[#1d9bf0]/60 hover:text-white"
            >
              <Users className="h-3.5 w-3.5 text-[#1d9bf0]" />
              <span className="hidden sm:inline">
                {group.is_member ? "Miembros / Invitar" : "Ver miembros"}
              </span>
              <span className="sm:hidden">{group.member_count}</span>
            </button>
          )}
        </div>
      </header>

      {/* Mensajes del grupo */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-3 py-4 sm:px-5"
      >
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#71767b]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Cargando mensajes del grupo...
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <div
              className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border text-2xl ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
            >
              {group.emoji}
            </div>
            <p className="text-sm font-bold text-white">
              Te damos la bienvenida a {group.name}
            </p>
            <p className="mt-1 text-xs text-[#71767b]">
              {group.is_member
                ? "Todavía no hay mensajes. ¡Escribe el primero o invita a tus amigos!"
                : "Únete al grupo para empezar a chatear en esta sala."}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {messages.map((msg, index) => {
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const currentDateKey = getLocalDateKey(msg.created_at);
              const prevDateKey = prevMsg
                ? getLocalDateKey(prevMsg.created_at)
                : null;
              const showDateDivider = currentDateKey !== prevDateKey;

              const timeDiffMs = prevMsg
                ? new Date(msg.created_at).getTime() -
                  new Date(prevMsg.created_at).getTime()
                : Infinity;
              const isGrouped =
                !showDateDivider &&
                !msg.reply_to &&
                prevMsg !== null &&
                prevMsg.user_id === msg.user_id &&
                timeDiffMs >= 0 &&
                timeDiffMs < GROUPING_WINDOW_MS;

              const displayName = getProfileDisplayName(msg.author);
              const canDelete =
                currentUserId !== null &&
                (msg.user_id === currentUserId ||
                  group.created_by === currentUserId ||
                  group.my_role === "owner");

              return (
                <Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="my-3 flex items-center gap-3 py-1">
                      <span className="h-px flex-1 bg-[#2f3336]" />
                      <span className="rounded-full border border-[#2f3336] bg-[#16181c] px-3 py-0.5 text-[11px] font-semibold text-[#71767b]">
                        {formatChatDateDivider(msg.created_at)}
                      </span>
                      <span className="h-px flex-1 bg-[#2f3336]" />
                    </div>
                  )}

                  <div
                    id={`group-msg-${msg.id}`}
                    className={`group relative px-2.5 transition ${
                      isGrouped ? "py-0.5" : "mt-2 py-2"
                    }`}
                  >
                    {msg.reply_to && (
                      <button
                        type="button"
                        onClick={() =>
                          msg.reply_to && scrollToReferenced(msg.reply_to.id)
                        }
                        className="mb-1.5 ml-10 flex max-w-full items-center gap-1.5 rounded-lg border-l-2 border-[#1d9bf0] bg-[#16181c]/80 px-2.5 py-1 text-left text-[11px] text-[#71767b] hover:text-[#e7e9ea]"
                      >
                        <CornerDownRight className="h-3 w-3 shrink-0 text-[#1d9bf0]" />
                        <span className="shrink-0 font-semibold text-[#e7e9ea]">
                          {getProfileDisplayName(msg.reply_to.author)}:
                        </span>
                        <span className="truncate">{msg.reply_to.content}</span>
                      </button>
                    )}

                    <div className="flex items-start gap-3">
                      {isGrouped ? (
                        <div className="flex w-9 shrink-0 items-center justify-end pt-0.5">
                          <span className="text-[10px] text-[#71767b] opacity-0 transition group-hover:opacity-100">
                            {formatChatShortTime(msg.created_at)}
                          </span>
                        </div>
                      ) : (
                        <Link
                          href={`/profile/${msg.author.id}`}
                          className="shrink-0 pt-0.5"
                        >
                          <Avatar
                            src={msg.author.avatar_url}
                            alt={displayName}
                            size="sm"
                            className="h-9 w-9"
                          />
                        </Link>
                      )}

                      <div className="min-w-0 flex-1">
                        {!isGrouped && (
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <Link
                              href={`/profile/${msg.author.id}`}
                              className="text-sm font-bold text-white hover:underline"
                            >
                              {displayName}
                            </Link>
                            <span className="text-xs text-[#71767b]">
                              @{msg.author.username}
                            </span>
                            <span className="text-[11px] text-[#71767b]">
                              · {formatChatTime(msg.created_at)}
                            </span>
                          </div>
                        )}

                        <p className="mt-0.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#e7e9ea]">
                          <MentionText text={msg.content} />
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
                        {currentProfile && group.is_member && (
                          <button
                            type="button"
                            onClick={() => setReplyingTo(msg)}
                            title="Responder mensaje"
                            className="rounded-lg p-1.5 text-[#71767b] transition hover:bg-[#1d9bf0]/15 hover:text-[#1d9bf0]"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            disabled={deletingId === msg.id}
                            title="Borrar mensaje"
                            className="rounded-lg p-1.5 text-[#71767b] transition hover:bg-red-500/15 hover:text-red-400 disabled:opacity-50"
                          >
                            {deletingId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}
        <div ref={messagesEndRef} />

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            className="sticky bottom-3 float-right mr-1 inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition hover:border-[#1d9bf0]"
          >
            <ArrowDown className="h-3.5 w-3.5 text-[#1d9bf0]" />
            Bajar
          </button>
        )}
      </div>

      {/* Zona de escritura / unirse */}
      <div className="shrink-0 border-t border-[#2f3336] bg-[#000000] px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5">
        {feedback && (
          <p className="mb-2 text-xs text-red-400">{feedback}</p>
        )}

        {typingBanner && (
          <p className="mb-1.5 text-[11px] font-medium text-[#1d9bf0]">
            {typingBanner}
          </p>
        )}

        {replyingTo && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-1.5 text-xs">
            <div className="min-w-0 truncate">
              <span className="font-semibold text-[#1d9bf0]">
                Respondiendo a {getProfileDisplayName(replyingTo.author)}:{" "}
              </span>
              <span className="text-[#71767b]">{replyingTo.content}</span>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="rounded-full p-1 text-[#71767b] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!currentProfile ? (
          <p className="py-2 text-center text-xs text-[#71767b]">
            Inicia sesión para participar en los grupos de chat.
          </p>
        ) : !group.is_member ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2f3336] bg-[#16181c]/70 px-4 py-3">
            <p className="text-xs text-[#e7e9ea]">
              {group.is_private
                ? "Este grupo es privado. Necesitas ser miembro para escribir."
                : "Estás viendo este grupo público. Únete para enviar mensajes."}
            </p>
            {!group.is_private && (
              <button
                type="button"
                onClick={handleJoinGroup}
                disabled={joining}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
              >
                {joining ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>Unirse al grupo</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              rows={1}
              maxLength={MAX_CHAT_MESSAGE_LENGTH}
              placeholder={`Escribe un mensaje en ${group.name}...`}
              className="max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl border border-[#2f3336] bg-[#16181c] px-4 py-2.5 text-sm text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
            />
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={sending || draft.trim().length === 0}
              aria-label="Enviar mensaje"
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#1d9bf0] text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        )}
      </div>

      {showInfoModal && currentProfile && (
        <GroupInfoModal
          group={group}
          currentProfile={currentProfile}
          allMembers={allMembers}
          onClose={() => setShowInfoModal(false)}
          onGroupUpdated={onGroupUpdated}
          onGroupLeftOrDeleted={onGroupLeftOrDeleted}
        />
      )}
    </div>
  );
}
