import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk, Kantumruy_Pro } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { SessionWatcher } from "@/components/SessionWatcher";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { PendingRoleBanner } from "@/components/PendingRoleBanner";
import { LanguageProvider } from "@/lib/i18n";

// Headings: a characterful grotesque. Body: a calm, open grotesque. Khmer glyphs: Kantumruy Pro.
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
  display: "swap",
});
const body = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});
const khmer = Kantumruy_Pro({
  subsets: ["khmer"],
  weight: ["400", "500", "600", "700"],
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
