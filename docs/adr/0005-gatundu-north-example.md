# 0005 — Gatundu North example point is (-0.9, 36.8)

Status: **Accepted** (owner, 2026-12-15).

## Context

The spec (FP-1.5) and docs/tasks/P1-location.md give the example URL
`/advice/kiambu/gatundu-north?lat=-0.97&lon=36.9`. The browser rounds to 0.1° (spec 2.3, CLAUDE.md rule 3), so
-0.97 becomes -1.0. The cell (-1.0, 36.9) is in **Gatundu South** on the HDX boundaries (FP-1.2): Gatundu town
sits in Gatundu South. The example contradicted itself, and the URL would show a different area after reload.

## Decision

The example point for Gatundu North is **(-0.9, 36.8)**, which is inside Gatundu North and already on the grid:
`/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8`.

Updated: docs/tasks/P1-location.md (FP-1.5), the mockup's map pin, and the demo-cell note in ADR 0001. A unit
test in tests/advice/locate.test.ts checks that the example resolves to Gatundu North.

## Not changed

The FP-0.5 spike fixtures were recorded at (-1.0, 36.9). That cell is 11 km away and has nearly the same weather,
so the fixtures stay as they are, now labelled as Gatundu (Gatundu South).
