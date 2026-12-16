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

## 5. Phone tabs

The tab bar has all the area pages, but the phone bar has room for five. It shows the mockup's five (Advice,
Forecast, Season, Market, Ask) once Ask exists in FP-5.4. Until then Area map takes Ask's place. On phones,
the tabs the bar leaves out are linked at the foot of every area page ("More for this area").
