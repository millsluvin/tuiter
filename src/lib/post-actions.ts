import type { SupabaseClient } from "@supabase/supabase-js";
import { triggerPushEvent } from "@/lib/push-client";
import { extractStoragePath } from "@/lib/utils";
import {
  POST_SELECT_FIELDS,
  PROFILE_SELECT_FIELDS,
  normalizePostRow,
  normalizeQuotedPost,
  type LikeRecord,
  type PostWithMeta,
  type QuotedPostSummary,
  type RawPostRow,
  type RawQuotedPostRow,
  type RetweetRecord,
  type SalseoRecord,
} from "@/types/database";

type ReactionTable = "likes" | "retweets" | "salseo_reactions";
type ReactionRow = { id: string; post_id: string; user_id: string };

async function performToggleReaction(
  supabase: SupabaseClient,
  table: ReactionTable,
  postId: string,
  userId: string,
  existing: ReactionRow | undefined
): Promise<{ data?: ReactionRow; error: Error | null }> {
  if (existing && !existing.id.startsWith("temp-")) {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("id", existing.id)
      .eq("user_id", userId);
    return { error: error ? new Error(error.message) : null };
  }

  if (existing) {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    return { error: error ? new Error(error.message) : null };
  }

  const { data, error } = await supabase
    .from(table)
    .insert({ post_id: postId, user_id: userId })
    .select("id, post_id, user_id")
    .single();

  if (error) {
    return { error: new Error(error.message) };
  }

  const pushType =
    table === "likes"
      ? "like"
      : table === "retweets"
        ? "retweet"
        : "salseo";
  triggerPushEvent({ type: pushType, postId });

  return { data: data as ReactionRow, error: null };
}

export function performToggleLike(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  existingLike: LikeRecord | undefined
) {
  return performToggleReaction(supabase, "likes", postId, userId, existingLike);
}

export function performToggleRetweet(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  existingRetweet: RetweetRecord | undefined
) {
  return performToggleReaction(
    supabase,
    "retweets",
    postId,
    userId,
    existingRetweet
  );
}

export function performToggleSalseo(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  existingSalseo: SalseoRecord | undefined
) {
  return performToggleReaction(
    supabase,
    "salseo_reactions",
    postId,
    userId,
    existingSalseo
  );
}

export async function performToggleBookmark(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  isCurrentlyBookmarked: boolean
): Promise<{ error: Error | null }> {
  if (isCurrentlyBookmarked) {
    const { error } = await supabase
      .from("bookmarks")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    return { error: error ? new Error(error.message) : null };
  }

  const { error } = await supabase
    .from("bookmarks")
    .insert({ post_id: postId, user_id: userId });

  return { error: error ? new Error(error.message) : null };
}

export async function performEditPost(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  newContent: string
): Promise<{ editedAt?: string; error: Error | null }> {
  const editedAt = new Date().toISOString();
  const { error } = await supabase
    .from("posts")
    .update({ content: newContent.trim(), edited_at: editedAt })
    .eq("id", postId)
    .eq("user_id", userId);

  if (error) {
    return { error: new Error(error.message) };
  }

  return { editedAt, error: null };
}

