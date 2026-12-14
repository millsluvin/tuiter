export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string;
  mood_emoji: string;
  mood_text: string;
  pinned_post_id: string | null;
  created_at: string;
  updated_at?: string;
}

export const ANONYMOUS_PROFILE: Profile = {
  id: "anonymous",
  username: "anonimo",
  display_name: "Confesión anónima",
  avatar_url: null,
  bio: "",
  mood_emoji: "",
  mood_text: "",
  pinned_post_id: null,
  created_at: "",
};

export interface LikeRecord {
  id: string;
  post_id: string;
  user_id: string;
}

export interface RetweetRecord {
  id: string;
  post_id: string;
  user_id: string;
}

export interface SalseoRecord {
  id: string;
  post_id: string;
  user_id: string;
}

export interface QuotedPostSummary {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  edited_at: string | null;
  is_anonymous: boolean;
  author: Profile;
}

export interface PostWithMeta {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  edited_at: string | null;
  is_anonymous: boolean;
  is_owner: boolean;
  quoted_post_id: string | null;
  quoted_post: QuotedPostSummary | null;
  author: Profile;
  likes: LikeRecord[];
  retweets: RetweetRecord[];
  salseo_reactions: SalseoRecord[];
  reply_count: number;
  is_bookmarked: boolean;
}

export interface ReplyWithAuthor {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: Profile;
}

export interface WallNoteWithAuthor {
  id: string;
  profile_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: Profile;
}

export type NotificationType =
  | "like"
  | "reply"
  | "retweet"
  | "quote"
  | "follow"
  | "eyes"
  | "wall_note";

export interface NotificationWithActor {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  is_read: boolean;
  created_at: string;
  actor: Profile;
  post_snippet: string | null;
}

export const PROFILE_SELECT_FIELDS = `
  id,
  username,
  display_name,
  avatar_url,
  bio,
  mood_emoji,
  mood_text,
  pinned_post_id,
  created_at
`;

export const POST_SELECT_FIELDS = `
  id,
  user_id,
  content,
  image_url,
  edited_at,
  quoted_post_id,
  is_anonymous,
  created_at,
  profiles:profiles!user_id (
    ${PROFILE_SELECT_FIELDS}
  ),
  likes (
    id,
    post_id,
    user_id
  ),
  retweets (
    id,
    post_id,
    user_id
  ),
  salseo_reactions (
    id,
    post_id,
    user_id
  ),
  replies (count)
`;

export const REPLY_SELECT_FIELDS = `
  id,
  post_id,
  user_id,
  content,
  created_at,
  profiles (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const WALL_NOTE_SELECT_FIELDS = `
  id,
  profile_id,
  author_id,
  content,
  created_at,
  author:profiles!author_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const NOTIFICATION_SELECT_FIELDS = `
  id,
  user_id,
  actor_id,
  type,
  post_id,
  is_read,
  created_at,
  actor:profiles!actor_id (
    ${PROFILE_SELECT_FIELDS}
  ),
  post:posts (
    id,
    content,
    image_url
  )
`;

interface RawProfileInput {
  id?: unknown;
  username?: unknown;
  display_name?: unknown;
  avatar_url?: unknown;
  bio?: unknown;
  mood_emoji?: unknown;
  mood_text?: unknown;
  pinned_post_id?: unknown;
  created_at?: unknown;
}

interface RawReactionInput {
  id?: unknown;
  post_id?: unknown;
  user_id?: unknown;
}

interface RawCountInput {
  count?: unknown;
}

export interface RawPostRow {
  id: string;
  user_id: string;
  content: string | null;
  image_url: string | null;
  edited_at?: string | null;
  quoted_post_id?: string | null;
  is_anonymous?: boolean | null;
  created_at: string;
  profiles: RawProfileInput | RawProfileInput[] | null;
  likes?: RawReactionInput[] | null;
  retweets?: RawReactionInput[] | null;
  salseo_reactions?: RawReactionInput[] | null;
  replies?: RawCountInput[] | null;
}

export interface RawQuotedPostRow {
  id: string;
  user_id: string;
  content: string | null;
  image_url: string | null;
  edited_at?: string | null;
  is_anonymous?: boolean | null;
  created_at: string;
  profiles: RawProfileInput | RawProfileInput[] | null;
}

export interface RawReplyRow {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles: RawProfileInput | RawProfileInput[] | null;
}

export interface RawWallNoteRow {
  id: string;
  profile_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
}

