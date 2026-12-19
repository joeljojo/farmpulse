"use client";

// "You are offline" bar (FP-6.1, UAT-FP-16). When the connection drops, it says when the page on screen was saved:
// the Date header of the copy the service worker keeps (src/sw.ts). Hidden while online.
import { RotateCw, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { fill, strings } from "@/lib/strings";

const t = strings.offline;

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** "16 Dec, 14:05" in Kenya time, like the rest of the app. */
export function savedTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/** When the saved copy of this URL was fetched, or null if there is none (or no Cache Storage). */
async function savedAt(url: string): Promise<Date | null> {
  if (!("caches" in window)) return null;
  const cached = await caches.match(url);
  const header = cached?.headers.get("date");
  const date = header ? new Date(header) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [saved, setSaved] = useState<{ url: string; date: Date | null } | null>(null);
  const url = typeof window === "undefined" ? "" : window.location.href;

  useEffect(() => {
    if (online) return;
    let live = true;
    const href = window.location.href;
    savedAt(href)
      .catch(() => null)
      .then((date) => live && setSaved({ url: href, date }));
    return () => {
      live = false;
    };
  }, [online]);

  if (online) return null;
  const date = saved?.url === url ? saved.date : null;
  return (
    <div
      role="status"
      data-testid="offline-notice"
      className="flex items-start gap-2 border-b border-border bg-warn-bg px-4 py-2 text-sm text-foreground md:px-7"
    >
      <WifiOff className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <p className="flex-1">
        {date ? fill(t.noticeSaved, { time: savedTime(date) }) : t.noticeLive} {t.noticeOnlyCached}
      </p>
    </div>
  );
}

/** Reloads the page that could not be opened (the offline fallback keeps its URL). */
export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 font-semibold focus-visible:outline-2 focus-visible:outline-ring"
    >
      <RotateCw className="size-4" aria-hidden />
      {t.retry}
    </button>
  );
}
