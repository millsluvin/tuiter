import { getShellContext } from "@/lib/data";
import { getTodayDateKey } from "@/lib/real-utils";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import {
  REAL_MOMENT_SELECT_FIELDS,
  normalizeRealMomentRow,
  type RawRealMomentRow,
} from "@/types/database";
import { AppShell } from "@/components/AppShell";
import { SetupRequired } from "@/components/SetupRequired";
import { TuiterRealClient } from "@/components/TuiterRealClient";

export const dynamic = "force-dynamic";

export default async function TuiterRealPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const supabase = await createClient();
  const todayKey = getTodayDateKey();

  const [
    {
      currentProfile,
      members,
      followingIds,
      unreadNotificationsCount,
    },
    { data: rawTodayMoments },
  ] = await Promise.all([
    getShellContext(supabase),
    supabase
      .from("real_moments")
      .select(REAL_MOMENT_SELECT_FIELDS)
      .eq("moment_date", todayKey)
      .order("created_at", { ascending: false }),
  ]);

  let initialMyMemories: ReturnType<typeof normalizeRealMomentRow>[] = [];
  if (currentProfile) {
    const { data: rawMemories } = await supabase
      .from("real_moments")
      .select(REAL_MOMENT_SELECT_FIELDS)
      .eq("user_id", currentProfile.id)
      .order("moment_date", { ascending: false })
      .limit(90);

    initialMyMemories = (rawMemories ?? []).map((row) =>
      normalizeRealMomentRow(row as unknown as RawRealMomentRow)
    );
  }

  const initialTodayMoments = (rawTodayMoments ?? []).map((row) =>
    normalizeRealMomentRow(row as unknown as RawRealMomentRow)
  );

  return (
    <AppShell
      currentProfile={currentProfile}
      members={members}
      unreadNotificationsCount={unreadNotificationsCount}
      followingIds={followingIds}
    >
      <TuiterRealClient
        initialTodayMoments={initialTodayMoments}
        initialMyMemories={initialMyMemories}
        todayDateKey={todayKey}
        currentProfile={currentProfile}
      />
    </AppShell>
  );
}
