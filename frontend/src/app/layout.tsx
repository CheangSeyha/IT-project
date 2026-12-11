import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import "./globals.css";
import { SessionWatcher } from "@/components/SessionWatcher";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { PendingRoleBanner } from "@/components/PendingRoleBanner";
import { LanguageProvider } from "@/lib/i18n";

// Headings: a characterful grotesque. Body: a calm, open grotesque. Khmer glyphs: Kantumruy Pro.
// Self-hosted variable fonts (see fonts/README.md): the build never calls Google Fonts.
const display = localFont({
  src: "./fonts/bricolage-grotesque-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-display",
  display: "swap",
});
const body = localFont({
  src: "./fonts/hanken-grotesk-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});
const khmer = localFont({
  src: "./fonts/kantumruy-pro-khmer-wght-normal.woff2",
  weight: "100 700",
  variable: "--font-khmer",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OpportunityHub | Jobs, Internships, Upskilling & Scholarships",
  description:
    "Find jobs, internships, scholarships and courses in Cambodia and abroad, in one place, in English and Khmer.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable} ${khmer.variable}`}>
      <body className="antialiased bg-paper text-ink selection:bg-accent-200 selection:text-ink">
        <LanguageProvider>
          <VerifyEmailBanner />
          <PendingRoleBanner />
          {children}
          <Toaster position="bottom-right" richColors closeButton />
          <SessionWatcher />
        </LanguageProvider>
      </body>
    </html>
  );
}
