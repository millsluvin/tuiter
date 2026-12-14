import { Bell } from "lucide-react";
import { getShellContext } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  NOTIFICATION_SELECT_FIELDS,
  normalizeNotificationRow,
  type RawNotificationRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { NotificationsClient } from "@/components/NotificationsClient";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const [
    {
      currentProfile,
      members,
      followingIds,
      unreadNotificationsCount,
    },
    supabase,
  ] = await Promise.all([getShellContext(), createClient()]);

  if (!currentProfile) {
    return (
      <AppShell
        currentProfile={null}
        members={members}
        unreadNotificationsCount={0}
        followingIds={[]}
      >
        <header className="sticky top-0 z-20 border-b border-[#2f3336] bg-[#000000]/85 px-4 py-3.5 backdrop-blur-md">
          <h1 className="text-lg font-extrabold tracking-tight text-white">
            Notificaciones
          </h1>
        </header>
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-white">
            Inicia sesión para ver tus notificaciones
          </h2>
          <p className="mt-1 mb-5 max-w-sm text-sm text-[#71767b]">
            Recibe avisos en tiempo real cuando alguien reaccione a tus posts,
            te siga o firme tu muro.
          </p>
          <DiscordLoginButton />
        </div>
      </AppShell>
    );
  }

  const { data: rawNotifications } = await supabase
    .from("notifications")
    .select(NOTIFICATION_SELECT_FIELDS)
    .eq("user_id", currentProfile.id)
    .order("created_at", { ascending: false })
    .limit(60);

  const initialNotifications = (rawNotifications ?? []).map((row) =>
    normalizeNotificationRow(row as unknown as RawNotificationRow)
  );

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <NotificationsClient
        initialNotifications={initialNotifications}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}
