---
name: car-ops
description: >-
  Local-first used car deal search engine, smart listing ingestor, live NHTSA VIN
  auditor, powertrain reliability & deferred-maintenance advisor, 50-state dealer
  quote / payment-packing auditor, A-F deal scorer, interactive HTML/TUI dashboard,
  and negotiation command center modeled on career-ops. Use when the user asks to
  hunt for used cars, scan 20+ US/international portals, ingest or evaluate a car
  listing URL/ad, decode/audit a VIN, check model-year reliability or sister cars,
  audit dealer fees or payment packing, calculate OTD or 5-year TCO, compare cars,
  draft dealer emails, generate a PPI checklist, watch price drops, or open their
  car-buying dashboard.
---

# Car-Ops v2 — AI Used Car Deal Search Engine & Buying Command Center

Car-Ops turns **Claude Code**, **Gemini CLI**, and any Agent Skills-compatible CLI (on **macOS** and **Windows**) into a disciplined, local-first used-car deal-hunting & negotiation command center — modeled after `career-ops` and `scholarship-ops`.

It combines:
1. **12 Modular Operational Modes** (`modes/*.md`) loaded progressively only when needed.
2. **A Zero-Dependency Node.js v2 CLI Engine** (`scripts/car-ops.mjs`) with 6 specialized modules:
   - **50-State (+DC) Rules Engine**: Sales tax base rates, statutory doc-fee caps, trade-in tax credit laws, and rust-belt alerts.
   - **Powertrain Reliability & Arbitrage DB**: Curated model-year pitfalls, sweet spots, mileage-triggered deferred maintenance exposure ($), and zero-hype sister-car alternatives.
   - **20+ US & International Portal Engine (`US`, `CA`, `UK`, `EU`, `AU`), Official Live Inventory APIs (`Auto.dev` / `Marketcheck` via `.env`) & Alert-Email Batch Ingestor (`ingest-alerts`)**: Beat marketplace anti-bot walls cleanly by either plugging in a free-tier JSON API key OR feeding saved-search alert emails (`.eml`/`.html`/pasted search pages) for instant batch scoring.
   - **Algorithmic + Pipeline-Comps Fair-Market Valuation Engine (`market`)**: Brand depreciation retention curves + mileage/title/seller adjustments automatically blended with your own tracked peer comps — auto-runs inside `ingest` and `ingest-alerts`.
   - **Smart Listing Ingestor & Trim-Fraud Detector**: Auto-extracts specs/VIN/red-flag phrases from URLs (JSON-LD/HTML) or pasted text, cross-checks ad trim vs. NHTSA VIN decode, and calculates Adjusted True Cost (`OTD + Deferred Maintenance`).
   - **Dealer Quote & Payment-Packing Auditor + Outreach Drafter**: Exposes illegal/excess doc fees, junk add-ons, tax errors, and hidden principal packed into monthly payments, then drafts ready-to-send emails.
   - **ANSI Terminal Command Center & Interactive Offline HTML+SVG Dashboard** (Price-vs-Mileage sweet-spot scatter plot, sortable/filterable ledger, funnel, price-drop feed).
3. **Private, Local-Only State** (`buyer-profile.yml`, `data/deals.tsv`, `data/price-history.tsv`, `reports/`, `outreach/`, `dashboard.html`).

---

## Core Invariants (Non-Negotiable Rules)

1. **Never fabricate listing facts, VIN histories, or market values.** Mark missing details `UNKNOWN` and list them as questions for the seller.
2. **Always compute math & audits with the CLI.** Use `scripts/car-ops.mjs` for VIN decoding, reliability/maintenance exposure, 50-state OTD/loan math, dealer quote/payment-packing audits, 5-year TCO, A–F scores, and pipeline mutations.
3. **Respect site access & anti-bot boundaries.** Never bypass CAPTCHAs, Cloudflare/bot walls, or paywalls (Carfax/AutoCheck). If `ingest` or `watch` reports `BOT_GATED`, respect it and ask the user to paste the ad text into `ingest --text` or chat.
4. **Always compare on Adjusted True OTD (`OTD + Immediate 12-Month Deferred Maintenance`), never sticker price.**
5. **Cross-platform paths only.** Always run `node "<skill_dir>/scripts/car-ops.mjs" ...` so commands work identically on macOS (`zsh`/`bash`) and Windows (`PowerShell`/`cmd`).
6. **Honor `modes/_custom.md` overrides & Strict Budget/Target Discipline.** Never silently relax the buyer's `budget.max_otd`, never swap their curated reliable target models for random over-budget or critical-pitfall cars (Jatco CVT, PowerShift DCT, Theta II, rebuilt/salvage) just to show listings. If live feeds return 0 qualifying target matches under `max_otd`, say so transparently and use official API keys (`MARKETCHECK_API_KEY`/`AUTO_DEV_API_KEY`) or batch-ingest the user's pasted search results / `.eml` alert emails via `ingest-alerts`.

