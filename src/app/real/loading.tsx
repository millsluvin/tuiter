import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function TuiterRealLoading() {
  return (
    <PageLoadingShell>
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/85 pt-[env(safe-area-inset-top)] backdrop-blur-md md:border-[#2f3336] md:pt-0">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="space-y-1.5">
            <div className="h-5 w-28 animate-pulse rounded bg-zinc-800" />
            <div className="h-3 w-44 animate-pulse rounded bg-zinc-900" />
          </div>
          <div className="h-8 w-28 animate-pulse rounded-full bg-zinc-800" />
        </div>
        <div className="grid grid-cols-2 border-t border-zinc-800/80 md:border-[#2f3336]">
          <div className="flex justify-center py-3">
            <div className="h-4 w-16 animate-pulse rounded bg-zinc-800" />
          </div>
          <div className="flex justify-center py-3">
            <div className="h-4 w-24 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      </div>

      <div className="space-y-4 p-4">
        <div className="h-24 w-full animate-pulse rounded-2xl bg-zinc-900/70" />
        <div className="aspect-[3/4] w-full animate-pulse rounded-3xl bg-zinc-900/60" />
      </div>
    </PageLoadingShell>
  );
}
