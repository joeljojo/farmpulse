// Crop table (FP-3.1; spec 2.6). Crop coefficients (Kc) per growth stage are the spec's FAO-56 values; stage lengths are
// FAO-56 Table 11 typical lengths (days) for a comparable climate. Notes are message keys: the text lives in
// messages/en.json (CLAUDE.md rule 8). "any" is general advice with the reference crop (Kc 1.0, ADR 0008).

export const CROP_KEYS = ["maize", "beans", "tomatoes", "kale", "potatoes", "any"] as const;
export type CropKey = (typeof CROP_KEYS)[number];

/** FAO-56 stages: initial, development, mid-season, late season. */
export const STAGE_KEYS = ["planted", "growing", "flowering", "harvest"] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

export type Crop = {
  key: CropKey;
  /** Crop coefficient per stage: water the crop uses = ET₀ × Kc. */
  kc: Record<StageKey, number>;
  /** Length of each stage in days; null for "any", which has no stages. */
  stageDays: Record<StageKey, number> | null;
};

export const crops: Record<CropKey, Crop> = {
  // FAO-56 Table 11, maize (grain), East African highlands: 30 / 50 / 60 / 40 days.
  maize: {
    key: "maize",
    kc: { planted: 0.3, growing: 0.7, flowering: 1.2, harvest: 0.6 },
    stageDays: { planted: 30, growing: 50, flowering: 60, harvest: 40 },
  },
  // Beans (dry): 20 / 30 / 40 / 20.
  beans: {
    key: "beans",
    kc: { planted: 0.4, growing: 0.75, flowering: 1.15, harvest: 0.35 },
    stageDays: { planted: 20, growing: 30, flowering: 40, harvest: 20 },
  },
  // Tomato: 30 / 40 / 40 / 25.
  tomatoes: {
    key: "tomatoes",
    kc: { planted: 0.6, growing: 0.85, flowering: 1.15, harvest: 0.8 },
    stageDays: { planted: 30, growing: 40, flowering: 40, harvest: 25 },
  },
  // Kale has no FAO-56 row; cabbage (crucifers): 20 / 25 / 60 / 15.
  kale: {
    key: "kale",
    kc: { planted: 0.7, growing: 0.85, flowering: 1.05, harvest: 0.95 },
    stageDays: { planted: 20, growing: 25, flowering: 60, harvest: 15 },
  },
  // Potato: 25 / 30 / 45 / 30.
  potatoes: {
    key: "potatoes",
    kc: { planted: 0.5, growing: 0.8, flowering: 1.15, harvest: 0.75 },
    stageDays: { planted: 25, growing: 30, flowering: 45, harvest: 30 },
  },
  // Any crop: the FAO-56 reference crop, so water use is ET₀ itself.
  any: {
    key: "any",
    kc: { planted: 1, growing: 1, flowering: 1, harvest: 1 },
    stageDays: null,
  },
};

export const DEFAULT_CROP: CropKey = "maize";
export const DEFAULT_STAGE: StageKey = "growing";

export const isCropKey = (v: unknown): v is CropKey => typeof v === "string" && (CROP_KEYS as readonly string[]).includes(v);
export const isStageKey = (v: unknown): v is StageKey =>
  typeof v === "string" && (STAGE_KEYS as readonly string[]).includes(v);

/** The crop coefficient for a crop at a stage. */
export function kcFor(crop: CropKey, stage: StageKey): number {
  return crops[crop].kc[stage];
}

/** Total season length in days, or null for "any". */
export function seasonLengthDays(crop: CropKey): number | null {
  const days = crops[crop].stageDays;
  return days ? STAGE_KEYS.reduce((sum, s) => sum + days[s], 0) : null;
}

/** The stage a crop is in a given number of days after planting; past the season it stays "harvest". */
export function stageAt(crop: CropKey, daysSincePlanting: number): StageKey {
  if (!Number.isFinite(daysSincePlanting) || daysSincePlanting < 0) throw new RangeError("days since planting must be ≥ 0");
  const days = crops[crop].stageDays;
  if (!days) return DEFAULT_STAGE;
  let end = 0;
  for (const s of STAGE_KEYS) {
    end += days[s];
    if (daysSincePlanting < end) return s;
  }
  return "harvest";
}

/** Weeks after planting covered by a stage, e.g. maize "growing" → { from: 4, to: 11 }; ends are rounded so stages meet. Null for "any". */
export function stageWeeks(crop: CropKey, stage: StageKey): { from: number; to: number } | null {
  const days = crops[crop].stageDays;
  if (!days) return null;
  let start = 0;
  for (const s of STAGE_KEYS) {
    if (s === stage) return { from: Math.round(start / 7), to: Math.round((start + days[s]) / 7) };
    start += days[s];
  }
  return null;
}
