// Advice page for one area (FP-1.5): /advice/{county}/{sub-county}?lat=&lon=.
// The path names the area and is prerendered for all 290 sub-counties; lat/lon (the weather cell) are read per
// request. All URL data is read inside <Suspense>, so a navigation shows the page frame at once (instant shell).
// The weather's freshness shows above the content (FP-2.5); the advice itself arrives in Phase 3.
import { Info, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { RememberArea } from "@/components/location-picker/last-area";
import { WeatherStatus } from "@/components/weather/weather-status";
import { cellId } from "@/lib/advice/grid";
import { allAreaParams, findSubcounty, resolveArea } from "@/lib/places/area";
import { adviceHref } from "@/lib/places/href";
import { fill, strings } from "@/lib/strings";
import { loadAreaWeather } from "@/lib/weather/area-weather";

const t = strings.area;

export async function generateStaticParams() {
  return allAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/advice/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return {
    title: `${fill(t.metaTitle, names)} · ${strings.app.name}`,
    description: fill(t.metaDescription, names),
  };
}

/** −0.90 with a real minus sign, as in the mockup. */
const coord = (n: number) => n.toFixed(2).replace("-", "−");

async function AreaDetails({
  county,
  subcounty,
  searchParams,
}: {
  county: string;
  subcounty: string;
  searchParams: PageProps<"/advice/[county]/[subcounty]">["searchParams"];
}) {
  const resolved = await resolveArea(county, subcounty, await searchParams);
  if (resolved.kind === "notFound") notFound();
  if (resolved.kind === "redirect") redirect(resolved.href);
  const { area } = resolved;

  return (
    <>
      <p className="mt-1 text-muted-foreground" data-testid="area-subtitle">
        {fill(t.subtitle, { county: area.county.name, lat: coord(area.lat), lon: coord(area.lon) })}
      </p>
      <RememberArea
        area={{
          county: area.county.name,
          countySlug: area.county.slug,
          subcounty: area.subcounty.name,
          subcountySlug: area.subcounty.slug,
          lat: area.lat,
          lon: area.lon,
        }}
      />
    </>
  );
}

/** The area's weather, or how old it is and why (FP-2.5). Redirects and unknown areas are AreaDetails' job. */
async function AreaWeather({ params, searchParams }: AreaProps) {
  const { county, subcounty } = await params;
  const resolved = await resolveArea(county, subcounty, await searchParams);
  if (resolved.kind !== "ok") return null;
  const { area } = resolved;
  const weather = await loadAreaWeather(cellId(area.lat, area.lon));
  const retryHref = adviceHref({
    countySlug: area.county.slug,
    subcountySlug: area.subcounty.slug,
    lat: area.lat,
    lon: area.lon,
  });
  return <WeatherStatus weather={weather} retryHref={retryHref} />;
}

type AreaProps = Pick<PageProps<"/advice/[county]/[subcounty]">, "params" | "searchParams">;

/** The header with the area chip. Until the area is known, the plain header. */
async function AreaHeader({ params }: Pick<AreaProps, "params">) {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  return <AppHeader area={s && { subcounty: s.name, county: s.county }} />;
}

async function AreaHeading({ params, searchParams }: AreaProps) {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) notFound();

  return (
    <>
      <h1 className="text-[19px] font-semibold tracking-tight md:text-[22px]">{fill(t.title, { subcounty: s.name })}</h1>
      <Suspense fallback={<p className="mt-1 text-muted-foreground">{t.loading}</p>}>
        <AreaDetails county={county} subcounty={subcounty} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

export default function AdvicePage({ params, searchParams }: PageProps<"/advice/[county]/[subcounty]">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<AppHeader />}>
        <AreaHeader params={params} />
      </Suspense>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-12 md:px-7">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="min-w-0">
            <Suspense fallback={<p className="text-muted-foreground">{t.loading}</p>}>
              <AreaHeading params={params} searchParams={searchParams} />
            </Suspense>
          </div>
          <span className="flex-1" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
          >
            <MapPin className="size-4" aria-hidden />
            {t.change}
          </Link>
        </div>

        <div className="mb-4">
          <Suspense fallback={<p className="text-sm text-muted-foreground">{strings.weather.loading}</p>}>
            <AreaWeather params={params} searchParams={searchParams} />
          </Suspense>
        </div>

        <section className="rounded-xl border border-border bg-card p-[18px]">
          <h2 className="flex items-center gap-2 font-semibold">
            <Info className="size-4 text-info" aria-hidden />
            {t.comingTitle}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{t.comingBody}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t.shareHint}</p>
        </section>
      </main>
    </div>
  );
}
