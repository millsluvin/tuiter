import { Suspense } from "react";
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
import PostLoading from "@/app/post/[id]/loading";
import { AppShell } from "@/components/AppShell";
import { PostDetailClient } from "@/components/PostDetailClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

interface PostPageProps {
  params: Promise<{ id: string }>;
}

async function PostDetailLoader({ id }: { id: string }) {
  const supabase = await createClient();

  const [
    {
      currentProfile,
      members,
      followingIds,
      bookmarkedPostIds,
      unreadNotificationsCount,
    },
    { data: rawPost },
    { data: rawReplies },
  ] = await Promise.all([
    getShellContext(supabase),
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

  const initialPost = basePost.quoted_post_id
    ? ((await attachQuotedPosts(supabase, [basePost], currentUserId))[0] ??
      basePost)
    : basePost;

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
        initialPost={initialPost}
        initialReplies={initialReplies}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}

export default async function PostPage({ params }: PostPageProps) {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const { id } = await params;

  return (
    <Suspense fallback={<PostLoading />}>
      <PostDetailLoader id={id} />
    </Suspense>
  );
}
