# 10-Dimension Used Car Deal Scoring Rubric (`A+` to `F`)

Every evaluated vehicle is scored deterministically by `scripts/car-ops.mjs score` on a **0–100 scale** across **10 weighted dimensions** (each rated `1` to `5`), plus automatic **hard-cap red-flag rules**.

## Weighted Dimensions (Total Weight = 100%)

| # | Dimension | Weight | How It Is Scored (1–5) |
| :- | :--- | :-: | :--- |
| 1 | **Price vs. Fair Market** | **25%** | Computed automatically from `(market - asking) / market`: `>= +12%` below market = `5.0`, `+6%` = `4.2`, `0%` = `3.2`, `-5%` = `2.2`, `<= -12%` overpriced = `1.0`. |
| 2 | **Title, Accident & Ownership History** | **15%** | Clean title + 0 accidents + 1 owner = `5.0`. Minor cosmetic accident or 2–3 owners deducts `0.7–1.5`. Rebuilt/salvage/lemon/flood triggers automatic grade cap (see below). |
| 3 | **Mileage for Age** | **12%** | Computed against 12,000 mi/year baseline: `<= 75%` of expected miles = `5.0`, `100%` = `3.8`, `135%` = `2.2`, `>= 175%` = `1.0`. |
| 4 | **Model-Year Reliability & Recalls** | **12%** | Proven powertrain/generation + 0 open recalls = `5.0`; minor known quirks = `4.0`; moderate/expensive weak spots or multiple recalls = `2.5`; notorious failure-prone powertrain = `1.0`. |
| 5 | **Buyer Profile & Trim Fit** | **8%** | Matches target model, preferred trim, required features, and OTD budget (`5.0`) down to major compromises (`1.0`). |
| 6 | **Service & Maintenance Records** | **7%** | Complete documented dealer/indy history + recent wear items (`5.0`); partial records (`3.5`); unknown (`2.5`); visible deferred maintenance (`1.5`). |
| 7 | **OTD & Fee Transparency** | **7%** | Private party or dealer with written OTD & low/no junk fees (`5.0`); standard doc fee (`3.5`); hidden/mandatory add-ons (`1.5–2.0`). |
| 8 | **Location & Rust-Belt / Climate Risk** | **5%** | Local (<50 mi) dry/sunbelt history (`5.0`); moderate distance or mixed climate (`3.5`); heavy road-salt state or hurricane-flood zone without clean undercarriage proof (`1.5`). |
| 9 | **Days on Market & Negotiation Leverage** | **5%** | Computed from DOM: `>= 60 days` = `5.0`, `30–59 days` = `4.0`, `14–29 days` = `3.2`, `< 14 days` = `2.5` (hot listing, less leverage). |
| 10 | **Total Cost of Ownership (TCO)** | **4%** | Strong MPG, low insurance, slow depreciation (`5.0`) vs. premium fuel / high insurance / rapid depreciation (`1.0–2.0`). |

## Hard-Cap Red Flags (Automatic Penalties)

Even if a car looks cheap on paper, severe title/history defects cap the final score so junk deals never disguise themselves as `A` bargains:

- **Salvage / Flood / Fire / Hail Total-Loss / Odometer Rollback**: Score capped at **39 (`F`)** unless buyer profile explicitly allows branded titles.
- **Rebuilt / Lemon Buyback Title**: Score capped at **64 (`D`)** unless buyer profile explicitly allows rebuilt titles (must price at least 30–40% below clean-title market to justify insurance & resale penalties).
- **Major Structural / Airbag-Deployed Accident**: Score capped at **69 (`D+`)**.
- **Unverified / Missing VIN on Dealer Listing**: Automatic `-8` point transparency penalty until VIN is supplied.

## Letter Grade Scale

| Score | Grade | Action Meaning |
| :-: | :-: | :--- |
| `92–100` | **A+** | Unicorn deal — verify VIN, request OTD immediately, move fast |
| `86–91` | **A** | Strong buy — contact today and book PPI |
| `82–85` | **A-** | Very good deal — request itemized OTD and negotiate minor fees |
| `78–81` | **B+** | Solid fair-to-good deal — negotiate 3–6% off or use as cross-shop leverage |
| `73–77` | **B** | Fair market deal — worth pursuing only if exact trim/spec is rare |
| `68–72` | **B-** | Slightly rich or has minor unknowns — needs meaningful discount |
| `60–67` | **C** | Weak value or elevated risk — pass unless heavily discounted |
| `50–59` | **D** | Overpriced or major red flags — pass |
| `< 50` | **F** | Hard pass — severe title/reliability/pricing trap |
