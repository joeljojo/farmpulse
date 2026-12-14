# 0003 — Colour contrast adjustments to the section 1.8 palette

Status: **Accepted** (FP-0.2, flagged to the owner for review).

## Context

FP-0.2 requires the kitchen sink to pass axe with no contrast errors in both themes. With the spec and mockup
colours, axe found one failure, and one shadcn default would also have failed:

| Pair | Ratio | Needed |
| --- | --- | --- |
| Good `#2F7D3A` text on the Good pill background `#E4F2E5` (light) | 4.2 : 1 | 4.5 : 1 |
| Harvest Amber `#E8A33D` as link text / focus ring on Field Mist `#F5F7F0` (light) | ≈ 2 : 1 | 4.5 : 1 text, 3 : 1 focus |

## Decision

- Add `--good-ink: #2B7636` (≈ 4.8 : 1 on `#E4F2E5`) for Good **text on tinted surfaces** in the light theme.
  `--good: #2F7D3A` stays the Good colour for marks, icons and swatches. In dark, `--good-ink` = `--good`.
- Links use `--link` (Deep Leaf in light, Amber in dark, as in the mockup), not `--primary`. shadcn's Button
  and Badge `link` variants were changed to `text-link`.
- The focus ring uses Deep Leaf in light and `#6FB58C` in dark, not Amber.

Amber is still the 10% accent for the main action, the active tab and highlights. Dark `#1B1B1B` text on
Amber passes.

## Also noted

In dark, the 30% support colour (`#0B140F`) is almost the same as the page background (`#0F1A14`). It works
for the sidebar/header band but not as a button or chip fill. Dark `--secondary` therefore uses the mockup's
chip colour `#1E2E25`.
