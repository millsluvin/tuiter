import { Suspense } from "react";
import { getShellContext } from "@/lib/data";
import { attachQuotedPosts } from "@/lib/post-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  POST_SELECT_FIELDS,
  normalizePostRow,
  type RawPostRow,
} from "@/types/database";
import HomeLoading from "@/app/loading";
import { AppShell } from "@/components/AppShell";
import { FeedClient } from "@/components/FeedClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

async function HomeFeedLoader() {
  const supabase = await createClient();

  const [
    {
      currentProfile,
      members,
      followingIds,
      bookmarkedPostIds,
      unreadNotificationsCount,
    },
    { data: rawPosts },
  ] = await Promise.all([
    getShellContext(supabase),
    supabase
      .from("posts")
      .select(POST_SELECT_FIELDS)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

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

export default function HomePage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  return (
    <Suspense fallback={<HomeLoading />}>
      <HomeFeedLoader />
    </Suspense>
  );
}
