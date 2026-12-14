# Mode: Evaluate (Full 10-Dimension Deal Audit & A–F Scoring)

Use this mode whenever the user shares a listing URL, pastes ad copy, uploads a screenshot/window sticker, or asks "is this a good deal?"

## References
- [references/scoring-rubric.md](../references/scoring-rubric.md)
- [references/fee-guide.md](../references/fee-guide.md)
- [references/reliability-flags.md](../references/reliability-flags.md)
- [templates/deal-report.template.md](../templates/deal-report.template.md)

## Procedure

1. **Smart Ingest & Extract Listing Facts**
   Run `ingest` first on a URL or pasted ad text — it automatically extracts specs, detects red-flag ad phrases (salvage, curbstoner, finance traps, hidden fees), validates & decodes the VIN live via NHTSA, catches **trim-inflation fraud**, queries the **Model Reliability & Deferred Maintenance DB**, checks rust-belt risk, estimates state-aware OTD, and optionally logs to `deals.tsv`:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" ingest "<URL>" --save
   # or from pasted listing text:
   node "<skill_dir>/scripts/car-ops.mjs" ingest --text "<pasted ad>" --save
   ```
   Mark any remaining missing fields `UNKNOWN` — never guess:
   - Year, Make, Model, Trim, Drivetrain, Transmission, Exterior/Interior Color
   - Asking Price, Mileage, VIN, Stock #, Listing URL, Source Portal
   - Seller Type (`dealer` / `cpo` / `private` / `auction`), Seller Name, City/State, Distance from Buyer ZIP
   - Title Status (`clean` / `rebuilt` / `salvage` / `lemon` / `unknown`), Reported Accidents, Owner Count, Usage (`personal` / `lease` / `rental` / `fleet` / `unknown`)
   - Days on Market (DOM), Price Drops, Disclosed Dealer Fees / Mandatory Add-ons
   - Notable Options / Packages & Service Records mentioned

2. **VIN Decode & Recall/Complaint Audit** (whenever VIN is available)
   ```
   node "<skill_dir>/scripts/car-ops.mjs" vin <VIN>
   ```
   Verify that the decoded Year, Make, Model, Trim, Engine, and Drivetrain **match the ad**. Flag any mismatch immediately (trim-inflation is one of the most common used-car mislistings).

3. **Establish Fair-Market Benchmark**
   - `ingest` now **automatically runs `estimateFairMarket`** (blending brand depreciation curves + mileage/title/seller adjustments with real peer comps from your `deals.tsv` pipeline!). You can also query standalone via:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" market --make <Make> --model <Model> --year <Yr> --mileage <Mi> --trim "<Trim>" --seller <dealer|private>
     ```
   - Cross-check with public web comps (CarGurus IMV / Edmunds / KBB / local listings) and override `--market` if real local comps differ meaningfully. Distinguish **Dealer Retail** vs **Private Party** fair market value!

4. **Check Platform-Specific Reliability & Dealbreakers**
   - Cross-check against `buyer-profile.yml` dealbreakers, `modes/_custom.md`, and [references/reliability-flags.md](../references/reliability-flags.md).
   - Identify model-year-specific failure modes (e.g., transmission, head gasket, oil consumption, hybrid battery age, timing belt interval due soon) and estimate deferred-maintenance exposure.

5. **Run Deterministic OTD, TCO, and Deal Score CLI**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" otd --price <asking> --tax-rate <profile_tax> --doc-fee <est_doc> --title-reg <est_reg> --addons <est_addons> [--down <n> --apr <n> --term <n>]
   node "<skill_dir>/scripts/car-ops.mjs" tco --price <est_otd> --mpg <combined_mpg> --miles-per-year <profile_mpy> --gas-price <profile_gas> --insurance-yr <est_ins> --maint-yr <est_maint> --years <profile_years>
   node "<skill_dir>/scripts/car-ops.mjs" score --asking <asking> --market <fair_market> --mileage <miles> --year <year> --title <status> --accidents <count> --owners <count> --recalls <open_recalls> --reliability <1-5> --fit <1-5> --records <1-5> --fees <1-5> --rust-risk <1-5> --dom <days> --tco-score <1-5>
   ```

6. **Persist Report & Pipeline Record**
   - Upsert into the pipeline tracker (`track add` or `track update` with `--score`, `--grade`, `--market`, `--otd`, `--status vetted`).
   - Write a clean dossier to `<data_dir>/reports/<CAR-ID>-<year>-<make>-<model>.md` using [templates/deal-report.template.md](../templates/deal-report.template.md).

7. **Deliver the Verdict**
   Present:
   - **Headline Scorecard**: Grade (`A+` to `F`), Numeric Score (`/100`), Asking vs Fair Market (`-$X / -Y%`), Estimated OTD (and whether it fits the user's OTD cap).
   - **Deal Math**: Itemized OTD breakdown + Monthly Payment (if financing) + 5-Year TCO & $/mile.
   - **Strengths vs. Risks / Unknowns**: Bulleted, concrete, no fluff.
   - **Questions to Ask Before Visiting**: Exact missing facts (VIN, Carfax/AutoCheck, OTD breakdown, timing belt/tires/brakes).
   - **Recommended Next Step**: `Pursue (Draft OTD Email)`, `Negotiate Hard (Target $X OTD)`, `Inspect First (Book PPI)`, or `Pass (Why)`.
