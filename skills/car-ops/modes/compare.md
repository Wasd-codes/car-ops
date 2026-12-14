# Mode: Compare (Side-by-Side Shortlist Matrix & TCO Showdown)

Use this mode when the user wants to compare 2–5 candidate vehicles (by tracker ID like `CAR-001 CAR-003` or newly pasted listings) and decide which one is the sharpest buy.

## Procedure

1. **Pull Tracker Data**
   Run:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" compare <ID1> <ID2> [<ID3> ...]
   ```
   If any vehicle isn't in `deals.tsv` yet, evaluate and add it first so every car is compared apples-to-apples.

2. **Compute Standardized 5-Year TCO for Every Shortlisted Car**
   Run `tco` with the **same buyer-profile assumptions** (annual miles, gas price, ownership horizon, loan APR/term) so higher-MPG or lower-depreciation cars are properly credited even if their sticker price is slightly higher.

3. **Build the Decision Matrix**
   Present a crisp side-by-side table comparing:
   - Grade & Numeric Score (`/100`)
   - Asking Price vs. Fair Market (`$ delta` & `%`)
   - **Estimated / Confirmed OTD Price** (and Monthly Payment if financing)
   - **5-Year Net TCO** & **Cost per Mile**
   - Model Year, Mileage, Trim, Drivetrain
   - Title / Accidents / Owners / Open Recalls
   - Reliability & Upcoming Maintenance Exposure (next 24 months)
   - Seller Leverage (Days on Market, Price Drops, Fee Transparency)

4. **Deliver a Clear Ranking & Strategy**
   - **#1 Best Overall Value** (and why)
   - **#2 Best Backup / Negotiation Leverage Car** (how to use Car B's quote to push Car A lower!)
   - **Biggest Risk to Resolve First** before signing anything.
