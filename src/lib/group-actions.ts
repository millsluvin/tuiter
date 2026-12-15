import type { SupabaseClient } from "@supabase/supabase-js";
import { triggerPushEvent } from "@/lib/push-client";
import { getProfileDisplayName } from "@/lib/utils";
import {
  CHAT_GROUP_INVITE_SELECT_FIELDS,
  CHAT_GROUP_MESSAGE_SELECT_FIELDS,
  CHAT_GROUP_SELECT_FIELDS,
  normalizeChatGroupInviteRow,
  normalizeChatGroupMessageRow,
  normalizeChatGroupRow,
  normalizeProfile,
  type ChatGroupColor,
  type ChatGroupInviteWithMeta,
  type ChatGroupMessageWithMeta,
  type ChatGroupReplySummary,
  type ChatGroupWithMeta,
  type RawChatGroupInviteRow,
  type RawChatGroupMessageRow,
  type RawChatGroupRow,
} from "@/types/database";

export const GROUP_EMOJI_PRESETS = [
  "💬",
  "🔥",
  "🎮",
  "🎄",
  "🎬",
  "🎵",
  "⚡",
  "🍕",
  "🌙",
  "🤫",
  "🦇",
  "🍻",
] as const;

export interface GroupColorPreset {
  value: ChatGroupColor;
  label: string;
  swatchClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
  badgeTextClass: string;
}

export const GROUP_COLOR_PRESETS: GroupColorPreset[] = [
  {
    value: "blue",
    label: "Azul",
    swatchClass: "bg-[#1d9bf0]",
    badgeBgClass: "bg-[#1d9bf0]/15",
    badgeBorderClass: "border-[#1d9bf0]/35",
    badgeTextClass: "text-[#1d9bf0]",
  },
  {
    value: "purple",
    label: "Morado",
    swatchClass: "bg-purple-500",
    badgeBgClass: "bg-purple-500/15",
    badgeBorderClass: "border-purple-500/35",
    badgeTextClass: "text-purple-400",
  },
  {
    value: "emerald",
    label: "Esmeralda",
    swatchClass: "bg-emerald-500",
    badgeBgClass: "bg-emerald-500/15",
    badgeBorderClass: "border-emerald-500/35",
    badgeTextClass: "text-emerald-400",
  },
  {
    value: "rose",
    label: "Rosa",
    swatchClass: "bg-rose-500",
    badgeBgClass: "bg-rose-500/15",
    badgeBorderClass: "border-rose-500/35",
    badgeTextClass: "text-rose-400",
  },
  {
    value: "amber",
    label: "Ámbar",
    swatchClass: "bg-amber-500",
    badgeBgClass: "bg-amber-500/15",
    badgeBorderClass: "border-amber-500/35",
    badgeTextClass: "text-amber-400",
  },
  {
    value: "cyan",
    label: "Cian",
    swatchClass: "bg-cyan-500",
    badgeBgClass: "bg-cyan-500/15",
    badgeBorderClass: "border-cyan-500/35",
    badgeTextClass: "text-cyan-400",
  },
  {
    value: "crimson",
    label: "Carmesí",
    swatchClass: "bg-red-600",
    badgeBgClass: "bg-red-500/15",
    badgeBorderClass: "border-red-500/35",
    badgeTextClass: "text-red-400",
  },
  {
    value: "slate",
    label: "Grafito",
    swatchClass: "bg-zinc-500",
    badgeBgClass: "bg-zinc-500/15",
    badgeBorderClass: "border-zinc-500/35",
    badgeTextClass: "text-zinc-300",
  },
];

export function getGroupColorMeta(color: ChatGroupColor): GroupColorPreset {
  return (
    GROUP_COLOR_PRESETS.find((preset) => preset.value === color) ??
    GROUP_COLOR_PRESETS[0]
  );
}

export async function fetchVisibleChatGroups(
  supabase: SupabaseClient,
  currentUserId: string | null
): Promise<ChatGroupWithMeta[]> {
  const { data: rawGroups, error } = await supabase
    .from("chat_groups")
    .select(CHAT_GROUP_SELECT_FIELDS)
    .order("updated_at", { ascending: false })
    .limit(60);

  if (error || !rawGroups) {
    return [];
  }

  const rows = rawGroups as unknown as RawChatGroupRow[];
  if (rows.length === 0) return [];

  const groupIds = rows.map((group) => group.id);
  const { data: recentMessages } = await supabase
    .from("chat_group_messages")
    .select(
      `
      id,
      group_id,
      user_id,
      content,
      created_at,
      author:profiles!user_id (
        id,
        username,
        display_name
      )
    `
    )
    .in("group_id", groupIds)
    .order("created_at", { ascending: false })
    .limit(Math.min(groupIds.length * 4, 200));

  const lastMessageMap = new Map<string, ChatGroupWithMeta["last_message"]>();
  for (const msg of recentMessages ?? []) {
    const gid = String(msg.group_id);
    if (lastMessageMap.has(gid)) continue;

    const authorRaw = Array.isArray(msg.author) ? msg.author[0] : msg.author;
    const authorProfile = normalizeProfile(authorRaw, String(msg.user_id));

    lastMessageMap.set(gid, {
      id: String(msg.id),
      user_id: String(msg.user_id),
      content: String(msg.content),
      created_at: String(msg.created_at),
      sender_name: getProfileDisplayName(authorProfile),
    });
  }

  return rows.map((row) =>
    normalizeChatGroupRow(
      row,
      currentUserId,
      lastMessageMap.get(row.id) ?? null
    )
  );
}

