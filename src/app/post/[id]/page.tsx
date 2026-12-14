import { notFound } from "next/navigation";
import { getShellContext } from "@/lib/data";
import { attachQuotedPosts } from "@/lib/post-actions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  POST_SELECT_FIELDS,
  REPLY_SELECT_FIELDS,
  normalizePostRow,
  normalizeReplyRow,
  type RawPostRow,
  type RawReplyRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { PostDetailClient } from "@/components/PostDetailClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

interface PostPageProps {
  params: Promise<{ id: string }>;
}

export default async function PostPage({ params }: PostPageProps) {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const { id } = await params;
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

  const [{ data: rawPost }, { data: rawReplies }] = await Promise.all([
    supabase
      .from("posts")
      .select(POST_SELECT_FIELDS)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("replies")
      .select(REPLY_SELECT_FIELDS)
      .eq("post_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (!rawPost) {
    notFound();
  }

  const currentUserId = currentProfile?.id ?? null;
  const bookmarkedSet = new Set(bookmarkedPostIds);
  const basePost = normalizePostRow(
    rawPost as unknown as RawPostRow,
    currentUserId,
    bookmarkedSet
  );
  const [initialPost] = await attachQuotedPosts(
    supabase,
    [basePost],
    currentUserId
  );

  const initialReplies = (rawReplies ?? []).map((row) =>
    normalizeReplyRow(row as unknown as RawReplyRow)
  );

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <PostDetailClient
        initialPost={initialPost ?? basePost}
        initialReplies={initialReplies}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}
