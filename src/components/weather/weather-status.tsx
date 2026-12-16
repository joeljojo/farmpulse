// How fresh the weather is (FP-2.5): a quiet line when fresh, a banner when Open-Meteo failed and an older copy is
// shown, and a helpful card when there is no weather at all. Words and an icon, not colour alone (spec 1.7).
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { formatAge } from "@/lib/format/age";
import { fill, strings } from "@/lib/strings";
import type { AreaWeather } from "@/lib/weather/area-weather";

const t = strings.weather;

export function WeatherStatus({ weather, retryHref }: { weather: AreaWeather; retryHref: string }) {
  if (weather.kind === "unavailable") {
    return (
      <section
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-border bg-card p-[18px]"
        data-testid="weather-unavailable"
      >
        <CloudOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="font-semibold">{t.unavailableTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.unavailableBody}</p>
          <Link
            href={retryHref}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RefreshCw className="size-4" aria-hidden />
            {t.retry}
          </Link>
        </div>
      </section>
    );
  }

  const { source, ageMs } = weather.result;
  const age = formatAge(ageMs);
  if (source === "stale") {
    return (
      <div
        role="status"
        className="flex items-start gap-2 rounded-lg bg-warn-bg p-3 text-sm text-warn"
        data-testid="weather-stale"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          <b>{fill(t.staleTitle, { age })}.</b> {t.staleBody}
        </p>
      </div>
    );
  }
  return (
    <p className="text-sm text-muted-foreground" data-testid="weather-updated">
      {fill(t.updated, { age })}
    </p>
  );
}
