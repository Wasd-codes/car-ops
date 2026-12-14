# Mode: Quote Audit (Dealer Worksheet / Four-Square Forensics & Payment-Packing Detection)

Use this mode whenever the user shares a dealer quote sheet, OTD breakdown, four-square pencil, finance offer, or asks *"are these dealer fees legit?"*

## Reference
Read [references/fee-guide.md](../references/fee-guide.md).

## Procedure

1. **Check Buyer's State Rules**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" state <STATE_CODE>
   ```
   Verify the buyer's exact statutory doc-fee cap (e.g., CA $85, NY $175, TX $225, WA $200, or uncapped alert in FL/VA/GA/NC) and whether trade-in sales tax credit applies.

2. **Run Deterministic Quote & Payment-Packing Forensics**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" audit-quote --state <ST> --price <vehicle_price> --doc-fee <doc> --addons <addons> --recon-fee <recon> --prep-fee <prep> --title-reg <reg> --tax-rate <pct> --trade-in <trade> --quoted-tax <dealer_tax> --quoted-otd <dealer_otd> --down <down> --apr <apr> --term <months> --quoted-monthly <dealer_monthly>
   ```
   The CLI automatically flags:
   - **Illegal/Excess Doc Fees** above state statutory caps or uncapped dealer gouging.
   - **Junk Fees** (reconditioning, used-car prep/freight, paint/fabric/nitrogen/GPS/VIN-etch packs).
   - **Sales Tax Discrepancies** (wrong ZIP rate or missing trade-in tax credit).
   - **Unexplained OTD Math Gaps** (quoted total > sum of line items).
   - **Payment Packing** (dealer monthly payment > exact loan amortization math, revealing exact hidden principal packed into the payment!).

3. **Generate Ready-to-Send Pushback Script**
   If the car is tracked (`CAR-ID`), run:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" draft <CAR-ID> --stage counter --target-otd <target_otd> --fluff-note "<fluff summary>" --save
   ```

4. **Deliver Forensic Verdict**
   Present:
   - **Dealer Quoted OTD vs. Fair Zero-Fluff OTD** and **Exact Potential Savings ($)**.
   - Itemized **Red Alerts / Junk Fluff Breakdown**.
   - **Opening / Target / Walk-Away OTD** anchors.
   - Ready-to-send email/SMS counter-offer.
