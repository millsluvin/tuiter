import { notFound } from "next/navigation";
import { getShellContext } from "@/lib/data";
import { attachQuotedPosts } from "@/lib/post-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  ANON_QUESTION_SELECT_FIELDS,
  POST_SELECT_FIELDS,
  PROFILE_CARD_SELECT_FIELDS,
  PROFILE_SELECT_FIELDS,
  WALL_NOTE_SELECT_FIELDS,
  normalizeAnonQuestionRow,
  normalizePostRow,
  normalizeProfile,
  normalizeProfileCardRow,
  normalizeWallNoteRow,
  type PostWithMeta,
  type RawAnonQuestionRow,
  type RawPostRow,
  type RawProfileCardRow,
  type RawWallNoteRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { ProfileClient, type ProfileTab } from "@/components/ProfileClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

const VALID_TABS: Set<ProfileTab> = new Set([
  "posts",
  "retweets",
  "wall",
  "questions",
  "bookmarks",
]);

interface ProfilePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function ProfilePage({
  params,
  searchParams,
}: ProfilePageProps) {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const requestedTab = resolvedSearch?.tab;
  const initialTab: ProfileTab =
    requestedTab && VALID_TABS.has(requestedTab as ProfileTab)
      ? (requestedTab as ProfileTab)
      : "posts";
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

  const currentUserId = currentProfile?.id ?? null;
  const isOwnProfile = currentUserId === id;
  const bookmarkedSet = new Set(bookmarkedPostIds);

  const [
    { data: rawProfile },
    { data: rawPosts },
    { data: rawRetweetRefs },
    { data: rawWallNotes },
    { data: rawAnonQuestions },
    { data: rawProfileCard },
    { data: rawFollowers },
    { data: rawFollowing },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select(PROFILE_SELECT_FIELDS)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("posts")
      .select(POST_SELECT_FIELDS)
      .eq("user_id", id)
      .eq("is_anonymous", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("retweets")
      .select("post_id, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("profile_wall_notes")
      .select(WALL_NOTE_SELECT_FIELDS)
      .eq("profile_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("profile_anonymous_questions")
      .select(ANON_QUESTION_SELECT_FIELDS)
      .eq("profile_id", id)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("profile_cards")
      .select(PROFILE_CARD_SELECT_FIELDS)
      .eq("profile_id", id)
      .maybeSingle(),
    supabase
      .from("follows")
      .select(`follower:profiles!follower_id (${PROFILE_SELECT_FIELDS})`)
      .eq("following_id", id),
    supabase
      .from("follows")
      .select(`following:profiles!following_id (${PROFILE_SELECT_FIELDS})`)
      .eq("follower_id", id),
  ]);

  if (!rawProfile) {
    notFound();
  }

  const profile = normalizeProfile(rawProfile, id);
  const normalizedPosts = (rawPosts ?? []).map((row) =>
    normalizePostRow(
      row as unknown as RawPostRow,
      currentUserId,
      bookmarkedSet
    )
  );

  // Cargar posts retuiteados manteniendo el orden de retuit más reciente
  const retweetedIds = (rawRetweetRefs ?? []).map((r) => String(r.post_id));
  let normalizedRetweets: PostWithMeta[] = [];
  if (retweetedIds.length > 0) {
    const { data: rtPosts } = await supabase
      .from("posts")
      .select(POST_SELECT_FIELDS)
      .in("id", retweetedIds);

    const rtMap = new Map<string, PostWithMeta>();
    for (const row of rtPosts ?? []) {
      const item = normalizePostRow(
        row as unknown as RawPostRow,
        currentUserId,
        bookmarkedSet
      );
      rtMap.set(item.id, item);
    }

    normalizedRetweets = retweetedIds
      .map((postId) => rtMap.get(postId))
      .filter((item): item is PostWithMeta => item !== undefined);
  }

  // Cargar guardados privados solo si es el propio perfil
  let normalizedBookmarks: PostWithMeta[] = [];
  if (isOwnProfile && bookmarkedPostIds.length > 0) {
    const { data: bmPosts } = await supabase
      .from("posts")
      .select(POST_SELECT_FIELDS)
      .in("id", bookmarkedPostIds)
      .order("created_at", { ascending: false });

    normalizedBookmarks = (bmPosts ?? []).map((row) =>
      normalizePostRow(
        row as unknown as RawPostRow,
        currentUserId,
        bookmarkedSet
      )
    );
  }

  const [initialPosts, initialRetweetedPosts, initialBookmarkedPosts] =
    await Promise.all([
      attachQuotedPosts(supabase, normalizedPosts, currentUserId),
      attachQuotedPosts(supabase, normalizedRetweets, currentUserId),
      attachQuotedPosts(supabase, normalizedBookmarks, currentUserId),
    ]);

  const initialWallNotes = (rawWallNotes ?? []).map((row) =>
    normalizeWallNoteRow(row as unknown as RawWallNoteRow)
  );

  const initialAnonQuestions = (rawAnonQuestions ?? []).map((row) =>
    normalizeAnonQuestionRow(row as unknown as RawAnonQuestionRow)
  );

  const initialProfileCard = rawProfileCard
    ? normalizeProfileCardRow(rawProfileCard as unknown as RawProfileCardRow)
    : null;

  const followerProfiles = (rawFollowers ?? [])
    .map((row) => normalizeProfile((row as { follower?: unknown }).follower as never))
    .filter((p) => p.id.length > 0);

  const followingProfiles = (rawFollowing ?? [])
    .map((row) =>
      normalizeProfile((row as { following?: unknown }).following as never)
    )
    .filter((p) => p.id.length > 0);

  const isFollowingInitial = followingIds.includes(id);

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <ProfileClient
        profile={profile}
        initialPosts={initialPosts}
        initialRetweetedPosts={initialRetweetedPosts}
        initialBookmarkedPosts={initialBookmarkedPosts}
        initialWallNotes={initialWallNotes}
        initialAnonQuestions={initialAnonQuestions}
        initialProfileCard={initialProfileCard}
        initialTab={initialTab}
        followerProfiles={followerProfiles}
        followingProfiles={followingProfiles}
        isFollowingInitial={isFollowingInitial}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}
