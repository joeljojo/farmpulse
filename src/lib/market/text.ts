// Words for the Market page (FP-5.1): the change line on each card and the comparison caption. Browser-safe.
import { monthName } from "@/lib/market/month";
import type { MarketView, PriceCard } from "@/lib/market/view";
import { fill, strings } from "@/lib/strings";

const t = strings.market;
const kes = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** "KES 4,100" */
export const priceText = (price: number) => fill(t.price, { price: kes.format(price) });
export const wholeKes = (price: number) => kes.format(price);

/** "4.2% higher than August" */
export function changeText(card: PriceCard): string {
  if (!card.latest) return t.noPrice;
  if (!card.change) return t.noChange;
  const month = monthName(card.change.vs, card.latest.month);
  const pct = Math.abs(card.change.pct).toFixed(1);
  return fill(t[card.change.direction], { pct, month });
}

export function comparisonTitle(view: MarketView): string {
  const { commodity, rows } = view.comparison;
  return fill(t.compareTitle, { commodity: strings.market.commodities[commodity].split(" (")[0], n: rows.length });
}

/** "Maize is cheapest in Eldoret town (Uasin Gishu) and dearest in Kangemi (Nairobi)." */
export function comparisonCaption(view: MarketView): string {
  const { commodity, rows } = view.comparison;
  const name = strings.market.commodities[commodity].split(" (")[0];
  if (!rows.length) return "";
  if (rows.length === 1) return fill(t.compareCaptionOne, { market: rows[0].name, commodity: name.toLowerCase() });
  const sentence = fill(t.compareCaption, { commodity: name, cheapest: rows.at(-1)!.name, dearest: rows[0].name });
  const months = new Set(rows.map((r) => r.month));
  return months.size > 1 ? `${sentence} ${t.compareMonths}` : sentence;
}
