import type { Metadata, Viewport } from "next";
import { SerwistProvider } from "@serwist/turbopack/react";
import { Inter } from "next/font/google";
import { OfflineNotice } from "@/components/offline/offline-notice";
import { ThemeScript } from "@/components/theme/theme-script";
import { strings } from "@/lib/strings";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: strings.app.name,
  description: strings.app.description,
  applicationName: strings.app.name,
  appleWebApp: { capable: true, title: strings.app.name, statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

// The header bar colour (--card) in each theme.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#16231c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by ThemeScript before paint, so the server markup differs from the client's.
    <html lang="en" className={`${inter.variable} h-full`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        {/* The service worker (src/sw.ts) is for production builds only; dev and e2e-dev stay uncached. */}
        <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV !== "production"} reloadOnOnline={false}>
          <OfflineNotice />
          {children}
        </SerwistProvider>
      </body>
    </html>
  );
}
