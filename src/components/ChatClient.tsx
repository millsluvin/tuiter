"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  CornerDownRight,
  Loader2,
  MessagesSquare,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import {
  addChatReaction,
  fetchHydratedChatMessageById,
  performToggleChatReaction,
  removeChatReaction,
} from "@/lib/chat-actions";
import {
  CHAT_REACTION_EMOJIS,
  MAX_CHAT_MESSAGE_LENGTH,
  formatChatTime,
  getProfileDisplayName,
} from "@/lib/utils";
import type {
  ChatMessageWithMeta,
  ChatReactionEmoji,
  ChatReactionRecord,
  Profile,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { MentionText } from "@/components/MentionText";

interface ChatClientProps {
  initialMessages: ChatMessageWithMeta[];
  currentProfile: Profile | null;
}

interface TypingPayload {
  userId?: string;
  name?: string;
  isTyping?: boolean;
}

function formatTypingBanner(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} está escribiendo...`;
  if (names.length === 2) return `${names[0]} y ${names[1]} están escribiendo...`;
  return `${names[0]}, ${names[1]} y ${names.length - 2} más están escribiendo...`;
}

export function ChatClient({
  initialMessages,
  currentProfile,
}: ChatClientProps) {
  const [messages, setMessages] =
    useState<ChatMessageWithMeta[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessageWithMeta | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<ChatMessageWithMeta[]>(initialMessages);
  const isAtBottomRef = useRef(true);
  const liveChannelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const stopTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const remoteTypingTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());

  const currentUserId = currentProfile?.id ?? null;
  const currentTypingLabel = currentProfile
    ? currentProfile.username
    : "";

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  const markChatAsRead = useCallback(() => {
    try {
      localStorage.setItem("tuiter:chat-last-seen", new Date().toISOString());
      window.dispatchEvent(new CustomEvent("tuiter:chat-read"));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    setUnseenCount(0);
  }, []);

  useEffect(() => {
    markChatAsRead();
    scrollToBottom("auto");
  }, [markChatAsRead, scrollToBottom]);

  function handleListScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    isAtBottomRef.current = nearBottom;
    setIsAtBottom(nearBottom);
    if (nearBottom) {
      setUnseenCount(0);
    }
  }

  // Canal DB Realtime (mensajes y reacciones)
  useEffect(() => {
    const supabase = createClient();

    const dbChannel = supabase
      .channel("chat-room-db")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;

          markChatAsRead();

          if (messagesRef.current.some((m) => m.id === insertedId)) return;

          const hydrated = await fetchHydratedChatMessageById(
            supabase,
            insertedId,
            messagesRef.current
          );
          if (!hydrated) return;

          setMessages((prev) => {
            if (prev.some((m) => m.id === hydrated.id)) return prev;
            return [...prev, hydrated];
          });

          const isMine = currentUserId !== null && hydrated.user_id === currentUserId;
          if (isMine || isAtBottomRef.current) {
            requestAnimationFrame(() => scrollToBottom("smooth"));
          } else {
            setUnseenCount((prev) => prev + 1);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "chat_messages" },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;

          setMessages((prev) =>
            prev
              .filter((m) => m.id !== deletedId)
              .map((m) =>
                m.reply_to_id === deletedId
                  ? { ...m, reply_to_id: null, reply_to: null }
                  : m
              )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_message_reactions" },
        (payload) => {
          const row = payload.new as Partial<ChatReactionRecord>;
          if (!row.id || !row.message_id || !row.user_id || !row.emoji) return;
          const reaction: ChatReactionRecord = {
            id: row.id,
            message_id: row.message_id,
            user_id: row.user_id,
            emoji: row.emoji,
          };

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === reaction.message_id
                ? addChatReaction(msg, reaction)
                : msg
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "chat_message_reactions" },
        (payload) => {
          const oldRow = payload.old as Partial<ChatReactionRecord>;
          if (!oldRow.id && !(oldRow.user_id && oldRow.emoji)) return;

          setMessages((prev) =>
            prev.map((msg) => {
              if (oldRow.message_id && msg.id !== oldRow.message_id) return msg;
              return removeChatReaction(msg, {
                id: oldRow.id,
                user_id: oldRow.user_id,
                emoji: oldRow.emoji,
              });
            })
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(dbChannel);
    };
  }, [currentUserId, markChatAsRead, scrollToBottom]);

  // Canal Realtime Broadcast + Presence (usuarios conectados y "escribiendo...")
  useEffect(() => {
    const supabase = createClient();
    const presenceKey = currentProfile?.id ?? `guest-${Math.random().toString(36).slice(2, 8)}`;

    const liveChannel = supabase.channel("chat-room-live", {
      config: {
        presence: { key: presenceKey },
        broadcast: { self: false },
      },
    });

    liveChannelRef.current = liveChannel;

    const clearRemoteTyping = (userId: string) => {
      const existingTimer = remoteTypingTimersRef.current.get(userId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        remoteTypingTimersRef.current.delete(userId);
      }
      setTypingUsers((prev) => {
        if (!(userId in prev)) return prev;
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    };

    liveChannel
      .on("presence", { event: "sync" }, () => {
        const state = liveChannel.presenceState();
        const activeIds = Object.keys(state).filter(
          (key) => !key.startsWith("guest-")
        );
        setOnlineCount(activeIds.length);
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const data = (payload ?? {}) as TypingPayload;
        if (!data.userId || !data.name) return;
        if (currentUserId && data.userId === currentUserId) return;

        const userId = data.userId;
        const name = data.name;

        if (!data.isTyping) {
          clearRemoteTyping(userId);
          return;
        }

        const existingTimer = remoteTypingTimersRef.current.get(userId);
        if (existingTimer) clearTimeout(existingTimer);

        setTypingUsers((prev) => ({
          ...prev,
          [userId]: name,
        }));

        const expireTimer = setTimeout(() => {
          clearRemoteTyping(userId);
        }, 3000);
        remoteTypingTimersRef.current.set(userId, expireTimer);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED" && currentProfile) {
          await liveChannel.track({
            userId: currentProfile.id,
            name: currentProfile.username,
          });
        }
      });

    const timersMap = remoteTypingTimersRef.current;

    return () => {
      if (stopTypingTimeoutRef.current) {
        clearTimeout(stopTypingTimeoutRef.current);
      }
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
      liveChannelRef.current = null;
      supabase.removeChannel(liveChannel);
    };
  }, [currentProfile, currentUserId]);

  const sendTypingSignal = useCallback(
    (isTyping: boolean) => {
      if (!currentProfile || !liveChannelRef.current) return;

      liveChannelRef.current.send({
        type: "broadcast",
        event: "typing",
        payload: {
          userId: currentProfile.id,
          name: currentTypingLabel,
          isTyping,
        },
      });
    },
    [currentProfile, currentTypingLabel]
  );

  function handleDraftChange(value: string) {
    setDraft(value);

    if (!currentProfile) return;

    if (value.trim().length === 0) {
      if (stopTypingTimeoutRef.current) {
        clearTimeout(stopTypingTimeoutRef.current);
        stopTypingTimeoutRef.current = null;
      }
      lastTypingSentAtRef.current = 0;
      sendTypingSignal(false);
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentAtRef.current > 1000) {
      lastTypingSentAtRef.current = now;
      sendTypingSignal(true);
    }

    if (stopTypingTimeoutRef.current) {
      clearTimeout(stopTypingTimeoutRef.current);
    }
    stopTypingTimeoutRef.current = setTimeout(() => {
      lastTypingSentAtRef.current = 0;
      sendTypingSignal(false);
    }, 2400);
  }

  async function handleSendMessage() {
    if (!currentProfile || sending) return;
    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > MAX_CHAT_MESSAGE_LENGTH) return;

    setSending(true);
    setFeedback(null);

    if (stopTypingTimeoutRef.current) {
      clearTimeout(stopTypingTimeoutRef.current);
      stopTypingTimeoutRef.current = null;
    }
    lastTypingSentAtRef.current = 0;
    sendTypingSignal(false);

    try {
      const supabase = createClient();
      const { data: inserted, error } = await supabase
        .from("chat_messages")
        .insert({
          user_id: currentProfile.id,
          content: trimmed,
          reply_to_id: replyingTo?.id ?? null,
        })
        .select("id")
        .single();

      if (error || !inserted) {
        throw new Error(
          error?.message
            ? `No se pudo enviar el mensaje: ${error.message}`
            : "No se pudo enviar el mensaje."
        );
      }

      const hydrated = await fetchHydratedChatMessageById(
        supabase,
        inserted.id,
        messagesRef.current
      );

      if (hydrated) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === hydrated.id)) return prev;
          return [...prev, hydrated];
        });
      }

      setDraft("");
      setReplyingTo(null);
      markChatAsRead();
      requestAnimationFrame(() => scrollToBottom("smooth"));
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Error al enviar el mensaje."
      );
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage();
    }
  }

  async function handleToggleReaction(
    message: ChatMessageWithMeta,
    emoji: ChatReactionEmoji
  ) {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para reaccionar en el chat.");
      return;
    }

    setFeedback(null);
    const existing = message.reactions.find(
      (r) => r.user_id === currentUserId && r.emoji === emoji
    );
    const optimistic: ChatReactionRecord = {
      id: `temp-${currentUserId}-${message.id}-${emoji}`,
      message_id: message.id,
      user_id: currentUserId,
      emoji,
    };

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== message.id) return m;
        return existing
          ? removeChatReaction(m, { user_id: currentUserId, emoji })
          : addChatReaction(m, optimistic);
      })
    );

    const supabase = createClient();
    const { data, error } = await performToggleChatReaction(
      supabase,
      message.id,
      currentUserId,
      emoji,
      existing
    );

    if (error) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== message.id) return m;
          return existing
            ? addChatReaction(m, existing)
            : removeChatReaction(m, { user_id: currentUserId, emoji });
        })
      );
      setFeedback("No se pudo actualizar la reacción.");
      return;
    }

    if (data) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === message.id ? addChatReaction(m, data) : m
        )
      );
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!currentUserId || deletingId) return;
    setDeletingId(messageId);

    const supabase = createClient();
    const { error } = await supabase
      .from("chat_messages")
      .delete()
      .eq("id", messageId)
      .eq("user_id", currentUserId);

    setDeletingId(null);
    setConfirmDeleteId(null);

    if (error) {
      setFeedback("No se pudo borrar el mensaje.");
      return;
    }

    setMessages((prev) =>
      prev
        .filter((m) => m.id !== messageId)
        .map((m) =>
          m.reply_to_id === messageId
            ? { ...m, reply_to_id: null, reply_to: null }
            : m
        )
    );
  }

  function scrollToReferencedMessage(messageId: string) {
    const target = document.getElementById(`chat-msg-${messageId}`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const typingNames = useMemo(() => Object.values(typingUsers), [typingUsers]);
  const typingBanner = formatTypingBanner(typingNames);

  return (
    <div className="flex h-[calc(100dvh-56px)] flex-col md:h-screen">
      {/* Cabecera */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#2f3336] bg-[#000000]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <MessagesSquare className="h-5 w-5 text-[#1d9bf0]" />
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-white">
              Chat
            </h1>
            <p className="text-xs text-[#71767b]">
              Sala de la comunidad en directo
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1 text-[11px] font-medium text-[#e7e9ea]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          <span>
            {onlineCount > 0
              ? `${onlineCount} conectado${onlineCount === 1 ? "" : "s"}`
              : "En vivo"}
          </span>
        </div>
      </header>

      {/* Lista de mensajes */}
      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="relative flex-1 overflow-y-auto px-3 py-4 sm:px-4"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
              <MessagesSquare className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-white">
              Aún no hay mensajes en el chat
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#71767b]">
              Saluda al grupo. Los mensajes del chat son en vivo y no se publican
              en tu perfil.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const authorName = getProfileDisplayName(msg.author);
              const isOwner = currentUserId === msg.user_id;
              const isConfirmingDelete = confirmDeleteId === msg.id;

              const reactionCounts = new Map<
                ChatReactionEmoji,
                { count: number; reactedByMe: boolean }
              >();
              for (const r of msg.reactions) {
                const entry = reactionCounts.get(r.emoji) ?? {
                  count: 0,
                  reactedByMe: false,
                };
                entry.count += 1;
                if (currentUserId && r.user_id === currentUserId) {
                  entry.reactedByMe = true;
                }
                reactionCounts.set(r.emoji, entry);
              }

              return (
                <div
                  key={msg.id}
                  id={`chat-msg-${msg.id}`}
                  className="group rounded-2xl border border-[#2f3336]/70 bg-[#16181c]/45 px-3.5 py-3 transition hover:border-[#2f3336] hover:bg-[#16181c]/80"
                >
                  {/* Referencia a mensaje respondido */}
                  {msg.reply_to && (
                    <button
                      type="button"
                      onClick={() => scrollToReferencedMessage(msg.reply_to!.id)}
                      className="mb-2 flex w-full items-center gap-2 rounded-xl border border-[#2f3336] bg-black/35 px-2.5 py-1.5 text-left text-xs text-[#71767b] transition hover:border-[#1d9bf0]/40 hover:text-[#e7e9ea]"
                    >
                      <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#1d9bf0]" />
                      <span className="shrink-0 font-semibold text-white">
                        @{msg.reply_to.author.username}
                      </span>
                      <span className="truncate">{msg.reply_to.content}</span>
                    </button>
                  )}

                  <div className="flex gap-3">
                    <Link
                      href={`/profile/${msg.author.id}`}
                      className="shrink-0 self-start"
                    >
                      <Avatar
                        src={msg.author.avatar_url}
                        alt={authorName}
                        size="md"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                          <Link
                            href={`/profile/${msg.author.id}`}
                            className="truncate font-bold text-white hover:underline"
                          >
                            {authorName}
                          </Link>
                          <Link
                            href={`/profile/${msg.author.id}`}
                            className="truncate text-xs text-[#71767b]"
                          >
                            @{msg.author.username}
                          </Link>
                          <span className="text-xs text-[#71767b]">·</span>
                          <span className="shrink-0 text-xs text-[#71767b]">
                            {formatChatTime(msg.created_at)}
                          </span>
                        </div>

                        {/* Botones de acción por mensaje */}
                        <div className="flex shrink-0 items-center gap-1">
                          {currentProfile && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingTo(msg);
                                textareaRef.current?.focus();
                              }}
                              title="Responder / citar"
                              aria-label="Responder mensaje"
                              className="rounded-full p-1.5 text-[#71767b] transition hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {isOwner && !isConfirmingDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(msg.id)}
                              title="Borrar mensaje"
                              aria-label="Borrar mensaje"
                              className="rounded-full p-1.5 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs">
                          <span className="text-rose-200">
                            ¿Borrar este mensaje?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full px-2 py-0.5 text-[#e7e9ea] hover:bg-white/10"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg.id)}
                              disabled={deletingId === msg.id}
                              className="rounded-full bg-rose-600 px-2.5 py-0.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                            >
                              {deletingId === msg.id
                                ? "Borrando..."
                                : "Borrar"}
                            </button>
                          </div>
                        </div>
                      )}

                      <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#e7e9ea]">
                        <MentionText text={msg.content} />
                      </p>

                      {/* Reacciones activas + barra rápida */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {Array.from(reactionCounts.entries()).map(
                          ([emoji, info]) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleToggleReaction(msg, emoji)}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                                info.reactedByMe
                                  ? "border-[#1d9bf0]/60 bg-[#1d9bf0]/15 text-white"
                                  : "border-[#2f3336] bg-black/40 text-[#e7e9ea] hover:border-[#536471]"
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="font-semibold tabular-nums">
                                {info.count}
                              </span>
                            </button>
                          )
                        )}

                        {currentProfile && (
                          <div className="flex items-center gap-0.5 opacity-75 transition group-hover:opacity-100">
                            {CHAT_REACTION_EMOJIS.filter(
                              (e) => !reactionCounts.has(e)
                            ).map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(msg, emoji)}
                                title={`Reaccionar con ${emoji}`}
                                className="rounded-full px-1.5 py-0.5 text-xs opacity-65 transition hover:bg-white/10 hover:opacity-100"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Botón flotante para bajar al último mensaje */}
      {!isAtBottom && (
        <div className="relative flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            className="absolute bottom-2 inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3.5 py-1.5 text-xs font-bold text-white shadow-lg transition hover:border-[#1d9bf0]/60 hover:text-[#1d9bf0]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>
              {unseenCount > 0
                ? `${unseenCount} mensaje${unseenCount === 1 ? "" : "s"} nuevo${unseenCount === 1 ? "" : "s"}`
                : "Bajar"}
            </span>
          </button>
        </div>
      )}

      {/* Barra fija inferior: "escribiendo..." + respuesta + input */}
      <div className="shrink-0 border-t border-[#2f3336] bg-[#000000] px-3 pb-3 pt-2 sm:px-4">
        {/* Indicador de "escribiendo..." */}
        <div className="mb-1.5 flex h-4 items-center px-1">
          {typingBanner && (
            <p className="flex items-center gap-1.5 text-xs text-[#1d9bf0]">
              <span className="inline-flex gap-0.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1d9bf0] [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1d9bf0] [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1d9bf0]" />
              </span>
              <span className="truncate font-medium">{typingBanner}</span>
            </p>
          )}
        </div>

        {feedback && (
          <div
            role="status"
            className="mb-2 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-semibold hover:underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {currentProfile ? (
          <div>
            {replyingTo && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#1d9bf0]">
                    Respondiendo a @{replyingTo.author.username}
                  </p>
                  <p className="truncate text-[#71767b]">
                    {replyingTo.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Cancelar respuesta"
                  className="rounded-full p-1 text-[#71767b] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 rounded-2xl border border-[#2f3336] bg-[#16181c] px-3 py-2 focus-within:border-[#1d9bf0]">
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_CHAT_MESSAGE_LENGTH}
                rows={1}
                placeholder="Escribe un mensaje... (Enter para enviar, Shift+Enter salto de línea)"
                aria-label="Escribe un mensaje en el chat"
                className="max-h-28 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
              />

              <button
                type="button"
                onClick={handleSendMessage}
                disabled={
                  sending ||
                  draft.trim().length === 0 ||
                  draft.length > MAX_CHAT_MESSAGE_LENGTH
                }
                aria-label="Enviar mensaje"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1d9bf0] text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#2f3336] bg-[#16181c]/70 px-4 py-3">
            <p className="text-xs text-[#71767b]">
              Inicia sesión con Discord para escribir y reaccionar en el chat.
            </p>
            <DiscordLoginButton compact />
          </div>
        )}
      </div>
    </div>
  );
}
