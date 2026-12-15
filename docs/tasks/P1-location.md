# FarmPulse — Phase 1: Location

**Duration:** 1 week(s)  
**Scope:** Location picker, geolocation, search, nearest area, boundaries, URL state  
**Exit demo:** Pick a location three ways and land on /advice/{area}

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-1.1 Boundary data

Download HDX COD-AB Kenya admin1 (counties) and admin2 (sub-counties); simplify with mapshaper; commit to public/geo with attribution; build a small JSON index of sub-county names + centroids.

**Done when:** Files under 600 KB total; licence in docs/data-sources.md.

## FP-1.2 Locate service

src/lib/advice/locate.ts: round to 0.1° (cellId), Turf point-in-polygon → county + sub-county, nearest centroid fallback for points outside polygons.

**Done when:** Unit tests for 6 known points (Gatundu, Kitale, Kisumu, Lodwar, Makueni, Mombasa).

## FP-1.3 Search

GET /api/places?q= merges Fuse.js matches on the bundled sub-county index with Open-Meteo geocoding (countryCode=KE); debounced client box with keyboard navigation.

**Done when:** Typing “Gatu” lists Gatundu North first; works with arrows + Enter.

## FP-1.4 Use my location

Browser Geolocation with clear permission text; round coordinates on the client before sending; graceful message when denied or unavailable.

**Done when:** Playwright with mocked geolocation lands on the right area.

## FP-1.5 Home page and URL state

Home page from the mockup; selected area becomes the URL (/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8; see ADR 0005); last area remembered in localStorage.

**Done when:** Reloading or sharing the URL restores the same area.
