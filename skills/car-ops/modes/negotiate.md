# Mode: Negotiate (OTD Quote Requests, Fee-Busting & Counter-Offers)

Use this mode when the user wants to contact a dealer or private seller, request a written Out-The-Door (OTD) breakdown, strip junk dealer add-ons, leverage competing quotes, or draft a realistic counter-offer.

## Reference
Read [references/fee-guide.md](../references/fee-guide.md) before drafting dealer replies.

## Procedure

1. **Load Vehicle & Buyer Context**
   - Read the deal dossier (`<data_dir>/reports/<ID>-*.md`) or tracker row (`track get <ID>`), plus `buyer-profile.yml`.
   - Confirm seller type: **Franchise Dealer**, **Independent Dealer**, **No-Haggle Retail** (CarMax/Carvana/EchoPark), or **Private Party**.

2. **Compute Target & Walk-Away OTD Numbers**
   Run `otd` with the exact local tax rate and legit registration fees:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" otd --price <target_sale_price> --tax-rate <tax_pct> --doc-fee <legit_doc> --title-reg <reg> --addons 0
   ```
   Establish three concrete numbers:
   - **Opening Offer (OTD)**: Grounded in fair-market comps + days-on-market + needed maintenance (tires/brakes/recalls), never insulting.
   - **Target Price (OTD)**: A clear win (`B+` to `A` deal score).
   - **Hard Walk-Away Ceiling (OTD)**: Never exceed `buyer-profile.yml` OTD cap or fair retail value.

3. **Audit Any Dealer Quote Sheet (Worksheet) & Catch Payment Packing**
   If the user pastes a dealer quote/pencil, run the deterministic forensic auditor:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" audit-quote --state <ST> --price <price> --doc-fee <doc> --addons <addons> --recon-fee <recon> --prep-fee <prep> --tax-rate <pct> --title-reg <reg> --quoted-otd <dealer_otd> --down <down> --apr <apr> --term <term> --quoted-monthly <dealer_monthly>
   ```
   This verifies 50-state statutory doc-fee caps, flags junk fees & tax errors, and exposes **payment packing** (hidden GAP/warranty packed into the monthly payment).

4. **Draft Ready-to-Send Messages**
   Use the CLI drafter to generate and save crisp templates directly to `<data_dir>/outreach/`:
   ```
   node "<skill_dir>/scripts/car-ops.mjs" draft <CAR-ID> --stage initial|counter|cross-shop|private|ppi-request [--competitor <CAR-ID2>] [--target-otd <n>] --save
   ```
   Tailor as needed for:
   - **Stage 1 — Initial OTD Request (Email/SMS)**: Ask for (a) itemized written OTD quote with ZIP code tax, (b) confirmation of no mandatory add-ons, (c) Carfax/AutoCheck PDF, and (d) confirmation it's available for an independent PPI. Never reveal monthly payment targets or financing method yet.
   - **Stage 2 — Junk-Fee Strip & Counter-Offer**: Anchor on OTD total, cite specific local comparable listings + maintenance items (e.g., worn tires / 60k service due), and offer an immediate same-day close/deposit at the target OTD.
   - **Stage 3 — Competing-Dealer Leverage ("Cross-Shop Play")**: Polite note sharing a competing written OTD quote on a comparable VIN to invite a beat.
   - **Stage 4 — Private-Party Cash Offer**: Friendly, respectful, low-friction message confirming serious buyer, cash/cashier's check at their bank, contingent on a 1-hour PPI.
   - **No-Haggle Retailers**: Remind the user CarMax/Carvana don't negotiate sticker price, so optimize financing (credit union pre-approval), transfer fee avoidance, and trade-in separation instead.

5. **Update Pipeline**
   Log the stage (`contacted`, `otd_received`, or `negotiating`) and target OTD in `deals.tsv` via `track update`.
