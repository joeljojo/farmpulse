// County rain map (FP-4.3): /map/{county}/{sub-county}?lat=&lon=&days=7|16&view=map|grid|table. Rain expected in each
// of the 47 counties, from one Firestore read (areaMaps/latest, rebuilt daily by the cron job), with the visitor's
// area pinned. The popular areas' shells are prerendered; the rest render on their first visit (ADR 0010 §5).
import { CloudOff, Info, MessageSquareQuote } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { Panel } from "@/components/advice/panel";
import { CountyMap, Legend } from "@/components/map/county-map";
import { CountyGrid, CountyTable, MapControls, RankLists, YourCounty } from "@/components/map/map-views";
import { addDays } from "@/lib/advice/season";
import { formatAge } from "@/lib/format/age";
import { shortDate } from "@/lib/format/dates";
import { getAreaMap } from "@/lib/map/area-map";
import type { Period } from "@/lib/map/area-map-types";
import { subcountyPath } from "@/lib/map/kenya-map";
import { mapCaption, mapView } from "@/lib/map/view";
import { findSubcounty } from "@/lib/places/area";
import { mapChoice, pageChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { fill, strings } from "@/lib/strings";

const t = strings.map;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/map/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  return {
    title: `${t.metaTitle} · ${strings.app.name}`,
    description: fill(t.metaDescription, { subcounty: s.name, county: s.county }),
  };
}

async function Controls(props: AreaPageProps) {
  const loaded = await loadArea(props, "map");
  if (!loaded) return null;
  const { area, search } = loaded;
  const { days, view } = mapChoice(search);
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };
  return <MapControls link={link} choice={pageChoice(search)} period={Number(days) as Period} view={view} />;
}

async function AreaMapContent(props: AreaPageProps) {
  const loaded = await loadArea(props, "map");
  if (!loaded) return null;
  const { area, search } = loaded;
  const { days, view: kind } = mapChoice(search);
  const period = Number(days) as Period;

  // The map's age reads the clock: per request, never in the prerendered shell.
  await io();
  const result = await getAreaMap();
  if (!result) {
    return (
      <section role="alert" className="flex items-start gap-3 rounded-xl border border-border bg-card p-[18px]" data-testid="map-unavailable">
        <CloudOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="font-semibold">{t.unavailableTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.unavailableBody}</p>
        </div>
      </section>
    );
  }

  const view = mapView(result.map, period, area.county.slug);
  const caption = mapCaption(view);
  const to = period === 7 ? addDays(result.map.from, 6) : result.map.to;
  return (
    <div className="grid gap-4 min-[821px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" data-testid="area-map" data-view={kind}>
      <Panel>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <p className="text-xs text-muted-foreground" data-testid="map-updated">
            {fill(t.updated, { age: formatAge(result.ageMs) })}
            {result.source === "stale" && <> · {t.staleNote}</>}
          </p>
          {kind !== "table" && <Legend period={period} />}
        </div>
        {kind === "map" && (
          <CountyMap
            view={view}
            caption={caption}
            area={{
              subcounty: area.subcounty.name,
              outline: subcountyPath(area.county.slug, area.subcounty.slug),
              lat: area.lat,
              lon: area.lon,
            }}
          />
        )}
        {kind === "grid" && <CountyGrid view={view} />}
        {kind === "table" && <CountyTable view={view} />}

        <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid="map-caption">
          <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
          <span>{caption}</span>
        </p>
        {kind === "map" && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-px size-[13px] shrink-0" aria-hidden />
            {t.hint}
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {strings.chart.source}: {fill(t.source, { from: shortDate(result.map.from), to: shortDate(to) })}
        </p>
      </Panel>
      <div className="flex flex-col gap-4">
        <YourCounty view={view} />
        <RankLists view={view} />
      </div>
    </div>
  );
}

export default function MapPage({ params, searchParams }: PageProps<"/map/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="map"
      params={params}
      searchParams={searchParams}
      title={(_, search) => fill(t.title, { days: mapChoice(search).days })}
      subtitle={() => t.subtitle}
      action={<Controls params={params} searchParams={searchParams} />}
    >
      <AreaMapContent params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