export interface RawNotificationRow {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  is_read: boolean;
  created_at: string;
  actor: RawProfileInput | RawProfileInput[] | null;
  post?:
    | { id?: unknown; content?: unknown; image_url?: unknown }
    | Array<{ id?: unknown; content?: unknown; image_url?: unknown }>
    | null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeReactionList<T extends { id: string; post_id: string; user_id: string }>(
  rawList: RawReactionInput[] | null | undefined
): T[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter(
      (item): item is T =>
        typeof item?.id === "string" &&
        typeof item?.post_id === "string" &&
        typeof item?.user_id === "string"
    )
    .map(
      (item) =>
        ({
          id: item.id,
          post_id: item.post_id,
          user_id: item.user_id,
        }) as T
    );
}

export function normalizeProfile(
  raw: RawProfileInput | RawProfileInput[] | null | undefined,
  fallbackId = ""
): Profile {
  const item = Array.isArray(raw) ? raw[0] : raw;
  const id = asString(item?.id, fallbackId);
  const username = asString(item?.username, "usuario");

  return {
    id,
    username,
    display_name: asNullableString(item?.display_name),
    avatar_url: asNullableString(item?.avatar_url),
    bio: asString(item?.bio, ""),
    mood_emoji: asString(item?.mood_emoji, ""),
    mood_text: asString(item?.mood_text, ""),
    pinned_post_id: asNullableString(item?.pinned_post_id),
    created_at: asString(item?.created_at, new Date().toISOString()),
  };
}

export function normalizeQuotedPost(
  row: RawQuotedPostRow,
  currentUserId: string | null = null
): QuotedPostSummary {
  const isAnonymous = Boolean(row.is_anonymous);
  const isOwner = currentUserId !== null && row.user_id === currentUserId;

  return {
    id: row.id,
    user_id: isAnonymous && !isOwner ? "" : row.user_id,
    content: row.content ?? "",
    image_url: row.image_url ?? null,
    created_at: row.created_at,
    edited_at: row.edited_at ?? null,
    is_anonymous: isAnonymous,
    author: isAnonymous
      ? ANONYMOUS_PROFILE
      : normalizeProfile(row.profiles, row.user_id),
  };
}

export function normalizePostRow(
  row: RawPostRow,
  currentUserId: string | null = null,
  bookmarkedIds?: Set<string>
): PostWithMeta {
  const likes = normalizeReactionList<LikeRecord>(row.likes);
  const retweets = normalizeReactionList<RetweetRecord>(row.retweets);
  const salseoReactions = normalizeReactionList<SalseoRecord>(
    row.salseo_reactions
  );

  const countEntry = Array.isArray(row.replies) ? row.replies[0] : undefined;
  const replyCount =
    typeof countEntry?.count === "number" ? countEntry.count : 0;

  const isAnonymous = Boolean(row.is_anonymous);
  const isOwner = currentUserId !== null && row.user_id === currentUserId;

  return {
    id: row.id,
    // Enmascarar user_id y perfil real en confesiones anónimas para no filtrar al autor
    user_id: isAnonymous && !isOwner ? "" : row.user_id,
    content: row.content ?? "",
    image_url: row.image_url ?? null,
    created_at: row.created_at,
    edited_at: row.edited_at ?? null,
    is_anonymous: isAnonymous,
    is_owner: isOwner,
    quoted_post_id: row.quoted_post_id ?? null,
    quoted_post: null,
    author: isAnonymous
      ? ANONYMOUS_PROFILE
      : normalizeProfile(row.profiles, row.user_id),
    likes,
    retweets,
    salseo_reactions: salseoReactions,
    reply_count: replyCount,
    is_bookmarked: bookmarkedIds ? bookmarkedIds.has(row.id) : false,
  };
}

export function normalizeReplyRow(row: RawReplyRow): ReplyWithAuthor {
  return {
    id: row.id,
    post_id: row.post_id,
    user_id: row.user_id,
    content: row.content,
    created_at: row.created_at,
    author: normalizeProfile(row.profiles, row.user_id),
  };
}

export function normalizeWallNoteRow(row: RawWallNoteRow): WallNoteWithAuthor {
  return {
    id: row.id,
    profile_id: row.profile_id,
    author_id: row.author_id,
    content: row.content,
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.author_id),
  };
}

export function normalizeNotificationRow(
  row: RawNotificationRow
): NotificationWithActor {
  const postObj = Array.isArray(row.post) ? row.post[0] : row.post;
  const rawContent = asString(postObj?.content, "").trim();
  const hasImage = asNullableString(postObj?.image_url) !== null;

  let postSnippet: string | null = null;
  if (rawContent.length > 0) {
    postSnippet =
      rawContent.length > 90 ? `${rawContent.slice(0, 90)}…` : rawContent;
  } else if (hasImage) {
    postSnippet = "[Imagen]";
  }

  return {
    id: row.id,
    user_id: row.user_id,
    actor_id: row.actor_id,
    type: row.type,
    post_id: row.post_id ?? null,
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
    actor: normalizeProfile(row.actor, row.actor_id),
    post_snippet: postSnippet,
  };
}
