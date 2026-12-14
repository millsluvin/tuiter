import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function NotificationsLoading() {
  return (
    <PageLoadingShell>
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-800/80 bg-black/80 px-4 py-3.5 backdrop-blur-md md:border-[#2f3336]">
        <div className="space-y-1.5">
          <div className="h-5 w-32 animate-pulse rounded bg-zinc-800" />
          <div className="h-3 w-40 animate-pulse rounded bg-zinc-900" />
        </div>
        <div className="h-7 w-28 animate-pulse rounded-full bg-zinc-900" />
      </div>

      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div
          key={item}
          className="flex items-start gap-3 border-b border-zinc-800/80 px-4 py-3.5 md:border-[#2f3336]"
        >
          <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/5 animate-pulse rounded bg-zinc-800" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      ))}
    </PageLoadingShell>
  );
}
