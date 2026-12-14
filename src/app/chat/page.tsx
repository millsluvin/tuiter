import { getShellContext } from "@/lib/data";
import { attachChatReplies } from "@/lib/chat-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  CHAT_MESSAGE_SELECT_FIELDS,
  normalizeChatMessageRow,
  type RawChatMessageRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { ChatClient } from "@/components/ChatClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const [
    {
      currentProfile,
      members,
      followingIds,
      unreadNotificationsCount,
    },
    supabase,
  ] = await Promise.all([getShellContext(), createClient()]);

  const { data: rawMessages } = await supabase
    .from("chat_messages")
    .select(CHAT_MESSAGE_SELECT_FIELDS)
    .order("created_at", { ascending: false })
    .limit(80);

  const chronological = (rawMessages ?? [])
    .reverse()
    .map((row) =>
      normalizeChatMessageRow(row as unknown as RawChatMessageRow)
    );

  const initialMessages = await attachChatReplies(supabase, chronological);

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <ChatClient
        initialMessages={initialMessages}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}
