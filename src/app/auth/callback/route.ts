import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function extractDiscordMetadata(user: {
  id: string;
  user_metadata?: Record<string, unknown>;
}) {
  const meta = user.user_metadata ?? {};
  const customClaims =
    typeof meta.custom_claims === "object" && meta.custom_claims !== null
      ? (meta.custom_claims as Record<string, unknown>)
      : {};

  const pickString = (...values: unknown[]): string | null => {
    for (const val of values) {
      if (typeof val === "string" && val.trim().length > 0) {
        return val.trim();
      }
    }
    return null;
  };

  const username =
    pickString(
      customClaims.username,
      meta.preferred_username,
      meta.user_name,
      meta.name,
      meta.full_name
    ) ?? `usuario_${user.id.slice(0, 6)}`;

  const displayName =
    pickString(customClaims.global_name, meta.full_name, meta.name) ?? username;

  const avatarUrl = pickString(meta.avatar_url, meta.picture);

  return { username, displayName, avatarUrl };
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const rawNext = requestUrl.searchParams.get("next") ?? "/";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";
  const origin =
    !isLocal && forwardedHost
      ? `https://${forwardedHost}`
      : requestUrl.origin;

  if (!code) {
    return NextResponse.redirect(`${origin}/?auth_error=missing_code`);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(
    code
  );

  if (exchangeError) {
    return NextResponse.redirect(`${origin}/?auth_error=oauth_error`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { username, displayName, avatarUrl } = extractDiscordMetadata(user);

    await supabase.from("profiles").upsert(
      {
        id: user.id,
        username,
        display_name: displayName,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  }

  return NextResponse.redirect(`${origin}${next}`);
}
