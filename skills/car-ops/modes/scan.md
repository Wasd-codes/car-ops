# Mode: Scan (Multi-Portal Deal Discovery)

Use this mode when the user wants to search for used car deals, build filtered search links, check target portals, or batch-triage a list of candidate listings.

## Reference
Read [references/sources.md](../references/sources.md) for portal strengths, dealer vs. private-party trade-offs, and query patterns.

## Procedure

1. **Read Buyer Profile**
   Load `<data_dir>/buyer-profile.yml` (and `<data_dir>/sources.yml` if present). If missing, run **Onboard Mode** first.

2. **Strict Target-First, Budget-First Live Discovery (Never Dump Random Over-Budget Cars)**
   Run `scan-live` strictly against the user's `buyer-profile.yml` targets (which automatically enforces `est_otd <= budget.max_otd`, target make/model match, clean title, and zero critical powertrain pitfalls):
   ```
   node "<skill_dir>/scripts/car-ops.mjs" scan-live --save
   ```
   - **HARD ANTI-GARBAGE RULE**: Never drop the user's target models or silently raise `max_otd` (e.g. pulling $11k–$13k random Versas/Volts for a $10k OTD buyer) just to return listings.
   - If `scan-live` returns **0 qualifying target matches** because `MARKETCHECK_API_KEY` / `AUTO_DEV_API_KEY` is not set and CarGurus/AutoTempest/Cars.com/FB Marketplace block raw automated scraping:
     1. State transparently why automated pulls returned 0 matches under `max_otd`.
     2. Offer the **two highest-signal ways** to score real sub-budget target listings immediately:
        - **Batch-Triage Pasted Results or Alert Emails**: Have the user copy-paste the listings from their target search (or save a CarGurus/AutoTempest `.eml` alert email) and run `ingest-alerts --stdin --save` — it instantly parses, filters by strict `max_otd` + reliability guardrails, values against Fair Market, and ranks the best `A+`–`B` buys.
        - **Enable Free-Tier Live API**: Add `MARKETCHECK_API_KEY` or `AUTO_DEV_API_KEY` to `~/.car-ops/.env` so `scan-live` pulls nationwide sub-budget dealer listings directly as structured JSON.
   - Also run `search-urls` when generating target-filtered deep links, and `check-model` to surface **zero-hype sister-car arbitrage** alternatives.

3. **Live Web Discovery (Public Search)**
   - Run targeted public web searches for each target model + user's city/metro + year/price window to surface fresh dealer listings, certified pre-owned (CPO) specials, local credit-union repo/fleet listings, and forum/enthusiast classifieds.
   - **Hard Rule**: Never attempt to bypass CAPTCHAs, Cloudflare bot walls, or login-gated marketplaces (like Facebook Marketplace). When a site blocks automated fetches, provide the exact ready-to-click deep link from `search-urls` and ask the user to paste promising URLs or listing snippets back into chat for instant **Evaluate Mode** triage.

4. **Quick Triage & Deduplication**
   For each candidate found or pasted by the user:
   - Check if the VIN or URL already exists in `<data_dir>/data/deals.tsv` (`track list`).
   - Run a rapid red-flag screen (title status, outlier mileage, suspiciously low price = scam/salvage/fee-trap).
   - Add viable candidates to the pipeline as `discovered`:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" track add --year 2021 --make Honda --model Accord --trim "EX-L" --price 19800 --mileage 48500 --source CarGurus --url "https://..." --vin "1HG..." --seller dealer --location "Austin, TX" --status discovered
     ```

5. **Output Format**
   - Group results into:
     1. **Ready-to-Click Deep Search Links** (organized by vehicle & portal, noting dealer vs. private-party).
     2. **Fresh Candidate Leads Found** (compact markdown table: ID, Vehicle, Price, Miles, Location, Source, Quick Take).
     3. **Recommended Next Action**: Pick the top 2–3 leads to run through **Evaluate Mode** + **VIN Audit Mode**.
