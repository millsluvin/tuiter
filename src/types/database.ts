export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string;
  mood_emoji: string;
  mood_text: string;
  banner_color: string;
  avatar_is_custom: boolean;
  pinned_post_id: string | null;
  notify_followed_posts: boolean;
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
  banner_color: "blue",
  avatar_is_custom: false,
  pinned_post_id: null,
  notify_followed_posts: false,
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
  parent_id: string | null;
  content: string;
  created_at: string;
  author: Profile;
}

export type WallNoteColor =
  | "default"
  | "yellow"
  | "pink"
  | "blue"
  | "green"
  | "purple"
  | "orange";

export interface WallNoteWithAuthor {
  id: string;
  profile_id: string;
  author_id: string;
  content: string;
  bg_color: WallNoteColor;
  created_at: string;
  author: Profile;
}

export interface AnonymousQuestion {
  id: string;
  profile_id: string;
  question: string;
  answer: string | null;
  is_published: boolean;
  answered_at: string | null;
  created_at: string;
}

export type ProfileCardBgColor =
  | "obsidian"
  | "midnight"
  | "amethyst"
  | "rosewood"
  | "emerald"
  | "amber"
  | "crimson"
  | "slate";

export interface ProfileCardData {
  profile_id: string;
  favorite_song: string;
  favorite_food: string;
  favorite_media: string;
  fun_fact: string;
  likes_freeform: string;
  images: string[];
  bg_color: ProfileCardBgColor;
  updated_at: string;
}

export type ChatReactionEmoji = "❤️" | "😂" | "👀" | "🔥" | "👍";

export interface ChatReactionRecord {
  id: string;
  message_id: string;
  user_id: string;
  emoji: ChatReactionEmoji;
}

export interface ChatReplySummary {
  id: string;
  content: string;
  author: Profile;
}

export interface ChatPollVoteRecord {
  id: string;
  poll_id: string;
  user_id: string;
  option_index: number;
}

export interface ChatPollData {
  id: string;
  message_id: string;
  question: string;
  options: string[];
  created_at: string;
  votes: ChatPollVoteRecord[];
}

export interface ChatMessageWithMeta {
  id: string;
  user_id: string;
  content: string;
  reply_to_id: string | null;
  reply_to: ChatReplySummary | null;
  poll: ChatPollData | null;
  created_at: string;
  author: Profile;
  reactions: ChatReactionRecord[];
}

export interface DmMessageWithSender {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender: Profile;
}

