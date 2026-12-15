import {
  extractDiscordMetadata,
  stripAvatarCacheBuster,
  withAvatarCacheBuster,
} from "@/lib/discord-sync";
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

      // Sincroniza automáticamente si cambió el avatar en Discord y no tiene avatar personalizado
      if (!currentProfile.avatar_is_custom) {
        const discordMeta = extractDiscordMetadata(user);
        const latestDiscordBase = stripAvatarCacheBuster(discordMeta.avatarUrl);
        const storedBase = stripAvatarCacheBuster(currentProfile.avatar_url);

        if (latestDiscordBase && latestDiscordBase !== storedBase) {
          const freshAvatarUrl = withAvatarCacheBuster(latestDiscordBase);
          currentProfile = {
            ...currentProfile,
            avatar_url: freshAvatarUrl,
          };

          await supabase
            .from("profiles")
            .update({
              avatar_url: freshAvatarUrl,
              updated_at: new Date().toISOString(),
            })
            .eq("id", user.id);
        }
      }
    } else {
      const discordMeta = extractDiscordMetadata(user);
      const freshAvatarUrl = withAvatarCacheBuster(discordMeta.avatarUrl);
      currentProfile = {
        id: user.id,
        username: discordMeta.username,
        display_name: discordMeta.displayName,
        avatar_url: freshAvatarUrl,
        bio: "",
        mood_emoji: "",
        mood_text: "",
        banner_color: "blue",
        avatar_is_custom: false,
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