export async function fetchPendingGroupInvites(
  supabase: SupabaseClient,
  currentUserId: string
): Promise<ChatGroupInviteWithMeta[]> {
  const { data, error } = await supabase
    .from("chat_group_invites")
    .select(CHAT_GROUP_INVITE_SELECT_FIELDS)
    .eq("invitee_id", currentUserId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error || !data) return [];

  return (data as unknown as RawChatGroupInviteRow[]).map(
    normalizeChatGroupInviteRow
  );
}

export async function fetchGroupMessages(
  supabase: SupabaseClient,
  groupId: string
): Promise<ChatGroupMessageWithMeta[]> {
  const { data, error } = await supabase
    .from("chat_group_messages")
    .select(CHAT_GROUP_MESSAGE_SELECT_FIELDS)
    .eq("group_id", groupId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error || !data) return [];

  const rows = data as unknown as RawChatGroupMessageRow[];
  const replyMap = new Map<string, ChatGroupReplySummary>();

  for (const row of rows) {
    replyMap.set(row.id, {
      id: row.id,
      content: row.content,
      author: normalizeProfile(row.author, row.user_id),
    });
  }

  return rows.map((row) => normalizeChatGroupMessageRow(row, replyMap));
}

export async function acceptGroupInvite(params: {
  supabase: SupabaseClient;
  inviteId: string;
  groupId: string;
  currentUserId: string;
}): Promise<{ error: string | null }> {
  const { supabase, inviteId, groupId, currentUserId } = params;

  // Insertar primero en chat_group_members mientras la invitación sigue pending
  // para satisfacer la política RLS has_pending_group_invite(group_id, auth.uid()).
  const { error: joinError } = await supabase.from("chat_group_members").insert({
    group_id: groupId,
    user_id: currentUserId,
    role: "member",
  });

  if (joinError && joinError.code !== "23505") {
    return {
      error: "No se pudo unir al grupo. Puede que la invitación haya expirado.",
    };
  }

  const nowIso = new Date().toISOString();
  const { error: inviteError } = await supabase
    .from("chat_group_invites")
    .update({ status: "accepted", responded_at: nowIso })
    .eq("id", inviteId)
    .eq("invitee_id", currentUserId);

  if (inviteError) {
    return { error: "Te uniste al grupo, pero no se pudo actualizar la invitación." };
  }

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("invite_id", inviteId)
    .eq("user_id", currentUserId);

  return { error: null };
}

export async function declineGroupInvite(params: {
  supabase: SupabaseClient;
  inviteId: string;
  currentUserId: string;
}): Promise<{ error: string | null }> {
  const { supabase, inviteId, currentUserId } = params;

  const { error } = await supabase
    .from("chat_group_invites")
    .update({ status: "declined", responded_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("invitee_id", currentUserId);

  if (error) {
    return { error: "No se pudo rechazar la invitación." };
  }

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("invite_id", inviteId)
    .eq("user_id", currentUserId);

  return { error: null };
}

export async function joinPublicGroup(params: {
  supabase: SupabaseClient;
  groupId: string;
  currentUserId: string;
}): Promise<{ error: string | null }> {
  const { supabase, groupId, currentUserId } = params;

  const { error } = await supabase.from("chat_group_members").insert({
    group_id: groupId,
    user_id: currentUserId,
    role: "member",
  });

  if (error && error.code !== "23505") {
    return { error: "No se pudo unir al grupo en este momento." };
  }

  return { error: null };
}

export async function leaveGroup(params: {
  supabase: SupabaseClient;
  groupId: string;
  currentUserId: string;
}): Promise<{ error: string | null }> {
  const { supabase, groupId, currentUserId } = params;

  const { error } = await supabase
    .from("chat_group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", currentUserId);

  if (error) {
    return { error: "No se pudo salir del grupo." };
  }

  return { error: null };
}

export async function inviteUsersToGroup(params: {
  supabase: SupabaseClient;
  groupId: string;
  inviterId: string;
  inviteeIds: string[];
  skipExistingCheck?: boolean;
}): Promise<{ sentCount: number; error: string | null }> {
  const {
    supabase,
    groupId,
    inviterId,
    inviteeIds,
    skipExistingCheck = false,
  } = params;
  const uniqueTargets = Array.from(
    new Set(inviteeIds.filter((id) => Boolean(id) && id !== inviterId))
  );

  if (uniqueTargets.length === 0) {
    return { sentCount: 0, error: null };
  }

  let toInvite = uniqueTargets;
  if (!skipExistingCheck) {
    const [{ data: existingMembers }, { data: pendingInvites }] =
      await Promise.all([
        supabase
          .from("chat_group_members")
          .select("user_id")
          .eq("group_id", groupId),
        supabase
          .from("chat_group_invites")
          .select("invitee_id")
          .eq("group_id", groupId)
          .eq("status", "pending"),
      ]);

    const memberSet = new Set(
      (existingMembers ?? []).map((row) => String(row.user_id))
    );
    const pendingSet = new Set(
      (pendingInvites ?? []).map((row) => String(row.invitee_id))
    );

    toInvite = uniqueTargets.filter(
      (uid) => !memberSet.has(uid) && !pendingSet.has(uid)
    );
  }

  if (toInvite.length === 0) {
    return { sentCount: 0, error: null };
  }

  const { error } = await supabase.from("chat_group_invites").insert(
    toInvite.map((inviteeId) => ({
      group_id: groupId,
      inviter_id: inviterId,
      invitee_id: inviteeId,
      status: "pending",
    }))
  );

  if (error) {
    return {
      sentCount: 0,
      error: "No se pudieron enviar algunas invitaciones.",
    };
  }

  triggerPushEvent({
    type: "group_invite",
    groupId,
    inviteeIds: toInvite,
  });

  return { sentCount: toInvite.length, error: null };
}
