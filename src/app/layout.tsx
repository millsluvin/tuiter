import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { getThemeInitScript } from "@/lib/theme";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { ThemeProvider } from "@/components/ThemeProvider";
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
  applicationName: "Tuiter",
  manifest: "/manifest.webmanifest",
  title: "Tuiter · Comunidad de Discord",
  description:
    "Microblogging en tiempo real para nuestra comunidad de amigos en Discord.",
  appleWebApp: {
    capable: true,
    title: "Tuiter",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/icon", type: "image/png", sizes: "32x32" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
  },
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
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="dark"
      className="dark"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: getThemeInitScript() }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.className} bg-[var(--bg-primary)] text-[var(--text-primary)] antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--text-strong)]`}
      >
        <ThemeProvider>
          <PwaRegistrar />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