---

## Resolving Paths

- **`<skill_dir>`**: Directory containing this `SKILL.md`.
- **Data directory (`CAR_OPS_HOME`)**: `./car-ops-data` if initialized in cwd, otherwise `~/.car-ops` (macOS: `/Users/<you>/.car-ops`, Windows: `C:\Users\<you>\.car-ops`). Override with `--dir <path>` or `CAR_OPS_HOME`.

---

## Command Router (Progressive Mode Loading)

Read **only** the matching mode file for the user's request:

| User Intent / Trigger | Mode File | Primary CLI Commands |
| :--- | :--- | :--- |
| First-time setup, edit budget/targets/state | [modes/onboard.md](./modes/onboard.md) | `init`, `state`, `doctor` |
| Find deals, generate 20+ portal searches, live API / alert-email batch scan | [modes/scan.md](./modes/scan.md) | `search-urls`, `scan-live`, `ingest-alerts`, `check-model` |
| Evaluate a URL, pasted ad, or screenshot ("is this a good deal?") | [modes/evaluate.md](./modes/evaluate.md) | `ingest`, `market`, `vin`, `check-model`, `otd`, `tco`, `score`, `report` |
| Decode VIN, recalls, complaints, trim-fraud forensics | [modes/vin-audit.md](./modes/vin-audit.md) | `vin`, `check-model` |
| Audit a dealer quote / four-square / monthly payment / junk fees | [modes/quote-audit.md](./modes/quote-audit.md) | `state`, `audit-quote`, `draft` |
| Draft OTD email, counter-offer, cross-shop, private-party offer | [modes/negotiate.md](./modes/negotiate.md) | `audit-quote`, `otd`, `draft`, `track update` |
| Test-drive & Pre-Purchase Inspection (PPI) checklist | [modes/inspect.md](./modes/inspect.md) | `vin`, `check-model`, `draft --stage ppi-request` |
| Compare 2–5 shortlisted vehicles side by side | [modes/compare.md](./modes/compare.md) | `compare`, `tco` |
| Manage pipeline, statuses, price drops | [modes/pipeline.md](./modes/pipeline.md) | `track list`, `track update`, `track price-drop`, `export` |
| Watch active URLs for sold/drops, open TUI/HTML dashboard | [modes/watch.md](./modes/watch.md) | `watch`, `scan-live`, `dashboard` |
| Analyze market pricing, $/mile curves, dealer patterns | [modes/patterns.md](./modes/patterns.md) | `stats`, `dashboard` |
| Personal rules & hard dealbreakers | [modes/_custom.md](./modes/_custom.md) | — |

---

## Reference Library (Load On Demand)

- [references/scoring-rubric.md](./references/scoring-rubric.md) — 10-Dimension A+–F rubric & hard red-flag caps
- [references/fee-guide.md](./references/fee-guide.md) — OTD formula & legit vs. junk dealer line items
- [references/sources.md](./references/sources.md) — Portal strengths & aged-inventory tactics
- [references/reliability-flags.md](./references/reliability-flags.md) — Powertrain defects, rust belt & maintenance intervals

---

## Fast-Path End-to-End Evaluation Sequence

When a user pastes a listing URL or ad text:

1. **Smart Ingest** (auto-extracts specs, VIN, red-flag phrases, live NHTSA decode, trim-fraud check, model reliability, deferred maintenance exposure, rust-belt check, and state-aware OTD in one shot!):
   ```
   node "<skill_dir>/scripts/car-ops.mjs" ingest "<URL>" --save
   # or if user pasted ad text (use single quotes or --stdin so $prices aren't expanded by bash/PowerShell):
   node "<skill_dir>/scripts/car-ops.mjs" ingest --text '<pasted ad>' --save
   ```
2. **Triangulate Fair Market Value** via web search comps (matching year/trim/mileage/region, separating Dealer Retail vs. Private Party).
3. **Run TCO + Deterministic A–F Score** using `tco` and `score`, then update the tracker row (`track update <CAR-ID> --grade ... --score ... --market ... --status vetted`) and generate the Markdown dossier (`report <CAR-ID>`).
4. **Deliver Crisp Verdict**: Grade, Score, Market Delta, Est. OTD, Adjusted True Cost (`OTD + Deferred Maint`), Trim-Fraud/Reliability/Recall highlights, Sister-Car Arbitrage options, and exact Next Action (e.g., `draft <CAR-ID> --stage initial`).
