# Mode: Scan (Multi-Portal Deal Discovery)

Use this mode when the user wants to search for used car deals, build filtered search links, check target portals, or batch-triage a list of candidate listings.

## Reference
Read [references/sources.md](../references/sources.md) for portal strengths, dealer vs. private-party trade-offs, and query patterns.

## Procedure

1. **Read Buyer Profile**
   Load `<data_dir>/buyer-profile.yml` (and `<data_dir>/sources.yml` if present). If missing, run **Onboard Mode** first.

2. **Autonomous Zero-User-Effort Live Discovery (Specific Listings Only — Strict Budget & Target Guardrails)**
   Run `scan-live --save` — it automatically pulls **real, specific, clickable listings** with zero API keys required (combining **iSeeCars** nationwide dealer listings with real 17-char VINs + **Craigslist SAPI** private-party by-owner listings with $0 doc fee, or **Marketcheck / Auto.dev** if API keys are set in `~/.car-ops/.env`):
   ```
   node "<skill_dir>/scripts/car-ops.mjs" scan-live --save
   ```
   - **HARD GUARDRAILS**: `scan-live` strictly searches ONLY the user's `buyer-profile.yml` target models, enforces `est_otd <= budget.max_otd` (accounting for state tax + dealer doc fee vs $0 private-party doc fee!), rejects salvage/rebuilt/flood/lemon titles, and rejects critical powertrain traps (Jatco CVT, PowerShift DCT, Theta II).
   - **Never dump generic search links or ask the user to go browse themselves** when they asked for listings! Always run `scan-live --save`, audit the top 3–5 winners' VINs live via `vin <VIN>`, and present a crisp ranked shortlist of real cars they can click and buy today.
   - Only run `search-urls` if the user explicitly asks for portal search links.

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
