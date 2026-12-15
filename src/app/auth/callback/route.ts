import { NextResponse } from "next/server";
import { syncProfileWithDiscordServer } from "@/lib/discord-sync";
import { createClient } from "@/lib/supabase/server";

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
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("avatar_url, avatar_is_custom")
      .eq("id", user.id)
      .maybeSingle();

    await syncProfileWithDiscordServer(
      supabase,
      user,
      existingProfile
        ? {
            avatar_url: existingProfile.avatar_url ?? null,
            avatar_is_custom: Boolean(existingProfile.avatar_is_custom),
          }
        : null,
      { force: false }
    );
  }

  return NextResponse.redirect(`${origin}${next}`);
}
