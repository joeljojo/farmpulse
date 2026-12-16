// Market page pieces (mockup Figure 7, FP-5.1): price cards with the month-on-month arrow and an 8-month sparkline,
// one commodity across markets, and the "Change market" menu. Arrows and words carry the direction, not colour alone.
import { ChevronDown, Info, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { TableView } from "@/components/charts/table-view";
import { monthAbbr, monthName } from "@/lib/market/month";
import { changeText, comparisonCaption, comparisonTitle, priceText, wholeKes } from "@/lib/market/text";
import type { Direction, MarketView, PriceCard } from "@/lib/market/view";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.market;

const ARROW: Record<Direction, string> = { up: "▲", down: "▼", same: "●" };
const CHANGE_TONE: Record<Direction, string> = { up: "text-info", down: "text-danger", same: "text-muted-foreground" };
const SPARK_TONE: Record<Direction, string> = { up: "stroke-good fill-good", down: "stroke-danger fill-danger", same: "stroke-strong fill-strong" };

/** The price line over 8 months; a missing month breaks the line, a lone month is a dot. */
function Sparkline({ card }: { card: PriceCard }) {
  const w = 200;
  const h = 30;
  const values = card.spark.map((p) => p.price).filter((v): v is number => v !== null);
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => (i / (card.spark.length - 1)) * (w - 4) + 2;
  const y = (v: number) => h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
  const segments: string[] = [];
  const dots: { cx: number; cy: number }[] = [];
  let run: string[] = [];
  card.spark.forEach((p, i) => {
    if (p.price === null) {
      if (run.length > 1) segments.push(run.join(" "));
      run = [];
      return;
    }
    run.push(`${run.length ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`);
    const prev = card.spark[i - 1]?.price ?? null;
    const next = card.spark[i + 1]?.price ?? null;
    if (prev === null && next === null) dots.push({ cx: x(i), cy: y(p.price) });
  });
  if (run.length > 1) segments.push(run.join(" "));
  const tone = SPARK_TONE[card.change?.direction ?? "same"];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-[30px] w-full", tone)} preserveAspectRatio="none" aria-hidden>
      {segments.map((d) => (
        <path key={d} d={d} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      ))}
      {dots.map((d) => (
        <circle key={d.cx} cx={d.cx} cy={d.cy} r={2.5} stroke="none" />
      ))}
    </svg>
  );
}

function Card({ card }: { card: PriceCard }) {
  const label = `${t.commodities[card.key]} · ${t.bags[card.key]}`;
  const direction = card.change?.direction;
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 md:p-[18px]" data-testid={`price-${card.key}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      {card.latest ? (
        <>
          <p className="num mt-1.5 mb-0.5 text-[22px] font-[650] tracking-[-0.02em] md:text-[26px]">{priceText(card.latest.price)}</p>
          <p className="text-xs">
            <span className={cn("font-semibold", direction ? CHANGE_TONE[direction] : "text-muted-foreground")} data-testid="price-change">
              {direction && (
                <span aria-hidden className="mr-1">
                  {ARROW[direction]}
                </span>
              )}
              {changeText(card)}
            </span>
          </p>
          <div className="mt-2">
            <Sparkline card={card} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t.sparkLabel} · {fill(t.priceMonth, { month: monthName(card.latest.month) })}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{t.noPrice}</p>
      )}
    </div>
  );
}

export function PriceCards({ view }: { view: MarketView }) {
  const rows = view.cards.flatMap((c) =>
    c.spark
      .filter((p) => p.price !== null)
      .map((p) => ({
        commodity: `${t.commodities[c.key]}, ${t.bags[c.key]}`,
        month: monthName(p.month),
        price: wholeKes(p.price!),
      })),
  );
  const title = fill(t.cardsTitle, { market: view.market.name });
  return (
    <section aria-label={title}>
      <div className="grid grid-cols-2 gap-3 md:gap-4 min-[821px]:grid-cols-4" data-testid="price-cards">
        {view.cards.map((c) => (
          <Card key={c.key} card={c} />
        ))}
      </div>
      <div className="mt-2.5">
        <TableView
          title={title}
          columns={[
            { key: "commodity", label: t.cardsColumns.commodity },
            { key: "month", label: t.cardsColumns.month },
            { key: "price", label: t.cardsColumns.price, numeric: true },
          ]}
          rows={rows}
        />
      </div>
    </section>
  );
}

