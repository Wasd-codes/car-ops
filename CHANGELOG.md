# Changelog

All notable versions of **Car-Ops** are documented in this file.

## [2.3.1] — Runtime Performance & Code Optimization Pass
- **Merged & Pre-Indexed Model Catalog (`market-engine.mjs`)**: Combined duplicated `BASE_MSRP` and `MPG_TABLE` into a single `MODEL_SPECS` map with O(1) exact `Map` + pre-sorted fallback lookup (zero per-call sorting/regex allocations), cutting `market-engine.mjs` by nearly 50%.
- **Pre-Compiled Hot-Path Regexes**: Eliminated per-call `new RegExp()` compilation inside `isRustBeltLocation()` (`state-rules.mjs`, single compiled regex), `extractListingText()` (`ingest.mjs`), and `parseCraigslistDetailHtml()` / `parseISeeCarsHtml()` (`market-engine.mjs`).
- **Batch Atomic TSV Writes & Unified Evaluator (`car-ops.mjs`)**: Added `upsertDealsBatch()` so `scan-live --save` and `ingest-alerts --save` perform **1 disk read + 1 atomic write** with O(1) VIN/URL dedup maps instead of N reads/writes; optimized `readTsv()` from O(R×H²) to O(R×H); unified lead evaluation across `scan-live`, `ingest-alerts`, and `ingest`.
- **Bounded-Concurrency Async Execution**: Parallelized `watch` URL checks and Craigslist detail enrichment with shared `mapLimit(..., 4)` plus race-free promise-queue throttling for iSeeCars.

## [2.3.0] — Realistic Deal Grading, Ownership Cost Engine, Multi-Metro Craigslist & Expanded Reliability DB
- **Per-Vehicle Ownership Cost Engine (`estimateOwnershipCosts`)**: Estimates annual **maintenance** (brand tier × age/mileage wear + known high/critical pitfall reserve + immediate deferred maintenance), **insurance** (state factor × driver age bracket × driving record × full/liability/auto coverage × luxury/sport/EV/rebuilt multipliers + 35% Kia/Hyundai theft surcharge), and **fuel** (model MPG + premium 91/93 octane surcharge).
- **Realistic Deal Rubric Overhaul**:
  - Rebalanced 10-dimension weights so Maintenance & Records (10%) and Insurance & Fuel (10%) directly move scores, and Effective Price vs. Market (22%) incorporates deferred maintenance.
  - Added **absolute mileage wear ceiling** (so 150k–200k+ mi older cars can never score 5/5 on mileage) plus hard caps (`>=180k mi -> max 72 B-`, `>=150k mi -> max 79 B+`, critical powertrain defects `-> max 58 D+`, unverified pre-Carfax scan leads `-> soft cap 84 A-`).
  - Recalibrated multi-stage depreciation curve for 10–25 year old luxury sedans & body-on-frame icons, fixing inflated valuations on older LS/GX/GS/IS vehicles and fixing substring model-key matching.
- **Multi-Metro Craigslist Fan-Out & Detail Enrichment**: Automatically expands Craigslist SAPI searches across nearby regional metros inside `search_radius_miles` (`expandCraigslistRegions`) and enriches top private-party hits with real odometer, title status, and VIN from listing pages (`parseCraigslistDetailHtml`).
- **Expanded Powertrain Reliability DB (14 → 23 Makes)**: Added Infiniti, Scion, Buick, Jeep, Genesis, Volvo, GMC, Dodge, and Cadillac defect/sweet-spot/sister-car intelligence plus matching MSRP & MPG tables.
- Expanded automated test suite to 14 tests (`node --test`).

## [2.2.0] — Autonomous Zero-API-Key Live Discovery (iSeeCars + Craigslist SAPI)
- Built 100% hands-free live inventory scanning (`scan-live`) requiring **zero user effort and zero API keys**:
  - **iSeeCars Live Parser** (`parseISeeCarsHtml`): pulls nationwide dealer listings by ZIP, radius, make/model, max price, min year, and max mileage with exact 17-char VINs, mileages, cities, and direct listing URLs.
  - **Craigslist SAPI Live Parser** (`parseCraigslistSapiJson`): auto-resolves regional `areaId` and pulls live private-party by-owner clean-title listings ($0 dealer doc fee) with keyword-spam filtering.
- Combines live feeds with strict per-channel OTD caps (dealer doc fee vs. $0 private party), reliability guardrails, and automatic Fair-Market scoring.

## [2.1.1] — Strict Budget, Target-Model & Reliability Guardrails
- Fixed `scan-live` and `ingest-alerts` to **strictly enforce** `budget.max_otd`, target make/model match, clean titles, and zero critical powertrain pitfalls (`filterQualifyingLeads`).
- Removed off-target `/cars/all` fallback so Car-Ops never dumps random over-budget or low-reliability vehicles just to fill output.
- Updated `SKILL.md` and `modes/scan.md` with the Anti-Garbage Discovery Invariant.

