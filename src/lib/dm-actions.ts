import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DM_CONVERSATION_SELECT_FIELDS,
  normalizeDmConversationRow,
  type DmConversationWithMeta,
  type RawDmConversationRow,
} from "@/types/database";

export function getCanonicalParticipants(
  userIdA: string,
  userIdB: string
): [string, string] {
  return userIdA < userIdB ? [userIdA, userIdB] : [userIdB, userIdA];
}

export async function fetchUserDmConversations(
  supabase: SupabaseClient,
  currentUserId: string
): Promise<DmConversationWithMeta[]> {
  const { data: rawConversations } = await supabase
    .from("dm_conversations")
    .select(DM_CONVERSATION_SELECT_FIELDS)
    .or(
      `participant_a.eq.${currentUserId},participant_b.eq.${currentUserId}`
    )
    .order("updated_at", { ascending: false })
    .limit(60);

  const rows = (rawConversations ?? []) as unknown as RawDmConversationRow[];
  if (rows.length === 0) return [];

  const lastMessageEntries = await Promise.all(
    rows.map(async (conv) => {
      const { data } = await supabase
        .from("dm_messages")
        .select("id, sender_id, content, created_at")
        .eq("conversation_id", conv.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      return [
        conv.id,
        data
          ? {
              id: String(data.id),
              sender_id: String(data.sender_id),
              content: String(data.content),
              created_at: String(data.created_at),
            }
          : null,
      ] as const;
    })
  );

  const lastMessageMap = new Map<
    string,
    DmConversationWithMeta["last_message"]
  >(lastMessageEntries);

  return rows.map((row) =>
    normalizeDmConversationRow(
      row,
      currentUserId,
      lastMessageMap.get(row.id) ?? null
    )
  );
}

export async function findOrCreateDmConversation(
  supabase: SupabaseClient,
  currentUserId: string,
  targetUserId: string
): Promise<{
  conversation: DmConversationWithMeta | null;
  error: string | null;
}> {
  if (!currentUserId || !targetUserId || currentUserId === targetUserId) {
    return {
      conversation: null,
      error: "No puedes abrir un chat privado contigo mismo.",
    };
  }

  const [participantA, participantB] = getCanonicalParticipants(
    currentUserId,
    targetUserId
  );

  const { data: existing, error: fetchError } = await supabase
    .from("dm_conversations")
    .select(DM_CONVERSATION_SELECT_FIELDS)
    .eq("participant_a", participantA)
    .eq("participant_b", participantB)
    .maybeSingle();

  if (fetchError) {
    return {
      conversation: null,
      error: fetchError.message,
    };
  }

  if (existing) {
    return {
      conversation: normalizeDmConversationRow(
        existing as unknown as RawDmConversationRow,
        currentUserId
      ),
      error: null,
    };
  }

  const { data: created, error: insertError } = await supabase
    .from("dm_conversations")
    .insert({
      participant_a: participantA,
      participant_b: participantB,
    })
    .select(DM_CONVERSATION_SELECT_FIELDS)
    .single();

  if (insertError || !created) {
    // Reintentar lectura por si se creó concurrentemente
    const { data: retry } = await supabase
      .from("dm_conversations")
      .select(DM_CONVERSATION_SELECT_FIELDS)
      .eq("participant_a", participantA)
      .eq("participant_b", participantB)
      .maybeSingle();

    if (retry) {
      return {
        conversation: normalizeDmConversationRow(
          retry as unknown as RawDmConversationRow,
          currentUserId
        ),
        error: null,
      };
    }

    return {
      conversation: null,
      error:
        insertError?.message ?? "No se pudo iniciar la conversación privada.",
    };
  }

  return {
    conversation: normalizeDmConversationRow(
      created as unknown as RawDmConversationRow,
      currentUserId
    ),
    error: null,
  };
}
