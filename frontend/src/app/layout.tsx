import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import "./globals.css";
import { SessionWatcher } from "@/components/SessionWatcher";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { LanguageProvider } from "@/lib/i18n";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "OpportunityHub | Jobs, Internships, Upskilling & Scholarships",
  description: "A centralized platform that automatically crawls and aggregates opportunities across Cambodia and internationally with faceted search.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased selection:bg-blue-500/10 selection:text-blue-700`}
      >
        <LanguageProvider>
          <VerifyEmailBanner />
          {children}
          <Toaster position="bottom-right" richColors closeButton />
          <SessionWatcher />
        </LanguageProvider>
      </body>
    </html>
  );
}