export interface DmConversationWithMeta {
  id: string;
  participant_a: string;
  participant_b: string;
  other_participant: Profile;
  last_message: {
    id: string;
    sender_id: string;
    content: string;
    created_at: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface RealMomentReaction {
  id: string;
  moment_id: string;
  user_id: string;
  emoji: string;
  realmoji_url: string | null;
  created_at: string;
  user: Profile;
}

export interface RealMomentComment {
  id: string;
  moment_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: Profile;
}

export interface RealMomentWithMeta {
  id: string;
  user_id: string;
  moment_date: string;
  prompt_text: string;
  back_image_url: string;
  front_image_url: string;
  caption: string;
  location: string;
  is_late: boolean;
  late_minutes: number;
  created_at: string;
  author: Profile;
  reactions: RealMomentReaction[];
  comments: RealMomentComment[];
}

export type NotificationType =
  | "like"
  | "reply"
  | "retweet"
  | "quote"
  | "follow"
  | "eyes"
  | "wall_note"
  | "mention"
  | "anon_question"
  | "new_post"
  | "group_invite";

export type ChatGroupColor =
  | "blue"
  | "purple"
  | "emerald"
  | "rose"
  | "amber"
  | "cyan"
  | "crimson"
  | "slate";

export type ChatGroupMemberRole = "owner" | "member";
export type ChatGroupInviteStatus = "pending" | "accepted" | "declined";

export interface ChatGroupSummary {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: ChatGroupColor;
  is_private: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChatGroupMemberWithProfile {
  id: string;
  group_id: string;
  user_id: string;
  role: ChatGroupMemberRole;
  joined_at: string;
  profile: Profile;
}

export interface ChatGroupWithMeta extends ChatGroupSummary {
  member_count: number;
  is_member: boolean;
  my_role: ChatGroupMemberRole | null;
  members: ChatGroupMemberWithProfile[];
  last_message: {
    id: string;
    user_id: string;
    content: string;
    created_at: string;
    sender_name: string;
  } | null;
}

export interface ChatGroupReplySummary {
  id: string;
  content: string;
  author: Profile;
}

export interface ChatGroupMessageWithMeta {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  reply_to_id: string | null;
  reply_to: ChatGroupReplySummary | null;
  created_at: string;
  author: Profile;
}

export interface ChatGroupInviteWithMeta {
  id: string;
  group_id: string;
  inviter_id: string;
  invitee_id: string;
  status: ChatGroupInviteStatus;
  created_at: string;
  responded_at: string | null;
  group: ChatGroupSummary | null;
  inviter: Profile;
}

export interface NotificationGroupInviteSummary {
  id: string;
  status: ChatGroupInviteStatus;
}

export interface NotificationWithActor {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  post_id: string | null;
  group_id: string | null;
  invite_id: string | null;
  is_read: boolean;
  created_at: string;
  actor: Profile | null;
  post_snippet: string | null;
  group: ChatGroupSummary | null;
  group_invite: NotificationGroupInviteSummary | null;
}

export const PROFILE_SELECT_FIELDS = `
  id,
  username,
  display_name,
  avatar_url,
  bio,
  mood_emoji,
  mood_text,
  banner_color,
  avatar_is_custom,
  pinned_post_id,
  notify_followed_posts,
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
  parent_id,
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
  bg_color,
  created_at,
  author:profiles!author_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const ANON_QUESTION_SELECT_FIELDS = `
  id,
  profile_id,
  question,
  answer,
  is_published,
  answered_at,
  created_at
`;

export const PROFILE_CARD_SELECT_FIELDS = `
  profile_id,
  favorite_song,
  favorite_food,
  favorite_media,
  fun_fact,
  likes_freeform,
  images,
  bg_color,
  updated_at
`;

export const NOTIFICATION_SELECT_FIELDS = `
  id,
  user_id,
  actor_id,
  type,
  post_id,
  group_id,
  invite_id,
  is_read,
  created_at,
  actor:profiles!actor_id (
    ${PROFILE_SELECT_FIELDS}
  ),
  post:posts (
    id,
    content,
    image_url
  ),
  group:chat_groups!group_id (
    id,
    name,
    description,
    emoji,
    color,
    is_private,
    created_by,
    created_at,
    updated_at
  ),
  group_invite:chat_group_invites!invite_id (
    id,
    status
  )
`;

export const CHAT_GROUP_SELECT_FIELDS = `
  id,
  name,
  description,
  emoji,
  color,
  is_private,
  created_by,
  created_at,
  updated_at,
  members:chat_group_members (
    id,
    group_id,
    user_id,
    role,
    joined_at,
    profile:profiles!user_id (
      ${PROFILE_SELECT_FIELDS}
    )
  )
`;

export const CHAT_GROUP_MESSAGE_SELECT_FIELDS = `
  id,
  group_id,
  user_id,
  content,
  reply_to_id,
  created_at,
  author:profiles!user_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const CHAT_GROUP_INVITE_SELECT_FIELDS = `
  id,
  group_id,
  inviter_id,
  invitee_id,
  status,
  created_at,
  responded_at,
  group:chat_groups!group_id (
    id,
    name,
    description,
    emoji,
    color,
    is_private,
    created_by,
    created_at,
    updated_at
  ),
  inviter:profiles!inviter_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const CHAT_MESSAGE_SELECT_FIELDS = `
  id,
  user_id,
  content,
  reply_to_id,
  created_at,
  author:profiles!user_id (
    ${PROFILE_SELECT_FIELDS}
  ),
  reactions:chat_message_reactions (
    id,
    message_id,
    user_id,
    emoji
  ),
  poll:chat_polls (
    id,
    message_id,
    question,
    options,
    created_at,
    votes:chat_poll_votes (
      id,
      poll_id,
      user_id,
      option_index
    )
  )
`;

export const DM_CONVERSATION_SELECT_FIELDS = `
  id,
  participant_a,
  participant_b,
  created_at,
  updated_at,
  profile_a:profiles!participant_a (
    ${PROFILE_SELECT_FIELDS}
  ),
  profile_b:profiles!participant_b (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const DM_MESSAGE_SELECT_FIELDS = `
  id,
  conversation_id,
  sender_id,
  content,
  created_at,
  sender:profiles!sender_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const REAL_MOMENT_COMMENT_SELECT_FIELDS = `
  id,
  moment_id,
  user_id,
  content,
  created_at,
  author:profiles!user_id (
    ${PROFILE_SELECT_FIELDS}
  )
`;

export const REAL_MOMENT_SELECT_FIELDS = `
  id,
  user_id,
  moment_date,
  prompt_text,
  back_image_url,
  front_image_url,
  caption,
  location,
  is_late,
  late_minutes,
  created_at,
  author:profiles!user_id (
    ${PROFILE_SELECT_FIELDS}
  ),
  reactions:real_moment_reactions (
    id,
    moment_id,
    user_id,
    emoji,
    realmoji_url,
    created_at,
    user:profiles!user_id (
      ${PROFILE_SELECT_FIELDS}
    )
  ),
  comments:real_moment_comments (
    ${REAL_MOMENT_COMMENT_SELECT_FIELDS}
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
  banner_color?: unknown;
  avatar_is_custom?: unknown;
  pinned_post_id?: unknown;
  notify_followed_posts?: unknown;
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
  parent_id?: string | null;
  content: string;
  created_at: string;
  profiles: RawProfileInput | RawProfileInput[] | null;
}

export interface RawWallNoteRow {
  id: string;
  profile_id: string;
  author_id: string;
  content: string;
  bg_color?: string | null;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
}

export interface RawAnonQuestionRow {
  id: string;
  profile_id: string;
  question: string;
  answer: string | null;
  is_published: boolean;
  answered_at: string | null;
  created_at: string;
}

export interface RawProfileCardRow {
  profile_id: string;
  favorite_song?: string | null;
  favorite_food?: string | null;
  favorite_media?: string | null;
  fun_fact?: string | null;
  likes_freeform?: string | null;
  images?: unknown;
  bg_color?: string | null;
  updated_at?: string | null;
}

export interface RawChatGroupInput {
  id?: unknown;
  name?: unknown;
  description?: unknown;
  emoji?: unknown;
  color?: unknown;
  is_private?: unknown;
  created_by?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface RawChatGroupMemberInput {
  id?: unknown;
  group_id?: unknown;
  user_id?: unknown;
  role?: unknown;
  joined_at?: unknown;
  profile?: RawProfileInput | RawProfileInput[] | null;
}

export interface RawChatGroupRow {
  id: string;
  name: string;
  description?: string | null;
  emoji?: string | null;
  color?: string | null;
  is_private?: boolean | null;
  created_by: string;
  created_at: string;
  updated_at?: string | null;
  members?: RawChatGroupMemberInput[] | null;
}

export interface RawChatGroupMessageRow {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  reply_to_id?: string | null;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
}

export interface RawChatGroupInviteRow {
  id: string;
  group_id: string;
  inviter_id: string;
  invitee_id: string;
  status: string;
  created_at: string;
  responded_at?: string | null;
  group?: RawChatGroupInput | RawChatGroupInput[] | null;
  inviter: RawProfileInput | RawProfileInput[] | null;
}

export interface RawNotificationRow {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  post_id: string | null;
  group_id?: string | null;
  invite_id?: string | null;
  is_read: boolean;
  created_at: string;
  actor: RawProfileInput | RawProfileInput[] | null;
  post?:
    | { id?: unknown; content?: unknown; image_url?: unknown }
    | Array<{ id?: unknown; content?: unknown; image_url?: unknown }>
    | null;
  group?: RawChatGroupInput | RawChatGroupInput[] | null;
  group_invite?:
    | { id?: unknown; status?: unknown }
    | Array<{ id?: unknown; status?: unknown }>
    | null;
}

export interface RawChatReactionInput {
  id?: unknown;
  message_id?: unknown;
  user_id?: unknown;
  emoji?: unknown;
}

export interface RawChatPollVoteInput {
  id?: unknown;
  poll_id?: unknown;
  user_id?: unknown;
  option_index?: unknown;
}

export interface RawChatPollInput {
  id?: unknown;
  message_id?: unknown;
  question?: unknown;
  options?: unknown;
  created_at?: unknown;
  votes?: RawChatPollVoteInput[] | null;
}

export interface RawChatMessageRow {
  id: string;
  user_id: string;
  content: string;
  reply_to_id?: string | null;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
  reactions?: RawChatReactionInput[] | null;
  poll?: RawChatPollInput | RawChatPollInput[] | null;
}

export interface RawDmMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender: RawProfileInput | RawProfileInput[] | null;
}

export interface RawDmConversationRow {
  id: string;
  participant_a: string;
  participant_b: string;
  created_at: string;
  updated_at: string;
  profile_a: RawProfileInput | RawProfileInput[] | null;
  profile_b: RawProfileInput | RawProfileInput[] | null;
}

export interface RawRealMomentReactionInput {
  id?: unknown;
  moment_id?: unknown;
  user_id?: unknown;
  emoji?: unknown;
  realmoji_url?: unknown;
  created_at?: unknown;
  user?: RawProfileInput | RawProfileInput[] | null;
}

export interface RawRealMomentCommentRow {
  id: string;
  moment_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
}

export interface RawRealMomentRow {
  id: string;
  user_id: string;
  moment_date: string;
  prompt_text?: string | null;
  back_image_url: string;
  front_image_url: string;
  caption?: string | null;
  location?: string | null;
  is_late?: boolean | null;
  late_minutes?: number | null;
  created_at: string;
  author: RawProfileInput | RawProfileInput[] | null;
  reactions?: RawRealMomentReactionInput[] | null;
  comments?: RawRealMomentCommentRow[] | null;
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
    banner_color: asString(item?.banner_color, "blue") || "blue",
    avatar_is_custom: Boolean(item?.avatar_is_custom),
    pinned_post_id: asNullableString(item?.pinned_post_id),
    notify_followed_posts:
      typeof item?.notify_followed_posts === "boolean"
        ? item.notify_followed_posts
        : true,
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
    parent_id: row.parent_id ?? null,
    content: row.content,
    created_at: row.created_at,
    author: normalizeProfile(row.profiles, row.user_id),
  };
}

const VALID_WALL_COLORS: Set<WallNoteColor> = new Set([
  "default",
  "yellow",
  "pink",
  "blue",
  "green",
  "purple",
  "orange",
]);

function normalizeWallColor(value: string | null | undefined): WallNoteColor {
  if (value && VALID_WALL_COLORS.has(value as WallNoteColor)) {
    return value as WallNoteColor;
  }
  return "default";
}

export function normalizeWallNoteRow(row: RawWallNoteRow): WallNoteWithAuthor {
  return {
    id: row.id,
    profile_id: row.profile_id,
    author_id: row.author_id,
    content: row.content,
    bg_color: normalizeWallColor(row.bg_color),
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.author_id),
  };
}

export function normalizeAnonQuestionRow(
  row: RawAnonQuestionRow
): AnonymousQuestion {
  return {
    id: row.id,
    profile_id: row.profile_id,
    question: row.question,
    answer: row.answer ?? null,
    is_published: Boolean(row.is_published),
    answered_at: row.answered_at ?? null,
    created_at: row.created_at,
  };
}

const VALID_PROFILE_CARD_COLORS: Set<ProfileCardBgColor> = new Set([
  "obsidian",
  "midnight",
  "amethyst",
  "rosewood",
  "emerald",
  "amber",
  "crimson",
  "slate",
]);

function normalizeProfileCardBgColor(
  value: string | null | undefined
): ProfileCardBgColor {
  if (value && VALID_PROFILE_CARD_COLORS.has(value as ProfileCardBgColor)) {
    return value as ProfileCardBgColor;
  }
  return "obsidian";
}

export function normalizeProfileCardRow(
  row: RawProfileCardRow
): ProfileCardData {
  const imagesRaw = Array.isArray(row.images) ? row.images : [];
  const images = imagesRaw
    .filter((img): img is string => typeof img === "string" && img.length > 0)
    .slice(0, 3);

  return {
    profile_id: row.profile_id,
    favorite_song: asString(row.favorite_song, ""),
    favorite_food: asString(row.favorite_food, ""),
    favorite_media: asString(row.favorite_media, ""),
    fun_fact: asString(row.fun_fact, ""),
    likes_freeform: asString(row.likes_freeform, ""),
    images,
    bg_color: normalizeProfileCardBgColor(row.bg_color),
    updated_at: asString(row.updated_at, new Date().toISOString()),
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

  const actorObj = Array.isArray(row.actor) ? row.actor[0] : row.actor;
  const hasActor = Boolean(row.actor_id) && Boolean(actorObj);

  const groupObj = Array.isArray(row.group) ? row.group[0] : row.group;
  const inviteObj = Array.isArray(row.group_invite)
    ? row.group_invite[0]
    : row.group_invite;

  const inviteStatusRaw = asString(inviteObj?.status, "pending");
  const normalizedInviteStatus: ChatGroupInviteStatus =
    inviteStatusRaw === "accepted" || inviteStatusRaw === "declined"
      ? inviteStatusRaw
      : "pending";

  return {
    id: row.id,
    user_id: row.user_id,
    actor_id: row.actor_id ?? null,
    type: row.type,
    post_id: row.post_id ?? null,
    group_id: row.group_id ?? null,
    invite_id: row.invite_id ?? null,
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
    actor: hasActor
      ? normalizeProfile(actorObj, row.actor_id ?? "")
      : null,
    post_snippet: postSnippet,
    group:
      groupObj && typeof groupObj.id === "string"
        ? normalizeChatGroupSummary(groupObj)
        : null,
    group_invite:
      inviteObj && typeof inviteObj.id === "string"
        ? {
            id: inviteObj.id,
            status: normalizedInviteStatus,
          }
        : null,
  };
}

const VALID_CHAT_EMOJIS: Set<ChatReactionEmoji> = new Set([
  "❤️",
  "😂",
  "👀",
  "🔥",
  "👍",
]);

export function normalizeChatPollRow(
  raw: RawChatPollInput | RawChatPollInput[] | null | undefined
): ChatPollData | null {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item.id !== "string" || typeof item.message_id !== "string") {
    return null;
  }

  const options = Array.isArray(item.options)
    ? item.options
        .filter((opt): opt is string => typeof opt === "string" && opt.trim().length > 0)
        .slice(0, 4)
    : [];

  if (options.length < 2) return null;

  const rawVotes = Array.isArray(item.votes) ? item.votes : [];
  const votes: ChatPollVoteRecord[] = rawVotes
    .filter(
      (v): v is { id: string; poll_id: string; user_id: string; option_index: number } =>
        typeof v?.id === "string" &&
        typeof v?.poll_id === "string" &&
        typeof v?.user_id === "string" &&
        typeof v?.option_index === "number"
    )
    .map((v) => ({
      id: v.id,
      poll_id: v.poll_id,
      user_id: v.user_id,
      option_index: v.option_index,
    }));

  return {
    id: item.id,
    message_id: item.message_id,
    question: asString(item.question, ""),
    options,
    created_at: asString(item.created_at, new Date().toISOString()),
    votes,
  };
}

export function normalizeChatMessageRow(
  row: RawChatMessageRow
): ChatMessageWithMeta {
  const rawReactions = Array.isArray(row.reactions) ? row.reactions : [];
  const reactions: ChatReactionRecord[] = rawReactions
    .filter(
      (r): r is { id: string; message_id: string; user_id: string; emoji: ChatReactionEmoji } =>
        typeof r?.id === "string" &&
        typeof r?.message_id === "string" &&
        typeof r?.user_id === "string" &&
        typeof r?.emoji === "string" &&
        VALID_CHAT_EMOJIS.has(r.emoji as ChatReactionEmoji)
    )
    .map((r) => ({
      id: r.id,
      message_id: r.message_id,
      user_id: r.user_id,
      emoji: r.emoji,
    }));

  return {
    id: row.id,
    user_id: row.user_id,
    content: row.content,
    reply_to_id: row.reply_to_id ?? null,
    reply_to: null,
    poll: normalizeChatPollRow(row.poll),
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.user_id),
    reactions,
  };
}

export function normalizeDmMessageRow(row: RawDmMessageRow): DmMessageWithSender {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    content: row.content,
    created_at: row.created_at,
    sender: normalizeProfile(row.sender, row.sender_id),
  };
}