export async function performTogglePinPost(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  currentlyPinned: boolean
): Promise<{ nextPinnedId: string | null; error: Error | null }> {
  const nextPinnedId = currentlyPinned ? null : postId;
  const { error } = await supabase
    .from("profiles")
    .update({
      pinned_post_id: nextPinnedId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) {
    return { nextPinnedId: null, error: new Error(error.message) };
  }

  return { nextPinnedId, error: null };
}

export async function performToggleFollow(
  supabase: SupabaseClient,
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<{ error: Error | null }> {
  if (currentlyFollowing) {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", followerId)
      .eq("following_id", followingId);
    return { error: error ? new Error(error.message) : null };
  }

  const { error } = await supabase
    .from("follows")
    .insert({ follower_id: followerId, following_id: followingId });
  if (!error) {
    triggerPushEvent({ type: "follow", targetUserId: followingId });
  }
  return { error: error ? new Error(error.message) : null };
}

export async function performDeletePost(
  supabase: SupabaseClient,
  post: Pick<PostWithMeta, "id" | "user_id" | "image_url">,
  fallbackUserId?: string | null
): Promise<{ error: Error | null }> {
  const ownerId = post.user_id || fallbackUserId;
  if (!ownerId) {
    return { error: new Error("Usuario no autorizado para borrar este post.") };
  }

  const { error } = await supabase
    .from("posts")
    .delete()
    .eq("id", post.id)
    .eq("user_id", ownerId);

  if (error) {
    return { error: new Error(error.message) };
  }

  if (post.image_url) {
    const storagePath = extractStoragePath(post.image_url);
    if (storagePath) {
      await supabase.storage.from("post-images").remove([storagePath]);
    }
  }

  return { error: null };
}

function addReactionItem<T extends ReactionRow>(list: T[], item: T): T[] {
  const filtered = list.filter(
    (entry) => entry.id !== item.id && entry.user_id !== item.user_id
  );
  return [...filtered, item];
}

function removeReactionItem<T extends ReactionRow>(
  list: T[],
  criteria: { id?: string; user_id?: string }
): T[] {
  return list.filter((entry) => {
    if (criteria.id && entry.id === criteria.id) return false;
    if (criteria.user_id && entry.user_id === criteria.user_id) return false;
    return true;
  });
}

export function addLikeToPost(
  post: PostWithMeta,
  like: LikeRecord
): PostWithMeta {
  return { ...post, likes: addReactionItem(post.likes, like) };
}

export function removeLikeFromPost(
  post: PostWithMeta,
  criteria: { id?: string; user_id?: string }
): PostWithMeta {
  return { ...post, likes: removeReactionItem(post.likes, criteria) };
}

export function addRetweetToPost(
  post: PostWithMeta,
  retweet: RetweetRecord
): PostWithMeta {
  return { ...post, retweets: addReactionItem(post.retweets, retweet) };
}

export function removeRetweetFromPost(
  post: PostWithMeta,
  criteria: { id?: string; user_id?: string }
): PostWithMeta {
  return { ...post, retweets: removeReactionItem(post.retweets, criteria) };
}

export function addSalseoToPost(
  post: PostWithMeta,
  salseo: SalseoRecord
): PostWithMeta {
  return {
    ...post,
    salseo_reactions: addReactionItem(post.salseo_reactions, salseo),
  };
}

export function removeSalseoFromPost(
  post: PostWithMeta,
  criteria: { id?: string; user_id?: string }
): PostWithMeta {
  return {
    ...post,
    salseo_reactions: removeReactionItem(post.salseo_reactions, criteria),
  };
}

export async function attachQuotedPosts(
  supabase: SupabaseClient,
  posts: PostWithMeta[],
  currentUserId: string | null = null
): Promise<PostWithMeta[]> {
  const quotedIds = Array.from(
    new Set(
      posts
        .map((post) => post.quoted_post_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );

  if (quotedIds.length === 0) {
    return posts;
  }

  const { data: quotedRows } = await supabase
    .from("posts")
    .select(
      `
      id,
      user_id,
      content,
      image_url,
      edited_at,
      is_anonymous,
      created_at,
      profiles:profiles!user_id (
        ${PROFILE_SELECT_FIELDS}
      )
    `
    )
    .in("id", quotedIds);

  const quotedMap = new Map<string, QuotedPostSummary>();
  for (const row of quotedRows ?? []) {
    const normalized = normalizeQuotedPost(
      row as unknown as RawQuotedPostRow,
      currentUserId
    );
    quotedMap.set(normalized.id, normalized);
  }

  return posts.map((post) => {
    if (!post.quoted_post_id) return post;
    return {
      ...post,
      quoted_post: quotedMap.get(post.quoted_post_id) ?? null,
    };
  });
}

export async function fetchHydratedPostById(
  supabase: SupabaseClient,
  postId: string,
  currentUserId: string | null = null,
  bookmarkedIds?: Set<string>
): Promise<PostWithMeta | null> {
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT_FIELDS)
    .eq("id", postId)
    .maybeSingle();

  if (!data) return null;

  const basePost = normalizePostRow(
    data as unknown as RawPostRow,
    currentUserId,
    bookmarkedIds
  );

  const [hydrated] = await attachQuotedPosts(
    supabase,
    [basePost],
    currentUserId
  );
  return hydrated ?? basePost;
}