export function Comparison({ view }: { view: MarketView }) {
  const { rows } = view.comparison;
  if (!rows.length) return null;
  const title = comparisonTitle(view);
  const max = Math.max(...rows.map((r) => r.perKg)) * 1.15;
  return (
    <section className="mt-4 rounded-xl border border-border bg-card p-4 md:p-5" aria-labelledby="compare-title" data-testid="comparison">
      <div className="mb-3.5 flex flex-wrap items-baseline gap-2">
        <h2 id="compare-title" className="text-[15px] font-semibold">
          {title}
        </h2>
        <span className="flex-1" />
        <span className="text-[13px] text-muted-foreground">{t.compareUnit}</span>
      </div>
      <ul className="flex flex-col gap-[9px]" aria-hidden>
        {rows.map((r) => (
          <li
            key={r.code}
            className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-2.5 gap-y-1 text-[12.5px] md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_5rem]"
          >
            <span className={cn("col-span-2 min-w-0 md:col-span-1", r.chosen && "font-semibold")}>
              {r.name}
              {r.chosen && <span className="text-muted-foreground"> · {t.compareYours}</span>}
            </span>
            <span className="h-2.5 overflow-hidden rounded-[3px] bg-chip">
              <span className={cn("block h-full rounded-r-[3px]", r.chosen ? "bg-primary" : "bg-strong")} style={{ width: `${(r.perKg / max) * 100}%` }} />
            </span>
            <span className="num text-right text-muted-foreground">
              {r.perKg} <span className="text-[11px]">{monthAbbr(r.month)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid="compare-caption">
        <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        {comparisonCaption(view)}
      </p>
      <p className="mt-2.5 flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-px size-[13px] shrink-0" aria-hidden />
        {t.note}
      </p>
      <div className="mt-2.5">
        <TableView
          title={title}
          columns={[
            { key: "market", label: t.compareColumns.market },
            { key: "month", label: t.compareColumns.month },
            { key: "bag", label: t.compareColumns.bag, numeric: true },
            { key: "kg", label: t.compareColumns.kg, numeric: true },
          ]}
          rows={rows.map((r) => ({
            market: r.chosen ? `${r.name} (${t.compareYours})` : r.name,
            month: monthName(r.month),
            bag: wholeKes(r.bagPrice),
            kg: r.perKg,
          }))}
        />
      </div>
    </section>
  );
}

/** "Change market ▾": the wholesale markets with recent prices, nearest first. A details menu works without script. */
export function MarketSelect({ view, hrefFor }: { view: MarketView; hrefFor: (code: string) => string }) {
  return (
    <details className="relative" data-testid="market-select">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        {t.change}
        <ChevronDown className="size-[13px]" aria-hidden />
      </summary>
      <nav aria-label={t.changeLabel} className="absolute right-0 z-20 mt-1 w-72 overflow-hidden rounded-lg border border-border bg-card shadow-md">
        <ul>
          {view.options.map((o, i) => (
            <li key={o.code} className="border-b border-border last:border-0">
              <Link
                href={hrefFor(o.code)}
                aria-current={o.code === view.market.code ? "true" : undefined}
                className={cn(
                  "flex items-center gap-2 px-3 py-2.5 text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  o.code === view.market.code ? "bg-accent-soft font-semibold" : "hover:bg-accent",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                <span className="num text-xs text-muted-foreground">
                  {fill(t.km, { km: o.distanceKm })}
                  {i === 0 && ` · ${t.nearestTag}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
