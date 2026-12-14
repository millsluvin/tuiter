import { createClient } from "@/lib/supabase/server";
import {
  PROFILE_SELECT_FIELDS,
  normalizeProfile,
  type Profile,
} from "@/types/database";

export interface ShellContext {
  currentProfile: Profile | null;
  members: Profile[];
  followingIds: string[];
  bookmarkedPostIds: string[];
  unreadNotificationsCount: number;
}

export async function getShellContext(
  existingSupabase?: Awaited<ReturnType<typeof createClient>>
): Promise<ShellContext> {
  const supabase = existingSupabase ?? (await createClient());

  const [authResult, membersResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("profiles")
      .select(PROFILE_SELECT_FIELDS)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  let currentProfile: Profile | null = null;
  let followingIds: string[] = [];
  let bookmarkedPostIds: string[] = [];
  let unreadNotificationsCount = 0;

  const user = authResult.data.user;

  if (user) {
    const [profileResult, followsResult, bookmarksResult, notificationsResult] =
      await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_SELECT_FIELDS)
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", user.id),
        supabase
          .from("bookmarks")
          .select("post_id")
          .eq("user_id", user.id),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("is_read", false),
      ]);

    if (profileResult.data) {
      currentProfile = normalizeProfile(profileResult.data, user.id);
    } else {
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const username =
        (typeof meta.preferred_username === "string" &&
          meta.preferred_username) ||
        (typeof meta.name === "string" && meta.name) ||
        `usuario_${user.id.slice(0, 6)}`;
      currentProfile = {
        id: user.id,
        username,
        display_name:
          (typeof meta.full_name === "string" && meta.full_name) || username,
        avatar_url:
          typeof meta.avatar_url === "string" ? meta.avatar_url : null,
        bio: "",
        mood_emoji: "",
        mood_text: "",
        banner_color: "blue",
        pinned_post_id: null,
        notify_followed_posts: true,
        created_at: new Date().toISOString(),
      };
    }

    followingIds = (followsResult.data ?? []).map((row) =>
      String(row.following_id)
    );
    bookmarkedPostIds = (bookmarksResult.data ?? []).map((row) =>
      String(row.post_id)
    );
    unreadNotificationsCount = notificationsResult.count ?? 0;
  }

  const members = (membersResult.data ?? []).map((row) =>
    normalizeProfile(row)
  );

  return {
    currentProfile,
    members,
    followingIds,
    bookmarkedPostIds,
    unreadNotificationsCount,
  };
}
