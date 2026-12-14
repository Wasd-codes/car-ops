# Car-Ops v2 — AI Used Car Deal Search Engine & Buying Command Center

**Car-Ops** is a local-first, cross-platform (**macOS & Windows**) AI skill for **Claude Code**, **Gemini CLI**, and any Agent Skills-compatible CLI — modeled after [`career-ops`](https://github.com/santifer/career-ops) and `scholarship-ops`, supercharged with real automotive forensics, 50-state tax/fee law awareness, reliability intelligence, and an interactive visual dashboard.

---

## Why Car-Ops v2 Is Different

| Capability | What It Does |
| :--- | :--- |
| **Smart Listing Ingestor (`ingest`)** | Feed any listing URL or raw pasted ad text (FB Marketplace, Craigslist, dealer sites). Automatically extracts Year/Make/Model/Trim/Price/Miles/VIN, detects red-flag ad phrases (salvage, curbstoner, finance traps), decodes the VIN live via NHTSA, catches **trim-inflation fraud**, flags rust-belt locations, estimates OTD + deferred maintenance, and logs to your pipeline. |
| **20+ US & International Portals (`search-urls`, `scan-live`)** | Generates pre-filtered deep links across **AutoTempest, CarGurus, Cars.com, Autotrader, Autolist, Craigslist By-Owner, Facebook Marketplace, eBay Motors, CarMax, Carvana, EchoPark, TrueCar, Edmunds, Hertz/Enterprise Car Sales, Bring a Trailer, Cars & Bids, Hemmings** — plus international regions (**Canada, UK, Europe, Australia**) and a **live Craigslist By-Owner RSS scanner**. |
| **50-State Tax & Fee Law Engine (`state`, `otd`)** | Built-in rules for all 50 US states + DC: base sales tax, statutory dealer doc-fee caps (CA $85, NY $175, TX $225, SC $500 tax cap, uncapped FL/VA/GA alerts), trade-in sales tax credit laws, and rust-belt risk. Includes `--reverse-otd` to back out your exact max sticker price from an all-in OTD cap. |
| **Dealer Quote & Payment-Packing Auditor (`audit-quote`)** | Paste a dealer's four-square pencil or OTD worksheet: catches illegal/excess doc fees, bogus reconditioning/prep/add-on packs, tax miscalculations, and **payment packing** (inverts loan amortization math to expose hidden GAP/warranty principal packed into a monthly payment!). |
| **Powertrain Reliability & Sister-Car Arbitrage (`check-model`)** | Curated defect & sweet-spot database (Jatco CVT, Ford PowerShift, Hyundai/Kia Theta II + immobilizer insurance alerts, Honda 1.5T/V6 timing belts, Subaru EJ25, GM 8L90, BMW N20 vs B48/B58, EV/hybrid battery checks), mileage-triggered **Deferred Maintenance Exposure ($)**, and **Zero-Hype Sister-Car alternatives**. |
| **Live NHTSA VIN Forensics (`vin`)** | ISO 3779 check-digit verification + live official NHTSA vPIC decode, safety recalls, complaint clustering (crashes/fires/top failing components), and one-click links for exact-VIN recalls, NICB theft/salvage, and Copart/IAAI salvage auction search. |
| **Interactive Command Center (`dashboard`, `watch`, `draft`, `report`)** | Instant **ANSI Terminal Dashboard** AND a zero-dependency **Offline Interactive HTML + SVG Dashboard** (Price-vs-Mileage sweet-spot scatter plot, sortable/filterable pipeline, funnel, price-drop tracker), automated **URL liveness & price-drop watcher**, copy-ready **negotiation email drafter**, and one-command **Markdown Deal Dossiers**. |

---

## Requirements & Installation (macOS & Windows)

Requires **Node.js 18+** (zero external npm packages needed). See the **[Full Installation & Setup Guide (INSTALL.md)](./INSTALL.md)** for detailed macOS & Windows setup, optional live API keys (`~/.car-ops/.env`), alert-email automation, and troubleshooting, plus **[CHANGELOG.md](./CHANGELOG.md)** for full version history (`v1.0.0` → `v2.1.0`).

### macOS / Linux
```bash
./install.sh
# or: node install.mjs
```

### Windows (PowerShell)
```powershell
.\install.ps1
# or: node install.mjs
```

Installs the portable skill bundle into:
- **Claude Code**: `~/.claude/skills/car-ops`
- **Gemini CLI**: `~/.gemini/skills/car-ops`
- **Shared Agent Skills**: `~/.agents/skills/car-ops`

And creates your private gitignored workspace at `~/.car-ops` (Windows: `C:\Users\<You>\.car-ops`). Upgrades automatically preserve your custom rules in `modes/_custom.md`.

```bash
node install.mjs --target claude,gemini   # Specific agents
node install.mjs --scope project          # Install into current project directory
node install.mjs --symlink                # Live symlink (directory junction on Windows)
node install.mjs --dry-run                # Preview without modifying files
node install.mjs --uninstall              # Remove skill (keeps ~/.car-ops private data)
```

---

## Power Commands (CLI or Ask Claude/Gemini Naturally)

```bash
# 1. Check your state's statutory doc-fee cap, tax & trade-in credit rules
node skills/car-ops/scripts/car-ops.mjs state TX

# 2. Check model-year pitfalls, deferred maintenance exposure & sister-car bargains
node skills/car-ops/scripts/car-ops.mjs check-model --make Subaru --model Outback --year 2011 --mileage 108000

# 3. Generate 20+ US or international (US|CA|UK|EU|AU) filtered search links
node skills/car-ops/scripts/car-ops.mjs search-urls --country US --make Mazda --model CX-5 --zip 78701 --max-price 22000

# 4. Live JSON inventory scan (via free-tier AUTO_DEV_API_KEY or MARKETCHECK_API_KEY in ~/.car-ops/.env)
node skills/car-ops/scripts/car-ops.mjs scan-live --save

# 4b. OR zero-bot-wall Alert Email / Batch Ingest (CarGurus / AutoTempest / Autotrader .eml or pasted search page!)
node skills/car-ops/scripts/car-ops.mjs ingest-alerts alerts-folder/ --min-grade B --save

# 4c. Standalone Fair Market Estimator (brand depreciation + pipeline comps blending)
node skills/car-ops/scripts/car-ops.mjs market --make Mazda --model CX-5 --year 2021 --mileage 44500 --trim Touring

# 5. Smart-ingest a listing URL or pasted ad text (VIN decode + trim fraud + red flags + OTD!)
node skills/car-ops/scripts/car-ops.mjs ingest --text "2021 Honda Civic EX 45,000 miles $18,900 clean title 1-owner Austin, TX" --save

# 6. Audit a dealer's worksheet for junk fees & payment packing!
node skills/car-ops/scripts/car-ops.mjs audit-quote --state FL --price 19500 --doc-fee 999 --addons 1495 --recon-fee 895 --tax-rate 6 --title-reg 425 --down 4000 --apr 6.9 --term 60 --quoted-monthly 445

# 7. Draft copy-ready dealer OTD / counter / cross-shop / private / PPI emails
node skills/car-ops/scripts/car-ops.mjs draft CAR-001 --stage counter --target-otd 20200 --save

# 8. Open the ANSI terminal command center OR interactive HTML+SVG visual dashboard
node skills/car-ops/scripts/car-ops.mjs dashboard
node skills/car-ops/scripts/car-ops.mjs dashboard --html --open

# 9. Watch all active tracked URLs for sold status or price drops
node skills/car-ops/scripts/car-ops.mjs watch --apply

# 10. Generate full Deal Dossier & export pipeline
node skills/car-ops/scripts/car-ops.mjs report CAR-001
node skills/car-ops/scripts/car-ops.mjs export --format csv --out deals.csv
```

---

## Testing

```bash
node --test skills/car-ops/scripts/tests/car-ops.test.mjs
```
