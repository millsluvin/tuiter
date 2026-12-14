import Link from "next/link";
import { Radio } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#000000] px-4 text-center text-[#e7e9ea]">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
        <Radio className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-extrabold text-white">
        Página no encontrada
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[#71767b]">
        Puede que esta publicación haya sido borrada o que el enlace no exista.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-[#1d9bf0] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1a8cd8]"
      >
        Volver al inicio
      </Link>
    </main>
  );
}
