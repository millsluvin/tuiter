import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tuiter · Comunidad de Discord",
  description:
    "Microblogging en tiempo real para nuestra comunidad de amigos en Discord.",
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
