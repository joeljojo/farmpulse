// The four commodities on the Market page (mockup Figure 7) and the WFP wholesale series behind each (ADR 0011 §1).
// WFP names vary between markets; these are the names and bag sizes every wholesale market reports.
import type { CommodityKey } from "@/lib/schemas/market";

export type Commodity = { hdxName: string; unit: string; bagKg: number };

export const COMMODITIES: Record<CommodityKey, Commodity> = {
  maize: { hdxName: "Maize (white, dry)", unit: "90 KG", bagKg: 90 },
  beans: { hdxName: "Beans (rosecoco)", unit: "90 KG", bagKg: 90 },
  tomatoes: { hdxName: "Tomatoes", unit: "64 KG", bagKg: 64 },
  potatoes: { hdxName: "Potatoes (Irish, white)", unit: "50 KG", bagKg: 50 },
};

/** The commodity compared across markets (mockup: "Maize price at 4 markets"). */
export const COMPARED: CommodityKey = "maize";
