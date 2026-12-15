import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  extractMentionHandles,
  getSupabaseAdminClient,
  getVapidConfig,
  sendPushToUsers,
  truncatePushText,
} from "@/lib/push-server";
import { getProfileDisplayName } from "@/lib/utils";
import { PROFILE_SELECT_FIELDS, normalizeProfile } from "@/types/database";

type PushBody =
  | { type: "post"; postId?: string }
  | { type: "real_moment"; momentId?: string }
  | { type: "chat_general"; messageId?: string }
  | { type: "chat_group"; groupId?: string; messageId?: string }
  | { type: "dm"; conversationId?: string; messageId?: string }
  | { type: "follow"; targetUserId?: string }
  | { type: "group_invite"; groupId?: string; inviteeIds?: string[] }
  | { type: "like" | "retweet" | "salseo"; postId?: string }
  | {
      type: "reply";
      postId?: string;
      replyId?: string;
      parentReplyAuthorId?: string | null;
    };

export async function POST(request: Request) {
  if (!getVapidConfig()) {
    return NextResponse.json(
      { ok: true, skipped: true, reason: "VAPID no configurado." },
      { status: 200 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: true, skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY ausente." },
      { status: 200 }
    );
  }

  let body: PushBody;
  try {
    body = (await request.json()) as PushBody;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const actorId = user.id;
  const { data: actorRaw } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT_FIELDS)
    .eq("id", actorId)
    .maybeSingle();
  const actorProfile = normalizeProfile(actorRaw, actorId);
  const actorName = getProfileDisplayName(actorProfile);

  switch (body.type) {
    case "post": {
      const postId = typeof body.postId === "string" ? body.postId.trim() : "";
      if (!postId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: post } = await admin
        .from("posts")
        .select("id, user_id, content, image_url, is_anonymous, quoted_post_id")
        .eq("id", postId)
        .eq("user_id", actorId)
        .maybeSingle();

      if (!post) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const isAnonymous = Boolean(post.is_anonymous);
      const rawContent = String(post.content ?? "");
      const snippet = rawContent
        ? truncatePushText(rawContent, 110)
        : "Publicó una imagen";

      const tasks: Promise<unknown>[] = [];
      const alreadyNotified = new Set<string>([actorId]);

      // 1. Menciones @usuario (morado)
      const handles = extractMentionHandles(rawContent);
      if (handles.length > 0) {
        const { data: mentionedProfiles } = await admin
          .from("profiles")
          .select("id, username")
          .in("username", handles);

        const mentionedIds = (mentionedProfiles ?? [])
          .map((p) => String(p.id))
          .filter((id) => !alreadyNotified.has(id));

        if (mentionedIds.length > 0) {
          mentionedIds.forEach((id) => alreadyNotified.add(id));
          tasks.push(
            sendPushToUsers({
              userIds: mentionedIds,
              title: isAnonymous
                ? "Te mencionaron en una confesión"
                : `${actorName} te mencionó`,
              body: snippet,
              url: `/post/${postId}`,
              variant: "purple",
              tag: `tuiter-mention-${postId}`,
            })
          );
        }
      }

      // 2. Autor citado (morado)
      if (post.quoted_post_id && !isAnonymous) {
        const { data: quoted } = await admin
          .from("posts")
          .select("user_id")
          .eq("id", String(post.quoted_post_id))
          .maybeSingle();

        const quotedOwnerId = quoted?.user_id ? String(quoted.user_id) : "";
        if (quotedOwnerId && !alreadyNotified.has(quotedOwnerId)) {
          alreadyNotified.add(quotedOwnerId);
          tasks.push(
            sendPushToUsers({
              userIds: [quotedOwnerId],
              title: `${actorName} citó tu post`,
              body: snippet,
              url: `/post/${postId}`,
              variant: "purple",
              tag: `tuiter-quote-${postId}`,
            })
          );
        }
      }

      // 3. Seguidores con avisos activos (rojo navideño)
      if (!isAnonymous) {
        const { data: followers } = await admin
          .from("follows")
          .select("follower_id")
          .eq("following_id", actorId);

        const followerIds = (followers ?? [])
          .map((f) => String(f.follower_id))
          .filter((id) => !alreadyNotified.has(id));

        if (followerIds.length > 0) {
          const { data: enabledFollowers } = await admin
            .from("profiles")
            .select("id")
            .in("id", followerIds)
            .eq("notify_followed_posts", true);

          const targetIds = (enabledFollowers ?? []).map((p) => String(p.id));
          if (targetIds.length > 0) {
            tasks.push(
              sendPushToUsers({
                userIds: targetIds,
                title: `Nuevo post de ${actorName}`,
                body: snippet,
                url: `/post/${postId}`,
                variant: "red",
                tag: `tuiter-post-${postId}`,
              })
            );
          }
        }
      }

      await Promise.all(tasks);
      return NextResponse.json({ ok: true });
    }

    case "real_moment": {
      const momentId =
        typeof body.momentId === "string" ? body.momentId.trim() : "";
      if (!momentId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: moment } = await admin
        .from("real_moments")
        .select("id, user_id, caption")
        .eq("id", momentId)
        .eq("user_id", actorId)
        .maybeSingle();

      if (!moment) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: followers } = await admin
        .from("follows")
        .select("follower_id")
        .eq("following_id", actorId);

      const followerIds = (followers ?? [])
        .map((f) => String(f.follower_id))
        .filter((id) => id !== actorId);

      if (followerIds.length > 0) {
        const { data: enabledFollowers } = await admin
          .from("profiles")
          .select("id")
          .in("id", followerIds)
          .eq("notify_followed_posts", true);

        const targetIds = (enabledFollowers ?? []).map((p) => String(p.id));
        if (targetIds.length > 0) {
          await sendPushToUsers({
            userIds: targetIds,
            title: `${actorName} subió su Tuiter Real 📸`,
            body: moment.caption
              ? truncatePushText(String(moment.caption), 100)
              : "Sube tu momento del día para desbloquearlo.",
            url: "/real",
            variant: "red",
            tag: `tuiter-real-${momentId}`,
          });
        }
      }

      return NextResponse.json({ ok: true });
    }

    case "chat_general": {
      const messageId =
        typeof body.messageId === "string" ? body.messageId.trim() : "";
      if (!messageId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: msg } = await admin
        .from("chat_messages")
        .select("id, user_id, content")
        .eq("id", messageId)
        .eq("user_id", actorId)
        .maybeSingle();

      if (!msg) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: subscribedUsers } = await admin
        .from("push_subscriptions")
        .select("user_id")
        .neq("user_id", actorId);

      const targetIds = (subscribedUsers ?? []).map((row) =>
        String(row.user_id)
      );

      if (targetIds.length > 0) {
        await sendPushToUsers({
          userIds: targetIds,
          title: `Chat general · ${actorName}`,
          body: truncatePushText(String(msg.content ?? ""), 110),
          url: "/chat",
          variant: "gold",
          tag: "tuiter-chat-general",
          chatScope: "general",
        });
      }

      return NextResponse.json({ ok: true });
    }

    case "chat_group": {
      const groupId =
        typeof body.groupId === "string" ? body.groupId.trim() : "";
      const messageId =
        typeof body.messageId === "string" ? body.messageId.trim() : "";
      if (!groupId || !messageId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const [{ data: msg }, { data: group }, { data: members }] =
        await Promise.all([
          admin
            .from("chat_group_messages")
            .select("id, user_id, content")
            .eq("id", messageId)
            .eq("group_id", groupId)
            .eq("user_id", actorId)
            .maybeSingle(),
          admin
            .from("chat_groups")
            .select("id, name, emoji")
            .eq("id", groupId)
            .maybeSingle(),
          admin
            .from("chat_group_members")
            .select("user_id")
            .eq("group_id", groupId)
            .neq("user_id", actorId),
        ]);

      if (!msg || !group || !members || members.length === 0) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const targetIds = members.map((m) => String(m.user_id));
      await sendPushToUsers({
        userIds: targetIds,
        title: `${group.emoji || "💬"} ${group.name} · ${actorName}`,
        body: truncatePushText(String(msg.content ?? ""), 110),
        url: `/chat?group=${groupId}`,
        variant: "gold",
        tag: `tuiter-group-${groupId}`,
        chatScope: `group:${groupId}`,
      });

      return NextResponse.json({ ok: true });
    }

    case "dm": {
      const conversationId =
        typeof body.conversationId === "string"
          ? body.conversationId.trim()
          : "";
      const messageId =
        typeof body.messageId === "string" ? body.messageId.trim() : "";
      if (!conversationId || !messageId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const [{ data: conv }, { data: msg }] = await Promise.all([
        admin
          .from("dm_conversations")
          .select("id, participant_a, participant_b")
          .eq("id", conversationId)
          .maybeSingle(),
        admin
          .from("dm_messages")
          .select("id, sender_id, content")
          .eq("id", messageId)
          .eq("conversation_id", conversationId)
          .eq("sender_id", actorId)
          .maybeSingle(),
      ]);

      if (!conv || !msg) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const isParticipant =
        conv.participant_a === actorId || conv.participant_b === actorId;
      if (!isParticipant) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const recipientId =
        conv.participant_a === actorId
          ? String(conv.participant_b)
          : String(conv.participant_a);

      await sendPushToUsers({
        userIds: [recipientId],
        title: `Mensaje privado de ${actorName}`,
        body: truncatePushText(String(msg.content ?? ""), 110),
        url: `/chat?tab=dm&user=${actorId}`,
        variant: "gold",
        tag: `tuiter-dm-${conversationId}`,
        chatScope: `dm:${conversationId}`,
      });

      return NextResponse.json({ ok: true });
    }

    case "follow": {
      const targetUserId =
        typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
      if (!targetUserId || targetUserId === actorId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: followRow } = await admin
        .from("follows")
        .select("id")
        .eq("follower_id", actorId)
        .eq("following_id", targetUserId)
        .maybeSingle();

      if (!followRow) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      await sendPushToUsers({
        userIds: [targetUserId],
        title: `${actorName} empezó a seguirte`,
        body: `@${actorProfile.username} ahora sigue tus publicaciones en Tuiter.`,
        url: `/profile/${actorId}`,
        variant: "blue",
        tag: `tuiter-follow-${actorId}`,
      });

      return NextResponse.json({ ok: true });
    }

    case "group_invite": {
      const groupId =
        typeof body.groupId === "string" ? body.groupId.trim() : "";
      const inviteeIds = Array.isArray(body.inviteeIds)
        ? body.inviteeIds.filter(
            (id): id is string => typeof id === "string" && id !== actorId
          )
        : [];
      if (!groupId || inviteeIds.length === 0) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const [{ data: membership }, { data: group }] = await Promise.all([
        admin
          .from("chat_group_members")
          .select("id")
          .eq("group_id", groupId)
          .eq("user_id", actorId)
          .maybeSingle(),
        admin
          .from("chat_groups")
          .select("id, name, emoji, is_private")
          .eq("id", groupId)
          .maybeSingle(),
      ]);

      if (!membership || !group) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      await sendPushToUsers({
        userIds: inviteeIds,
        title: `Invitación a grupo de ${actorName}`,
        body: `${group.emoji || "💬"} ${group.name} (${
          group.is_private ? "Privado" : "Público"
        }) · Toca para aceptar`,
        url: "/notifications",
        variant: "blue",
        tag: `tuiter-group-invite-${groupId}`,
      });

      return NextResponse.json({ ok: true });
    }

    case "like":
    case "retweet":
    case "salseo": {
      const postId = typeof body.postId === "string" ? body.postId.trim() : "";
      if (!postId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const { data: post } = await admin
        .from("posts")
        .select("id, user_id, content")
        .eq("id", postId)
        .maybeSingle();

      if (!post || post.user_id === actorId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const titleMap = {
        like: `A ${actorName} le gustó tu post ❤️`,
        retweet: `${actorName} retuiteó tu post 🔁`,
        salseo: `${actorName} marcó salseo en tu post 👀`,
      };

      await sendPushToUsers({
        userIds: [String(post.user_id)],
        title: titleMap[body.type],
        body: truncatePushText(String(post.content ?? "Ver publicación"), 100),
        url: `/post/${postId}`,
        variant: "purple",
        tag: `tuiter-${body.type}-${postId}`,
      });

      return NextResponse.json({ ok: true });
    }

    case "reply": {
      const postId = typeof body.postId === "string" ? body.postId.trim() : "";
      const replyId =
        typeof body.replyId === "string" ? body.replyId.trim() : "";
      if (!postId || !replyId) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const [{ data: post }, { data: reply }] = await Promise.all([
        admin.from("posts").select("id, user_id").eq("id", postId).maybeSingle(),
        admin
          .from("replies")
          .select("id, user_id, content")
          .eq("id", replyId)
          .eq("user_id", actorId)
          .maybeSingle(),
      ]);

      if (!post || !reply) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const snippet = truncatePushText(String(reply.content ?? ""), 110);
      const targets = new Set<string>();

      if (post.user_id && String(post.user_id) !== actorId) {
        targets.add(String(post.user_id));
      }

      const parentAuthor =
        typeof body.parentReplyAuthorId === "string"
          ? body.parentReplyAuthorId.trim()
          : "";
      if (parentAuthor && parentAuthor !== actorId) {
        targets.add(parentAuthor);
      }

      const handles = extractMentionHandles(String(reply.content ?? ""));
      if (handles.length > 0) {
        const { data: mentioned } = await admin
          .from("profiles")
          .select("id")
          .in("username", handles);
        for (const m of mentioned ?? []) {
          const mid = String(m.id);
          if (mid !== actorId) {
            targets.add(mid);
          }
        }
      }

      if (targets.size > 0) {
        await sendPushToUsers({
          userIds: Array.from(targets),
          title: `${actorName} respondió en el hilo 💬`,
          body: snippet,
          url: `/post/${postId}`,
          variant: "purple",
          tag: `tuiter-reply-${postId}`,
        });
      }

      return NextResponse.json({ ok: true });
    }
  }
}
