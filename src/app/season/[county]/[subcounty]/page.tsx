// Season page for one area (FP-4.2): /season/{county}/{sub-county}?lat=&lon=. This season against 1991–2020 at this
// spot: onset, rain so far, longest dry spell, the cumulative band chart with its plain-language caption, rainy days per
// month and planting windows. Between seasons it shows the next season's band and usual onset.
// The popular areas' shells are prerendered; the rest render on their first visit (ADR 0010 §5).
import type { Metadata } from "next";
import { io } from "next/cache";
import { after } from "next/server";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { CumulativeChart } from "@/components/season/cumulative-chart";
import { PlantingWindows } from "@/components/season/planting-windows";
import { RainyDaysChart } from "@/components/season/rainy-days";
import { SeasonKpis } from "@/components/season/season-kpis";
import { WeatherStatus } from "@/components/weather/weather-status";
import { nairobiNow } from "@/lib/advice/advice";
import { cellId } from "@/lib/advice/grid";
import { currentSeason, nextSeason } from "@/lib/advice/season";
import { findSubcounty, type AreaView } from "@/lib/places/area";
import { areaHref, pageChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { buildOutlook, SeasonTodayMissingError, type SeasonOutlook } from "@/lib/season/outlook";
import { fill, strings } from "@/lib/strings";
import { loadAreaWeather, type AreaWeather } from "@/lib/weather/area-weather";
import { getNormals, peekNormals } from "@/lib/weather/normals";
import { getRecentRain } from "@/lib/weather/recent-rain";

const t = strings.season;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/season/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return { title: `${fill(t.metaTitle, names)} · ${strings.app.name}`, description: fill(t.metaDescription, names) };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Short rains 2026 · Gatundu North", or the next season between seasons. */
async function subtitle(area: AreaView) {
  await io();
  const today = nairobiNow(new Date()).slice(0, 10);
  const now = currentSeason(today);
  const season = now ?? nextSeason(today);
  const values = {
    season: capital(strings.advice.seasons[season.key]),
    year: season.start.slice(0, 4),
    subcounty: area.subcounty.name,
  };
  return fill(now ? t.subtitle : t.subtitleNext, values);
}

function outlookFor(weather: AreaWeather, input: Omit<Parameters<typeof buildOutlook>[0], "bundle">): SeasonOutlook | null {
  if (weather.kind !== "ok") return null;
  try {
    return buildOutlook({ ...input, bundle: weather.result.bundle });
  } catch (error) {
    if (error instanceof SeasonTodayMissingError) return null;
    throw error;
  }
}

async function AreaSeason(props: AreaPageProps) {
  const loaded = await loadArea(props, "season");
  if (!loaded) return null;
  const { area, search } = loaded;
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };
  const id = cellId(area.lat, area.lon);

  // Cache ages and "today" read the clock: per request, never in the prerendered shell.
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

  const outlook = outlookFor(weather, { now: new Date(), normals, recentRain });
  return (
    <>
      <div className="mb-4">
        <WeatherStatus
          weather={outlook ? weather : { kind: "unavailable" }}
          retryHref={areaHref("season", link, pageChoice(search))}
        />
      </div>
      {outlook && (
        <div className="flex flex-col gap-4" data-testid="season">
          <SeasonKpis outlook={outlook} />
          <CumulativeChart outlook={outlook} />
          <div className="grid gap-4 min-[821px]:grid-cols-2">
            <PlantingWindows windows={outlook.windows} />
            {outlook.rainyDays.length > 0 && <RainyDaysChart months={outlook.rainyDays} />}
          </div>
        </div>
      )}
    </>
  );
}

export default function SeasonPage({ params, searchParams }: PageProps<"/season/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="season"
      params={params}
      searchParams={searchParams}
      title={() => t.title}
      subtitle={subtitle}
    >
      <AreaSeason params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
