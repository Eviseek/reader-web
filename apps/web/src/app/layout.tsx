import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { StoreProvider } from "@/lib/store/store-context";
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
 */
async function PerRequest({ children }: { children: ReactNode }) {
  await connection();
  return children;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><StoreProvider>
          <Suspense>
            <PerRequest>{children}</PerRequest>
          </Suspense>
        </StoreProvider>
        <Toaster />
      </body>
    </html>
  );
}
