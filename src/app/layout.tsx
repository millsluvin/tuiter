import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

function getSiteUrl(): URL {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ||
    "https://tuiter-d41x.vercel.app";

  try {
    return new URL(raw);
  } catch {
    return new URL("https://tuiter-d41x.vercel.app");
  }
}

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "Tuiter · Comunidad de Discord",
  description:
    "Microblogging en tiempo real para nuestra comunidad de amigos en Discord.",
  openGraph: {
    title: "Tuiter · Comunidad de Discord",
    description:
      "Microblogging en tiempo real para nuestra comunidad de amigos en Discord.",
    url: "/",
    siteName: "Tuiter",
    locale: "es_ES",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Tuiter · Comunidad de Discord",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Tuiter · Comunidad de Discord",
    description:
      "Microblogging en tiempo real para nuestra comunidad de amigos en Discord.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Tuiter · Comunidad de Discord",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body
        className={`${inter.className} bg-[#000000] text-[#e7e9ea] antialiased selection:bg-[#1d9bf0]/30 selection:text-white`}
      >
        {children}
      </body>
    </html>
  );
}
