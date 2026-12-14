import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function ChatLoading() {
  return (
    <PageLoadingShell isChat>
      <div className="flex h-[calc(100dvh-54px)] flex-col md:h-screen">
        {/* Cabecera */}
        <div className="border-b border-zinc-800/80 px-4 py-3 md:border-[#2f3336]">
          <div className="flex items-center justify-between">
            <div className="space-y-1.5">
              <div className="h-5 w-28 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-44 animate-pulse rounded bg-zinc-900" />
            </div>
            <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-900" />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-8 w-8 animate-pulse rounded-full bg-zinc-800"
              />
            ))}
          </div>
        </div>

        {/* Mensajes */}
        <div className="flex-1 space-y-4 overflow-hidden px-4 py-4">
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} className="flex items-start gap-3">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-800" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-800" />
                  <div className="h-3 w-12 animate-pulse rounded bg-zinc-900" />
                </div>
                <div className="h-10 w-3/4 animate-pulse rounded-2xl bg-zinc-900" />
              </div>
            </div>
          ))}
        </div>

        {/* Input inferior */}
        <div className="border-t border-zinc-800/80 px-4 py-3 md:border-[#2f3336]">
          <div className="h-11 w-full animate-pulse rounded-2xl bg-zinc-900" />
        </div>
      </div>
    </PageLoadingShell>
  );
}
