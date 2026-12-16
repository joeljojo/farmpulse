// HDX HAPI food-prices adapter (spec 2.5, FP-5.1, ADR 0001 D3). Wholesale prices for Kenya since a given month, in
// pages of up to 10,000 rows. The app identifier is padded to whole base64 blocks: HAPI refuses it without the "=".
import "server-only";

import { fetchJson, UpstreamError, type FetchJsonOptions } from "@/lib/integrations/http";
import { hdxPricesResponseSchema, type HdxPriceRow } from "@/lib/schemas/market";

const BASE = "https://hapi.humdata.org";
export const FOOD_PRICES_PATH = "/api/v2/food-security-nutrition-poverty/food-prices-market-monitor";
const PAGE = 10_000;
/** Pages to read at most; Kenya's wholesale rows for two years fit in one. */
const MAX_PAGES = 5;

export function hdxAppId(raw = process.env.HDX_APP_ID): string {
  const id = raw?.trim();
  if (!id) throw new UpstreamError("HDX_APP_ID is not set");
  return id.padEnd(Math.ceil(id.length / 4) * 4, "=");
}

export function wholesalePricesUrl(fromMonth: string, offset: number, appId: string): string {
  const q = new URLSearchParams({
    location_code: "KEN",
    price_type: "Wholesale",
    start_date: `${fromMonth}-01`,
    output_format: "json",
    limit: String(PAGE),
    offset: String(offset),
    app_identifier: appId,
  });
  return `${BASE}${FOOD_PRICES_PATH}?${q}`;
}

export type HdxOptions = Pick<FetchJsonOptions, "fetchImpl" | "timeoutMs" | "retries" | "backoffMs"> & { appId?: string };

/** Every wholesale price row in Kenya from `fromMonth` ("YYYY-MM") on. */
export async function wholesalePrices(fromMonth: string, { appId, timeoutMs = 20_000, ...options }: HdxOptions = {}): Promise<HdxPriceRow[]> {
  const id = appId ?? hdxAppId();
  const rows: HdxPriceRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await fetchJson(wholesalePricesUrl(fromMonth, page * PAGE, id), hdxPricesResponseSchema, { timeoutMs, ...options });
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
  throw new UpstreamError(`HDX sent more than ${MAX_PAGES * PAGE} rows`);
}
