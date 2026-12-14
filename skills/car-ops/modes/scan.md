# Mode: Scan (Multi-Portal Deal Discovery)

Use this mode when the user wants to search for used car deals, build filtered search links, check target portals, or batch-triage a list of candidate listings.

## Reference
Read [references/sources.md](../references/sources.md) for portal strengths, dealer vs. private-party trade-offs, and query patterns.

## Procedure

1. **Read Buyer Profile**
   Load `<data_dir>/buyer-profile.yml` (and `<data_dir>/sources.yml` if present). If missing, run **Onboard Mode** first.

2. **Generate Filtered Portal Search Links (20+ US & International Portals)**
   Run:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" search-urls
   ```
   Supports US (`AutoTempest`, `CarGurus`, `Cars.com`, `Autotrader`, `Autolist`, `Craigslist By-Owner`, `Facebook Marketplace`, `eBay Motors`, `CarMax`, `Carvana`, `EchoPark`, `TrueCar`, `Edmunds`, `Hertz/Enterprise Car Sales`, `Bring a Trailer`, `Cars & Bids`, `Hemmings`) plus international regions (`CA`, `UK`, `EU`, `AU`).

   **Automated Zero-Bot-Wall Discovery (2 Paths)**:
   - **Path A — Official Live Inventory APIs** (if `MARKETCHECK_API_KEY` or `AUTO_DEV_API_KEY` is set in env or `~/.car-ops/.env`):
     ```
     node "<skill_dir>/scripts/car-ops.mjs" scan-live --save
     ```
     Pulls live structured JSON dealer inventory, auto-estimates Fair Market Value, auto-scores every car A+–F, and logs winners straight into `deals.tsv`.
   - **Path B — Saved-Search Alert Emails / Batch Paste** (zero API keys, zero anti-bot walls!):
     Ask the user to drop saved-search alert emails (`.eml`/`.html` from CarGurus, AutoTempest, Autotrader, Cars.com) into a folder or paste a search results page, then run:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" ingest-alerts "<alert.eml or folder>" --min-grade B --save
     ```
     Splits multi-listing emails/pages into individual cars, deduplicates, auto-estimates Fair Market Value, auto-scores every listing, filters by `buyer-profile.yml`, and ranks the sharpest deals.
   - Also run `check-model` on target vehicles to surface **zero-hype sister-car arbitrage** alternatives (e.g., Mazda CX-5 vs RAV4, Subaru Legacy vs Outback) that often save $2k–$5k!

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
