// Shown by the service worker (src/sw.ts) for a page that was never saved on this device. Static and precached.
import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { LastAreaLink } from "@/components/location-picker/last-area";
import { RetryButton } from "@/components/offline/offline-notice";
import { strings } from "@/lib/strings";

const t = strings.offline;

export const metadata: Metadata = { title: `${t.title} · ${strings.app.name}`, robots: { index: false } };

export default function OfflinePage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-4 px-4 py-12">
        <WifiOff className="size-8 text-muted-foreground" aria-hidden />
        <h1 className="text-[22px] font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.body}</p>
        <section aria-label={t.lastArea} className="w-full">
          <LastAreaLink />
        </section>
        <RetryButton />
      </main>
    </div>
  );
}