export function normalizeDmConversationRow(
  row: RawDmConversationRow,
  currentUserId: string,
  lastMessage: DmConversationWithMeta["last_message"] = null
): DmConversationWithMeta {
  const isParticipantA = row.participant_a === currentUserId;
  const otherParticipant = isParticipantA
    ? normalizeProfile(row.profile_b, row.participant_b)
    : normalizeProfile(row.profile_a, row.participant_a);

  return {
    id: row.id,
    participant_a: row.participant_a,
    participant_b: row.participant_b,
    other_participant: otherParticipant,
    last_message: lastMessage,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function normalizeRealMomentCommentRow(
  row: RawRealMomentCommentRow
): RealMomentComment {
  return {
    id: row.id,
    moment_id: row.moment_id,
    user_id: row.user_id,
    content: row.content,
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.user_id),
  };
}

export function normalizeRealMomentRow(
  row: RawRealMomentRow
): RealMomentWithMeta {
  const rawReactions = Array.isArray(row.reactions) ? row.reactions : [];
  const reactions: RealMomentReaction[] = rawReactions
    .filter(
      (r): r is RawRealMomentReactionInput & {
        id: string;
        moment_id: string;
        user_id: string;
      } =>
        typeof r?.id === "string" &&
        typeof r?.moment_id === "string" &&
        typeof r?.user_id === "string"
    )
    .map((r) => ({
      id: r.id,
      moment_id: r.moment_id,
      user_id: r.user_id,
      emoji: asString(r.emoji, "⚡"),
      realmoji_url: asNullableString(r.realmoji_url),
      created_at: asString(r.created_at, row.created_at),
      user: normalizeProfile(r.user, r.user_id),
    }));

  const rawComments = Array.isArray(row.comments) ? row.comments : [];
  const comments = rawComments
    .map(normalizeRealMomentCommentRow)
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

  return {
    id: row.id,
    user_id: row.user_id,
    moment_date: row.moment_date,
    prompt_text: asString(row.prompt_text, "Hora de compartir tu momento"),
    back_image_url: row.back_image_url,
    front_image_url: row.front_image_url,
    caption: asString(row.caption, ""),
    location: asString(row.location, ""),
    is_late: Boolean(row.is_late),
    late_minutes:
      typeof row.late_minutes === "number" ? row.late_minutes : 0,
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.user_id),
    reactions,
    comments,
  };
}

