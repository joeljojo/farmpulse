// Every advice threshold in one place (CLAUDE.md; spec 2.6). The About page reads this file too.
// Values are the spec's; change them only with the owner's agreement. Phase 3 adds the job rules and warnings.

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
} as const;

export type SeasonKey = keyof typeof rulesConfig.seasons;
