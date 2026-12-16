// Every advice threshold in one place (CLAUDE.md; spec 2.6). The About page reads this file too.
// Values are the spec's; change them only with the owner's agreement. How the spec's wording is read: ADR 0008.

export const rulesConfig = {
  /** A day with less rain than this is a dry day (spec 2.6: "dry days (< 1 mm)"); otherwise it is a rainy day. */
  dryDayMm: 1,

  /** Kenya's two rainy seasons (spec glossary: LR March–May, SR October–December). */
  seasons: {
    long: { label: "Long rains", startMonth: 3, startDay: 1, lengthDays: 92 },
    short: { label: "Short rains", startMonth: 10, startDay: 1, lengthDays: 92 },
  },

  /**
   * Onset (spec 2.6): the first day from the season start with at least 20 mm over 3 days, and no dry spell of
   * 10+ days in the next 30 days.
   */
  onset: { windowDays: 3, minRainMm: 20, drySpellDays: 10, lookaheadDays: 30 },

  /**
   * Plant. Good: season started, soil Moist/Wet, no 10+ day dry spell forecast. Caution: a 5–9 day dry gap, Dry soil,
   * or a day with ≥ 15 mm within 3 days. Avoid: season not started, or a 10+ day dry spell forecast.
   */
  plant: { forecastDays: 16, dryGapDays: 5, drySpellDays: 10, heavyRainDayMm: 15, heavyRainWithinDays: 3 },

  /**
   * Irrigate over the next 7 days. Crop water use = Σ ET₀ × Kc. Useful rain = Σ 0.8 × rain on days with ≥ 2 mm.
   * Good: useful rain ≥ use ("Not needed"). Caution: 50–99 % ("Top up X mm"). Avoid: < 50 % ("Irrigate X mm", ADR 0008).
   */
  irrigate: { days: 7, usefulRainFactor: 0.8, usefulRainMinMm: 2, topUpShare: 0.5 },

  /**
   * Spray in the next 3 days, daylight hours only. Good: wind < 15 km/h and no rain for the next 24 h. Caution: only
   * windy (15–20 km/h) or showery windows. Avoid: wind > 20 km/h or rain within 6 h all the time.
   */
  spray: { days: 3, fromHour: 6, toHour: 18, calmBelowKmh: 15, windyUpToKmh: 20, noRainHours: 24, rainSoonHours: 6 },

  /** Harvest & dry over the next 5 days: 3+ dry days in a row Good, 2 in a row Caution, otherwise Avoid (ADR 0008). */
  harvest: { days: 5, goodDryRun: 3, cautionDryRun: 2 },

  /** Fertilise (shown in text). Avoid: ≥ 20 mm in the next 48 h. Good: Moist soil and no rain. Caution: otherwise. */
  fertilise: { hours: 48, heavyRainMm: 20 },

  /**
   * Warnings (spec 2.6). All look at the next 7 days except the dry spell, which uses the 16-day forecast and only
   * applies during a season (ADR 0008 §9). Shown most severe first, in the order of `severity`.
   */
  warnings: {
    days: 7,
    /** ≥ 20 mm over two days in a row, or ≥ 15 mm in one day. */
    heavyRain: { twoDayMm: 20, oneDayMm: 15 },
    /** ≥ 10 dry days in a row in the forecast, during a season. */
    drySpell: { days: 10, forecastDays: 16 },
    /** Maximum ≥ 32 °C on 2 or more days. */
    heat: { maxC: 32, minDays: 2 },
    /** Minimum ≤ 6 °C (highlands). */
    cold: { minC: 6 },
    /** Gusts ≥ 50 km/h. */
    strongWind: { gustKmh: 50 },
    /** RH ≥ 85 % for ≥ 10 hours a day at 15–25 °C, on 3 days. */
    fungal: { humidityPct: 85, minHours: 10, fromC: 15, toC: 25, minDays: 3 },
    severity: ["heavyRain", "strongWind", "heat", "drySpell", "cold", "fungal"],
  },

  /** "Next 7 days vs last 7 days": differences smaller than these read as "Similar". Display only. */
  compare: { similarRainMm: 5, similarRainyDays: 1, similarTempC: 1 },
} as const;

export type WarningKey = (typeof rulesConfig.warnings.severity)[number];

export type SeasonKey = keyof typeof rulesConfig.seasons;
