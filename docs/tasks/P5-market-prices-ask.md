# FarmPulse — Phase 5: Market prices & Ask

**Duration:** 1 week(s)  
**Scope:** HDX prices, nearest market, Gemini assistant  
**Exit demo:** Prices for nearest market; assistant answers in sw

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-5.1 Market prices

HDX HAPI food-prices adapter; daily cache markets/{id}; nearest market by distance; KPI cards with month-on-month arrows and 8-month sparklines; one-commodity comparison across markets with caption.

**Done when:** Fixture test; page renders for Gatundu → Nairobi market.

## FP-5.2 Gemini adapter

Server-only streaming adapter (SSE), GEMINI_MODEL from env, safety settings, 30 s timeout.

**Done when:** Recorded-stream test passes.

## FP-5.3 Assistant prompt

System prompt: farming assistant for Kenya, answer in the user’s language, use only the supplied weather context, never give pesticide doses, suggest an extension officer for products. Context = area, crop, stage, 7-day history, 16-day forecast, current advice.

**Done when:** Snapshot test of prompt; 10 red-team questions handled safely.

## FP-5.4 Ask page

Chat UI with suggestions, streaming, thumbs feedback (stored without location), 5/day limit per device.

**Done when:** E2E with mocked stream; limit message shown on the 6th question.
