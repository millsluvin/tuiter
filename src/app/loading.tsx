import { PageLoadingShell } from "@/components/PageLoadingShell";
import { SantaHatIcon } from "@/components/SantaHatIcon";

export default function HomeLoading() {
  return (
    <PageLoadingShell>
      {/* Cabecera skeleton */}
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/80 pt-[env(safe-area-inset-top)] backdrop-blur-md md:border-[#2f3336] md:pt-0">
        <div className="grid grid-cols-3 items-center px-4 py-2.5 md:hidden">
          <div className="flex justify-start">
            <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-800" />
          </div>
          <div className="flex justify-center">
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-[#16181c]">
              <SantaHatIcon className="h-5 w-5" />
            </div>
          </div>
          <div className="flex justify-end">
            <div className="h-5 w-16 animate-pulse rounded-full bg-zinc-900" />
          </div>
        </div>

        <div className="hidden items-center justify-between px-4 py-3 md:flex">
          <div className="space-y-1.5">
            <div className="h-5 w-16 animate-pulse rounded bg-zinc-800" />
            <div className="h-3 w-32 animate-pulse rounded bg-zinc-900" />
          </div>
          <div className="h-6 w-16 animate-pulse rounded-full bg-zinc-900" />
        </div>

        <div className="grid grid-cols-3 border-t border-zinc-800/80 md:border-[#2f3336]">
          <div className="flex justify-center py-3">
            <div className="h-4 w-14 animate-pulse rounded bg-zinc-800" />
          </div>
          <div className="flex justify-center py-3">
            <div className="h-4 w-16 animate-pulse rounded bg-zinc-900" />
          </div>
          <div className="flex justify-center py-3">
            <div className="h-4 w-16 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      </div>

      {/* Caja de publicar skeleton */}
      <div className="flex gap-3 border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]">
        <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
        <div className="flex-1 space-y-3">
          <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-900" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-900" />
        </div>
      </div>

      {/* Posts skeleton */}
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="flex gap-3 border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]"
        >
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-16 animate-pulse rounded bg-zinc-900" />
            </div>
            <div className="h-3.5 w-full animate-pulse rounded bg-zinc-900" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-zinc-900" />
            <div className="flex justify-between pt-2">
              <div className="h-3 w-8 animate-pulse rounded bg-zinc-900" />
              <div className="h-3 w-8 animate-pulse rounded bg-zinc-900" />
              <div className="h-3 w-8 animate-pulse rounded bg-zinc-900" />
              <div className="h-3 w-8 animate-pulse rounded bg-zinc-900" />
            </div>
          </div>
        </div>
      ))}
    </PageLoadingShell>
  );
}
