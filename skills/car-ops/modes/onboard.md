# Mode: Onboard (Buyer Profile & Search Criteria Setup)

Use this mode when the user is setting up Car-Ops for the first time, has no `buyer-profile.yml`, or wants to change their budget, target vehicles, financing terms, or location.

## Procedure

1. **Initialize the local data workspace** (safe to re-run; never overwrites existing files unless `--force` is passed):
   ```
   node "<skill_dir>/scripts/car-ops.mjs" init
   ```
   Verify environment health if helpful:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" doctor
   ```

2. **Collect Buyer Parameters (Concise Intake)**
   Ask only what is missing — if the user already gave details in their prompt, fill them in directly:
   - **Location & Radius**: ZIP code + max search radius in miles (e.g., 50 / 100 / 250 / nationwide).
   - **Budget Cap**: Maximum **Out-The-Door (OTD)** budget (not just asking price) and payment method (`cash` or `finance`: down payment, target APR, max term, max monthly payment).
   - **Target Vehicles**: Primary makes/models/trims (or body style + mission, e.g., "reliable commuter hybrid under $20k" or "AWD crossover for snow + dog").
   - **Constraints**: Min/max model year, max mileage, required transmission/drivetrain, title policy (default: `clean_only`).
   - **Local Tax & Fees**: Approximate state/local sales tax rate (`%`) and whether the state offers a trade-in sales tax credit.
   - **Ownership Horizon**: Expected miles driven per year, gas price, and how many years they plan to keep the car (for TCO math).
   - **Hard Dealbreakers**: e.g., no flood/salvage/lemon, no Nissan Jatco CVT, no rust-belt undercarriage, must have Apple CarPlay / adaptive cruise.

3. **Write `buyer-profile.yml` & `sources.yml`**
   - Populate `<data_dir>/buyer-profile.yml` using the schema in [templates/buyer-profile.example.yml](../templates/buyer-profile.example.yml).
   - Populate `<data_dir>/sources.yml` using [templates/sources.example.yml](../templates/sources.example.yml).

4. **Confirm & Kick Off First Scan**
   - Summarize the saved profile in a concise table (including effective max **asking price** backed out from the user's OTD cap using `otd`).
   - Immediately offer to run **Scan Mode** (`search-urls`) to generate ready-to-open filtered searches across portals.