## [2.1.0] — Market Valuation, Alert-Email Batch Ingest & Live Inventory APIs
- Added **Market Engine** (`skills/car-ops/scripts/lib/market-engine.mjs`):
  - **Fair-Market Valuation Estimator (`market`)**: Brand depreciation retention curves, mileage/title/seller-type multipliers, and automatic **pipeline peer-comp blending** once 2+ matching cars exist in `deals.tsv`.
  - **Zero-Bot-Wall Alert Email Batch Ingestor (`ingest-alerts`)**: Decodes quoted-printable `.eml`/HTML daily saved-search emails or multi-listing pastes from CarGurus, AutoTempest, Autotrader, and Cars.com into deduplicated, auto-valued, A+–F ranked pipeline leads.
  - **Official Live JSON Inventory API Connectors (`scan-live` + `.env`)**: Added support for `MARKETCHECK_API_KEY` and `AUTO_DEV_API_KEY` via environment variables or `~/.car-ops/.env`.
- Upgraded `ingest` to auto-populate Fair Market Value and initial A+–F deal scores, plus added `--stdin` mode to prevent shell `$price` expansion on macOS/Windows.
- Expanded automated test suite to 12 tests (`node --test`).

## [2.0.1] — Lean Architectural Refactor (>74% Line / >50% Byte Reduction)
- Refactored the entire runtime codebase from **4,586 lines / 190.9 KB** down to **1,180 lines / 95.3 KB** without removing any command, portal, state rule, reliability entry, or export.
- Unified shared numeric/currency/amortization helpers (`num`, `money`, `money2`, `loanPmt`) into `state-rules.mjs`.
- Replaced repetitive imperative builders with declarative data tables for all 50 states (+ DC), 14 vehicle makes, and 20+ US/international portals.
- Adopted native `AbortSignal.timeout()` across network fetches and streamlined CLI dispatch via `camelFlags`, `ctx`, `patchRow`, and piecewise linear scoring interpolation.

## [2.0.0] — Forensics, 50-State Rules, Reliability DB & Interactive Command Center
- Added **50-State (+ DC) Tax & Fee Rules Engine** (`state-rules.mjs`, `state` command): base sales tax, statutory doc-fee caps (CA $85, NY $175, TX $225, etc.), South Carolina's $500 sales tax cap, trade-in tax credit laws, and rust-belt detection.
- Added **Powertrain Reliability & Sister-Car Arbitrage DB** (`reliability-db.mjs`, `check-model` command): curated defect/sweet-spot database, mileage-triggered deferred maintenance exposure ($), and zero-hype alternative models.
- Added **Smart Listing Ingestor & Trim-Fraud Detector** (`ingest.mjs`, `ingest` & `watch` commands): JSON-LD/HTML/text extraction, 13 red-flag phrase scanners, live NHTSA trim/spec mismatch detection, and active URL liveness/price-drop monitoring.
- Added **Dealer Quote & Payment-Packing Auditor + Outreach Drafter** (`quote-audit.mjs`, `audit-quote` & `draft` commands, `modes/quote-audit.md`): exposes illegal/excess doc fees, junk add-ons, tax discrepancies, and hidden F&I principal packed into monthly payments.
- Added **Interactive Command Center** (`dashboard.mjs`, `dashboard`, `report`, `export` commands, `modes/watch.md`): instant ANSI terminal dashboard + self-contained offline HTML/SVG visual dashboard with Price-vs-Mileage sweet-spot scatter plot.
- Expanded portal deep-link engine to **20+ US & international (`US`, `CA`, `UK`, `EU`, `AU`) portals**.

## [1.0.0] — Initial Cross-Platform Car-Ops Skill Release
- Created portable Open Agent Skills bundle (`skills/car-ops/SKILL.md`) for Claude Code & Gemini CLI on macOS and Windows.
- Authored 10 modular operational modes (`onboard`, `scan`, `evaluate`, `vin-audit`, `negotiate`, `inspect`, `compare`, `pipeline`, `patterns`, `_custom`) and 4 domain reference guides (`scoring-rubric`, `fee-guide`, `sources`, `reliability-flags`).
- Built zero-dependency Node.js CLI (`car-ops.mjs`) with ISO 3779 VIN check-digit + live NHTSA vPIC/Recalls/Complaints audit, multi-portal search URL generator, OTD/reverse-OTD & 5-year TCO math, deterministic 10-dimension A+–F deal scorer, and atomic TSV pipeline ledger (`deals.tsv`, `price-history.tsv`).
- Built cross-platform installers (`install.mjs`, `install.sh`, `install.ps1`) with upgrade-safe `modes/_custom.md` preservation and automated `node --test` suite.
