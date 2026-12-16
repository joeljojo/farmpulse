// Market prices page (FP-5.1): /market/{county}/{sub-county}?lat=&lon=&market=. Wholesale bag prices at the nearest
// market with recent WFP prices (or the one chosen), month-on-month, and maize across markets (ADR 0011 §1–2).
import type { Metadata } from "next";
import { io } from "next/cache";
import { cache } from "react";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { Comparison, MarketSelect, PriceCards } from "@/components/market/market-views";
import { formatAge } from "@/lib/format/age";
import { getMarketSet } from "@/lib/market/prices";
import { marketView } from "@/lib/market/view";
import { findSubcounty, type AreaView } from "@/lib/places/area";
import { areaHref, marketChoice, pageChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { fill, strings } from "@/lib/strings";

const t = strings.market;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/market/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return { title: `${fill(t.metaTitle, names)} · ${strings.app.name}`, description: fill(t.metaDescription, names) };
}

/** One Firestore read per request, shared by the subtitle and the content. Reads the clock, so never prerendered. */
const loadMarkets = cache(async () => {
  await io();
  return getMarketSet();
});

async function viewFor(area: AreaView, search: Record<string, string | string[] | undefined>) {
  const result = await loadMarkets();
  if (!result) return { result, view: null };
  return { result, view: marketView(result.set, { lat: area.lat, lon: area.lon }, new Date(), marketChoice(search)) };
}

async function subtitleFor(area: AreaView, searchParams: AreaPageProps["searchParams"]): Promise<string> {
  const { view } = await viewFor(area, await searchParams);
  if (!view) return fill(t.subtitleNone, { subcounty: area.subcounty.name });
  return fill(view.isNearest ? t.subtitleNearest : t.subtitleChosen, { market: view.market.name, km: view.market.distanceKm });
}

async function Action(props: AreaPageProps) {
  const loaded = await loadArea(props, "market");
  if (!loaded) return null;
  const { area, search } = loaded;
  const { view } = await viewFor(area, search);
  if (!view || view.options.length < 2) return null;
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };
  const choice = pageChoice(search);
  return <MarketSelect view={view} hrefFor={(code) => areaHref("market", link, { ...choice, market: code })} />;
}

async function AreaMarket(props: AreaPageProps) {
  const loaded = await loadArea(props, "market");
  if (!loaded) return null;
  const { result, view } = await viewFor(loaded.area, loaded.search);
  if (!result || !view) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm" role="status" data-testid="market-unavailable">
        {result ? t.noMarkets : t.unavailable}
      </p>
    );
  }
  return (
    <div data-testid="market">
      {result.source === "stale" && (
        <p className="mb-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-warn" role="status">
          {fill(t.stale, { age: formatAge(result.ageMs) })}
        </p>
      )}
      <PriceCards view={view} />
      <Comparison view={view} />
    </div>
  );
}

export default function MarketPage({ params, searchParams }: PageProps<"/market/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="market"
      params={params}
      searchParams={searchParams}
      title={() => t.title}
      subtitle={(area) => subtitleFor(area, searchParams)}
      action={<Action params={params} searchParams={searchParams} />}
    >
      <AreaMarket params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
