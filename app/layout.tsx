import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Marketing fonts (DESIGN BRIEF): Fraunces display serif for headlines, Inter
// for body/UI. Loaded here so the landing route group can reference them; the
// /app UI keeps Geist.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headlines use 600/700 only; pinning weights keeps the Fraunces payload small
// (the extra opsz/SOFT/WONK axes bloated LCP on mobile).
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const appUrl = process.env.APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "GhostDesk — the back office for LinkedIn ghostwriters",
    template: "%s · GhostDesk",
  },
  description:
    "Voice profiles trained on each client, no-login approval links they tap on their phone, and white-label reports. We never touch your LinkedIn account.",
  applicationName: "GhostDesk",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
