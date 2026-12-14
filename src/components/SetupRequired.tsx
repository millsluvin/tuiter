import { Database, FileCode2, KeyRound } from "lucide-react";
import { SantaHatIcon } from "@/components/SantaHatIcon";

export function SetupRequired() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-[#e7e9ea]">
      <div className="w-full max-w-xl rounded-2xl border border-[#2f3336] bg-[#16181c] p-6 sm:p-8">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#2f3336] bg-black/40 px-3 py-1 text-xs font-semibold text-[#e7e9ea]">
          <SantaHatIcon className="h-4 w-4" />
          Tuiter · Configuración inicial
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">
          Conecta Supabase para empezar
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#71767b]">
          Aún no se han detectado las variables de entorno{" "}
          <code className="rounded bg-black/50 px-1.5 py-0.5 text-xs text-[#e7e9ea]">
            NEXT_PUBLIC_SUPABASE_URL
          </code>{" "}
          y{" "}
          <code className="rounded bg-black/50 px-1.5 py-0.5 text-xs text-[#e7e9ea]">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>
          .
        </p>

        <ol className="mt-6 space-y-3 text-sm">
          <li className="flex items-start gap-3 rounded-xl border border-[#2f3336] bg-black/40 p-3.5">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#1d9bf0]" />
            <div>
              <p className="font-medium text-white">
                1. Ejecuta el esquema SQL en Supabase
              </p>
              <p className="mt-0.5 text-xs text-[#71767b]">
                Pega el contenido de{" "}
                <code className="text-[#e7e9ea]">supabase/schema.sql</code> en el
                SQL Editor de tu proyecto Supabase.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#2f3336] bg-black/40 p-3.5">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#1d9bf0]" />
            <div>
              <p className="font-medium text-white">
                2. Activa Discord OAuth2 en Supabase Auth
              </p>
              <p className="mt-0.5 text-xs text-[#71767b]">
                Configura el proveedor Discord con tu Client ID y Client Secret
                del Discord Developer Portal.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#2f3336] bg-black/40 p-3.5">
            <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1d9bf0]" />
            <div>
              <p className="font-medium text-white">
                3. Crea tu archivo .env.local
              </p>
              <p className="mt-0.5 text-xs text-[#71767b]">
                Copia <code className="text-[#e7e9ea]">.env.example</code> a{" "}
                <code className="text-[#e7e9ea]">.env.local</code>, rellena las
                claves y revisa el <code className="text-[#e7e9ea]">README.md</code>.
              </p>
            </div>
          </li>
        </ol>
      </div>
    </main>
  );
}
