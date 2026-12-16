// Advice page for one area (FP-1.5): /advice/{county}/{sub-county}?lat=&lon=.
// The path names the area and is prerendered for all 290 sub-counties; lat/lon (the weather cell) are read per
// request. All URL data is read inside <Suspense>, so a navigation shows the page frame at once (instant shell).
// The advice (FP-3.5) is worked out per request from the cached weather, normals and season rain; its crop and stage
// are URL parameters too. A missing normals record is computed after the response, so the page never waits for it.
import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { CompareCard } from "@/components/advice/compare-card";
import { CropBar } from "@/components/advice/crop-bar";
import { JobsCard } from "@/components/advice/jobs-card";
import { RainChart } from "@/components/advice/rain-chart";
import { SeasonCard } from "@/components/advice/season-card";
import { SoilCard } from "@/components/advice/soil-card";
import { TodayCard } from "@/components/advice/today-card";
import { WarningBars } from "@/components/advice/warning-bars";
import { AppHeader } from "@/components/app-header";
import { RememberArea } from "@/components/location-picker/last-area";
import { WeatherStatus } from "@/components/weather/weather-status";
import { buildAdvice, TodayMissingError, type Advice } from "@/lib/advice/advice";
import { cellId } from "@/lib/advice/grid";
import { allAreaParams, findSubcounty, resolveArea } from "@/lib/places/area";
import { adviceHref, cropChoice } from "@/lib/places/href";
import { fill, strings } from "@/lib/strings";
import { loadAreaWeather, type AreaWeather as AreaWeatherState } from "@/lib/weather/area-weather";
import { getNormals, peekNormals } from "@/lib/weather/normals";
import { getRecentRain } from "@/lib/weather/recent-rain";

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

/** Works out the advice, or null if the forecast does not reach today (a copy too old to use). */
function adviceFor(weather: AreaWeatherState, input: Omit<Parameters<typeof buildAdvice>[0], "bundle">): Advice | null {
  if (weather.kind !== "ok") return null;
  try {
    return buildAdvice({ ...input, bundle: weather.result.bundle });
  } catch (error) {
    if (error instanceof TodayMissingError) return null;
    throw error;
  }
}

/** Crop bar, weather freshness, warnings and the advice cards (FP-3.5). Redirects and unknown areas are AreaDetails' job. */
async function AreaAdvice({ params, searchParams }: AreaProps) {
  const { county, subcounty } = await params;
  const search = await searchParams;
  const resolved = await resolveArea(county, subcounty, search);
  if (resolved.kind !== "ok") return null;
  const { area } = resolved;
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };
  const { crop, stage } = cropChoice(search);
  const id = cellId(area.lat, area.lon);

  // Everything below reads the clock (cache ages, "today"): per request, never in the prerendered shell.
  await io();
  const [weather, normals, recentRain] = await Promise.all([loadAreaWeather(id), peekNormals(id), getRecentRain(id)]);
  if (!normals) {
    // The first visit to a cell computes its 1991–2020 normals (26–90 s) after the response is sent.
    after(() =>
      getNormals(id).catch((error: unknown) =>
        console.error(`normals/${id}: compute failed`, error instanceof Error ? error.message : error),
      ),
    );
  }

  const advice = adviceFor(weather, { now: new Date(), crop, stage, normals, recentRain });
  const retryHref = adviceHref(link, { crop, stage });
  return (
    <>
      <CropBar area={link} crop={crop} stage={stage} />
      <div className="mb-4">
        <WeatherStatus weather={advice ? weather : { kind: "unavailable" }} retryHref={retryHref} />
      </div>
      {advice && (
        <div className="flex flex-col gap-4" data-testid="advice">
          <WarningBars warnings={advice.warnings} today={advice.today} />
          <div className="grid gap-4 min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <TodayCard advice={advice} />
            <JobsCard advice={advice} />
          </div>
          <div className="grid gap-4 min-[821px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <RainChart advice={advice} />
            <SoilCard advice={advice} />
          </div>
          <div className="grid gap-4 min-[821px]:grid-cols-2">
            <CompareCard advice={advice} />
            <SeasonCard advice={advice} />
          </div>
        </div>
      )}
    </>
  );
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

        <Suspense fallback={<p className="text-sm text-muted-foreground">{strings.weather.loading}</p>}>
          <AreaAdvice params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
