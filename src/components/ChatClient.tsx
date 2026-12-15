"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  BarChart3,
  Check,
  CornerDownRight,
  Loader2,
  MessagesSquare,
  Plus,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { triggerPushEvent } from "@/lib/push-client";
import {
  addChatReaction,
  fetchHydratedChatMessageById,
  performToggleChatReaction,
  performVoteChatPoll,
  removeChatReaction,
  removePollVote,
  upsertPollVote,
} from "@/lib/chat-actions";
import {
  CHAT_REACTION_EMOJIS,
  MAX_CHAT_MESSAGE_LENGTH,
  MAX_CHAT_POLL_OPTION_LENGTH,
  MAX_CHAT_POLL_QUESTION_LENGTH,
  formatChatDateDivider,
  formatChatShortTime,
  formatChatTime,
  getLocalDateKey,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  normalizeChatPollRow,
  type ChatMessageWithMeta,
  type ChatPollVoteRecord,
  type ChatReactionEmoji,
  type ChatReactionRecord,
  type Profile,
  type RawChatPollInput,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { MentionText } from "@/components/MentionText";

interface ChatClientProps {
  initialMessages: ChatMessageWithMeta[];
  currentProfile: Profile | null;
  embedded?: boolean;
  onBackMobile?: () => void;
}

interface TypingPayload {
  userId?: string;
  name?: string;
  isTyping?: boolean;
}

interface OnlineUser {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

const GROUP_WINDOW_MS = 2 * 60 * 1000;

function formatTypingBanner(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} está escribiendo...`;
  if (names.length === 2) return `${names[0]} y ${names[1]} están escribiendo...`;
  return `${names[0]}, ${names[1]} y ${names.length - 2} más están escribiendo...`;
}

export function ChatClient({
  initialMessages,
  currentProfile,
  embedded = false,
  onBackMobile,
}: ChatClientProps) {
  const [messages, setMessages] =
    useState<ChatMessageWithMeta[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessageWithMeta | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Encuesta rápida
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [sendingPoll, setSendingPoll] = useState(false);

  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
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
  const currentTypingLabel = currentProfile ? currentProfile.username : "";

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

  // Canal DB Realtime (mensajes, reacciones, encuestas y votos)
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

          const isMine =
            currentUserId !== null && hydrated.user_id === currentUserId;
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
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_polls" },
        async (payload) => {
          const newPoll = payload.new as { id?: string; message_id?: string };
          if (!newPoll.id || !newPoll.message_id) return;

          const { data } = await supabase
            .from("chat_polls")
            .select(
              "id, message_id, question, options, created_at, votes:chat_poll_votes (id, poll_id, user_id, option_index)"
            )
            .eq("id", newPoll.id)
            .maybeSingle();

          if (!data) return;
          const normalizedPoll = normalizeChatPollRow(
            data as unknown as RawChatPollInput
          );
          if (!normalizedPoll) return;

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === normalizedPoll.message_id
                ? { ...msg, poll: normalizedPoll }
                : msg
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_poll_votes" },
        (payload) => {
          const vote = payload.new as Partial<ChatPollVoteRecord>;
          if (
            !vote.id ||
            !vote.poll_id ||
            !vote.user_id ||
            typeof vote.option_index !== "number"
          ) {
            return;
          }
          const record: ChatPollVoteRecord = {
            id: vote.id,
            poll_id: vote.poll_id,
            user_id: vote.user_id,
            option_index: vote.option_index,
          };

          setMessages((prev) =>
            prev.map((msg) =>
              msg.poll && msg.poll.id === record.poll_id
                ? { ...msg, poll: upsertPollVote(msg.poll, record) }
                : msg
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chat_poll_votes" },
        (payload) => {
          const vote = payload.new as Partial<ChatPollVoteRecord>;
          if (
            !vote.id ||
            !vote.poll_id ||
            !vote.user_id ||
            typeof vote.option_index !== "number"
          ) {
            return;
          }
          const record: ChatPollVoteRecord = {
            id: vote.id,
            poll_id: vote.poll_id,
            user_id: vote.user_id,
            option_index: vote.option_index,
          };

          setMessages((prev) =>
            prev.map((msg) =>
              msg.poll && msg.poll.id === record.poll_id
                ? { ...msg, poll: upsertPollVote(msg.poll, record) }
                : msg
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "chat_poll_votes" },
        (payload) => {
          const oldVote = payload.old as Partial<ChatPollVoteRecord>;
          if (!oldVote.id && !oldVote.user_id) return;

          setMessages((prev) =>
            prev.map((msg) => {
              if (!msg.poll) return msg;
              if (oldVote.poll_id && msg.poll.id !== oldVote.poll_id) return msg;
              return {
                ...msg,
                poll: removePollVote(msg.poll, {
                  id: oldVote.id,
                  user_id: oldVote.user_id,
                }),
              };
            })
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(dbChannel);
    };
  }, [currentUserId, markChatAsRead, scrollToBottom]);

  // Canal Realtime Broadcast + Presence (avatares conectados y "escribiendo...")
  useEffect(() => {
    const supabase = createClient();
    const presenceKey =
      currentProfile?.id ?? `guest-${Math.random().toString(36).slice(2, 8)}`;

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
        const state = liveChannel.presenceState<OnlineUser>();
        const uniqueUsers = new Map<string, OnlineUser>();

        for (const [key, metas] of Object.entries(state)) {
          if (key.startsWith("guest-")) continue;
          const first = metas?.[0];
          if (first && typeof first.userId === "string" && first.username) {
            uniqueUsers.set(first.userId, {
              userId: first.userId,
              username: first.username,
              displayName: first.displayName || first.username,
              avatarUrl: first.avatarUrl ?? null,
            });
          }
        }

        setOnlineUsers(Array.from(uniqueUsers.values()));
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
            username: currentProfile.username,
            displayName: getProfileDisplayName(currentProfile),
            avatarUrl: currentProfile.avatar_url,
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
      triggerPushEvent({ type: "chat_general", messageId: inserted.id });
      requestAnimationFrame(() => scrollToBottom("smooth"));
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Error al enviar el mensaje."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleCreatePoll(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || sendingPoll) return;

    const cleanQuestion = pollQuestion.trim();
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);

    if (!cleanQuestion || cleanOptions.length < 2) {
      setFeedback("Escribe una pregunta y al menos 2 opciones.");
      return;
    }

    setSendingPoll(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { data: msgRow, error: msgError } = await supabase
        .from("chat_messages")
        .insert({
          user_id: currentProfile.id,
          content: `📊 Encuesta: ${cleanQuestion}`,
          reply_to_id: null,
        })
        .select("id")
        .single();

      if (msgError || !msgRow) {
        throw new Error(
          msgError?.message
            ? `No se pudo crear la encuesta: ${msgError.message}`
            : "No se pudo crear la encuesta."
        );
      }

      const { error: pollError } = await supabase.from("chat_polls").insert({
        message_id: msgRow.id,
        question: cleanQuestion,
        options: cleanOptions.slice(0, 4),
      });

      if (pollError) {
        await supabase.from("chat_messages").delete().eq("id", msgRow.id);
        throw new Error(
          pollError.message
            ? `No se pudo guardar la encuesta: ${pollError.message}`
            : "No se pudo guardar la encuesta."
        );
      }

      const hydrated = await fetchHydratedChatMessageById(
        supabase,
        msgRow.id,
        messagesRef.current
      );

      triggerPushEvent({ type: "chat_general", messageId: msgRow.id });

      if (hydrated) {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === hydrated.id);
          if (exists) {
            return prev.map((m) => (m.id === hydrated.id ? hydrated : m));
          }
          return [...prev, hydrated];
        });
      }

      setPollQuestion("");
      setPollOptions(["", ""]);
      setPollOpen(false);
      markChatAsRead();
      requestAnimationFrame(() => scrollToBottom("smooth"));
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Error al lanzar la encuesta."
      );
    } finally {
      setSendingPoll(false);
    }
  }

  async function handleVotePoll(
    message: ChatMessageWithMeta,
    optionIndex: number
  ) {
    if (!message.poll) return;
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para votar en encuestas.");
      return;
    }

    const poll = message.poll;
    const existingVote = poll.votes.find((v) => v.user_id === currentUserId);
    const isRemoving = existingVote?.option_index === optionIndex;

    const optimisticVote: ChatPollVoteRecord = {
      id: `temp-vote-${currentUserId}-${poll.id}`,
      poll_id: poll.id,
      user_id: currentUserId,
      option_index: optionIndex,
    };

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== message.id || !m.poll) return m;
        return {
          ...m,
          poll: isRemoving
            ? removePollVote(m.poll, { user_id: currentUserId })
            : upsertPollVote(m.poll, optimisticVote),
        };
      })
    );

    const supabase = createClient();
    const { data, removed, error } = await performVoteChatPoll(
      supabase,
      poll.id,
      currentUserId,
      optionIndex,
      existingVote
    );

    if (error) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== message.id || !m.poll) return m;
          return {
            ...m,
            poll: existingVote
              ? upsertPollVote(m.poll, existingVote)
              : removePollVote(m.poll, { user_id: currentUserId }),
          };
        })
      );
      setFeedback("No se pudo registrar tu voto.");
      return;
    }

    if (!removed && data) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== message.id || !m.poll) return m;
          return { ...m, poll: upsertPollVote(m.poll, data) };
        })
      );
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
  const visibleOnlineUsers = onlineUsers.slice(0, 8);
  const extraOnlineCount = Math.max(0, onlineUsers.length - 8);

  return (
    <div
      className={
        embedded
          ? "flex min-h-0 flex-1 flex-col"
          : "flex h-[calc(100dvh-56px)] flex-col md:h-screen"
      }
    >
      {/* Cabecera + conectados en vivo */}
      <header className="shrink-0 border-b border-[#2f3336] bg-[#000000]/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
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
            <MessagesSquare className="h-5 w-5 text-[#1d9bf0]" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Chat general
              </h1>
              <p className="text-xs text-[#71767b]">
                Sala de la comunidad en directo
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1 text-[11px] font-medium text-[#e7e9ea]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>
              {onlineUsers.length > 0
                ? `${onlineUsers.length} conectado${onlineUsers.length === 1 ? "" : "s"}`
                : "En vivo"}
            </span>
          </div>
        </div>

        {/* Barra de avatares conectados ahora mismo */}
        {onlineUsers.length > 0 && (
          <div className="flex items-center gap-2.5 border-t border-[#2f3336]/70 bg-[#16181c]/40 px-4 py-1.5">
            <span className="shrink-0 text-[11px] font-semibold text-[#71767b]">
              En línea:
            </span>
            <div className="flex items-center gap-2 overflow-x-auto overflow-y-hidden px-1 py-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {visibleOnlineUsers.map((user) => (
                <Link
                  key={user.userId}
                  href={`/profile/${user.userId}`}
                  title={`${user.displayName} (@${user.username})`}
                  className="relative shrink-0 transition hover:scale-105"
                >
                  <Avatar
                    src={user.avatarUrl}
                    alt={user.displayName}
                    size="sm"
                    className="h-7 w-7 text-[10px]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#000000] bg-emerald-400" />
                </Link>
              ))}
              {extraOnlineCount > 0 && (
                <span className="shrink-0 rounded-full border border-[#2f3336] bg-[#16181c] px-2 py-0.5 text-[11px] font-bold text-[#e7e9ea]">
                  +{extraOnlineCount}
                </span>
              )}
            </div>
          </div>
        )}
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
              Saluda al grupo o lanza una encuesta rápida. Los mensajes del chat
              son en vivo y no se publican en tu perfil.
            </p>
          </div>
        ) : (
          <div>
            {messages.map((msg, index) => {
              const prev = index > 0 ? messages[index - 1] : null;
              const currentDateKey = getLocalDateKey(msg.created_at);
              const prevDateKey = prev ? getLocalDateKey(prev.created_at) : "";
              const showDateDivider = !prev || currentDateKey !== prevDateKey;

              const isGrouped =
                prev !== null &&
                !showDateDivider &&
                prev.user_id === msg.user_id &&
                !msg.reply_to_id &&
                !msg.poll &&
                !prev.poll &&
                new Date(msg.created_at).getTime() -
                  new Date(prev.created_at).getTime() <
                  GROUP_WINDOW_MS;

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

              const poll = msg.poll;
              const totalVotes = poll ? poll.votes.length : 0;
              const myVote =
                poll && currentUserId
                  ? poll.votes.find((v) => v.user_id === currentUserId)
                  : undefined;

              return (
                <Fragment key={msg.id}>
                  {/* Separador sutil por fecha */}
                  {showDateDivider && (
                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-[#2f3336]" />
                      <span className="rounded-full border border-[#2f3336] bg-[#16181c] px-3 py-0.5 text-[11px] font-semibold text-[#71767b]">
                        {formatChatDateDivider(msg.created_at)}
                      </span>
                      <div className="h-px flex-1 bg-[#2f3336]" />
                    </div>
                  )}

                  <div
                    id={`chat-msg-${msg.id}`}
                    className={`group px-2.5 transition ${
                      isGrouped ? "mt-0.5 py-1" : "mt-3 pt-2 pb-1"
                    }`}
                  >
                    {/* Referencia a mensaje respondido */}
                    {msg.reply_to && (
                      <button
                        type="button"
                        onClick={() =>
                          scrollToReferencedMessage(msg.reply_to!.id)
                        }
                        className="mb-1.5 ml-12 flex w-[calc(100%-3rem)] items-center gap-2 rounded-xl border border-[#2f3336] bg-black/40 px-2.5 py-1 text-left text-xs text-[#71767b] transition hover:border-[#1d9bf0]/40 hover:text-[#e7e9ea]"
                      >
                        <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#1d9bf0]" />
                        <span className="shrink-0 font-semibold text-white">
                          @{msg.reply_to.author.username}
                        </span>
                        <span className="truncate">{msg.reply_to.content}</span>
                      </button>
                    )}

                    <div className="flex gap-3">
                      {isGrouped ? (
                        <div className="flex w-10 shrink-0 items-start justify-end pt-1">
                          <span className="text-[10px] text-[#71767b] opacity-0 transition group-hover:opacity-100 tabular-nums">
                            {formatChatShortTime(msg.created_at)}
                          </span>
                        </div>
                      ) : (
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
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          {!isGrouped ? (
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
                          ) : (
                            <div className="min-w-0 flex-1">
                              {!poll && (
                                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#e7e9ea]">
                                  <MentionText text={msg.content} />
                                </p>
                              )}
                            </div>
                          )}

                          {/* Botones de acción por mensaje */}
                          <div
                            className={`flex shrink-0 items-center gap-0.5 ${
                              isGrouped
                                ? "opacity-0 transition group-hover:opacity-100"
                                : ""
                            }`}
                          >
                            {currentProfile && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo(msg);
                                  textareaRef.current?.focus();
                                }}
                                title="Responder / citar"
                                aria-label="Responder mensaje"
                                className="rounded-full p-1 text-[#71767b] transition hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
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
                                className="rounded-full p-1 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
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

                        {/* Texto normal (si no es continuado) */}
                        {!isGrouped && !poll && (
                          <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#e7e9ea]">
                            <MentionText text={msg.content} />
                          </p>
                        )}

                        {/* Tarjeta de encuesta rápida */}
                        {poll && (
                          <div className="mt-1.5 rounded-2xl border border-[#2f3336] bg-[#16181c] p-3.5">
                            <div className="mb-2.5 flex items-center gap-2">
                              <BarChart3 className="h-4 w-4 shrink-0 text-[#1d9bf0]" />
                              <p className="text-sm font-bold text-white">
                                {poll.question}
                              </p>
                            </div>

                            <div className="space-y-2">
                              {poll.options.map((optionLabel, optIndex) => {
                                const votesForOption = poll.votes.filter(
                                  (v) => v.option_index === optIndex
                                ).length;
                                const percent =
                                  totalVotes > 0
                                    ? Math.round(
                                        (votesForOption / totalVotes) * 100
                                      )
                                    : 0;
                                const isSelected =
                                  myVote?.option_index === optIndex;

                                return (
                                  <button
                                    key={`${poll.id}-${optIndex}`}
                                    type="button"
                                    onClick={() => handleVotePoll(msg, optIndex)}
                                    className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                                      isSelected
                                        ? "border-[#1d9bf0] bg-[#1d9bf0]/10"
                                        : "border-[#2f3336] bg-black/35 hover:border-[#536471]"
                                    }`}
                                  >
                                    <div
                                      style={{ width: `${percent}%` }}
                                      className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                                        isSelected
                                          ? "bg-[#1d9bf0]/25"
                                          : "bg-white/[0.06]"
                                      }`}
                                    />
                                    <div className="relative flex items-center justify-between gap-2">
                                      <span className="flex items-center gap-1.5 font-semibold text-[#e7e9ea]">
                                        {isSelected && (
                                          <Check className="h-3.5 w-3.5 shrink-0 text-[#1d9bf0]" />
                                        )}
                                        <span>{optionLabel}</span>
                                      </span>
                                      <span className="shrink-0 text-[11px] font-bold text-[#71767b] tabular-nums">
                                        {percent}% ({votesForOption})
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>

                            <p className="mt-2.5 text-[11px] text-[#71767b]">
                              {totalVotes}{" "}
                              {totalVotes === 1 ? "voto" : "votos"} · Pulsa para
                              votar o cambiar tu voto
                            </p>
                          </div>
                        )}

                        {/* Reacciones activas + barra rápida */}
                        {(reactionCounts.size > 0 || currentProfile) && (
                          <div
                            className={`flex flex-wrap items-center gap-1.5 ${
                              reactionCounts.size > 0 ? "mt-1.5" : "mt-1"
                            }`}
                          >
                            {Array.from(reactionCounts.entries()).map(
                              ([emoji, info]) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() =>
                                    handleToggleReaction(msg, emoji)
                                  }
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
                              <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                                {CHAT_REACTION_EMOJIS.filter(
                                  (e) => !reactionCounts.has(e)
                                ).map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() =>
                                      handleToggleReaction(msg, emoji)
                                    }
                                    title={`Reaccionar con ${emoji}`}
                                    className="rounded-full px-1.5 py-0.5 text-xs opacity-70 transition hover:bg-white/10 hover:opacity-100"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Fragment>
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

      {/* Barra fija inferior: "escribiendo..." + encuesta + respuesta + input */}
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
            {/* Creador inline de encuesta rápida */}
            {pollOpen && (
              <form
                onSubmit={handleCreatePoll}
                className="mb-2.5 space-y-2 rounded-2xl border border-[#2f3336] bg-[#16181c] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <BarChart3 className="h-4 w-4 text-[#1d9bf0]" />
                    Nueva encuesta rápida
                  </span>
                  <button
                    type="button"
                    onClick={() => setPollOpen(false)}
                    aria-label="Cerrar creador de encuesta"
                    className="rounded-full p-1 text-[#71767b] hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={MAX_CHAT_POLL_QUESTION_LENGTH}
                  placeholder="Pregunta de la encuesta..."
                  className="w-full rounded-xl border border-[#2f3336] bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />

                <div className="space-y-1.5">
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[idx] = e.target.value;
                          setPollOptions(next);
                        }}
                        maxLength={MAX_CHAT_POLL_OPTION_LENGTH}
                        placeholder={`Opción ${idx + 1}`}
                        className="flex-1 rounded-xl border border-[#2f3336] bg-black/40 px-3 py-1.5 text-xs text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label={`Quitar opción ${idx + 1}`}
                          className="rounded-full p-1 text-[#71767b] hover:bg-white/10 hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  {pollOptions.length < 4 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPollOptions((prev) => [...prev, ""])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d9bf0] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Añadir opción
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#71767b]">
                      Máximo 4 opciones
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={
                      sendingPoll ||
                      !pollQuestion.trim() ||
                      pollOptions.filter((o) => o.trim().length > 0).length < 2
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                  >
                    {sendingPoll && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Lanzar encuesta</span>
                  </button>
                </div>
              </form>
            )}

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
              <button
                type="button"
                onClick={() => setPollOpen((prev) => !prev)}
                title="Crear encuesta rápida"
                aria-label="Crear encuesta rápida"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                  pollOpen
                    ? "bg-[#1d9bf0]/20 text-[#1d9bf0]"
                    : "text-[#71767b] hover:bg-white/10 hover:text-[#1d9bf0]"
                }`}
              >
                <BarChart3 className="h-4 w-4" />
              </button>

              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_CHAT_MESSAGE_LENGTH}
                rows={1}
                placeholder="Escribe un mensaje... (Enter para enviar)"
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
              Inicia sesión con Discord para escribir, votar y reaccionar en el
              chat.
            </p>
            <DiscordLoginButton compact />
          </div>
        )}
      </div>
    </div>
  );
}
