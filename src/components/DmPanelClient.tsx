"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { findOrCreateDmConversation } from "@/lib/dm-actions";
import { triggerPushEvent } from "@/lib/push-client";
import { formatChatTime, getProfileDisplayName } from "@/lib/utils";
import {
  DM_MESSAGE_SELECT_FIELDS,
  normalizeDmMessageRow,
  type DmConversationWithMeta,
  type DmMessageWithSender,
  type Profile,
  type RawDmMessageRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";

interface DmPanelClientProps {
  currentProfile: Profile | null;
  initialConversations: DmConversationWithMeta[];
  allMembers: Profile[];
  initialTargetUserId?: string | null;
}

const MAX_DM_LENGTH = 1000;

export function DmPanelClient({
  currentProfile,
  initialConversations,
  allMembers,
  initialTargetUserId = null,
}: DmPanelClientProps) {
  const [conversations, setConversations] =
    useState<DmConversationWithMeta[]>(initialConversations);
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<DmMessageWithSender[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [openingTarget, setOpeningTarget] = useState(false);

  const [memberSearch, setMemberSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const handledTargetRef = useRef<string | null>(null);

  const currentUserId = currentProfile?.id ?? null;

  useEffect(() => {
    setConversations(initialConversations);
  }, [initialConversations]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = listContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior });
    }
  }, []);

  const handleOpenChatWithUser = useCallback(
    async (targetUserId: string) => {
      if (!currentUserId || targetUserId === currentUserId || openingTarget) {
        return;
      }

      setFeedback(null);
      setOpeningTarget(true);

      try {
        const supabase = createClient();
        const { conversation, error } = await findOrCreateDmConversation(
          supabase,
          currentUserId,
          targetUserId
        );

        if (error || !conversation) {
          setFeedback(error ?? "No se pudo abrir el chat privado.");
          return;
        }

        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conversation.id);
          if (exists) return prev;
          return [conversation, ...prev];
        });
        setSelectedConversationId(conversation.id);
        setMemberSearch("");
      } finally {
        setOpeningTarget(false);
      }
    },
    [currentUserId, openingTarget]
  );

  // Abrir automáticamente conversación si venimos desde /profile/[id]
  useEffect(() => {
    if (
      !currentUserId ||
      !initialTargetUserId ||
      initialTargetUserId === currentUserId ||
      handledTargetRef.current === initialTargetUserId
    ) {
      return;
    }

    handledTargetRef.current = initialTargetUserId;
    const existing = conversations.find(
      (c) => c.other_participant.id === initialTargetUserId
    );
    if (existing) {
      setSelectedConversationId(existing.id);
      return;
    }

    handleOpenChatWithUser(initialTargetUserId);
  }, [
    conversations,
    currentUserId,
    handleOpenChatWithUser,
    initialTargetUserId,
  ]);

  // Cargar mensajes de la sala activa y suscribirse a Realtime
  useEffect(() => {
    if (!selectedConversationId || !currentUserId) {
      setMessages([]);
      return;
    }

    const supabase = createClient();
    let cancelled = false;
    setLoadingMessages(true);

    async function loadMessages() {
      const { data, error } = await supabase
        .from("dm_messages")
        .select(DM_MESSAGE_SELECT_FIELDS)
        .eq("conversation_id", selectedConversationId)
        .order("created_at", { ascending: true })
        .limit(120);

      if (cancelled) return;
      setLoadingMessages(false);

      if (error) {
        setFeedback("No se pudieron cargar los mensajes privados.");
        return;
      }

      const normalized = (data ?? []).map((row) =>
        normalizeDmMessageRow(row as unknown as RawDmMessageRow)
      );
      setMessages(normalized);
      requestAnimationFrame(() => scrollToBottom("auto"));
    }

    loadMessages();

    const channel = supabase
      .channel(`dm-room-${selectedConversationId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dm_messages",
          filter: `conversation_id=eq.${selectedConversationId}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;

          const { data } = await supabase
            .from("dm_messages")
            .select(DM_MESSAGE_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();

          if (!data || cancelled) return;
          const msg = normalizeDmMessageRow(data as unknown as RawDmMessageRow);

          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });

          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === selectedConversationId
                  ? {
                      ...c,
                      updated_at: msg.created_at,
                      last_message: {
                        id: msg.id,
                        sender_id: msg.sender_id,
                        content: msg.content,
                        created_at: msg.created_at,
                      },
                    }
                  : c
              )
              .sort(
                (a, b) =>
                  new Date(b.updated_at).getTime() -
                  new Date(a.updated_at).getTime()
              )
          );

          requestAnimationFrame(() => scrollToBottom("smooth"));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "dm_messages",
          filter: `conversation_id=eq.${selectedConversationId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [currentUserId, scrollToBottom, selectedConversationId]);

  // Suscripción global para actualizar lista de conversaciones cuando llegan DMs
  useEffect(() => {
    if (!currentUserId) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`dm-inbox-${currentUserId}-${Date.now()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "dm_messages" },
        async (payload) => {
          const newMsg = payload.new as {
            id?: string;
            conversation_id?: string;
            sender_id?: string;
            content?: string;
            created_at?: string;
          };
          if (!newMsg.id || !newMsg.conversation_id) return;

          setConversations((prev) => {
            const exists = prev.some((c) => c.id === newMsg.conversation_id);
            if (!exists) return prev;
            return prev
              .map((c) =>
                c.id === newMsg.conversation_id
                  ? {
                      ...c,
                      updated_at: newMsg.created_at ?? c.updated_at,
                      last_message: {
                        id: newMsg.id!,
                        sender_id: newMsg.sender_id ?? "",
                        content: newMsg.content ?? "",
                        created_at: newMsg.created_at ?? c.updated_at,
                      },
                    }
                  : c
              )
              .sort(
                (a, b) =>
                  new Date(b.updated_at).getTime() -
                  new Date(a.updated_at).getTime()
              );
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  async function handleSendMessage(event?: React.FormEvent) {
    event?.preventDefault();
    if (
      !currentProfile ||
      !selectedConversationId ||
      !draft.trim() ||
      sending ||
      draft.length > MAX_DM_LENGTH
    ) {
      return;
    }

    const text = draft.trim();
    setSending(true);
    setFeedback(null);
    setDraft("");

    const supabase = createClient();
    const { data, error } = await supabase
      .from("dm_messages")
      .insert({
        conversation_id: selectedConversationId,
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

    setConversations((prev) =>
      prev
        .map((c) =>
          c.id === selectedConversationId
            ? {
                ...c,
                updated_at: sentMsg.created_at,
                last_message: {
                  id: sentMsg.id,
                  sender_id: sentMsg.sender_id,
                  content: sentMsg.content,
                  created_at: sentMsg.created_at,
                },
              }
            : c
        )
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        )
    );

    triggerPushEvent({
      type: "dm",
      conversationId: selectedConversationId,
      messageId: sentMsg.id,
    });

    requestAnimationFrame(() => scrollToBottom("smooth"));
  }

  async function handleDeleteMessage(messageId: string) {
    if (!currentUserId || deletingMessageId) return;
    setDeletingMessageId(messageId);

    const supabase = createClient();
    const { error } = await supabase
      .from("dm_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", currentUserId);

    setDeletingMessageId(null);

    if (error) {
      setFeedback("No se pudo borrar el mensaje.");
      return;
    }

    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }

  const searchableMembers = useMemo(() => {
    if (!currentUserId) return [];
    const term = memberSearch.trim().toLowerCase();
    const others = allMembers.filter((m) => m.id !== currentUserId);
    if (!term) return others.slice(0, 12);
    return others
      .filter((m) => {
        const display = getProfileDisplayName(m).toLowerCase();
        return (
          display.includes(term) || m.username.toLowerCase().includes(term)
        );
      })
      .slice(0, 20);
  }, [allMembers, currentUserId, memberSearch]);

  if (!currentProfile) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-white">
          Inicia sesión para usar los mensajes privados
        </h2>
        <p className="mt-1 mb-5 max-w-sm text-sm text-[#71767b]">
          Conecta tu cuenta de Discord para escribir mensajes directos 1 a 1 con
          cualquier amigo de la comunidad.
        </p>
        <DiscordLoginButton />
      </div>
    );
  }

  // Vista de conversación 1 a 1 abierta
  if (activeConversation) {
    const other = activeConversation.other_participant;
    const otherName = getProfileDisplayName(other);

    return (
      <div className="flex min-h-0 flex-1 flex-col bg-[#000000]">
        {/* Cabecera de la sala privada */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-3 py-2.5 md:border-[#2f3336] md:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedConversationId(null)}
              aria-label="Volver a conversaciones"
              className="touch-manipulation rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <Link
              href={`/profile/${other.id}`}
              prefetch={true}
              className="flex min-w-0 items-center gap-2.5"
            >
              <Avatar src={other.avatar_url} alt={otherName} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white hover:underline">
                  {otherName}
                </p>
                <p className="truncate text-xs text-[#71767b]">
                  @{other.username}
                </p>
              </div>
            </Link>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-0.5 text-[11px] text-[#71767b]">
            <Lock className="h-3 w-3 text-[#1d9bf0]" />
            Privado
          </span>
        </div>

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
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

        {/* Lista de mensajes en tiempo real */}
        <div
          ref={listContainerRef}
          className="flex-1 space-y-2.5 overflow-y-auto px-3 py-4 md:px-4"
        >
          {loadingMessages ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#71767b]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1d9bf0]" />
              Cargando conversación...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <Avatar src={other.avatar_url} alt={otherName} size="lg" />
              <p className="mt-3 text-sm font-bold text-white">{otherName}</p>
              <p className="text-xs text-[#71767b]">@{other.username}</p>
              <p className="mt-2 max-w-xs text-xs text-[#71767b]">
                Este es el comienzo de vuestra conversación privada. Solo tú y{" "}
                {otherName} podéis leer estos mensajes.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.sender_id === currentProfile.id;

              return (
                <div
                  key={msg.id}
                  className={`group flex flex-col ${
                    isMine ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`flex max-w-[82%] items-end gap-1.5 ${
                      isMine ? "flex-row-reverse" : "flex-row"
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed ${
                        isMine
                          ? "rounded-br-sm bg-[#1d9bf0] text-white"
                          : "rounded-bl-sm border border-[#2f3336] bg-[#16181c] text-[#e7e9ea]"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    </div>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg.id)}
                        disabled={deletingMessageId === msg.id}
                        aria-label="Borrar mensaje"
                        className="rounded-full p-1 text-[#71767b] opacity-60 transition hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="mt-0.5 px-1 text-[10px] text-[#71767b]">
                    {formatChatTime(msg.created_at)}
                  </span>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Barra de escritura fija abajo cómoda para teclado móvil */}
        <form
          onSubmit={handleSendMessage}
          className="border-t border-zinc-800/80 bg-[#000000] px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:border-[#2f3336] md:px-4 md:pb-3"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-[#2f3336] bg-[#16181c] px-3 py-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              rows={1}
              maxLength={MAX_DM_LENGTH}
              placeholder={`Mensaje para ${otherName}...`}
              aria-label="Escribe un mensaje privado"
              className="max-h-28 min-h-[24px] flex-1 resize-none bg-transparent text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim() || draft.length > MAX_DM_LENGTH}
              aria-label="Enviar mensaje privado"
              className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1d9bf0] text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Vista de bandeja de DMs + buscador de miembros
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Buscador de amigos para iniciar DM */}
      <div className="border-b border-zinc-800/80 px-4 py-3 md:border-[#2f3336]">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#71767b]" />
          <input
            type="text"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Buscar amigo para iniciar chat privado..."
            aria-label="Buscar miembro para mensaje privado"
            className="w-full rounded-full border border-[#2f3336] bg-[#16181c] py-2 pr-8 pl-9 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
          />
          {memberSearch && (
            <button
              type="button"
              onClick={() => setMemberSearch("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 rounded-full p-1 text-[#71767b] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Resultados rápidos de miembros */}
        {memberSearch.trim().length > 0 && (
          <div className="mt-2.5 max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-[#2f3336] bg-[#0a0c10] p-1.5">
            {searchableMembers.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#71767b]">
                No se encontraron miembros con ese nombre.
              </p>
            ) : (
              searchableMembers.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  disabled={openingTarget}
                  onClick={() => handleOpenChatWithUser(member.id)}
                  className="touch-manipulation flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-[#16181c]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      src={member.avatar_url}
                      alt={getProfileDisplayName(member)}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {getProfileDisplayName(member)}
                      </p>
                      <p className="truncate text-xs text-[#71767b]">
                        @{member.username}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#1d9bf0]/15 px-2.5 py-1 text-[11px] font-semibold text-[#1d9bf0]">
                    Chatear
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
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

      {/* Conversaciones activas */}
      {conversations.length > 0 ? (
        <div>
          <p className="px-4 pt-3 pb-1.5 text-[11px] font-semibold tracking-wide text-[#71767b] uppercase">
            Conversaciones recientes
          </p>
          {conversations.map((conv) => {
            const other = conv.other_participant;
            const otherName = getProfileDisplayName(other);
            const last = conv.last_message;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => setSelectedConversationId(conv.id)}
                className="touch-manipulation flex w-full items-center gap-3 border-b border-zinc-800/80 px-4 py-3 text-left transition hover:bg-white/[0.03] md:border-[#2f3336]"
              >
                <Avatar src={other.avatar_url} alt={otherName} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-white">
                        {otherName}
                      </span>
                      <span className="truncate text-xs text-[#71767b]">
                        @{other.username}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[#71767b]">
                      {formatChatTime(last?.created_at ?? conv.updated_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#71767b]">
                    {last
                      ? `${last.sender_id === currentProfile.id ? "Tú: " : ""}${last.content}`
                      : "Toca para empezar a hablar"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="px-4 py-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-white">
            Aún no tienes mensajes privados
          </h2>
          <p className="mt-1 text-xs text-[#71767b]">
            Busca a un amigo arriba o pulsa en cualquiera de la lista para abrir
            un chat directo.
          </p>

          {searchableMembers.length > 0 && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {searchableMembers.slice(0, 6).map((member) => (
                <button
                  key={member.id}
                  type="button"
                  disabled={openingTarget}
                  onClick={() => handleOpenChatWithUser(member.id)}
                  className="touch-manipulation inline-flex items-center gap-2 rounded-full border border-[#2f3336] bg-[#16181c] py-1.5 pr-3 pl-1.5 text-xs font-medium text-[#e7e9ea] transition hover:border-[#1d9bf0]/50 hover:text-white"
                >
                  <Avatar
                    src={member.avatar_url}
                    alt={getProfileDisplayName(member)}
                    size="sm"
                  />
                  <span>{getProfileDisplayName(member)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
