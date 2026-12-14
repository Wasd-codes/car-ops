# Mode: Pipeline (Tracker Dashboard, Price Drops & Liveness Updates)

Use this mode when the user asks to see their saved cars, update a listing's status, record a price drop, mark a car sold/passed, or prune stale leads.

## Pipeline Statuses

`discovered` → `vetted` → `contacted` → `otd_received` → `inspected` → `negotiating` → `purchased` | `passed` | `sold`

## Procedure

1. **Inspect Current Pipeline**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" track list
   ```
   Filter when requested:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" track list --status vetted
   node "<skill_dir>/scripts/car-ops.mjs" track list --min-grade B
   node "<skill_dir>/scripts/car-ops.mjs" track list --active
   ```

2. **Log Updates Atomically**
   - **Status / OTD / Notes update**:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" track update CAR-001 --status otd_received --otd 20450 --notes "Dealer removed $895 paint pkg; PPI booked Fri"
     ```
   - **Record a Price Drop** (appends to `data/price-history.tsv` and updates `deals.tsv`):
     ```
     node "<skill_dir>/scripts/car-ops.mjs" track price-drop CAR-001 --price 17900 --note "Weekend markdown on CarGurus"
     ```
   - **Mark Sold or Passed**:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" track update CAR-002 --status sold --notes "Listing removed 2026-12-14"
     ```

3. **Recommend Immediate Next Actions**
   Highlight:
   - Any `A` / `A-` / `B+` cars still sitting at `discovered` or `vetted` (uncontacted).
   - Any cars with recent price drops (ripe for an OTD offer).
   - Any cars stuck at `contacted` for >3 days (follow up or mark unresponsive).
