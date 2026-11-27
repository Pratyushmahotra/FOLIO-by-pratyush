import type { Metadata } from "next";
import { Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const appName = process.env.NEXT_PUBLIC_APP_NAME || "Folio";
const appTagline =
  process.env.NEXT_PUBLIC_APP_TAGLINE ||
  "A quiet, visual library for serious writing and research.";

export const metadata: Metadata = {
  title: `${appName} — ${appTagline}`,
  description: appTagline,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${newsreader.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased selection:bg-accent-soft selection:text-accent-ink">
        {children}
      </body>
    </html>
  );
}
