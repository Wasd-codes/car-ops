# 10-Dimension Realistic Used Car Deal Scoring Rubric (`A+` to `F`)

Every evaluated vehicle is scored deterministically by `scripts/car-ops.mjs score` on a **0–100 scale** across **10 weighted dimensions** (each rated `1` to `5`), powered by per-vehicle **Maintenance, Insurance & Fuel** modeling plus **hard-cap red-flag rules**.

## Weighted Dimensions (Total Weight = 100%)

| # | Dimension | Weight | How It Is Scored (1–5) |
| :- | :--- | :-: | :--- |
| 1 | **Effective Price vs. Fair Market** | **22%** | Compares `(asking + 60% of immediate deferred maintenance)` against realistic fair market: `>= +12%` below = `5.0`, `+6%` = `4.2`, `0%` = `3.2`, `-5%` = `2.2`, `<= -12%` overpriced = `1.0`. |
| 2 | **Title, Accident & Ownership History** | **14%** | Clean title + 0 accidents + 1 owner = `5.0`. Unverified listings (pre-Carfax scan) are capped at `3.2`. Accidents/multiple owners deduct `0.3–2.2`; branded titles trigger hard caps. |
| 3 | **Mileage (Age + Absolute Wear)** | **14%** | Takes the **minimum** of relative mileage-for-age AND an absolute wear ceiling (`<=50k = 5.0`, `85k = 4.3`, `110k = 3.6`, `135k = 2.8`, `160k = 2.1`, `190k = 1.4`, `225k+ = 1.0`). Old high-mile cars can never score `5/5`. |
| 4 | **Model-Year Reliability & Recalls** | **12%** | Proven powertrain/generation + 0 open recalls = `5.0`; minor quirks = `4.0`; expensive weak spots = `2.5`; notorious failure-prone powertrain = `1.0`. |
| 5 | **Maintenance & Repair Risk** | **10%** | Blends estimated annual maintenance & repair reserve (brand tier × mileage/age wear + known pitfall reserve + deferred maint) with service record proof. |
| 6 | **Insurance & Fuel Running Cost** | **10%** | Computed automatically from state-adjusted full/liability insurance (including Kia/Hyundai theft surcharges & luxury/sport multipliers) + fuel cost (MPG + premium 91/93 oct penalty). |
| 7 | **OTD & Fee Transparency** | **6%** | Private party (`4.8–5.0`), verified zero-fluff OTD (`4.5`), unverified dealer (`3.0`), hidden/mandatory add-ons (`1.5–2.0`). |
| 8 | **Buyer Profile & Trim Fit** | **5%** | Matches target model, preferred trim, required features, and OTD budget (`5.0`) down to compromises (`1.0`). |
| 9 | **Location & Rust-Belt Risk** | **4%** | Sunbelt/dry history (`4.5–5.0`); mixed climate (`3.5`); road-salt state or flood zone without undercarriage proof (`1.5–2.0`). |
| 10 | **Days on Market & Leverage** | **3%** | `>= 60 days` = `5.0`, `30–59 days` = `4.0`, `14–29 days` = `3.2`, `< 14 days` = `2.5`. |

## Hard-Cap Red Flags & Reality Ceilings

Even if a car looks cheap on paper, severe title, history, or wear realities cap the final score:

- **Salvage / Flood / Fire / Hail Total-Loss / Odometer Rollback**: Hard cap **39 (`F`)** unless buyer profile explicitly allows branded titles.
- **Rebuilt / Lemon Buyback Title**: Hard cap **64 (`C`)** unless buyer profile explicitly allows rebuilt titles.
- **Major Structural / Airbag-Deployed Accident**: Hard cap **69 (`B-`)**.
- **Extreme High Mileage (`>= 180,000 mi`)**: Hard cap **72 (`B-`)** — suspension, seals, electronics, and wear items are near end-of-life regardless of brand.
- **Elevated Mileage (`>= 150,000 mi`)**: Hard cap **79 (`B+`)** — solid budget buy at the right price, but never an `A` grade.
- **Unverified Listing (No Carfax / PPI yet)**: Soft cap **84 (`A-`)** — no unseen scan lead gets `A` or `A+` until VIN, history, and OTD are verified.
- **Unverified / Missing VIN**: Automatic `-8` point transparency penalty.

## Letter Grade Scale

| Score | Grade | Action Meaning |
| :-: | :-: | :--- |
| `92–100` | **A+** | Unicorn deal — verified history, low upkeep, steep discount; move fast |
| `86–91` | **A** | Strong buy — verified VIN/history, great value & manageable running cost |
| `82–85` | **A-** | Top scan candidate — request itemized OTD, pull Carfax & book PPI |
| `78–81` | **B+** | Solid deal — good value; negotiate fees or verify maintenance receipts |
| `73–77` | **B** | Fair market deal — worth pursuing if exact spec/trim you want |
| `68–72` | **B-** | High mileage, elevated upkeep, or slight premium — buy only with receipts & discount |
| `60–67` | **C** | Weak value or elevated ownership/repair risk — pass unless deeply discounted |
| `50–59` | **D** | Overpriced or major red flags — pass |
| `< 50` | **F** | Hard pass — severe title/reliability/pricing trap |
