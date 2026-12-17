import type { Metadata } from "next";
import { headers } from "next/headers";
import { ThemeProvider } from "next-themes";
import { Suspense, type ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { StoreProvider } from "@/lib/store/store-context";
import { AppearanceSync } from "@/components/reader/AppearanceSync";
import "./fonts.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Reader",
  description: "A simple EPUB reader",
};

/**
 * Renders the page per request. The Content-Security-Policy (src/proxy.ts) uses a fresh nonce
 * per request, and Next.js can only put that nonce on its inline scripts when it renders the
 * page at request time; a build-time static page would carry scripts the policy blocks.
 * Reading the request's headers does that, and also gives next-themes the nonce for its own
 * inline script (it sets the theme class before first paint, so there is no flash).
 */
async function PerRequest({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem nonce={nonce}>
      <AppearanceSync />
      <StoreProvider>{children}</StoreProvider>
      <Toaster />
    </ThemeProvider>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense>
          <PerRequest>{children}</PerRequest>
        </Suspense>
      </body>
    </html>
  );
}
