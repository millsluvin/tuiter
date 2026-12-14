import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CHAT_MESSAGE_SELECT_FIELDS,
  PROFILE_SELECT_FIELDS,
  normalizeChatMessageRow,
  normalizeProfile,
  type ChatMessageWithMeta,
  type ChatReactionEmoji,
  type ChatReactionRecord,
  type ChatReplySummary,
  type RawChatMessageRow,
} from "@/types/database";

export async function attachChatReplies(
  supabase: SupabaseClient,
  messages: ChatMessageWithMeta[],
  existingContext: ChatMessageWithMeta[] = []
): Promise<ChatMessageWithMeta[]> {
  const replyMap = new Map<string, ChatReplySummary>();

  for (const item of [...existingContext, ...messages]) {
    replyMap.set(item.id, {
      id: item.id,
      content: item.content,
      author: item.author,
    });
  }

  const missingIds = Array.from(
    new Set(
      messages
        .map((m) => m.reply_to_id)
        .filter(
          (id): id is string =>
            typeof id === "string" && id.length > 0 && !replyMap.has(id)
        )
    )
  );

  if (missingIds.length > 0) {
    const { data: missingRows } = await supabase
      .from("chat_messages")
      .select(
        `
        id,
        user_id,
        content,
        author:profiles!user_id (
          ${PROFILE_SELECT_FIELDS}
        )
      `
      )
      .in("id", missingIds);

    for (const row of missingRows ?? []) {
      const typed = row as {
        id: string;
        user_id: string;
        content: string;
        author: Parameters<typeof normalizeProfile>[0];
      };
      replyMap.set(typed.id, {
        id: typed.id,
        content: typed.content,
        author: normalizeProfile(typed.author, typed.user_id),
      });
    }
  }

  return messages.map((msg) => {
    if (!msg.reply_to_id) return msg;
    return {
      ...msg,
      reply_to: replyMap.get(msg.reply_to_id) ?? null,
    };
  });
}

export async function fetchHydratedChatMessageById(
  supabase: SupabaseClient,
  messageId: string,
  existingContext: ChatMessageWithMeta[] = []
): Promise<ChatMessageWithMeta | null> {
  const { data } = await supabase
    .from("chat_messages")
    .select(CHAT_MESSAGE_SELECT_FIELDS)
    .eq("id", messageId)
    .maybeSingle();

  if (!data) return null;

  const base = normalizeChatMessageRow(data as unknown as RawChatMessageRow);
  const [hydrated] = await attachChatReplies(supabase, [base], existingContext);
  return hydrated ?? base;
}

export async function performToggleChatReaction(
  supabase: SupabaseClient,
  messageId: string,
  userId: string,
  emoji: ChatReactionEmoji,
  existing: ChatReactionRecord | undefined
): Promise<{ data?: ChatReactionRecord; error: Error | null }> {
  if (existing && !existing.id.startsWith("temp-")) {
    const { error } = await supabase
      .from("chat_message_reactions")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", userId);
    return { error: error ? new Error(error.message) : null };
  }

  if (existing) {
    const { error } = await supabase
      .from("chat_message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", userId)
      .eq("emoji", emoji);
    return { error: error ? new Error(error.message) : null };
  }

  const { data, error } = await supabase
    .from("chat_message_reactions")
    .insert({ message_id: messageId, user_id: userId, emoji })
    .select("id, message_id, user_id, emoji")
    .single();

  if (error) {
    return { error: new Error(error.message) };
  }

  return { data: data as ChatReactionRecord, error: null };
}

export function addChatReaction(
  message: ChatMessageWithMeta,
  reaction: ChatReactionRecord
): ChatMessageWithMeta {
  const filtered = message.reactions.filter(
    (r) =>
      r.id !== reaction.id &&
      !(r.user_id === reaction.user_id && r.emoji === reaction.emoji)
  );
  return {
    ...message,
    reactions: [...filtered, reaction],
  };
}

export function removeChatReaction(
  message: ChatMessageWithMeta,
  criteria: { id?: string; user_id?: string; emoji?: ChatReactionEmoji }
): ChatMessageWithMeta {
  return {
    ...message,
    reactions: message.reactions.filter((r) => {
      if (criteria.id && r.id === criteria.id) return false;
      if (
        criteria.user_id &&
        criteria.emoji &&
        r.user_id === criteria.user_id &&
        r.emoji === criteria.emoji
      ) {
        return false;
      }
      return true;
    }),
  };
}
