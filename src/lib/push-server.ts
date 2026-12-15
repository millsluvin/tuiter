import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { sendNotification } from "web-push";
import type { PushIconVariant } from "@/lib/pwa-icon";

export interface StoredPushSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface SendPushOptions {
  userIds: string[];
  title: string;
  body: string;
  url: string;
  variant: PushIconVariant;
  tag?: string;
  chatScope?: string;
}

const PUSH_ICON_PATHS: Record<PushIconVariant, string> = {
  red: "/icons/push-red.png",
  gold: "/icons/push-gold.png",
  blue: "/icons/push-blue.png",
  purple: "/icons/push-purple.png",
};

const PUSH_BADGE_PATH = "/icons/push-badge.png";
const MENTION_EXTRACT_REGEX = /@([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)/g;

export function extractMentionHandles(text: string | null | undefined): string[] {
  if (!text) return [];
  const handles = new Set<string>();
  let match: RegExpExecArray | null;
  const regex = new RegExp(MENTION_EXTRACT_REGEX.source, "g");
  while ((match = regex.exec(text)) !== null) {
    if (match[1]) {
      handles.add(match[1].toLowerCase());
    }
  }
  return Array.from(handles);
}

export function truncatePushText(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

export function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@tuiter.app";

  if (!publicKey || !privateKey) {
    return null;
  }

  return { publicKey, privateKey, subject };
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function deliverPushToSubscriptions(params: {
  subscriptions: StoredPushSubscription[];
  title: string;
  body: string;
  url: string;
  variant: PushIconVariant;
  tag?: string;
  chatScope?: string;
  cleanupClient?: SupabaseClient | null;
}): Promise<{
  sent: number;
  failed: number;
  skipped?: boolean;
  reason?: string;
}> {
  const vapid = getVapidConfig();
  if (!vapid) {
    return {
      sent: 0,
      failed: 0,
      skipped: true,
      reason: "Faltan claves VAPID en el servidor.",
    };
  }

  if (params.subscriptions.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    icon: PUSH_ICON_PATHS[params.variant],
    badge: PUSH_BADGE_PATH,
    url: params.url || "/",
    tag: params.tag || `tuiter-${params.variant}`,
    chatScope: params.chatScope ?? null,
  });

  const expiredIds: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.all(
    params.subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          {
            TTL: 60 * 60 * 12,
            vapidDetails: {
              subject: vapid.subject,
              publicKey: vapid.publicKey,
              privateKey: vapid.privateKey,
            },
          }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0 && params.cleanupClient) {
    await params.cleanupClient
      .from("push_subscriptions")
      .delete()
      .in("id", expiredIds);
  }

  return { sent, failed };
}

export async function sendPushToUsers(options: SendPushOptions): Promise<{
  sent: number;
  failed: number;
  skipped?: boolean;
  reason?: string;
}> {
  const uniqueUserIds = Array.from(
    new Set(options.userIds.filter((id) => Boolean(id)))
  );
  if (uniqueUserIds.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return {
      sent: 0,
      failed: 0,
      skipped: true,
      reason: "Falta SUPABASE_SERVICE_ROLE_KEY en el servidor.",
    };
  }

  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", uniqueUserIds);

  if (error || !data || data.length === 0) {
    return { sent: 0, failed: 0 };
  }

  return deliverPushToSubscriptions({
    subscriptions: data as StoredPushSubscription[],
    title: options.title,
    body: options.body,
    url: options.url,
    variant: options.variant,
    tag: options.tag,
    chatScope: options.chatScope,
    cleanupClient: admin,
  });
}
