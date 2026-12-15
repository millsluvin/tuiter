import { SantaHatIcon } from "@/components/SantaHatIcon";

interface PageLoadingShellProps {
  children: React.ReactNode;
  isChat?: boolean;
}

export function PageLoadingShell({
  children,
  isChat = false,
}: PageLoadingShellProps) {
  return (
    <div className="min-h-screen bg-[#000000] text-[#e7e9ea]">
      <div
        className={`mx-auto flex ${
          isChat ? "max-w-[1440px] justify-start" : "max-w-[1260px] justify-center"
        }`}
      >
        {/* Hueco lateral izquierdo en escritorio */}
        <aside
          aria-hidden="true"
          className="hidden h-screen w-[76px] shrink-0 flex-col justify-between px-2 py-4 md:flex xl:w-[260px] xl:px-4"
        >
          <div className="flex flex-col items-center gap-3 xl:items-stretch">
            <div className="mb-2 flex items-center gap-3 self-center p-3 xl:self-start">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2f3336] bg-[#16181c]">
                <SantaHatIcon className="h-6 w-6" />
              </div>
              <span className="hidden text-xl font-extrabold tracking-tight text-white xl:inline">
                Tuiter
              </span>
            </div>
            <div className="space-y-2 px-1">
              <div className="h-10 rounded-full bg-zinc-900/70" />
              <div className="h-10 rounded-full bg-zinc-900/50" />
              <div className="h-10 rounded-full bg-zinc-900/50" />
              <div className="h-10 rounded-full bg-zinc-900/50" />
            </div>
          </div>
        </aside>

        {/* Columna central */}
        <main
          className={`min-h-screen w-full border-x-0 bg-[#000000] ${
            isChat
              ? "min-w-0 flex-1 pb-0 md:border-l md:border-[#2f3336]"
              : "max-w-none pb-20 md:max-w-[600px] md:border-x md:border-[#2f3336] md:pb-0"
          }`}
        >
          {children}
        </main>

        {/* Hueco lateral derecho en escritorio XL */}
        {!isChat && (
          <aside
            aria-hidden="true"
            className="hidden h-screen w-[320px] shrink-0 flex-col gap-4 px-5 py-4 xl:flex"
          >
            <div className="h-24 rounded-2xl border border-[#2f3336] bg-[#16181c]/70" />
            <div className="h-72 rounded-2xl border border-[#2f3336] bg-[#16181c]/70" />
          </aside>
        )}
      </div>

      {/* Barra inferior placeholder en móvil */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-30 flex min-h-[54px] items-center justify-around border-t border-zinc-800/80 bg-[#000000]/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="h-6 w-10 rounded-full bg-zinc-900/80" />
        <div className="h-6 w-10 rounded-full bg-zinc-900/60" />
        <div className="h-6 w-10 rounded-full bg-zinc-900/60" />
        <div className="h-6 w-10 rounded-full bg-zinc-900/60" />
      </div>
    </div>
  );
}