const VALID_GROUP_COLORS = new Set<ChatGroupColor>([
  "blue",
  "purple",
  "emerald",
  "rose",
  "amber",
  "cyan",
  "crimson",
  "slate",
]);

export function normalizeChatGroupColor(value: unknown): ChatGroupColor {
  if (typeof value === "string" && VALID_GROUP_COLORS.has(value as ChatGroupColor)) {
    return value as ChatGroupColor;
  }
  return "blue";
}

export function normalizeChatGroupSummary(
  raw: RawChatGroupInput
): ChatGroupSummary {
  const createdAt = asString(raw.created_at, new Date().toISOString());
  return {
    id: asString(raw.id, ""),
    name: asString(raw.name, "Grupo"),
    description: asString(raw.description, ""),
    emoji: asString(raw.emoji, "💬"),
    color: normalizeChatGroupColor(raw.color),
    is_private: Boolean(raw.is_private),
    created_by: asString(raw.created_by, ""),
    created_at: createdAt,
    updated_at: asString(raw.updated_at, createdAt),
  };
}

export function normalizeChatGroupRow(
  row: RawChatGroupRow,
  currentUserId: string | null = null,
  lastMessage: ChatGroupWithMeta["last_message"] = null
): ChatGroupWithMeta {
  const rawMembers = Array.isArray(row.members) ? row.members : [];
  const members: ChatGroupMemberWithProfile[] = rawMembers
    .filter(
      (m): m is RawChatGroupMemberInput & {
        id: string;
        group_id: string;
        user_id: string;
      } =>
        typeof m?.id === "string" &&
        typeof m?.group_id === "string" &&
        typeof m?.user_id === "string"
    )
    .map((m) => ({
      id: m.id,
      group_id: m.group_id,
      user_id: m.user_id,
      role: m.role === "owner" ? ("owner" as const) : ("member" as const),
      joined_at: asString(m.joined_at, row.created_at),
      profile: normalizeProfile(m.profile, m.user_id),
    }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "owner" ? -1 : 1;
      return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
    });

  const currentMember = currentUserId
    ? members.find((m) => m.user_id === currentUserId) ?? null
    : null;

  return {
    ...normalizeChatGroupSummary(row),
    member_count: members.length,
    is_member: Boolean(currentMember),
    my_role: currentMember?.role ?? null,
    members,
    last_message: lastMessage,
  };
}

