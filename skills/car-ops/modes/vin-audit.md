# Mode: VIN Audit (Decode, Recalls, Complaints & Red-Flag Forensics)

Use this mode when the user provides a 17-character VIN (or multiple VINs) to verify specs, trim authenticity, recalls, complaints, or hidden history risks.

## Procedure

1. **Run the Live NHTSA CLI Audit**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" vin <VIN>
   ```
   The CLI automatically:
   - Validates 17-character structure and the **ISO 3779 / US DOT 9th-digit check digit** (catches typos and spoofed VINs immediately).
   - Decodes official build metadata from **NHTSA vPIC** (Model Year, Make, Model, Trim/Series, Body Class, Engine Cylinders/Displacement/Fuel, Transmission, Drive Type, Manufacturing Plant, Safety/ADAS features).
   - Fetches **NHTSA Safety Recalls** for that Year/Make/Model (campaign number, component, summary, remedy).
   - Fetches **NHTSA Owner Complaints** and aggregates top complaint categories (e.g., Engine, Power Train, Electrical, Brakes, Air Bags) so systemic model-year defects stand out immediately.

2. **Cross-Check Ad Claims vs. Decoded VIN**
   Compare decoded specs against the seller's listing:
   - **Trim inflation**: Seller claims "Touring" or "EX-L" but VIN decodes to base "LX".
   - **Drivetrain error**: Seller claims AWD/4WD but VIN shows FWD/RWD.
   - **Engine mismatch**: Seller claims V6/Hybrid/Turbo but VIN shows base I4.
   - **Country of assembly / import grey market**: Note plant country (especially Canadian-market imports that may lack US warranty coverage or have rust exposure / speedometer conversions).

3. **Free & Paid History Check Guidance** (Never bypass paywalls)
   Guide the user to verify title/salvage/accident history that NHTSA does not carry:
   - **Free**:
     - **NICB VINCheck** (`nicb.org/vincheck`) — checks stolen vehicle & total-loss salvage insurance records (free, up to 5/day).
     - **NHTSA Recall Lookup by exact VIN** (`nhtsa.gov/recalls`) — confirms whether specific recalls are **still open** on this exact chassis (the make/model API shows all recalls for the model year, not whether this car's fix was already completed).
     - **Google Image / Web Search the exact VIN** — frequently uncovers hidden Copart/IAAI salvage auction photos with severe prior collision or flood damage! Run a web search for `"<VIN>"` to catch auction listings automatically.
   - **Paid / Seller-Provided**:
     - Ask the dealer for their free **Carfax** or **AutoCheck** link, or pull an **NMVTIS** report (~$5–$10 via approved providers) to verify state title brands and odometer readings.

4. **Output Format**
   Deliver a crisp **VIN Forensic Card**:
   - Check-digit validity (`PASS` / `FAIL`)
   - Decoded spec table + any listing discrepancies
   - Open model-year recalls & top NHTSA complaint clusters
   - Web-search auction/salvage hit check (`CLEAR` / `HIT FOUND`)
   - Verdict & next verification steps
