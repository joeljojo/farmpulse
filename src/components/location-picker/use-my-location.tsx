"use client";

// FP-1.4 "Use my location": browser geolocation, rounded to 0.1° on the device before anything is sent
// (spec 2.3, CLAUDE.md rule 3), then GET /api/locate for the sub-county.
import { LocateFixed, LoaderCircle, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { roundToGrid } from "@/lib/advice/grid";
import { strings } from "@/lib/strings";
import { locateResponseSchema, type LocatedArea } from "@/lib/schemas/locate";

type Problem = "denied" | "unavailable" | "timeout" | "unsupported" | "outside" | "failed";

const GEO_OPTIONS: PositionOptions = {
  // ~11 km rounding makes high accuracy pointless; low accuracy is faster and kinder to the battery.
  enableHighAccuracy: false,
  timeout: 15_000,
  maximumAge: 10 * 60_000,
};

function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, GEO_OPTIONS));
}

export function UseMyLocation({
  onLocated,
  onProblem,
  describedBy,
}: {
  onLocated: (area: LocatedArea) => void;
  /** Called when the location cannot be used (denied, unavailable, outside Kenya…), after the message shows. */
  onProblem?: () => void;
  /** Id of the text that explains what happens to the location (shown before the browser asks). */
  describedBy?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setShownProblem] = useState<Problem | null>(null);
  const setProblem = (next: Problem | null) => {
    setShownProblem(next);
    if (next) onProblem?.();
  };

  const run = async () => {
    setProblem(null);
    if (!("geolocation" in navigator)) return setProblem("unsupported");
    setBusy(true);
    try {
      let position: GeolocationPosition;
      try {
        position = await currentPosition();
      } catch (error) {
        const code = (error as GeolocationPositionError).code;
        return setProblem(code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable");
      }
      // Round here: the exact position never leaves the device.
      const lat = roundToGrid(position.coords.latitude).toFixed(1);
      const lon = roundToGrid(position.coords.longitude).toFixed(1);
      const res = await fetch(`/api/locate?${new URLSearchParams({ lat, lon })}`);
      if (!res.ok) return setProblem("failed");
      const { location } = locateResponseSchema.parse(await res.json());
      if (!location) return setProblem("outside");
      onLocated(location);
    } catch {
      setProblem("failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={run} disabled={busy} aria-describedby={describedBy} className="h-12 w-full gap-2 text-base font-semibold">
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <LocateFixed className="size-5" aria-hidden />}
        {busy ? strings.geo.finding : strings.geo.button}
      </Button>
      <div role="alert">
        {problem && (
          <p className="flex items-start gap-2 rounded-lg bg-warn-bg p-3 text-sm text-warn">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{strings.geo[problem]}</span>
          </p>
        )}
      </div>
    </div>
  );
}
