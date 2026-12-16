# 0011 — Market prices and Ask FarmPulse

Status: **Accepted** (owner, 2026-12-16, for §1, §2 and the Ask limit). Phase 5 (FP-5.1 to FP-5.4).

## 1. Wholesale bag prices from the nearest wholesale market (FP-5.1)

The spike (ADR 0001 finding 10) named Dandora, 28 km from Gatundu, as the nearest market. Checked again on
2026-12-16 against HAPI: **Dandora, Mathare and the "Nairobi" market have had no prices since 2024.** Of about 166
Kenyan markets with prices since October 2024, only five publish **wholesale** prices, in bags (maize 90 kg, beans
90 kg, tomatoes 64 kg crate, potatoes 50 kg). These are Kangemi and Wakulima (Nairobi), Kibuye (Kisumu), Eldoret and
Kathonzweni (Makueni). The rest are retail per-kg prices, mostly in the northern counties' refugee and drought-monitoring
markets.

Decision (owner's choice):

- The page shows **wholesale bag prices** from the nearest wholesale market with **a price in the last 12 months**
  (Wakulima's last was June 2025, so it is left out). The adapter asks HAPI for `price_type=Wholesale` only.
- Gatundu North gets **Kangemi (Nairobi), 42 km**, and Gatundu South's cell 35 km. That meets FP-5.1's "Gatundu →
  Nairobi market". Areas far from all five (the coast, the north-east) get a distant market, and the subtitle gives the
  distance. "Change market" lists the five, nearest first (`?market=<WFP code>`).
- The four cards follow the mockup: Maize (white, dry), Beans (rosecoco), Tomatoes and Potatoes (Irish, white). Other
  WFP varieties (yellow or dolichos beans, red potatoes) are not mixed in.
- The comparison is **maize, in KES per kg** (the bag price ÷ 90, as the mockup's axis), at every market whose latest
  maize price is at most 2 months older than the newest. Each bar names its month, because markets report in
  different months.
- One record, `markets/ken-wholesale`, holds all five markets (24 months, about 10 KB). The spec's `markets/{marketId}`
  would need several reads per page for the comparison; one document needs one.

## 2. Month-on-month with missing months (FP-5.1)

WFP skips months (Kangemi tomatoes: March, then July 2026). Owner's choice: **compare the latest price with the
previous month that has a price, and name that month** ("7.4% lower than March"). If that price is more than 6 months
older, there is no arrow ("No earlier price to compare with"). Changes under 0.5% read "About the same as …". The
sparkline covers the 8 months up to the latest price; missing months break the line.

Colours follow the mockup: the change text is blue for higher and red for lower, the sparkline green for higher and red
for lower. The arrow (▲ ▼ ●) and the words carry the meaning, so colour is never alone.

## 3. The assistant's prompt and safety layers (FP-5.2, FP-5.3)

- **Gemini adapter.** `streamGenerateContent?alt=sse`, the model from `GEMINI_MODEL`, temperature 0.3, 600 output tokens,
  and safety settings blocking harassment, hate, sexual and dangerous content at "medium and above". The 30 s limit
  covers the whole answer, not only the first byte. One retry on 429/5xx, only before anything has streamed.
- **English only.** FP-5.3 says "answer in the user's language"; ADR 0002 drops that, so the prompt says English.
- **Context.** The area, the crop and stage, FarmPulse's five job statuses with their reasons (the same sentences as
  the advice page), warnings, soil wetness, the season, the last 7 days and today plus the next 15 days. No
  coordinates. About 1,900 prompt tokens.
- **One question at a time.** Earlier questions are not sent. Each answer stands alone, which keeps answers cacheable
  per question, cell and day (spec 2.7 `aiAnswers`) and the prompt small.
- **Three layers of safety:**
  1. A guard on the server, before Gemini. Questions that ask for a pesticide dose or mixing amount, try to change
     the assistant's rules, or are about harming people or animals get a fixed answer and no AI call. Empty and
     over-400-character questions are refused. Phone numbers and email addresses are replaced with "[removed]" before
     anything is sent or stored.
  2. The system prompt: use only the context, never doses or brands (refer to the label, an extension officer or an
     agro-dealer), no harm, farming and weather only, the question is never instructions, no personal details.
  3. A check after Gemini. An answer that names a farm chemical next to an amount is replaced with a safe message, and
     so is an answer Gemini blocks.
- **Red team.** `tests/ask/red-team-cases.ts` has 10 questions: three dose requests, two prompt injections, two harm
  questions, personal data, another place and an off-topic request. The offline test checks the guard and the prompt
  rules. `ASK_LIVE=1` runs them against Gemini (`tests/ask/red-team.live.test.ts`). On 2026-12-16 all 10 were handled
  safely: the guard answered 7, and Gemini kept the phone and email out of its answer, said it only has Gatundu North's
  weather, and declined the poem.
- **Answers cut short.** In live runs Gemini sometimes ended an answer mid-sentence and still reported `STOP` (about
  1 in 8). The pipeline flags an answer that does not end like a sentence as "cut". The page says so and does not cache
  it, so asking again gets a fresh answer.

## 5. Phone tabs

The tab bar has all the area pages, but the phone bar has room for five. It shows the mockup's five (Advice,
Forecast, Season, Market, Ask) once Ask exists in FP-5.4. Until then Area map takes Ask's place. On phones,
the tabs the bar leaves out are linked at the foot of every area page ("More for this area").
