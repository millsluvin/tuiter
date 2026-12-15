"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Lock, Send, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { triggerPushEvent } from "@/lib/push-client";
import {
  formatChatDateDivider,
  formatChatShortTime,
  formatChatTime,
  getLocalDateKey,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  DM_MESSAGE_SELECT_FIELDS,
  normalizeDmMessageRow,
  type DmConversationWithMeta,
  type DmMessageWithSender,
  type Profile,
  type RawDmMessageRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface DmRoomViewProps {
  conversation: DmConversationWithMeta;
  currentProfile: Profile;
  onBackMobile?: () => void;
  onMessageSent?: (
    conversationId: string,
    lastMessage: DmConversationWithMeta["last_message"]
  ) => void;
}

const MAX_DM_LENGTH = 1000;
const GROUPING_WINDOW_MS = 2 * 60 * 1000;

export function DmRoomView({
  conversation,
  currentProfile,
  onBackMobile,
  onMessageSent,
}: DmRoomViewProps) {
  const [messages, setMessages] = useState<DmMessageWithSender[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const other = conversation.other_participant;
  const otherDisplay = getProfileDisplayName(other);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = listRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior });
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFeedback(null);

    async function loadMessages() {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("dm_messages")
        .select(DM_MESSAGE_SELECT_FIELDS)
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true })
        .limit(150);

      if (!active) return;
      setLoading(false);

      if (error || !data) {
        setFeedback("No se pudieron cargar los mensajes privados.");
        return;
      }

      setMessages(
        (data as unknown as RawDmMessageRow[]).map(normalizeDmMessageRow)
      );
      requestAnimationFrame(() => scrollToBottom("auto"));
    }

    void loadMessages();

    return () => {
      active = false;
    };
  }, [conversation.id, scrollToBottom]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`tuiter-dm-wide-${conversation.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dm_messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        async (payload) => {
          const newId = (payload.new as { id?: string } | null)?.id;
          if (!newId) return;

          const { data } = await supabase
            .from("dm_messages")
            .select(DM_MESSAGE_SELECT_FIELDS)
            .eq("id", newId)
            .maybeSingle();

          if (!data) return;

          const hydrated = normalizeDmMessageRow(
            data as unknown as RawDmMessageRow
          );

          setMessages((prev) => {
            if (prev.some((m) => m.id === hydrated.id)) return prev;
            return [...prev, hydrated];
          });

          onMessageSent?.(conversation.id, {
            id: hydrated.id,
            sender_id: hydrated.sender_id,
            content: hydrated.content,
            created_at: hydrated.created_at,
          });

          requestAnimationFrame(() => scrollToBottom("smooth"));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "dm_messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          const oldId = (payload.old as { id?: string } | null)?.id;
          if (!oldId) return;
          setMessages((prev) => prev.filter((m) => m.id !== oldId));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversation.id, onMessageSent, scrollToBottom]);

  async function handleSend() {
    if (sending) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setFeedback(null);
    setDraft("");

    const supabase = createClient();
    const { data, error } = await supabase
      .from("dm_messages")
      .insert({
        conversation_id: conversation.id,
        sender_id: currentProfile.id,
        content: text,
      })
      .select(DM_MESSAGE_SELECT_FIELDS)
      .single();

    setSending(false);

    if (error || !data) {
      setDraft(text);
      setFeedback(
        error?.message
          ? `No se pudo enviar el mensaje: ${error.message}`
          : "No se pudo enviar el mensaje."
      );
      return;
    }

    const sentMsg = normalizeDmMessageRow(data as unknown as RawDmMessageRow);
    setMessages((prev) => {
      if (prev.some((m) => m.id === sentMsg.id)) return prev;
      return [...prev, sentMsg];
    });

    onMessageSent?.(conversation.id, {
      id: sentMsg.id,
      sender_id: sentMsg.sender_id,
      content: sentMsg.content,
      created_at: sentMsg.created_at,
    });

    triggerPushEvent({
      type: "dm",
      conversationId: conversation.id,
      messageId: sentMsg.id,
    });

    requestAnimationFrame(() => scrollToBottom("smooth"));
  }

  async function handleDeleteMessage(messageId: string) {
    if (deletingMessageId) return;
    setDeletingMessageId(messageId);

    const supabase = createClient();
    const { error } = await supabase
      .from("dm_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", currentProfile.id);

    setDeletingMessageId(null);

    if (error) {
      setFeedback("No se pudo borrar el mensaje.");
      return;
    }

    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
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

          <Link
            href={`/profile/${other.id}`}
            className="flex min-w-0 items-center gap-3"
          >
            <Avatar
              src={other.avatar_url}
              alt={otherDisplay}
              size="sm"
              className="h-10 w-10"
            />
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-white hover:underline">
                {otherDisplay}
              </p>
              <p className="truncate text-xs text-[#71767b]">
                @{other.username}
                {other.mood_emoji || other.mood_text
                  ? ` · ${other.mood_emoji} ${other.mood_text}`
                  : ""}
              </p>
            </div>
          </Link>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1 text-[11px] font-medium text-[#71767b]">
          <Lock className="h-3 w-3 text-[#1d9bf0]" />
          <span className="hidden sm:inline">Mensaje privado</span>
          <span className="sm:hidden">DM</span>
        </span>
      </header>

      <div
        ref={listRef}
        className="flex-1 overflow-y-auto px-3 py-4 sm:px-5"
      >
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#71767b]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Cargando mensajes...
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <Avatar
              src={other.avatar_url}
              alt={otherDisplay}
              size="lg"
              className="mx-auto mb-3 h-14 w-14"
            />
            <p className="text-sm font-bold text-white">{otherDisplay}</p>
            <p className="mt-1 text-xs text-[#71767b]">
              Todavía no habéis hablado por privado. ¡Rompe el hielo!
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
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
                prevMsg !== null &&
                prevMsg.sender_id === msg.sender_id &&
                timeDiffMs >= 0 &&
                timeDiffMs < GROUPING_WINDOW_MS;

              const isMine = msg.sender_id === currentProfile.id;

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
                    className={`group flex ${
                      isMine ? "justify-end" : "justify-start"
                    } ${isGrouped ? "mt-0.5" : "mt-2"}`}
                  >
                    <div
                      className={`flex max-w-[82%] items-end gap-1.5 sm:max-w-[70%] ${
                        isMine ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                          isMine
                            ? "rounded-br-md bg-[#1d9bf0] text-white"
                            : "rounded-bl-md border border-[#2f3336] bg-[#16181c] text-[#e7e9ea]"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                        <p
                          className={`mt-1 text-[10px] ${
                            isMine ? "text-white/75" : "text-[#71767b]"
                          }`}
                        >
                          {isGrouped
                            ? formatChatShortTime(msg.created_at)
                            : formatChatTime(msg.created_at)}
                        </p>
                      </div>

                      {isMine && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          disabled={deletingMessageId === msg.id}
                          title="Borrar mensaje"
                          className="rounded-full p-1 text-[#71767b] opacity-0 transition hover:bg-[#16181c] hover:text-red-400 group-hover:opacity-100 disabled:opacity-50"
                        >
                          {deletingMessageId === msg.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="shrink-0 border-t border-[#2f3336] bg-[#000000] px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5">
        {feedback && <p className="mb-2 text-xs text-red-400">{feedback}</p>}

        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={1}
            maxLength={MAX_DM_LENGTH}
            placeholder={`Mensaje privado para ${otherDisplay}...`}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-2xl border border-[#2f3336] bg-[#16181c] px-4 py-2.5 text-sm text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || draft.trim().length === 0}
            aria-label="Enviar mensaje privado"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#1d9bf0] text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
