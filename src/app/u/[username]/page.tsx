import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import { SetupRequired } from "@/components/SetupRequired";

export const dynamic = "force-dynamic";

interface MentionUserPageProps {
  params: Promise<{ username: string }>;
}

export default async function MentionUserPage({
  params,
}: MentionUserPageProps) {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  const { username } = await params;
  const decoded = decodeURIComponent(username).trim();

  if (!decoded) {
    notFound();
  }

  const escaped = decoded.replace(/[%_\\]/g, "\\$&");
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("id")
    .ilike("username", escaped)
    .limit(1)
    .maybeSingle();

  if (!data?.id) {
    notFound();
  }

  redirect(`/profile/${data.id}`);
}
