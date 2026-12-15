import type { SupabaseClient, User } from "@supabase/supabase-js";

export interface DiscordExtractedMetadata {
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

function pickString(...values: unknown[]): string | null {
  for (const val of values) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export function stripAvatarCacheBuster(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("v");
    return parsed.toString();
  } catch {
    return url;
  }
}

export function withAvatarCacheBuster(
  url: string | null,
  token: string | number = Date.now()
): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("v", String(token));
    return parsed.toString();
  } catch {
    return url;
  }
}

export function extractDiscordMetadata(user: User): DiscordExtractedMetadata {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const discordIdentity = user.identities?.find(
    (identity) => identity.provider === "discord"
  );
  const identityData =
    discordIdentity?.identity_data &&
    typeof discordIdentity.identity_data === "object"
      ? (discordIdentity.identity_data as Record<string, unknown>)
      : {};

  const customClaims =
    typeof meta.custom_claims === "object" && meta.custom_claims !== null
      ? (meta.custom_claims as Record<string, unknown>)
      : {};
  const identityCustomClaims =
    typeof identityData.custom_claims === "object" &&
    identityData.custom_claims !== null
      ? (identityData.custom_claims as Record<string, unknown>)
      : {};

  const username =
    pickString(
      customClaims.username,
      identityCustomClaims.username,
      meta.preferred_username,
      identityData.preferred_username,
      meta.user_name,
      identityData.user_name,
      meta.name,
      identityData.name,
      meta.full_name,
      identityData.full_name
    ) ?? `usuario_${user.id.slice(0, 6)}`;

  const displayName =
    pickString(
      customClaims.global_name,
      identityCustomClaims.global_name,
      meta.full_name,
      identityData.full_name,
      meta.name,
      identityData.name
    ) ?? username;

  const avatarUrl = pickString(
    meta.avatar_url,
    identityData.avatar_url,
    meta.picture,
    identityData.picture
  );

  return { username, displayName, avatarUrl };
}

export interface SyncDiscordProfileResult {
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_is_custom: boolean;
}

export async function syncProfileWithDiscordServer(
  supabase: SupabaseClient,
  user: User,
  existingProfile: {
    avatar_url: string | null;
    avatar_is_custom: boolean;
  } | null,
  options?: { force?: boolean }
): Promise<SyncDiscordProfileResult> {
  const force = Boolean(options?.force);
  const { username, displayName, avatarUrl } = extractDiscordMetadata(user);
  const baseDiscordUrl = stripAvatarCacheBuster(avatarUrl);
  const baseCurrentUrl = stripAvatarCacheBuster(
    existingProfile?.avatar_url ?? null
  );

  if (!existingProfile) {
    const freshAvatarUrl = baseDiscordUrl
      ? withAvatarCacheBuster(baseDiscordUrl)
      : null;

    await supabase.from("profiles").upsert(
      {
        id: user.id,
        username,
        display_name: displayName,
        avatar_url: freshAvatarUrl,
        avatar_is_custom: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    return {
      username,
      display_name: displayName,
      avatar_url: freshAvatarUrl,
      avatar_is_custom: false,
    };
  }

  if (force) {
    const freshAvatarUrl = baseDiscordUrl
      ? withAvatarCacheBuster(baseDiscordUrl)
      : existingProfile.avatar_url;

    const { error } = await supabase
      .from("profiles")
      .update({
        username,
        display_name: displayName,
        avatar_url: freshAvatarUrl,
        avatar_is_custom: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    if (error) {
      throw new Error(error.message);
    }

    return {
      username,
      display_name: displayName,
      avatar_url: freshAvatarUrl,
      avatar_is_custom: false,
    };
  }

  if (
    !existingProfile.avatar_is_custom &&
    baseDiscordUrl &&
    baseDiscordUrl !== baseCurrentUrl
  ) {
    const freshAvatarUrl = withAvatarCacheBuster(baseDiscordUrl);

    await supabase
      .from("profiles")
      .update({
        username,
        display_name: displayName,
        avatar_url: freshAvatarUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    return {
      username,
      display_name: displayName,
      avatar_url: freshAvatarUrl,
      avatar_is_custom: false,
    };
  }

  return {
    username,
    display_name: displayName,
    avatar_url: existingProfile.avatar_url,
    avatar_is_custom: existingProfile.avatar_is_custom,
  };
}
