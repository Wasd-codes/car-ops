# Out-The-Door (OTD) & Dealer Fee Field Guide

Always negotiate and compare vehicles on **Out-The-Door (OTD) Price**:

```text
OTD = Negotiated Vehicle Sale Price
    + Dealer Doc / Admin Fee
    + Non-Optional Dealer Add-Ons (target: $0)
    + Sales Tax (applied to taxable base; subtract trade-in value in trade-credit states)
    + Government Title, Registration, Plate & Electronic Filing Fees
```

## Legitimate vs. Negotiable / Junk Line Items

| Line Item | Legit? | Typical Range | Negotiation Rule |
| :--- | :---: | :--- | :--- |
| **State & Local Sales Tax** | Yes | 0% – 10.5% | Based on **buyer's registration ZIP**, not dealer's ZIP! Verify trade-in tax credit rules for your state. |
| **DMV Title, Registration & Plates** | Yes | $75 – $650 | Government pass-through; ask for exact DMV receipt/refund if over-collected. |
| **Dealer Documentation ("Doc") Fee** | Regulated / Negotiable | $85 (CA cap) – $999+ (FL/VA/GA) | Dealers rarely remove a printed doc fee line for legal uniformity, **so counter by reducing the vehicle sale price by the excess amount** (e.g., if doc fee is $899, ask for $600 off vehicle price). |
| **Electronic Filing / Tag Agency Fee** | Partly | $25 – $95 | Legit up to ~$50–$95; anything $300+ is disguised dealer profit. |
| **"Reconditioning / Inspection / Cert" Fee** | **NO (Junk)** | $500 – $2,495 | Making a used car roadworthy is the cost of doing business and already priced into the ad. Refuse or deduct 100% from sale price. |
| **"Dealer Prep / Freight / Destination" (on Used Cars)** | **NO (Junk)** | $495 – $1,995 | Destination charges apply **only** to brand-new vehicles. Never pay freight on a used car. |
| **Paint/Fabric Protection, Nitrogen, VIN Etch, LoJack/GPS, Pulse Brake Light** | **NO (Junk)** | $399 – $2,995 | High-margin dealer packs ("already installed on every car"). Say: *"I did not request those products and won't pay for them; please zero them out or reduce the sale price by an equal amount."* |
| **Market Adjustment / "Non-Financing Surcharge"** | **NO (Junk)** | $500 – $3,000 | Watch for fine print requiring in-house financing to get the advertised internet price. Always confirm cash / outside-credit-union OTD price up front. |
| **Extended Warranty (VSC), GAP, Tire & Wheel** | Optional (F&I) | $500 – $4,000 | Never bundle into the initial OTD negotiation. If you want GAP, check your credit union or auto insurer first (often 60–80% cheaper). |

## Quick OTD Sanity Checks

1. **The "Payment Packing" Trap**: Always run `scripts/car-ops.mjs otd --price ... --down ... --apr ... --term ...` on the dealer's written monthly payment. If their monthly payment is $15–$40/month higher than the exact amortization math, hidden F&I products are packed into the quote.
2. **Pre-Approval Leverage**: Walk in with a written pre-approval from a local credit union or bank. Tell the dealer: *"I have X.XX% pre-approved for 60 months; if your lenders can beat it with the exact same OTD and zero add-ons, I'm happy to finance with you."*
3. **Private-Party Advantage**: No doc fee, no dealer add-ons, and often lower asking prices — just budget $150–$225 for an independent mechanic PPI and verify there is no active lien on the title before handing over funds.
