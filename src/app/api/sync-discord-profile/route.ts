import { NextResponse } from "next/server";
import { syncProfileWithDiscordServer } from "@/lib/discord-sync";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Debes iniciar sesión con Discord para sincronizar tu perfil." },
        { status: 401 }
      );
    }

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("avatar_url, avatar_is_custom")
      .eq("id", user.id)
      .maybeSingle();

    const synced = await syncProfileWithDiscordServer(
      supabase,
      user,
      existingProfile
        ? {
            avatar_url: existingProfile.avatar_url ?? null,
            avatar_is_custom: Boolean(existingProfile.avatar_is_custom),
          }
        : null,
      { force: true }
    );

    return NextResponse.json({ profile: synced });
  } catch (err) {
    console.error("Error sincronizando perfil con Discord:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo sincronizar el perfil con Discord.",
      },
      { status: 500 }
    );
  }
}
