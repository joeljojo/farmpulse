"use client";

// Remembered area (FP-1.5): <RememberArea> saves the area being viewed; <LastAreaLink> offers it on the home page.
import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { adviceHref } from "@/lib/places/href";
import { clearLastArea, LAST_AREA_KEY, parseLastArea, saveLastArea, type LastArea } from "@/lib/places/last-area";
import { fill, strings } from "@/lib/strings";

export function RememberArea({ area }: { area: LastArea }) {
  const { county, countySlug, subcounty, subcountySlug, lat, lon } = area;
  useEffect(() => {
    saveLastArea({ county, countySlug, subcounty, subcountySlug, lat, lon });
  }, [county, countySlug, subcounty, subcountySlug, lat, lon]);
  return null;
}

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}
function readRaw(): string | null {
  try {
    return localStorage.getItem(LAST_AREA_KEY);
  } catch {
    return null;
  }
}

export function LastAreaLink() {
  // Server render and first paint have no storage: nothing is shown until hydrated.
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const area = useMemo(() => parseLastArea(raw), [raw]);
  if (!area) return null;

  const label = `${area.subcounty}, ${fill(strings.search.county, { county: area.county })}`;
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-border bg-accent-soft p-1 pl-3">
      <span className="sr-only">{strings.home.continueHint}: </span>
      <Link
        href={adviceHref(area)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-2 font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="truncate">{fill(strings.home.continue, { area: label })}</span>
        <ArrowRight className="size-4 shrink-0" aria-hidden />
      </Link>
      <button
        type="button"
        onClick={() => {
          clearLastArea();
          listeners.forEach((l) => l());
        }}
        aria-label={strings.home.forget}
        title={strings.home.forget}
        className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export type { LastArea };
