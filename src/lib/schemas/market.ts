// Market prices (spec 2.5, 2.7, FP-5.1): HDX HAPI food-price rows as they arrive, and the markets/{id} record built
// from them once a day. Wholesale bag prices only (ADR 0011 §1).
import { z } from "zod";

/** One HAPI food-prices-market-monitor row; only the fields the app uses are checked. */
export const hdxPriceRowSchema = z.object({
  market_code: z.string().min(1),
  market_name: z.string().min(1),
  admin1_name: z.string().nullable().optional(),
  commodity_name: z.string().min(1),
  unit: z.string().min(1),
  price_type: z.string(),
  currency_code: z.string(),
  price: z.number().positive(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  /** Monthly prices are dated the 15th: "2026-09-15T00:00:00". */
  reference_period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
});
export type HdxPriceRow = z.infer<typeof hdxPriceRowSchema>;

export const hdxPricesResponseSchema = z.object({ data: z.array(hdxPriceRowSchema) });

/** "YYYY-MM" */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const COMMODITY_KEYS = ["maize", "beans", "tomatoes", "potatoes"] as const;
export type CommodityKey = (typeof COMMODITY_KEYS)[number];

const pricePointSchema = z.object({ month: monthSchema, price: z.number().positive() });
export type PricePoint = z.infer<typeof pricePointSchema>;

export const marketSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  lat: z.number().min(-5).max(6),
  lon: z.number().min(33).max(43),
  /** Price per bag in KES, oldest first, one point per month that has a price. */
  prices: z.object(Object.fromEntries(COMMODITY_KEYS.map((k) => [k, z.array(pricePointSchema)])) as Record<CommodityKey, z.ZodArray<typeof pricePointSchema>>),
});
export type Market = z.infer<typeof marketSchema>;

/** markets/ken-wholesale: every wholesale market's last 24 months, rebuilt daily on demand. */
export const marketSetSchema = z.object({
  /** First month asked for and the newest month any market has. */
  from: monthSchema,
  to: monthSchema,
  markets: z.array(marketSchema),
});
export type MarketSet = z.infer<typeof marketSetSchema>;
