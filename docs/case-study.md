# Case study: FarmPulse

*Weather-based farm advice for any farm in Kenya, free, with no accounts.*

## The problem

Small-scale farmers decide when to plant, spray, irrigate and harvest with little local weather information.
Forecasts exist, but they come as raw numbers ("14 mm, 62 %, gusts 28 km/h") that don't say what to do. A wrong call
costs real money: seed washed out by a storm two days after planting, a spray washed off before it works, a harvest
left to rot in the rain.

## What FarmPulse does

A visitor chooses an area by GPS, search or a popular-area link. They get a verdict for each farm job this week:
**Good, Caution or Avoid**, and the reason behind it ("Heavy rain (22 mm) is due on Thursday and could wash out
seed. Plant before it, or wait until after."). Around that sit warnings, a 16-day forecast, the season against
the 1991–2020 normal, a county rain map, which crops suit the week, wholesale market prices and an assistant that
answers questions using the area's forecast.

## Decisions that shaped it

**Transparent rules, not a black box.** The advice comes from simple rules: a dry spell of 10+ days means "Avoid
planting", wind under 15 km/h and no rain for 24 h means "Good to spray". Every threshold lives in one config file,
which the About page reads directly, so the rules a farmer sees are the rules the engine runs. An agronomist can
tune them in one place. Where the spec's wording allowed two readings, the choice is written down (ADR 0008).

**Privacy by construction.** There are no accounts. The browser rounds the location to 0.1° (about 11 km) before
anything leaves the phone, which also matches the weather model's resolution. Rate limits use HMAC hashes of the IP
address and of a random device ID, under a salt that rotates daily, and the hashes are deleted after a day. Raw IPs
are never stored.

**A cache that keeps it free.** The app runs on free tiers only: Vercel Hobby, Firebase Spark, the Gemini free tier,
and open data. Every visitor in the same ~11 km square shares one cached forecast (3 h), normals are computed once
per cell and kept, and prices and the county map refresh daily. At about 500 visits a day this uses about a tenth of
Firestore's free allowance. When Open-Meteo is down, the page serves the last forecast with an "updated 5 hours ago"
banner instead of an error.

**An assistant with guard rails.** Ask FarmPulse sends Gemini the area's forecast and the advice already worked out,
so answers are local and agree with the job cards. A guard turns away prompt injection and harmful
requests before any model call. Answers that give pesticide doses are replaced with a fixed safe answer that points
to the label and the agro-dealer. Ten red-team cases run against the live model. There are 5 questions a day per
device, with a per-network backstop.

**Accessible charts.** Every chart answers one question, uses one unit, has a plain-language caption and a table
view, and never relies on colour alone. axe runs in every end-to-end test, at phone and desktop widths, in light and
dark themes.

**Offline, because rural signal drops.** The app installs on a phone. The service worker keeps every page you open for
a week and shows the time it was saved. A page you never opened falls back to an offline page that offers your last
area.

## How it was built

The build followed a phased plan (foundations, location, weather and caching, the advice engine, the other views,
market and Ask, then PWA and launch). Each step had a "done when" check, and each step was committed once its check
passed. When reality differed from the spec, the difference went into an ADR (thirteen in all). Examples: Open-Meteo
parameters that changed, the HDX markets that no longer publish prices, English only for this release.

Tests at the end of Phase 6: about 450 unit tests (rules table-driven at every threshold edge, recorded API fixtures),
21 Firestore emulator tests, and about 120 Playwright tests with axe. Those include the offline journey, Chrome's
installability check, a keyboard-only walk of the advice page and reduced motion.

## Results

- Installable PWA; the last area opens offline with its saved time.
- Accessibility: no axe violations on any page in either theme; Lighthouse accessibility 100 on every page.
- Performance (Lighthouse mobile, simulated slow 4G, CPU calibrated to a mid-tier phone): scores 93–97, CLS 0, TBT
  under 65 ms. LCP is 2.6–3.2 s against a 2.5 s target. Most of the remaining cost is the framework's JavaScript (ADR
  0013).

## What I would do next

- Measure LCP from field data on the production URL, and trim the last client JavaScript (icons, Radix).
- Kiswahili, which the spec asked for and this release deferred (ADR 0002).
- Have farmers and extension officers test it on low-end Android phones, and tune the thresholds with an agronomist.
