import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function ChatLoading() {
  return (
    <PageLoadingShell isChat>
      <div className="flex h-[calc(100dvh-56px)] md:h-screen">
        {/* Panel izquierdo: lista de salas */}
        <div className="w-full shrink-0 animate-pulse border-r border-[#2f3336] p-3 md:w-[320px]">
          <div className="flex items-center justify-between gap-2 pb-3">
            <div className="h-6 w-28 rounded bg-zinc-800" />
            <div className="h-8 w-28 rounded-full bg-zinc-800" />
          </div>
          <div className="mb-4 h-9 w-full rounded-full bg-zinc-900" />
          <div className="space-y-2.5">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <div className="h-10 w-10 shrink-0 rounded-xl bg-zinc-800" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-32 rounded bg-zinc-800" />
                  <div className="h-3 w-44 rounded bg-zinc-900" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Panel derecho: sala activa en escritorio */}
        <div className="hidden min-w-0 flex-1 flex-col md:flex">
          <div className="flex items-center justify-between border-b border-[#2f3336] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-zinc-800" />
              <div className="space-y-1.5">
                <div className="h-4 w-40 rounded bg-zinc-800" />
                <div className="h-3 w-24 rounded bg-zinc-900" />
              </div>
            </div>
            <div className="h-8 w-24 rounded-full bg-zinc-900" />
          </div>

          <div className="flex-1 space-y-4 px-5 py-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex gap-3">
                <div className="h-9 w-9 shrink-0 rounded-full bg-zinc-800" />
                <div className="space-y-2">
                  <div className="h-3 w-36 rounded bg-zinc-800" />
                  <div className="h-4 w-72 rounded bg-zinc-900" />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#2f3336] p-4">
            <div className="h-11 w-full rounded-2xl bg-zinc-900" />
          </div>
        </div>
      </div>
    </PageLoadingShell>
  );
}
