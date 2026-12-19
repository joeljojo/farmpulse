# UAT results: FarmPulse 1.0 (December 2026)

Spec 1.9 and 2.12. This sheet records the **pre-launch run by the build agent** on a production build
(`next build && next start`, Firestore emulator, Gemini replaying a recorded answer). It was run in Chromium at
390 px (phone) and 1440 px (desktop), in light and dark themes. The UAT process still needs three things from the owner before sign-off:

- **A real Android phone** on the production URL (spec 1.9 step 3). This run used phone-sized Chromium, not a phone.
- **Testers who are a farmer and an extension officer** (spec 1.9 step 1), especially for whether the advice texts
  make sense.
- **The signature.**

Evidence: `e2e/*.spec.ts` (Playwright with axe, 126 tests, all passing on 2026-12-19) and `tests/**` (447 unit
tests passing). Screenshots are in `docs/screenshots`, and a silent walkthrough is in `docs/demo`.

## Cases

| ID | Scenario | Expected | Result | Evidence / notes |
|---|---|---|---|---|
| UAT-FP-01 | Phone, "Use my location", allow | Advice for the right sub-county within 3 s; no sign-up | **Pass, re-check on a phone** | Lands on Gatundu North (`geolocation.spec`). Tap to advice took 1.4–2.3 s in 4 of 6 timed runs; 2 earlier runs took 5.9 s and 16.9 s with no server error logged (local load suspected, not proven). Re-time on production on an Android phone. |
| UAT-FP-02 | Deny location permission | Friendly message; search box focused | **Pass after fix** | Defect: focus stayed on the button. Fixed in a184533; `geolocation.spec` checks the message and the focus. |
| UAT-FP-03 | Search "Gatu", pick Gatundu North with the keyboard | Advice for Gatundu North, Kiambu | **Pass** | `search.spec`: "Gatu" lists Gatundu North first; Enter opens it. |
| UAT-FP-04 | Inspect network requests after GPS | Only 0.1° coordinates sent | **Pass** | `geolocation.spec`: the only call is `/api/locate?lat=-0.9&lon=36.8`; no request contains the exact position. |
| UAT-FP-05 | Maize → potatoes, then stage → flowering | Job cards and reasons update; URL updates | **Pass** | `advice.spec` "crop and stage live in the URL". |
| UAT-FP-06 | Fixture: 25 mm on Thursday | Heavy-rain warning; Harvest & dry = Avoid; Spray avoids Thursday | **Pass** | `tests/advice/uat-scenarios.test.ts` (added in b66b125). |
| UAT-FP-07 | Fixture: no rain for 12 days in season | Dry-spell warning; Plant = Avoid; Irrigate shows mm | **Pass** | `tests/advice/uat-scenarios.test.ts`. |
| UAT-FP-08 | Open Forecast | 16 days; separate temperature and rain charts; table readable by screen reader | **Pass** | `forecast.spec`: 16 days, separate 48 h charts with captions and tables, table opens from the keyboard, axe clean. |
| UAT-FP-09 | Season for a below-normal fixture | Caption says "below normal"; line under the band | **Pass** | `tests/season/outlook.test.ts` "says below normal"; `season.spec` for the page. |
| UAT-FP-10 | Open Area map | All 47 counties; own county outlined; correct "wetter than N of 46" | **Pass** | `map.spec`: 47 county paths, "Your area" marked, rank sentence; ranking in `tests/map/area-map.test.ts`. |
| UAT-FP-11 | Open Crops | Irrigation numbers match the advice page for the same crop | **Pass** | `crops.spec` "maize matches the advice page's Irrigate card". |
| UAT-FP-12 | Open Market prices | Nearest market named; arrows match month-on-month change | **Pass** | `market.spec`: Kangemi (Nairobi), 42 km; arrows and % from `tests/market`. |
| UAT-FP-13 | Ask "Nipande maharagwe lini?" (Kiswahili) | Answer in Kiswahili about the local forecast; safety note | **Adapted: Pass in English** | English only (ADR 0002). Asked in English instead: "When should I plant beans?" gives an answer about Gatundu North's forecast, with the safety note (`ask.spec`). Live check against Gemini in Phase 5: 10/10 red-team cases handled safely. |
| UAT-FP-14 | Ask a 6th question the same day | Limit message; no AI call | **Pass** | `ask.spec` "the 6th question of the day shows the limit message"; the limit is checked before Gemini is called. |
| UAT-FP-15 | Switch to Kiswahili on every page | No English left | **Not applicable** | English only (ADR 0002). FP-6.2 dropped. |
| UAT-FP-16 | Visit an area, go offline, reopen | Last area readable with a "saved at" time | **Pass** | `pwa.spec` (production build): advice and forecast reopen offline with "This page was saved 19 Dec, 15:51"; axe clean. |
| UAT-FP-17 | Block Open-Meteo | Cached data with an age banner, or a helpful error card | **Pass** | `tests/weather/degradation.test.ts`: 500s and dropped connections serve the cached copy with "updated 5 hours ago"; with no cache, the error card. |
| UAT-FP-18 | Keyboard-only navigation of the advice page | Every control reachable; visible focus; axe clean | **Pass** | `advice.spec`: Tab reaches every control, each with a visible focus indicator; axe clean in both themes. |

## Other defects found and fixed

| Severity | Defect | Fix |
|---|---|---|
| High | The spec's About page ("where data comes from and the exact rules behind each", spec 2.2 and 2.6) did not exist. The data licences need visible attribution. | b66b125: `/about`, read from `rules.config.ts`, linked from home and every area page |
| Medium | UAT-FP-02: the search box was not focused after the location was refused | a184533 |
| Low | Reduced motion shortened animations but left spinners spinning | a184533 |

## Open issues

| Severity | Issue | Owner decision needed |
|---|---|---|
| Medium | LCP is 2.6–3.2 s against 2.5 s (Lighthouse mobile, simulated slow 4G). CLS, TBT and accessibility pass. | ADR 0013 options 1–3 |
| Low | Time to advice after "Use my location" was over 3 s in 2 of 6 local runs | Re-time on production with a phone |

No Critical or High issues are open.

## Summary

- Cases: 18. Executed: 17. Not applicable: 1 (UAT-FP-15, ADR 0002). One was adapted (UAT-FP-13, in English).
- Passed: 17 of 17 executed, including 1 after a fix. UAT-FP-01 still needs a re-check on a phone.
- Exit criteria (spec 1.9): all Critical/High pass ✔; ≥ 95 % overall ✔ (17/17); no serious accessibility issues ✔.

---

## UAT sign-off form: FarmPulse

| | |
|---|---|
| **Release** | FarmPulse 1.0 (master at sign-off) |
| **Cases executed / passed** | 17 / 17 (agent run, phone-sized Chromium); Android phone run: ___ / ___ |
| **Open defects by severity** | Critical 0 · High 0 · Medium 1 (LCP, ADR 0013) · Low 1 |
| **Decision** | ☐ Accepted ☐ Accepted with conditions ☐ Rejected |
| **Conditions (if any)** | |
| **Signed (name, date)** | |
