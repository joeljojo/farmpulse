// The map page's other parts (mockup "Area map"): period and view switches, the grid and table views, the visitor's
// county and the wettest / driest lists. Every value is written out, so nothing depends on colour alone (spec 1.7).
import { Map as MapIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/components/advice/panel";
import type { Period } from "@/lib/map/area-map-types";
import { isDarkStep } from "@/lib/map/bins";
import { wetterText, wholeMm, type MapRow, type MapView } from "@/lib/map/view";
import { areaHref, type AreaLink, type MapView as ViewKind, type PageChoice } from "@/lib/places/href";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.map;
const mm = (v: number | null) => (v === null ? t.noData : fill(t.mm, { mm: wholeMm(v) }));

function Segmented({ label, items }: { label: string; items: { key: string; text: ReactNode; href: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-lg border border-border bg-card p-0.5">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.on ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-ring",
            i.on ? "bg-background font-semibold text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {i.text}
        </Link>
      ))}
    </nav>
  );
}

export function MapControls({ link, choice, period, view }: { link: AreaLink; choice: PageChoice; period: Period; view: ViewKind }) {
  const href = (c: Partial<PageChoice>) => areaHref("map", link, { ...choice, ...c });
  return (
    <div className="flex flex-wrap gap-2">
      <Segmented
        label={t.periodLabel}
        items={(["7", "16"] as const).map((d) => ({ key: d, text: t.periods[d], href: href({ days: d }), on: String(period) === d }))}
      />
      <Segmented
        label={t.viewLabel}
        items={(["map", "grid", "table"] as const).map((v) => ({
          key: v,
          text:
            v === "map" ? (
              <>
                <MapIcon className="size-3.5" aria-hidden />
                {t.views.map}
              </>
            ) : (
              t.views[v]
            ),
          href: href({ view: v }),
          on: view === v,
        }))}
      />
    </div>
  );
}

export function CountyGrid({ view }: { view: MapView }) {
  const rows = [...view.rows].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5" data-testid="county-grid">
      {rows.map((r) => {
        const yours = r.slug === view.yours?.slug;
        const dark = r.step !== null && isDarkStep(r.step);
        return (
          <li
            key={r.slug}
            className={cn(
              "rounded-md px-2 py-1.5 text-xs",
              dark ? "text-ramp-ink-inverse" : "text-ramp-ink",
              yours && "outline-2 outline-offset-1 outline-primary",
            )}
            style={{ background: r.step === null ? "var(--chip)" : `var(--ramp-${r.step + 1})` }}
          >
            <span className="block truncate font-semibold">{r.name}</span>
            <span className="num">{mm(r.mm)}</span>
            {yours && <span className="block text-[10.5px] font-semibold">{t.yourCounty}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function CountyTable({ view }: { view: MapView }) {
  return (
    <table className="num w-full border-collapse text-sm" data-testid="county-table">
      <caption className="sr-only">{fill(t.tableTitle, { days: view.period })}</caption>
      <thead>
        <tr className="border-b border-border text-left text-[11.5px] text-muted-foreground">
          <th scope="col" className="px-2 py-2 font-semibold">
            {t.columns.rank}
          </th>
          <th scope="col" className="px-2 py-2 font-semibold">
            {t.columns.county}
          </th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">
            {t.columns.rain}
          </th>
        </tr>
      </thead>
      <tbody>
        {view.rows.map((r) => {
          const yours = r.slug === view.yours?.slug;
          return (
            <tr key={r.slug} className={cn("border-b border-border last:border-0", yours && "bg-accent-soft")}>
              <td className="px-2 py-1.5">{r.rank ?? "–"}</td>
              <th scope="row" className="px-2 py-1.5 text-left font-medium">
                {r.name}
                {yours && <span className="text-muted-foreground"> ({t.yourCounty})</span>}
              </th>
              <td className="px-2 py-1.5 text-right">{r.mm === null ? "–" : wholeMm(r.mm)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function YourCounty({ view }: { view: MapView }) {
  if (!view.yours) return null;
  const wetter = wetterText(view);
  return (
    <Panel title={fill(t.yourArea, { county: view.yours.name })} labelledBy="your-county-title">
      <div className="flex flex-wrap items-center gap-3" data-testid="your-county">
        <span className="num text-[30px] font-bold tracking-[-0.02em]">{mm(view.yours.mm)}</span>
        {wetter && (
          <span className="rounded-full bg-info-bg px-2 py-0.5 text-[11.5px] font-semibold text-info">{wetter}</span>
        )}
      </div>
    </Panel>
  );
}

function Bars({ rows, max, color, testId }: { rows: MapRow[]; max: number; color: string; testId: string }) {
  return (
    <ul className="flex flex-col gap-2" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.slug} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-[13px]">
          <span className="truncate">{r.name}</span>
          <span aria-hidden className="h-2 overflow-hidden rounded bg-chip">
            <span className={cn("block h-full", color)} style={{ width: `${((r.mm ?? 0) / max) * 100}%` }} />
          </span>
          <span className="num text-right">{mm(r.mm)}</span>
        </li>
      ))}
    </ul>
  );
}

export function RankLists({ view }: { view: MapView }) {
  return (
    <Panel title={t.wettest} labelledBy="wettest-title">
      <Bars rows={view.wettest} max={view.max} color="bg-rain" testId="wettest" />
      <h2 className="mt-4 mb-3.5 text-[15px] font-semibold">{t.driest}</h2>
      <Bars rows={view.driest} max={view.max} color="bg-warn" testId="driest" />
    </Panel>
  );
}
