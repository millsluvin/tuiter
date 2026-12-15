import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  deliverPushToSubscriptions,
  getSupabaseAdminClient,
  getVapidConfig,
  type StoredPushSubscription,
} from "@/lib/push-server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  if (!getVapidConfig()) {
    return NextResponse.json(
      {
        error:
          "Faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY en las variables de entorno.",
      },
      { status: 400 }
    );
  }

  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .eq("user_id", user.id);

  if (error || !subscriptions || subscriptions.length === 0) {
    return NextResponse.json(
      { error: "No hay ningún dispositivo suscrito para tu cuenta." },
      { status: 404 }
    );
  }

  const result = await deliverPushToSubscriptions({
    subscriptions: subscriptions as StoredPushSubscription[],
    title: "Tuiter · Notificaciones activas 🎄",
    body: "¡Genial! Ya recibirás avisos de posts, chats, menciones y reacciones.",
    url: "/notifications",
    variant: "red",
    tag: `tuiter-test-${user.id}`,
    cleanupClient: getSupabaseAdminClient() ?? supabase,
  });

  if (result.sent === 0) {
    return NextResponse.json(
      { error: "No se pudo entregar el aviso de prueba al navegador." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    sent: result.sent,
    message: `Aviso de prueba enviado (${result.sent} dispositivo${
      result.sent === 1 ? "" : "s"
    }).`,
  });
}
