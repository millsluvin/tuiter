import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProfileDisplayName } from "@/lib/utils";
import { PROFILE_SELECT_FIELDS, normalizeProfile } from "@/types/database";

interface WebhookBody {
  postId?: unknown;
}

export async function POST(request: Request) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim();

  if (!webhookUrl) {
    return NextResponse.json({ ok: true, skipped: true }, { status: 200 });
  }

  let body: WebhookBody;
  try {
    body = (await request.json()) as WebhookBody;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido." },
      { status: 400 }
    );
  }

  const postId = typeof body.postId === "string" ? body.postId.trim() : "";
  if (!postId) {
    return NextResponse.json(
      { error: "El campo postId es obligatorio." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: post, error: postError } = await supabase
    .from("posts")
    .select(
      `
      id,
      user_id,
      content,
      image_url,
      is_anonymous,
      quoted_post_id,
      created_at,
      profiles:profiles!user_id (
        ${PROFILE_SELECT_FIELDS}
      )
    `
    )
    .eq("id", postId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (postError || !post) {
    return NextResponse.json(
      { error: "Publicación no encontrada." },
      { status: 404 }
    );
  }

  const isAnonymous = Boolean(post.is_anonymous);
  const author = normalizeProfile(post.profiles, post.user_id);
  const displayName = getProfileDisplayName(author);

  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const origin = forwardedHost
    ? `https://${forwardedHost}`
    : requestUrl.origin;

  const fallbackDescription = post.quoted_post_id
    ? "Citó una publicación en la comunidad."
    : "Publicó una nueva imagen en la comunidad.";

  const embed: Record<string, unknown> = {
    author: isAnonymous
      ? {
          name: "Confesión anónima · @anonimo",
        }
      : {
          name: `${displayName} (@${author.username})`,
          ...(author.avatar_url ? { icon_url: author.avatar_url } : {}),
        },
    description:
      post.content.trim().length > 0 ? post.content : fallbackDescription,
    color: isAnonymous ? 0x9333ea : 0x1d9bf0,
    url: `${origin}/post/${post.id}`,
    timestamp: post.created_at,
    footer: {
      text: isAnonymous
        ? "Tuiter · Confesión anónima"
        : "Tuiter · Comunidad de Discord",
    },
  };

  if (post.image_url) {
    embed.image = { url: post.image_url };
  }

  try {
    const discordResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Tuiter",
        embeds: [embed],
      }),
    });

    if (!discordResponse.ok) {
      console.warn(
        `Webhook de Discord respondió con estado ${discordResponse.status}`
      );
      return NextResponse.json(
        { ok: false, skipped: false },
        { status: 200 }
      );
    }

    return NextResponse.json({ ok: true, skipped: false }, { status: 200 });
  } catch (err) {
    console.warn("Error al enviar notificación al webhook de Discord:", err);
    return NextResponse.json({ ok: false, skipped: false }, { status: 200 });
  }
}
