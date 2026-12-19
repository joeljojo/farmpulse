// The frame every area page shares (/{tab}/{county}/{sub-county}?lat=&lon=): header with the area chip, the tabs, the
// page heading and the content. URL data is read inside <Suspense>, so a navigation shows the frame at once (instant
// shell). The heading's subtitle resolves the area: unknown areas are not found, and odd coordinates redirect to the
// canonical URL of the same tab.
import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AreaBottomNav, AreaMoreLinks, AreaTabBar } from "@/components/area/area-nav";
import { AppHeader } from "@/components/app-header";
import { RememberArea } from "@/components/location-picker/last-area";
import { findSubcounty, resolveArea, type AreaView } from "@/lib/places/area";
import type { AreaTab } from "@/lib/places/href";
import { strings } from "@/lib/strings";

export type AreaParams = Promise<{ county: string; subcounty: string }>;
export type AreaSearch = Promise<Record<string, string | string[] | undefined>>;
export type AreaPageProps = { params: AreaParams; searchParams: AreaSearch };

/** The area for this URL, or null while a redirect or not-found is pending (the heading handles those). */
export async function loadArea({ params, searchParams }: AreaPageProps, tab: AreaTab) {
  const { county, subcounty } = await params;
  const search = await searchParams;
  const resolved = await resolveArea(county, subcounty, search, tab);
  return resolved.kind === "ok" ? { area: resolved.area, search } : null;
}

type Names = { subcounty: string; county: string };

type FrameProps = AreaPageProps & {
  tab: AreaTab;
  /** The h1, from the path (and the page's URL choices); it shows before the coordinates are checked. */
  title: (names: Names, search: Awaited<AreaSearch>) => string;
  /** May be async, e.g. to read the clock after io() (the season page names today's season). */
  subtitle: (area: AreaView) => string | Promise<string>;
  /** Controls on the right of the heading ("Change location", the map's switches); may read the URL. */
  action?: ReactNode;
  children: ReactNode;
};

async function Header({ params }: { params: AreaParams }) {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  return <AppHeader area={s && { subcounty: s.name, county: s.county }} />;
}

async function Tabs({ tab, params, searchParams, place }: AreaPageProps & { tab: AreaTab; place: "top" | "bottom" | "more" }) {
  const { county, subcounty } = await params;
  const target = { county, subcounty, search: await searchParams };
  if (place === "more") return <AreaMoreLinks tab={tab} target={target} />;
  return place === "bottom" ? <AreaBottomNav tab={tab} target={target} /> : <AreaTabBar tab={tab} target={target} />;
}

async function Subtitle({ tab, params, searchParams, subtitle }: AreaPageProps & Pick<FrameProps, "tab" | "subtitle">) {
  const { county, subcounty } = await params;
  const resolved = await resolveArea(county, subcounty, await searchParams, tab);
  if (resolved.kind === "notFound") notFound();
  if (resolved.kind === "redirect") redirect(resolved.href);
  const { area } = resolved;
  return (
    <>
      <p className="mt-1 text-muted-foreground" data-testid="area-subtitle">
        {await subtitle(area)}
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

async function Heading(props: AreaPageProps & Pick<FrameProps, "tab" | "title" | "subtitle">) {
  const { county, subcounty } = await props.params;
  const s = await findSubcounty(county, subcounty);
  if (!s) notFound();
  return (
    <>
      <h1 className="text-[19px] font-semibold tracking-tight md:text-[22px]">
        {props.title({ subcounty: s.name, county: s.county }, await props.searchParams)}
      </h1>
      <Suspense fallback={<p className="mt-1 text-muted-foreground">{strings.area.loading}</p>}>
        <Subtitle {...props} />
      </Suspense>
    </>
  );
}

export function AreaFrame({ tab, params, searchParams, title, subtitle, action, children }: FrameProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<AppHeader />}>
        <Header params={params} />
      </Suspense>
      <Suspense fallback={<AreaTabBar tab={tab} target={null} />}>
        <Tabs tab={tab} params={params} searchParams={searchParams} place="top" />
      </Suspense>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-3.5 pt-4 pb-24 md:px-7 min-[821px]:pt-6 min-[821px]:pb-12">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="min-w-0">
            <Suspense fallback={<p className="text-muted-foreground">{strings.area.loading}</p>}>
              <Heading tab={tab} params={params} searchParams={searchParams} title={title} subtitle={subtitle} />
            </Suspense>
          </div>
          {action && (
            <>
              <span className="flex-1" />
              <Suspense fallback={null}>{action}</Suspense>
            </>
          )}
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{strings.weather.loading}</p>}>
          {children}
        </Suspense>
        <Suspense fallback={null}>
          <Tabs tab={tab} params={params} searchParams={searchParams} place="more" />
        </Suspense>
        <p className="mt-8 text-sm text-muted-foreground">
          <Link href="/about" className="text-link underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
            {strings.about.link}
          </Link>
          {" · "}
          {strings.about.guidance}
        </p>
      </main>
      <Suspense fallback={<AreaBottomNav tab={tab} target={null} />}>
        <Tabs tab={tab} params={params} searchParams={searchParams} place="bottom" />
      </Suspense>
    </div>
  );
}
