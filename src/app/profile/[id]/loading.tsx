import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function ProfileLoading() {
  return (
    <PageLoadingShell>
      {/* Cabecera superior */}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-zinc-800/80 bg-black/80 px-4 py-3 backdrop-blur-md md:border-[#2f3336]">
        <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-800" />
        <div className="space-y-1.5">
          <div className="h-4 w-28 animate-pulse rounded bg-zinc-800" />
          <div className="h-3 w-20 animate-pulse rounded bg-zinc-900" />
        </div>
      </div>

      {/* Banner y avatar */}
      <div className="h-28 w-full animate-pulse bg-zinc-900/70" />
      <div className="border-b border-zinc-800/80 px-4 pb-4 md:border-[#2f3336]">
        <div className="-mt-12 flex items-end justify-between">
          <div className="h-24 w-24 animate-pulse rounded-full border-4 border-black bg-zinc-800" />
          <div className="flex gap-2">
            <div className="h-8 w-28 animate-pulse rounded-full bg-zinc-800" />
            <div className="h-8 w-28 animate-pulse rounded-full bg-zinc-900" />
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-5 w-40 animate-pulse rounded bg-zinc-800" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-900" />
          <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-900" />
        </div>
      </div>

      {/* Pestañas del perfil */}
      <div className="grid grid-cols-4 border-b border-zinc-800/80 md:border-[#2f3336]">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex justify-center py-3">
            <div className="h-4 w-12 animate-pulse rounded bg-zinc-900" />
          </div>
        ))}
      </div>

      {/* Posts skeleton */}
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex gap-3 border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]"
        >
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-800" />
            <div className="h-3.5 w-full animate-pulse rounded bg-zinc-900" />
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      ))}
    </PageLoadingShell>
  );
}
