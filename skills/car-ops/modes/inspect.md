# Mode: Inspect (Test-Drive & Pre-Purchase Inspection Checklist)

Use this mode when the user is going to see a car in person or scheduling an independent mechanic's Pre-Purchase Inspection (PPI).

## Reference
Read [references/reliability-flags.md](../references/reliability-flags.md).

## Procedure

1. **Pull Vehicle Context**
   Load the vehicle's report or run `vin <VIN>` + `track get <ID>` so the checklist is tailored to the **exact Year, Make, Model, Engine, Transmission, and Mileage** (not a generic list).

2. **Build a Vehicle-Specific Inspection Sheet**
   Generate a printable / mobile-friendly checklist saved to `<data_dir>/reports/<ID>-ppi-checklist.md` covering:
   - **Cold-Start & Walkaround (Before Driving)**
     - Request the engine be **cold** when you arrive (hides timing chain rattle, lifter tick, hard starts, blue/white startup smoke).
     - Panel gaps, overspray in door jambs/wheel wells, mismatched glass stamps (hidden repaint/collision).
     - Tire date codes (DOT 4-digit WWYY — replace if >6 years old) and uneven tread wear (alignment/suspension issues).
     - Undercarriage flashlight check (subframe rust, fresh oil/coolant drips, torn CV boots).
     - Flood/moisture cues (musty smell, rusty seat rails, silt under spare tire or trunk carpet).
   - **OBD-II Scanner Checks**
     - Scan for stored & pending DTCs AND **emissions readiness monitors** ("Not Ready" monitors mean codes were recently cleared!).
     - Check VIN reported by ECU matches dashboard & door jamb sticker.
   - **Test-Drive Protocol (20+ Minutes)**
     - Cold idle, low-speed steering lock-to-lock (CV joints/power steering), hard braking from 45 mph (warped rotors/pulling), highway merge at WOT (transmission slip, turbo boost, alignment/vibration at 65–75 mph), HVAC max cold & max heat, all windows/locks/cameras/ADAS sensors.
   - **Model-Specific Known Failure Points**
     - Highlight 3–5 concrete weak spots for this exact powertrain/generation (plus major upcoming mileage milestones like 60k/90k/100k timing belt, spark plugs, transmission fluid, hybrid battery state-of-health, EV battery SOH/fast-charge history).
   - **Mechanic PPI Brief**
     - Short 5-bullet note the buyer can hand directly to an independent mechanic (lift inspection, compression/leakdown if indicated, brake pad mm, tire tread 32nds, fluid condition, scan report, written repair estimate for negotiation leverage).

3. **Post-Inspection Pricing Adjustment**
   Offer to re-run `otd` and `score` after the PPI so any needed repairs (e.g., $900 tires + $600 brakes) translate directly into a counter-offer dollar reduction in **Negotiate Mode**.
