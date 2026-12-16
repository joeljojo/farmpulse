// "Season so far" mini-meter (mockup .meter): rain since the season start against the middle half of 1991–2020.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { TableView } from "@/components/charts/table-view";
import type { Advice, SeasonView } from "@/lib/advice/advice";
import { mmText } from "@/lib/advice/reason-text";
import { longDate } from "@/lib/format/dates";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const t = strings.advice.season;
const STATUS_PILL = {
  below: "bg-warn-bg text-warn",
  normal: "bg-good-bg text-good-ink",
  above: "bg-info-bg text-info",
} as const;

const seasonName = (key: keyof typeof strings.advice.seasons) => {
  const s = strings.advice.seasons[key];
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function Between({ season }: { season: Extract<SeasonView, { kind: "between" }> }) {
  const name = strings.advice.seasons[season.next];
  return (
    <>
      <p className="my-1 text-[30px] font-bold tracking-[-0.02em]">{t.between}</p>
      <p className="text-xs text-muted-foreground">
        {season.usualOnset
          ? fill(t.nextUsual, { season: name, date: longDate(season.usualOnset) })
          : fill(t.nextStart, { season: name, date: longDate(season.nextStart) })}
      </p>
    </>
  );
}

/** "Details →" to the season page (mockup). */
function Details({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-sm font-semibold text-link focus-visible:outline-2 focus-visible:outline-ring"
    >
      {t.details}
      <ArrowRight className="size-[13px]" aria-hidden />
    </Link>
  );
}

export function SeasonCard({ advice, detailsHref }: { advice: Advice; detailsHref: string }) {
  const season = advice.season;
  const aside = <Details href={detailsHref} />;
  if (season.kind === "between") {
    return (
      <Panel title={t.title} aside={aside} labelledBy="season-title">
        <Between season={season} />
      </Panel>
    );
  }

  const { rainSoFarMm: soFar, normal, status, scaleMaxMm: max } = season;
  const pct = (mm: number) => `${Math.min(100, (mm / max) * 100)}%`;
  const lines = [
    fill(t.since, { season: seasonName(season.key), start: longDate(season.start) }),
    !season.known ? t.unknown : normal ? fill(t.normalRange, { p25: mmText(normal.p25), p75: mmText(normal.p75) }) : t.pending,
    season.known ? (season.onsetDate ? fill(t.started, { date: longDate(season.onsetDate) }) : t.notStarted) : "",
  ].filter(Boolean);

  return (
    <Panel title={t.title} aside={aside} labelledBy="season-title">
      <div className="my-1 flex items-center gap-3">
        <span className="num text-[30px] font-bold tracking-[-0.02em]" data-testid="season-so-far">
          {soFar === null ? "–" : fill(t.mm, { mm: mmText(soFar) })}
        </span>
        {status && (
          <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-semibold", STATUS_PILL[status])}>
            {t.status[status]}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{lines.join(" ")}</p>

      {normal && soFar !== null && (
        <>
          <div aria-hidden className="relative mt-3.5 h-3.5 rounded-lg bg-chip">
            <div
              className="absolute inset-y-0 rounded-md border border-good bg-good-bg"
              style={{ left: pct(normal.p25), width: `calc(${pct(normal.p75)} - ${pct(normal.p25)})` }}
            />
            <div className="absolute -top-[5px] h-6 w-1 -translate-x-1/2 rounded-sm bg-rain" style={{ left: pct(soFar) }} />
          </div>
          <div aria-hidden className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>{t.scale.zero}</span>
            <span>{t.scale.below}</span>
            <span>{t.scale.normal}</span>
            <span>{t.scale.above}</span>
            <span>{fill(t.scale.max, { mm: max })}</span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {strings.chart.source}: {t.source}
          </p>
          <div className="mt-2">
            <TableView
              title={t.title}
              columns={[
                { key: "what", label: t.columns.what },
                { key: "mm", label: t.columns.mm, numeric: true },
              ]}
              rows={[
                { what: t.rows.soFar, mm: mmText(soFar) },
                { what: t.rows.p25, mm: mmText(normal.p25) },
                { what: t.rows.p50, mm: mmText(normal.p50) },
                { what: t.rows.p75, mm: mmText(normal.p75) },
              ]}
            />
          </div>
        </>
      )}
    </Panel>
  );
}