export function normalizeChatGroupMessageRow(
  row: RawChatGroupMessageRow,
  replyMap?: Map<string, ChatGroupReplySummary>
): ChatGroupMessageWithMeta {
  const replyToId = row.reply_to_id ?? null;
  return {
    id: row.id,
    group_id: row.group_id,
    user_id: row.user_id,
    content: row.content,
    reply_to_id: replyToId,
    reply_to: replyToId && replyMap ? replyMap.get(replyToId) ?? null : null,
    created_at: row.created_at,
    author: normalizeProfile(row.author, row.user_id),
  };
}

export function normalizeChatGroupInviteRow(
  row: RawChatGroupInviteRow
): ChatGroupInviteWithMeta {
  const groupObj = Array.isArray(row.group) ? row.group[0] : row.group;
  const status: ChatGroupInviteStatus =
    row.status === "accepted" || row.status === "declined"
      ? row.status
      : "pending";

  return {
    id: row.id,
    group_id: row.group_id,
    inviter_id: row.inviter_id,
    invitee_id: row.invitee_id,
    status,
    created_at: row.created_at,
    responded_at: row.responded_at ?? null,
    group:
      groupObj && typeof groupObj.id === "string"
        ? normalizeChatGroupSummary(groupObj)
        : null,
    inviter: normalizeProfile(row.inviter, row.inviter_id),
  };
}
