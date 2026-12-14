# FarmPulse — Phase 6: PWA, polish & launch

**Duration:** 1 week(s)  
**Scope:** Offline shell, i18n QA, accessibility, performance, docs  
**Exit demo:** Production URL live; README with demo video

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-6.1 PWA

Serwist service worker, manifest, icons; cache app shell and the last viewed area’s data for offline reading.

**Done when:** Lighthouse PWA installable; last area opens offline.

## FP-6.2 Kiswahili review

Complete sw.json; have a fluent speaker review advice texts; key-parity test.

**Done when:** No missing keys; reviewer sign-off noted.

## FP-6.3 Accessibility & performance

axe in every Playwright spec, chart table fallbacks, reduced motion; LCP ≤ 2.5 s on throttled mobile.

**Done when:** No serious axe issues; Lighthouse budget passes.

## FP-6.4 UAT and launch

Run all UAT-FP cases; fix defects; production deploy; README, screenshots, demo video, case study.

**Done when:** Sign-off form complete; production live.
