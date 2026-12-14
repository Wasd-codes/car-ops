# Mode: Watch & Command Center (Live Monitoring, RSS Sweeps & Visual Dashboard)

Use this mode when the user asks to refresh active listings for price drops or sold status, sweep live Craigslist RSS feeds, or open their visual Command Center dashboard.

## Procedure

1. **Check Active Tracked Listings for Price Drops & Sold Status**
   Run dry-run first or apply directly when asked:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" watch
   node "<skill_dir>/scripts/car-ops.mjs" watch --apply
   ```
   - Automatically detects removed/sold listings (`404`/`sold` markers) and live price changes on openly accessible pages.
   - Gracefully reports bot-gated sites (`BOT_GATED`) without ever bypassing CAPTCHAs or anti-bot walls.

2. **Sweep Live Public Private-Party RSS Feeds**
   ```
   node "<skill_dir>/scripts/car-ops.mjs" scan-live --save
   ```
   Pulls fresh by-owner listings from Craigslist RSS for every target model in `buyer-profile.yml` and deduplicates into `deals.tsv`.

3. **Render Command Center Dashboard**
   - **Instant ANSI Terminal View**:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" dashboard
     ```
   - **Interactive Local HTML + SVG Dashboard** (Price-vs-Mileage scatter plot, sortable/filterable pipeline, funnel, price-drop feed):
     ```
     node "<skill_dir>/scripts/car-ops.mjs" dashboard --html
     node "<skill_dir>/scripts/car-ops.mjs" dashboard --html --open
     ```
   - **Spreadsheet / Co-Buyer Export**:
     ```
     node "<skill_dir>/scripts/car-ops.mjs" export --format csv --out "<data_dir>/car-ops-export.csv"
     ```
