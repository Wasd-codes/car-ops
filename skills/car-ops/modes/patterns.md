# Mode: Patterns (Market Analytics, Price/Mile Curves & Dealer Fee Intelligence)

Use this mode when the user has logged multiple listings (typically 5+) and wants to see market trends, sweet-spot model years/mileages, which portals yield the best deals, or which local dealers hide the worst junk fees.

## Procedure

1. **Run Deterministic Analytics**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" stats
   ```
   And inspect the full ledger via `track list --json` if deeper slicing is needed.

2. **Synthesize Actionable Market Insights**
   Analyze across the user's logged vehicles:
   - **Funnel Health**: How many discovered → vetted → contacted → OTD received → inspected.
   - **Grade & Price-vs-Market Distribution**: Are most listings overpriced in the user's ZIP? Should search radius expand by +100–250 miles?
   - **Sweet-Spot Mileage / Model-Year Value**: Identify where depreciation flattens (e.g., 3–5 year old 40k–65k mile examples vs. overpriced 1-year-old CPO units).
   - **Portal Yield**: Which source (CarGurus, AutoTempest, Craigslist, Autotrader, private party) is producing the highest average deal score?
   - **Dealer Fee & Markup Patterns**: Call out repeat dealers with hidden reconditioning fees or mandatory add-ons vs. transparent OTD dealers.
   - **Price-Drop Velocity**: Highlight models/listings dropping fastest (high negotiation leverage).

3. **Recommend Search Tuning**
   Suggest concrete adjustments to `buyer-profile.yml` (e.g., expanding radius, adding a sister trim/model with lower hype tax, shifting toward private-party searches).
