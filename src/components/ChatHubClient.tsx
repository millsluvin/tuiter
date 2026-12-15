"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Globe,
  Loader2,
  Lock,
  Mail,
  MessageSquarePlus,
  MessagesSquare,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { findOrCreateDmConversation } from "@/lib/dm-actions";
import { notifyServiceWorkerActiveChat } from "@/lib/push-client";
import {
  acceptGroupInvite,
  declineGroupInvite,
  fetchPendingGroupInvites,
  fetchVisibleChatGroups,
  getGroupColorMeta,
  joinPublicGroup,
} from "@/lib/group-actions";
import { formatChatShortTime, getProfileDisplayName } from "@/lib/utils";
import type {
  ChatGroupInviteWithMeta,
  ChatGroupWithMeta,
  ChatMessageWithMeta,
  DmConversationWithMeta,
  Profile,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { ChatClient } from "@/components/ChatClient";
import { CreateGroupModal } from "@/components/CreateGroupModal";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { DmRoomView } from "@/components/DmRoomView";
import {
  GroupChatRoomClient,
  seedEmptyGroupMessagesCache,
} from "@/components/GroupChatRoomClient";

export type ChatSectionTab = "group" | "dm";

type SelectedRoom =
  | { kind: "general" }
  | { kind: "group"; groupId: string }
  | { kind: "dm"; conversationId: string };

interface ChatHubClientProps {
  initialMessages: ChatMessageWithMeta[];
  initialConversations: DmConversationWithMeta[];
  initialGroups: ChatGroupWithMeta[];
  initialPendingInvites: ChatGroupInviteWithMeta[];
  allMembers: Profile[];
  currentProfile: Profile | null;
  initialTab?: ChatSectionTab;
  initialTargetUserId?: string | null;
  initialGroupId?: string | null;
}

function getRoomKey(room: SelectedRoom): string {
  if (room.kind === "general") return "general";
  if (room.kind === "group") return `group:${room.groupId}`;
  return `dm:${room.conversationId}`;
}

export function ChatHubClient({
  initialMessages,
  initialConversations,
  initialGroups,
  initialPendingInvites,
  allMembers,
  currentProfile,
  initialTab = "group",
  initialTargetUserId = null,
  initialGroupId = null,
}: ChatHubClientProps) {
  const [groups, setGroups] = useState<ChatGroupWithMeta[]>(initialGroups);
  const [conversations, setConversations] =
    useState<DmConversationWithMeta[]>(initialConversations);
  const [pendingInvites, setPendingInvites] = useState<
    ChatGroupInviteWithMeta[]
  >(initialPendingInvites);

  const [selectedRoom, setSelectedRoom] = useState<SelectedRoom>(() => {
    if (initialGroupId) {
      return { kind: "group", groupId: initialGroupId };
    }
    if (initialTab === "dm" && initialConversations[0]) {
      return { kind: "dm", conversationId: initialConversations[0].id };
    }
    return { kind: "general" };
  });

  const [mobileShowRoom, setMobileShowRoom] = useState<boolean>(() =>
    Boolean(initialGroupId || initialTargetUserId)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showNewDmPicker, setShowNewDmPicker] = useState(false);
  const [openingDmUserId, setOpeningDmUserId] = useState<string | null>(null);
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  const [handlingInviteId, setHandlingInviteId] = useState<string | null>(null);
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [generalLastPreview, setGeneralLastPreview] = useState<{
    sender: string;
    content: string;
    createdAt: string;
  } | null>(() => {
    const last = initialMessages[initialMessages.length - 1];
    if (!last) return null;
    return {
      sender: getProfileDisplayName(last.author),
      content: last.poll ? `📊 ${last.poll.question}` : last.content,
      createdAt: last.created_at,
    };
  });

  const handledTargetUserRef = useRef<string | null>(null);
  const currentUserId = currentProfile?.id ?? null;
  const activeRoomKey = getRoomKey(selectedRoom);
  const activeRoomKeyRef = useRef(activeRoomKey);
  activeRoomKeyRef.current = activeRoomKey;

  const ignoreMemberRefreshUntilRef = useRef(0);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const memberById = useMemo(() => {
    const map = new Map<string, Profile>();
    for (const m of allMembers) {
      map.set(m.id, m);
    }
    if (currentProfile) {
      map.set(currentProfile.id, currentProfile);
    }
    return map;
  }, [allMembers, currentProfile]);

  const memberByIdRef = useRef(memberById);
  memberByIdRef.current = memberById;

  useEffect(() => {
    setGroups(initialGroups);
  }, [initialGroups]);

  useEffect(() => {
    setConversations(initialConversations);
  }, [initialConversations]);

  useEffect(() => {
    setPendingInvites(initialPendingInvites);
  }, [initialPendingInvites]);

  const refreshGroupsAndInvites = useCallback(async () => {
    const supabase = createClient();
    const [nextGroups, nextInvites] = await Promise.all([
      fetchVisibleChatGroups(supabase, currentUserId),
      currentUserId
        ? fetchPendingGroupInvites(supabase, currentUserId)
        : Promise.resolve([]),
    ]);
    setGroups(nextGroups);
    setPendingInvites(nextInvites);
  }, [currentUserId]);

  const scheduleRefreshGroupsAndInvites = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void refreshGroupsAndInvites();
    }, 350);
  }, [refreshGroupsAndInvites]);

  const clearRoomUnread = useCallback((roomKey: string) => {
    setUnreadByRoom((prev) => {
      if (!prev[roomKey]) return prev;
      const next = { ...prev };
      delete next[roomKey];
      return next;
    });
  }, []);

  const selectRoom = useCallback(
    (room: SelectedRoom, openMobile = true) => {
      setSelectedRoom(room);
      clearRoomUnread(getRoomKey(room));
      if (openMobile) {
        setMobileShowRoom(true);
      }
      setFeedback(null);
    },
    [clearRoomUnread]
  );

  // Informar al Service Worker del chat activo en primer plano para evitar push duplicados
  useEffect(() => {
    const isDesktop =
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 768px)").matches;
    const scope = isDesktop || mobileShowRoom ? activeRoomKey : null;
    notifyServiceWorkerActiveChat(scope);

    return () => {
      notifyServiceWorkerActiveChat(null);
    };
  }, [activeRoomKey, mobileShowRoom]);

  // Abrir grupo directo por ?group=ID si cambia la URL
  useEffect(() => {
    if (!initialGroupId) return;
    selectRoom({ kind: "group", groupId: initialGroupId }, true);
  }, [initialGroupId, selectRoom]);

  // Abrir DM directo cuando se llega con ?user=ID
  const handleStartDmWithUser = useCallback(
    async (targetUserId: string) => {
      if (!currentUserId || targetUserId === currentUserId) return;
      setOpeningDmUserId(targetUserId);
      setFeedback(null);

      const supabase = createClient();
      const { conversation, error } = await findOrCreateDmConversation(
        supabase,
        currentUserId,
        targetUserId
      );

      setOpeningDmUserId(null);

      if (error || !conversation) {
        setFeedback(error ?? "No se pudo abrir la conversación privada.");
        return;
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conversation.id);
        if (exists) return prev;
        return [conversation, ...prev];
      });

      setShowNewDmPicker(false);
      selectRoom({ kind: "dm", conversationId: conversation.id }, true);
    },
    [currentUserId, selectRoom]
  );

  useEffect(() => {
    if (
      !initialTargetUserId ||
      !currentUserId ||
      handledTargetUserRef.current === initialTargetUserId
    ) {
      return;
    }
    handledTargetUserRef.current = initialTargetUserId;
    void handleStartDmWithUser(initialTargetUserId);
  }, [initialTargetUserId, currentUserId, handleStartDmWithUser]);

  // Suscripción en tiempo real para mantener sincronizados lista lateral, invitaciones y no leídos
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel("tuiter-chat-hub-sync");

    channel
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            user_id?: string;
            content?: string;
            created_at?: string;
          } | null;
          if (!row?.id || !row.user_id) return;
          const author = memberByIdRef.current.get(row.user_id);
          setGeneralLastPreview({
            sender: author ? getProfileDisplayName(author) : "Alguien",
            content: row.content ?? "",
            createdAt: row.created_at ?? new Date().toISOString(),
          });

          if (
            row.user_id !== currentUserId &&
            activeRoomKeyRef.current !== "general"
          ) {
            setUnreadByRoom((prev) => ({
              ...prev,
              general: (prev.general ?? 0) + 1,
            }));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_group_messages",
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            group_id?: string;
            user_id?: string;
            content?: string;
            created_at?: string;
          } | null;
          if (!row?.id || !row.group_id || !row.user_id) return;

          const author = memberByIdRef.current.get(row.user_id);
          const senderName = author
            ? getProfileDisplayName(author)
            : "Alguien";
          const createdAt = row.created_at ?? new Date().toISOString();

          setGroups((prev) =>
            prev
              .map((g) =>
                g.id === row.group_id
                  ? {
                      ...g,
                      updated_at: createdAt,
                      last_message: {
                        id: row.id as string,
                        user_id: row.user_id as string,
                        content: row.content ?? "",
                        created_at: createdAt,
                        sender_name: senderName,
                      },
                    }
                  : g
              )
              .sort(
                (a, b) =>
                  new Date(b.updated_at).getTime() -
                  new Date(a.updated_at).getTime()
              )
          );

          const targetKey = `group:${row.group_id}`;
          if (
            row.user_id !== currentUserId &&
            activeRoomKeyRef.current !== targetKey
          ) {
            setUnreadByRoom((prev) => ({
              ...prev,
              [targetKey]: (prev[targetKey] ?? 0) + 1,
            }));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dm_messages",
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            conversation_id?: string;
            sender_id?: string;
            content?: string;
            created_at?: string;
          } | null;
          if (!row?.id || !row.conversation_id || !row.sender_id) return;
          const createdAt = row.created_at ?? new Date().toISOString();

          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === row.conversation_id
                  ? {
                      ...c,
                      updated_at: createdAt,
                      last_message: {
                        id: row.id as string,
                        sender_id: row.sender_id as string,
                        content: row.content ?? "",
                        created_at: createdAt,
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

          const targetKey = `dm:${row.conversation_id}`;
          if (
            row.sender_id !== currentUserId &&
            activeRoomKeyRef.current !== targetKey
          ) {
            setUnreadByRoom((prev) => ({
              ...prev,
              [targetKey]: (prev[targetKey] ?? 0) + 1,
            }));
          }
        }
      );

    if (currentUserId) {
      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "chat_group_invites",
            filter: `invitee_id=eq.${currentUserId}`,
          },
          () => {
            scheduleRefreshGroupsAndInvites();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "chat_group_members",
          },
          () => {
            if (Date.now() < ignoreMemberRefreshUntilRef.current) {
              return;
            }
            scheduleRefreshGroupsAndInvites();
          }
        );
    }

    channel.subscribe();

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [currentUserId, scheduleRefreshGroupsAndInvites]);

  async function handleAcceptInvite(invite: ChatGroupInviteWithMeta) {
    if (!currentUserId || handlingInviteId) return;
    setHandlingInviteId(invite.id);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await acceptGroupInvite({
      supabase,
      inviteId: invite.id,
      groupId: invite.group_id,
      currentUserId,
    });

    setHandlingInviteId(null);

    if (error) {
      setFeedback(error);
      return;
    }

    setPendingInvites((prev) => prev.filter((item) => item.id !== invite.id));
    await refreshGroupsAndInvites();
    selectRoom({ kind: "group", groupId: invite.group_id }, true);
  }

  async function handleDeclineInvite(inviteId: string) {
    if (!currentUserId || handlingInviteId) return;
    setHandlingInviteId(inviteId);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await declineGroupInvite({
      supabase,
      inviteId,
      currentUserId,
    });

    setHandlingInviteId(null);

    if (error) {
      setFeedback(error);
      return;
    }

    setPendingInvites((prev) => prev.filter((item) => item.id !== inviteId));
  }

  async function handleJoinPublicGroupFromList(groupId: string) {
    if (!currentUserId || joiningGroupId) return;
    setJoiningGroupId(groupId);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await joinPublicGroup({
      supabase,
      groupId,
      currentUserId,
    });

    setJoiningGroupId(null);

    if (error) {
      setFeedback(error);
      return;
    }

    await refreshGroupsAndInvites();
    selectRoom({ kind: "group", groupId }, true);
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const myGroups = useMemo(
    () =>
      groups
        .filter((g) => g.is_member)
        .filter((g) =>
          normalizedSearch
            ? g.name.toLowerCase().includes(normalizedSearch) ||
              g.description.toLowerCase().includes(normalizedSearch)
            : true
        ),
    [groups, normalizedSearch]
  );

  const discoverPublicGroups = useMemo(
    () =>
      groups
        .filter((g) => !g.is_member && !g.is_private)
        .filter((g) =>
          normalizedSearch
            ? g.name.toLowerCase().includes(normalizedSearch) ||
              g.description.toLowerCase().includes(normalizedSearch)
            : true
        ),
    [groups, normalizedSearch]
  );

  const filteredConversations = useMemo(
    () =>
      conversations.filter((conv) => {
        if (!normalizedSearch) return true;
        const display = getProfileDisplayName(
          conv.other_participant
        ).toLowerCase();
        return (
          display.includes(normalizedSearch) ||
          conv.other_participant.username
            .toLowerCase()
            .includes(normalizedSearch)
        );
      }),
    [conversations, normalizedSearch]
  );

  const dmCandidateMembers = useMemo(() => {
    if (!currentUserId) return [];
    const others = allMembers.filter((m) => m.id !== currentUserId);
    if (!normalizedSearch) return others;
    return others.filter((m) => {
      const display = getProfileDisplayName(m).toLowerCase();
      return (
        display.includes(normalizedSearch) ||
        m.username.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [allMembers, currentUserId, normalizedSearch]);

  const activeGroup = useMemo(() => {
    if (selectedRoom.kind !== "group") return null;
    return groups.find((g) => g.id === selectedRoom.groupId) ?? null;
  }, [groups, selectedRoom]);

  const activeConversation = useMemo(() => {
    if (selectedRoom.kind !== "dm") return null;
    return (
      conversations.find((c) => c.id === selectedRoom.conversationId) ?? null
    );
  }, [conversations, selectedRoom]);

  return (
    <div className="flex h-[calc(100dvh-58px)] w-full overflow-hidden bg-[#000000] md:h-screen">
      {/* PANEL IZQUIERDO: Lista de grupos, Chat general, invitaciones y DMs */}
      <aside
        className={`flex h-full w-full shrink-0 flex-col border-[#2f3336] bg-[#000000] md:w-[320px] md:border-r lg:w-[340px] ${
          mobileShowRoom ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Cabecera del panel izquierdo */}
        <div className="shrink-0 border-b border-[#2f3336] px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 md:pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessagesSquare className="h-5 w-5 text-[#1d9bf0]" />
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Chats
              </h1>
            </div>

            {currentProfile && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Crear grupo</span>
              </button>
            )}
          </div>

          {/* Buscador */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71767b]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar grupos, chats o amigos..."
              className="w-full rounded-full border border-[#2f3336] bg-[#16181c] py-2 pl-9 pr-8 text-xs text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71767b] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Lista desplazable de salas */}
        <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3 pb-6">
          {feedback && (
            <div className="mx-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {feedback}
            </div>
          )}

          {/* Banner rápido de invitaciones pendientes */}
          {pendingInvites.length > 0 && (
            <section className="mx-1 rounded-2xl border border-[#1d9bf0]/35 bg-[#1d9bf0]/10 p-2.5">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#1d9bf0]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Invitaciones pendientes ({pendingInvites.length})
                </span>
              </div>

              <div className="space-y-2">
                {pendingInvites.map((invite) => {
                  const isBusy = handlingInviteId === invite.id;
                  const inviterName = getProfileDisplayName(invite.inviter);
                  const groupName = invite.group?.name ?? "Grupo";
                  const groupEmoji = invite.group?.emoji ?? "💬";
                  const isPrivate = Boolean(invite.group?.is_private);

                  return (
                    <div
                      key={invite.id}
                      className="rounded-xl border border-[#2f3336] bg-[#000000]/80 p-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2f3336] bg-[#16181c] text-base">
                          {groupEmoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-white">
                              {groupName}
                            </p>
                            {isPrivate ? (
                              <Lock className="h-3 w-3 shrink-0 text-[#71767b]" />
                            ) : (
                              <Globe className="h-3 w-3 shrink-0 text-[#1d9bf0]" />
                            )}
                          </div>
                          <p className="truncate text-[11px] text-[#71767b]">
                            Invita {inviterName}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleAcceptInvite(invite)}
                          disabled={isBusy}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#1d9bf0] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          <span>Aceptar y entrar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeclineInvite(invite.id)}
                          disabled={isBusy}
                          className="rounded-full border border-[#2f3336] px-2.5 py-1 text-[11px] font-semibold text-[#e7e9ea] transition hover:bg-[#16181c] disabled:opacity-50"
                        >
                          Rechazar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Chat general de la comunidad */}
          <section>
            <p className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-[#71767b]">
              Comunidad
            </p>
            <button
              type="button"
              onClick={() => selectRoom({ kind: "general" }, true)}
              className={`touch-manipulation flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                selectedRoom.kind === "general"
                  ? "bg-[#1d9bf0]/15 ring-1 ring-[#1d9bf0]/40"
                  : "hover:bg-[#16181c]/80"
              }`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1d9bf0]/30 bg-[#1d9bf0]/15 text-[#1d9bf0]">
                <MessagesSquare className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold text-white">
                    Chat general
                  </span>
                  {generalLastPreview && (
                    <span className="shrink-0 text-[10px] text-[#71767b]">
                      {formatChatShortTime(generalLastPreview.createdAt)}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[#71767b]">
                  {generalLastPreview
                    ? `${generalLastPreview.sender}: ${generalLastPreview.content}`
                    : "Sala abierta para toda la comunidad"}
                </p>
              </div>
              {unreadByRoom.general ? (
                <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#1d9bf0] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {unreadByRoom.general}
                </span>
              ) : null}
            </button>
          </section>

          {/* Mis grupos (públicos y privados donde soy miembro) */}
          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#71767b]">
                Grupos ({myGroups.length})
              </p>
              {currentProfile && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="text-[11px] font-semibold text-[#1d9bf0] hover:underline"
                >
                  + Nuevo
                </button>
              )}
            </div>

            {myGroups.length === 0 ? (
              <div className="mx-1 rounded-xl border border-dashed border-[#2f3336] px-3 py-3 text-center">
                <p className="text-xs text-[#71767b]">
                  {normalizedSearch
                    ? "Ningún grupo coincide con la búsqueda."
                    : "Aún no estás en ningún grupo."}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {myGroups.map((group) => {
                  const roomKey = `group:${group.id}`;
                  const isActive =
                    selectedRoom.kind === "group" &&
                    selectedRoom.groupId === group.id;
                  const unread = unreadByRoom[roomKey] ?? 0;
                  const colorMeta = getGroupColorMeta(group.color);

                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() =>
                        selectRoom({ kind: "group", groupId: group.id }, true)
                      }
                      className={`touch-manipulation flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                        isActive
                          ? "bg-[#1d9bf0]/15 ring-1 ring-[#1d9bf0]/40"
                          : "hover:bg-[#16181c]/80"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
                      >
                        {group.emoji}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-white">
                              {group.name}
                            </span>
                            {group.is_private ? (
                              <Lock
                                aria-label="Privado"
                                className="h-3 w-3 shrink-0 text-[#71767b]"
                              />
                            ) : (
                              <Globe
                                aria-label="Público"
                                className="h-3 w-3 shrink-0 text-[#1d9bf0]"
                              />
                            )}
                          </div>
                          {group.last_message && (
                            <span className="shrink-0 text-[10px] text-[#71767b]">
                              {formatChatShortTime(group.last_message.created_at)}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-[#71767b]">
                          {group.last_message
                            ? `${group.last_message.sender_name}: ${group.last_message.content}`
                            : `${group.member_count} miembro${
                                group.member_count === 1 ? "" : "s"
                              }`}
                        </p>
                      </div>

                      {unread > 0 && (
                        <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#1d9bf0] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Explorar grupos públicos en los que aún no estás */}
          {discoverPublicGroups.length > 0 && (
            <section>
              <p className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-[#71767b]">
                Grupos públicos por descubrir
              </p>
              <div className="space-y-1">
                {discoverPublicGroups.map((group) => {
                  const isActive =
                    selectedRoom.kind === "group" &&
                    selectedRoom.groupId === group.id;
                  const colorMeta = getGroupColorMeta(group.color);

                  return (
                    <div
                      key={group.id}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition ${
                        isActive
                          ? "bg-[#1d9bf0]/15 ring-1 ring-[#1d9bf0]/40"
                          : "hover:bg-[#16181c]/80"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          selectRoom({ kind: "group", groupId: group.id }, true)
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-base ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
                        >
                          {group.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">
                              {group.name}
                            </span>
                            <Globe className="h-3 w-3 shrink-0 text-[#1d9bf0]" />
                          </div>
                          <p className="truncate text-[11px] text-[#71767b]">
                            {group.description ||
                              `${group.member_count} miembro${
                                group.member_count === 1 ? "" : "s"
                              }`}
                          </p>
                        </div>
                      </button>

                      {currentProfile && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleJoinPublicGroupFromList(group.id)
                          }
                          disabled={joiningGroupId === group.id}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#1d9bf0]/40 bg-[#1d9bf0]/15 px-2.5 py-1 text-[11px] font-bold text-[#1d9bf0] transition hover:bg-[#1d9bf0] hover:text-white disabled:opacity-50"
                        >
                          {joiningGroupId === group.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <UserPlus className="h-3 w-3" />
                          )}
                          <span>Unirse</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Mensajes privados (DMs) */}
          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#71767b]">
                Mensajes privados ({filteredConversations.length})
              </p>
              {currentProfile && (
                <button
                  type="button"
                  onClick={() => setShowNewDmPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1d9bf0] hover:underline"
                >
                  <MessageSquarePlus className="h-3 w-3" />
                  <span>{showNewDmPicker ? "Cerrar" : "Nuevo DM"}</span>
                </button>
              )}
            </div>

            {!currentProfile ? (
              <div className="mx-1 rounded-xl border border-[#2f3336] bg-[#16181c]/60 p-3 text-center">
                <p className="mb-2 text-xs text-[#71767b]">
                  Inicia sesión con Discord para enviar mensajes privados.
                </p>
                <div className="flex justify-center">
                  <DiscordLoginButton compact />
                </div>
              </div>
            ) : (
              <>
                {(showNewDmPicker || normalizedSearch.length > 0) &&
                  dmCandidateMembers.length > 0 && (
                    <div className="mb-2 rounded-xl border border-[#2f3336] bg-[#16181c]/50 p-1.5">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#71767b]">
                        Iniciar chat privado con...
                      </p>
                      <div className="max-h-40 space-y-0.5 overflow-y-auto">
                        {dmCandidateMembers.slice(0, 10).map((member) => {
                          const display = getProfileDisplayName(member);
                          const isOpening = openingDmUserId === member.id;
                          return (
                            <button
                              key={member.id}
                              type="button"
                              onClick={() =>
                                void handleStartDmWithUser(member.id)
                              }
                              disabled={Boolean(openingDmUserId)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-[#16181c] disabled:opacity-60"
                            >
                              <Avatar
                                src={member.avatar_url}
                                alt={display}
                                size="sm"
                                className="h-7 w-7"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white">
                                  {display}
                                </p>
                                <p className="truncate text-[10px] text-[#71767b]">
                                  @{member.username}
                                </p>
                              </div>
                              {isOpening ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1d9bf0]" />
                              ) : (
                                <Mail className="h-3.5 w-3.5 text-[#71767b]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {filteredConversations.length === 0 ? (
                  <div className="mx-1 rounded-xl border border-dashed border-[#2f3336] px-3 py-3 text-center">
                    <p className="text-xs text-[#71767b]">
                      {normalizedSearch
                        ? "Sin conversaciones privadas que coincidan."
                        : "Sin mensajes privados todavía."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredConversations.map((conv) => {
                      const roomKey = `dm:${conv.id}`;
                      const isActive =
                        selectedRoom.kind === "dm" &&
                        selectedRoom.conversationId === conv.id;
                      const unread = unreadByRoom[roomKey] ?? 0;
                      const display = getProfileDisplayName(
                        conv.other_participant
                      );

                      return (
                        <button
                          key={conv.id}
                          type="button"
                          onClick={() =>
                            selectRoom(
                              { kind: "dm", conversationId: conv.id },
                              true
                            )
                          }
                          className={`touch-manipulation flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                            isActive
                              ? "bg-[#1d9bf0]/15 ring-1 ring-[#1d9bf0]/40"
                              : "hover:bg-[#16181c]/80"
                          }`}
                        >
                          <Avatar
                            src={conv.other_participant.avatar_url}
                            alt={display}
                            size="sm"
                            className="h-10 w-10"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-bold text-white">
                                {display}
                              </span>
                              {conv.last_message && (
                                <span className="shrink-0 text-[10px] text-[#71767b]">
                                  {formatChatShortTime(
                                    conv.last_message.created_at
                                  )}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-[#71767b]">
                              {conv.last_message
                                ? `${
                                    conv.last_message.sender_id ===
                                    currentUserId
                                      ? "Tú: "
                                      : ""
                                  }${conv.last_message.content}`
                                : `@${conv.other_participant.username}`}
                            </p>
                          </div>

                          {unread > 0 && (
                            <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#1d9bf0] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                              {unread}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </aside>

      {/* PANEL DERECHO: Sala de conversación activa */}
      <section
        className={`min-w-0 flex-1 flex-col bg-[#000000] ${
          mobileShowRoom ? "flex" : "hidden md:flex"
        }`}
      >
        {selectedRoom.kind === "group" && activeGroup ? (
          <GroupChatRoomClient
            key={activeGroup.id}
            group={activeGroup}
            currentProfile={currentProfile}
            allMembers={allMembers}
            onBackMobile={() => setMobileShowRoom(false)}
            onGroupUpdated={refreshGroupsAndInvites}
            onGroupLeftOrDeleted={(removedId) => {
              setGroups((prev) => prev.filter((g) => g.id !== removedId));
              selectRoom({ kind: "general" }, false);
            }}
            onMessageSent={(groupId, lastMessage) => {
              if (!lastMessage) return;
              setGroups((prev) =>
                prev
                  .map((g) =>
                    g.id === groupId
                      ? {
                          ...g,
                          updated_at: lastMessage.created_at,
                          last_message: lastMessage,
                        }
                      : g
                  )
                  .sort(
                    (a, b) =>
                      new Date(b.updated_at).getTime() -
                      new Date(a.updated_at).getTime()
                  )
              );
            }}
          />
        ) : selectedRoom.kind === "dm" && activeConversation && currentProfile ? (
          <DmRoomView
            key={activeConversation.id}
            conversation={activeConversation}
            currentProfile={currentProfile}
            onBackMobile={() => setMobileShowRoom(false)}
            onMessageSent={(conversationId, lastMessage) => {
              if (!lastMessage) return;
              setConversations((prev) =>
                prev
                  .map((c) =>
                    c.id === conversationId
                      ? {
                          ...c,
                          updated_at: lastMessage.created_at,
                          last_message: lastMessage,
                        }
                      : c
                  )
                  .sort(
                    (a, b) =>
                      new Date(b.updated_at).getTime() -
                      new Date(a.updated_at).getTime()
                  )
              );
            }}
          />
        ) : (
          <ChatClient
            initialMessages={initialMessages}
            currentProfile={currentProfile}
            embedded
            onBackMobile={() => setMobileShowRoom(false)}
          />
        )}
      </section>

      {showCreateModal && currentProfile && (
        <CreateGroupModal
          currentProfile={currentProfile}
          allMembers={allMembers}
          onClose={() => setShowCreateModal(false)}
          onCreated={(createdGroup) => {
            ignoreMemberRefreshUntilRef.current = Date.now() + 1500;
            seedEmptyGroupMessagesCache(createdGroup.id);
            setGroups((prev) => {
              const withoutDup = prev.filter((g) => g.id !== createdGroup.id);
              return [createdGroup, ...withoutDup];
            });
            setShowCreateModal(false);
            selectRoom({ kind: "group", groupId: createdGroup.id }, true);
          }}
        />
      )}
    </div>
  );
}
