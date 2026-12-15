import { getShellContext } from "@/lib/data";
import { attachChatReplies } from "@/lib/chat-actions";
import { fetchUserDmConversations } from "@/lib/dm-actions";
import {
  fetchPendingGroupInvites,
  fetchVisibleChatGroups,
} from "@/lib/group-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  CHAT_MESSAGE_SELECT_FIELDS,
  PROFILE_SELECT_FIELDS,
  normalizeChatMessageRow,
  normalizeProfile,
  type RawChatMessageRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { ChatHubClient, type ChatSectionTab } from "@/components/ChatHubClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

interface ChatPageProps {
  searchParams: Promise<{ tab?: string; user?: string; group?: string }>;
}

export default async function ChatPage({ searchParams }: ChatPageProps) {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const [resolvedSearch, supabase] = await Promise.all([
    searchParams,
    createClient(),
  ]);

  const initialTab: ChatSectionTab =
    resolvedSearch?.tab === "dm" || Boolean(resolvedSearch?.user)
      ? "dm"
      : "group";
  const initialTargetUserId =
    typeof resolvedSearch?.user === "string" && resolvedSearch.user.length > 0
      ? resolvedSearch.user
      : null;
  const initialGroupId =
    typeof resolvedSearch?.group === "string" && resolvedSearch.group.length > 0
      ? resolvedSearch.group
      : null;

  const [
    {
      currentProfile,
      members,
      followingIds,
      unreadNotificationsCount,
    },
    { data: rawMessages },
    { data: rawAllMembers },
  ] = await Promise.all([
    getShellContext(supabase),
    supabase
      .from("chat_messages")
      .select(CHAT_MESSAGE_SELECT_FIELDS)
      .order("created_at", { ascending: false })
      .limit(80),
    supabase
      .from("profiles")
      .select(PROFILE_SELECT_FIELDS)
      .order("display_name", { ascending: true })
      .limit(100),
  ]);

  const chronological = (rawMessages ?? [])
    .reverse()
    .map((row) =>
      normalizeChatMessageRow(row as unknown as RawChatMessageRow)
    );

  const [
    initialMessages,
    initialConversations,
    initialGroups,
    initialPendingInvites,
  ] = await Promise.all([
    attachChatReplies(supabase, chronological),
    currentProfile
      ? fetchUserDmConversations(supabase, currentProfile.id)
      : Promise.resolve([]),
    fetchVisibleChatGroups(supabase, currentProfile?.id ?? null),
    currentProfile
      ? fetchPendingGroupInvites(supabase, currentProfile.id)
      : Promise.resolve([]),
  ]);

  const allMembers = (rawAllMembers ?? []).map((row) => normalizeProfile(row));

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <ChatHubClient
        initialMessages={initialMessages}
        initialConversations={initialConversations}
        initialGroups={initialGroups}
        initialPendingInvites={initialPendingInvites}
        allMembers={allMembers}
        currentProfile={currentProfile}
        initialTab={initialTab}
        initialTargetUserId={initialTargetUserId}
        initialGroupId={initialGroupId}
      />
    </AppShell>
  );
}
