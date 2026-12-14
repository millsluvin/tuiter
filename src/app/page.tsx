import { getShellContext } from "@/lib/data";
import { attachQuotedPosts } from "@/lib/post-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  POST_SELECT_FIELDS,
  normalizePostRow,
  type RawPostRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { FeedClient } from "@/components/FeedClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const [
    {
      currentProfile,
      members,
      followingIds,
      bookmarkedPostIds,
      unreadNotificationsCount,
    },
    supabase,
  ] = await Promise.all([getShellContext(), createClient()]);

  const { data: rawPosts } = await supabase
    .from("posts")
    .select(POST_SELECT_FIELDS)
    .order("created_at", { ascending: false })
    .limit(60);

  const currentUserId = currentProfile?.id ?? null;
  const bookmarkedSet = new Set(bookmarkedPostIds);

  const normalized = (rawPosts ?? []).map((row) =>
    normalizePostRow(
      row as unknown as RawPostRow,
      currentUserId,
      bookmarkedSet
    )
  );

  const initialPosts = await attachQuotedPosts(
    supabase,
    normalized,
    currentUserId
  );

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <FeedClient
        initialPosts={initialPosts}
        currentProfile={currentProfile}
        initialFollowingIds={followingIds}
      />
    </AppShell>
  );
}
