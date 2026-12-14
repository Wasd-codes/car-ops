/**
 * Powertrain Reliability, Defect, Sweet-Spot, Deferred Maint & Sister-Car Arbitrage DB.
 */
const DB = {
  toyota: {
    base: 4.7, timing: "chain",
    p: [
      ["camry,rav4", 2007, 2009, "high", 2800, "2AZ-FE 2.4L oil consumption", "Check ZE7 piston rebuild."],
      ["prius", 2010, 2015, "high", 2600, "EGR clog -> head gasket & ABS actuator", "Verify EGR clean & HV SOH."],
      ["tacoma,4runner", 2005, 2017, "high", 4000, "Frame rust perforation", "Mandatory lift check."],
      ["rav4", 2019, 2022, "medium", 3500, "Hybrid 'Cablegate' HV cable corrosion", "Check 8yr/100k extension."],
    ],
    s: [["camry", 2015, 2017, "2.5L 2AR-FE + 6AT peak reliability."], ["camry", 2020, 2024, "Hybrid LE/SE 46-52 MPG low TCO."], ["corolla", 2020, 2024, "TNGA + Corolla Hybrid value."], ["avalon", 2015, 2022, "Near-Lexus comfort without hype tax."]],
    alt: { rav4: ["Mazda CX-5 (6AT, no hype tax)", "Honda CR-V", "Subaru Forester"], camry: ["Toyota Avalon", "Mazda6", "Lexus ES 350"], corolla: ["Mazda3", "Honda Civic 2.0L", "Toyota Prius"], highlander: ["Lexus RX 350", "Honda Pilot", "Mazda CX-9"] },
  },
  honda: {
    base: 4.4, timing: "chain_i4_belt_v6",
    p: [
      ["cr-v,crv,civic", 2016, 2019, "medium", 1100, "1.5T cold oil dilution & A/C leaks", "Smell dipstick; prefer 2.0L NA."],
      ["accord", 2018, 2022, "medium", 2400, "1.5T head gasket/injector wear >90k", "Prefer 2.0T (10AT) or Hybrid."],
      ["accord,odyssey,pilot", 2003, 2006, "high", 3200, "Early V6 5AT transmission wear", "Test 2-3 flare hot; check ATF."],
      ["odyssey,pilot,ridgeline,accord", 2008, 2024, "medium", 1350, "J-series V6 timing belt (100k/7-10yr)", "Deduct $1,350 if no receipt >=85k mi."],
    ],
    s: [["civic", 2020, 2024, "2.0L NA dead-simple; 2022+ refined."], ["accord", 2016, 2017, "Peak 9th-gen K24."], ["accord", 2018, 2022, "2.0T (10AT) or Hybrid standout."], ["fit", 2015, 2020, "Top urban utility."]],
    alt: { civic: ["Mazda3", "Acura ILX", "Toyota Corolla"], accord: ["Mazda6", "Acura TLX 2.4L", "Toyota Camry"], "cr-v": ["Mazda CX-5", "Toyota RAV4", "Acura RDX"] },
  },
  mazda: {
    base: 4.5, timing: "chain",
    p: [
      ["cx-5,cx5,cx-9,cx9,mazda6,6", 2018, 2021, "medium", 3000, "2.5T cylinder head coolant leak", "Inspect rear head; NA 2.5L rock-solid."],
      ["mazda3,3,cx-5,cx5", 2014, 2017, "low", 450, "Ghost-touch infotainment screen", "Test touchscreen (~$450 fix)."],
    ],
    s: [["cx-5,cx5", 2017, 2024, "Best SUV arbitrage vs RAV4/CR-V (6AT)."], ["mazda3,3", 2019, 2024, "NA 2.5L + 6AT without Toyota markup."]],
    alt: { "cx-5": ["Mazda CX-30", "Honda CR-V", "Subaru Forester"], mazda3: ["Honda Civic 2.0L", "Toyota Corolla", "Subaru Impreza"] },
  },
  subaru: {
    base: 3.9, timing: "chain_2012plus",
    p: [
      ["outback,forester,impreza,legacy", 2005, 2012, "high", 2600, "EJ25 head gasket leaks + 105k timing belt", "Require MLS gasket + belt receipt."],
      ["outback,forester,crosstrek,impreza,legacy", 2011, 2015, "medium", 1600, "Early FB oil burn & CVT valve body", "Check 30-60k CVT fluid receipts."],
      ["outback,legacy", 2018, 2019, "low", 900, "Starlink screen delamination", "Inspect edges for bubbles."],
      ["ascent", 2019, 2020, "high", 4500, "Early Ascent CVT slip & recalls", "Prefer 2022+ or Highlander/Pilot."],
    ],
    s: [["outback,forester,crosstrek,legacy", 2017, 2024, "Refined FB + AWD; Legacy saves $3k-$5k."]],
    alt: { outback: ["Subaru Legacy ($3k-$5k less!)", "Mazda CX-50", "Honda Passport"], forester: ["Mazda CX-5 AWD", "Honda CR-V AWD"], crosstrek: ["Subaru Impreza Hatch", "Mazda CX-30 AWD"] },
  },
  nissan: {
    base: 2.7, timing: "chain",
    p: [
      ["altima,sentra,versa,rogue,murano,pathfinder,maxima", 2012, 2019, "critical", 4800, "Jatco CVT premature failure", "Avoid unless 30k CVT receipts & $3k+ discount (manual/Frontier OK)."],
      ["rogue", 2022, 2024, "medium", 3500, "1.5L VC-Turbo bearing investigation", "Prefer CX-5, RAV4, or CR-V."],
    ],
    s: [["frontier", 2015, 2024, "Traditional auto + V6; cheaper than Tacoma."]],
    alt: { altima: ["Mazda6", "Honda Accord", "Toyota Camry"], rogue: ["Mazda CX-5", "Honda CR-V", "Toyota RAV4"] },
  },
  ford: {
    base: 3.4, timing: "chain",
    p: [
      ["focus,fiesta", 2011, 2019, "critical", 3200, "PowerShift DPS6 dry DCT failure", "Hard pass on auto; manual is great value."],
      ["escape,fusion,edge", 2016, 2020, "high", 5200, "1.5/1.6/2.0 EcoBoost coolant intrusion", "Prefer 2.5L NA or Hybrid."],
      ["f-150,f150,explorer", 2018, 2022, "medium", 3400, "10R80 CDF drum & 3.5EB cam phasers", "Cold-start listen; 2.7EB/5.0 strong."],
    ],
    s: [["fusion", 2017, 2020, "Fusion Hybrid/2.5L sleeper commuter."], ["f-150,f150", 2015, 2017, "2.7EB or 5.0 + 6R80 6AT."]],
    alt: { fusion: ["Mazda6", "Toyota Camry Hybrid", "Honda Accord"], escape: ["Ford Maverick Hybrid", "Mazda CX-5"] },
  },
  hyundai: {
    base: 3.3, timing: "chain",
    p: [
      ["sonata,santa fe,tucson", 2011, 2019, "critical", 5500, "Theta II GDI bearing seizure + theft insurance spikes", "Quote VIN insurance first; verify KSDS."],
      ["elantra,tucson,kona", 2015, 2021, "medium", 800, "Turn-key lacks immobilizer (insurance surcharge)", "Prefer push-button start."],
    ],
    s: [["elantra,sonata,tucson", 2022, 2025, "Standard immobilizers; 2nd owners get 5yr/60k unless CPO."]],
    alt: { elantra: ["Mazda3", "Toyota Corolla", "Honda Civic"], tucson: ["Mazda CX-5", "Honda CR-V"] },
  },
  kia: {
    base: 3.3, timing: "chain",
    p: [
      ["optima,sorento,sportage", 2011, 2019, "critical", 5500, "Theta II GDI bearing failure + theft insurance spikes", "Quote VIN insurance first; verify KSDS."],
      ["forte,soul,sportage,optima", 2011, 2021, "medium", 800, "Turn-key theft risk; 2nd owner warranty drops unless CPO", "Prefer push-button or 2022+."],
    ],
    s: [["niro", 2020, 2024, "50 MPG crossover hybrid value."]],
    alt: { optima: ["Honda Accord", "Mazda6", "Toyota Camry"], sportage: ["Mazda CX-5", "Honda CR-V"] },
  },
  lexus: {
    base: 4.9, timing: "chain",
    p: [
      ["gx,gx 460", 2010, 2022, "low", 1400, "4.6L V8 valley plate coolant leak", "Check bellhousing for pink crust."],
      ["is 250,is250", 2006, 2015, "medium", 1400, "2.5L 4GR-FSE direct-injection-only intake valve carbon buildup", "Step up to IS 350 / GS 350 (dual port+direct injection avoids this completely!)."],
      ["gs 350,gs350,is 350,is350", 2007, 2016, "low", 700, "Water pump seepage (~100-130k mi) & staggered F Sport front inner tire wear", "Check coolant pink crust & front LCA bushings; 2GR-FSE V6 is a 250k+ mile legend."],
      ["ls 460,ls460", 2007, 2012, "high", 3200, "Early LS 460 ABS brake actuator ($2.5k-$3.8k), 8 front control arms ($1.5k-$2.5k) & valley plate coolant leak", "Require proof of ABS actuator & control arm service (and avoid air suspension); 2013+ LS 460 or 2004-2006 LS 430 avoid most of this!"],
      ["ls 400,ls400,ls 430,ls430", 1995, 2006, "low", 1200, "UZ-FE V8 rubber timing belt/water pump (every 90k mi / 9 yrs); pre-98 LS400 ECU capacitors & PS pump leak", "Deduct ~$1,200 if no timing belt receipt; otherwise one of the most bulletproof V8 sedans ever built."],
    ],
    s: [
      ["ls 430,ls430", 2004, 2006, "Peak Lexus V8 flagship reliability (3UZ-FE + 6AT); vastly lower repair costs than early 2007-2012 LS 460."],
      ["ls 460,ls460", 2013, 2017, "Refreshed LS 460 fixed early ABS actuator & control arm weak spots (F Sport adds Brembos & sport-tuned air/chassis)."],
      ["gs 350,gs350", 2013, 2020, "4th-gen GS 350 (especially F Sport!) combines bulletproof 306hp 2GR-FSE V6 with BMW 5-Series handling."],
      ["is 350,is350,is 300", 2008, 2020, "Dual-injected 3.5L V6 (zero carbon buildup) + RWD/AWD chassis; F Sport adds adaptive suspension."],
      ["es,es 350,es350,es 300h", 2015, 2023, "Top luxury arbitrage: 87 octane, Toyota upkeep."],
      ["rx,rx 350,rx350", 2016, 2022, "2GR-FKS V6 benchmark."],
    ],
    alt: { "gs 350": ["Lexus IS 350", "Infiniti Q50 3.7 (2014-2015 VQ37)", "Acura TLX"], "is 350": ["Lexus GS 350 (more room, often same used price!)", "Infiniti G37 / Q50 3.7", "Lexus IS 300 AWD (same 3.5L V6)"], "es 350": ["Toyota Avalon", "Acura TLX"], "rx 350": ["Toyota Highlander", "Acura MDX"] },
  },
  acura: {
    base: 4.3, timing: "chain_i4_belt_v6",
    p: [["tlx,mdx", 2015, 2020, "high", 1500, "V6 rod bearing recall (23V-751), ZF9 & 105k belt", "Verify 23V-751; 2.4L TLX stronger."]],
    s: [["ilx", 2016, 2022, "K24 + 8DCT sleeper Civic bargain."]],
    alt: { ilx: ["Honda Civic", "Mazda3"], mdx: ["Honda Pilot", "Lexus RX 350"] },
  },
  chevrolet: {
    base: 3.4, timing: "chain",
    p: [
      ["silverado,colorado,camaro", 2015, 2019, "high", 3600, "GM 8L45/8L90 shudder & AFM lifters", "Test 35-55 mph; check ATF flush."],
      ["equinox,traverse", 2010, 2017, "high", 2600, "2.4L Ecotec oil burn & timing chains", "Avoid 10-17 2.4L Equinox."],
      ["bolt,bolt ev,bolt euv", 2017, 2022, "low", 0, "LG battery recall (bonus if new 8yr/100k pack!)", "Check GM VIN portal."],
    ],
    s: [["bolt,bolt ev,bolt euv", 2020, 2023, "Top commuter EV value ($12k-$18k)."]],
    alt: { "bolt ev": ["Hyundai Kona Electric", "Tesla Model 3"], equinox: ["Mazda CX-5", "Honda CR-V"] },
  },
  volkswagen: {
    base: 3.5, timing: "chain",
    p: [["gti,golf,tiguan,jetta,passat,atlas", 2014, 2022, "medium", 1350, "EA888 water pump & DI carbon (~70-90k)", "Verify 40k DSG service."]],
    s: [["golf,gti", 2017, 2021, "Mk7/7.5 peak VW build."]],
    alt: { gti: ["Honda Civic Si", "Mazda3 Turbo", "Audi A3"] },
  },
  bmw: {
    base: 3.6, timing: "chain",
    p: [["328i,3 series,x3", 2012, 2015, "high", 3800, "N20/N26 timing chain guides", "Step up to 2017+ B48/B58."]],
    s: [["330i,m340i,540i,x3,x5", 2019, 2024, "B48/B58 + ZF8 top BMW reliability."]],
    alt: { "330i": ["Lexus IS 350", "Genesis G70", "Audi A4"] },
  },
  tesla: {
    base: 4.0, timing: "ev",
    p: [["model 3,model y", 2018, 2023, "low", 900, "Upper control arms & EV insurance rates", "Check Service Mode Battery Health & insurance."]],
    s: [["model 3,model y", 2021, 2024, "Heat pump + LFP RWD ultra-low TCO."]],
    alt: { "model 3": ["Chevy Bolt EUV", "Hyundai Ioniq 6"], "model y": ["Hyundai Ioniq 5", "Kia EV6"] },
  },
  infiniti: {
    base: 3.9, timing: "chain",
    p: [
      ["qx60,jx35", 2013, 2020, "critical", 4800, "Jatco CVT premature failure", "Hard pass on 13-20 QX60; 2022+ switched to 9AT."],
      ["q50,q60", 2016, 2018, "high", 4500, "Early VR30 3.0t turbo seals & serpentine belt/porous block", "Prefer 2014-2015 Q50 3.7L NA (bulletproof VQ37) or 2019+ 3.0t."],
      ["g37,q50", 2008, 2011, "medium", 1400, "Pre-2012 VQ37 paper gallery gasket oil-pressure leak", "2012-2015 VQ37 upgraded to metal gaskets."],
    ],
    s: [
      ["g37", 2012, 2013, "Upgraded metal gallery gaskets + bulletproof 328hp VQ37VHR + 7AT; top RWD/AWD sports-sedan value under $12k."],
      ["q50", 2014, 2015, "3.7L NA VQ37 + 7AT — Lexus IS 350 / GS 350 speed for thousands less."],
    ],
    alt: { g37: ["Lexus IS 350", "Lexus GS 350", "Infiniti Q50 3.7"], q50: ["Lexus GS 350", "Lexus IS 350", "Acura TLX"] },
  },
  scion: {
    base: 4.6, timing: "chain",
    p: [
      ["tc,xb", 2007, 2010, "high", 2600, "Toyota 2AZ-FE 2.4L oil consumption", "Check oil consumption history; 2011+ 2AR-FE tC fixed it."],
    ],
    s: [
      ["tc", 2011, 2016, "2.5L Toyota 2AR-FE (Camry engine) + hatch utility without Toyota badge tax."],
      ["im,ia,xd", 2012, 2016, "Rebadged Toyota Corolla iM / Mazda2 iA — bulletproof sub-$10k commuters."],
    ],
    alt: { tc: ["Mazda3 Hatch", "Honda Civic", "Toyota Corolla"], xb: ["Honda Fit", "Toyota Matrix", "Pontiac Vibe"] },
  },
  buick: {
    base: 3.8, timing: "chain",
    p: [
      ["lacrosse,regal,verano,encore", 2010, 2015, "high", 2600, "GM 2.4L Ecotec oil burn & timing chain stretch (or 1.4T coolant/turbo leaks)", "Stick to 3.6L V6 (2012+) or legendary 3.8L 3800 V6 models."],
    ],
    s: [
      ["lesabre,lucerne,park avenue,lacrosse", 2000, 2009, "3800 Series II/III V6 (check plastic intake/coolant elbows) — senior-owned comfort sleepers under $7k."],
      ["lacrosse", 2012, 2016, "3.6L V6 highway cruiser with low depreciation hype tax."],
    ],
    alt: { lacrosse: ["Toyota Avalon", "Lexus ES 350", "Ford Fusion Hybrid"], lesabre: ["Toyota Avalon", "Lexus ES 330/350"] },
  },
  jeep: {
    base: 3.0, timing: "chain",
    p: [
      ["patriot,compass", 2007, 2016, "critical", 4200, "Jatco CVT failure + electrical TIPM issues", "Avoid CVT Patriot/Compass entirely."],
      ["cherokee", 2014, 2018, "high", 3600, "ZF 9-speed harsh shifting & 2.4L Tigershark oil burn", "Prefer Mazda CX-5, Honda CR-V, or Subaru Forester."],
      ["wrangler,grand cherokee", 2012, 2019, "medium", 1800, "3.6L Pentastar oil filter housing leak & rocker arm tick", "Listen for top-end tick at idle; check valley oil."],
    ],
    s: [["wrangler", 2013, 2017, "JK 3.6L + 5AT holds value strongly; inspect frame rust."]],
    alt: { "grand cherokee": ["Toyota 4Runner", "Lexus GX 460", "Honda Passport"], cherokee: ["Mazda CX-5", "Subaru Outback", "Honda CR-V"] },
  },
  genesis: {
    base: 4.1, timing: "chain",
    p: [["g70,g80", 2017, 2020, "low", 900, "3.3T oil feed pipe recall & fast initial depreciation", "Verify recall completion; depreciated CPO/used units are strong luxury value."]],
    s: [["g70,g80", 2017, 2022, "3.8L NA V6 or 3.3T twin-turbo luxury-sport value vs BMW/Mercedes."]],
    alt: { g70: ["Lexus IS 350", "BMW 330i", "Infiniti Q50"], g80: ["Lexus GS 350", "Lexus ES 350"] },
  },
  volvo: {
    base: 3.6, timing: "belt",
    p: [
      ["s60,xc60,xc70", 2014, 2016, "high", 3800, "Drive-E 4-cyl & 5-cyl piston ring oil consumption", "Verify oil consumption test or step up to 2017+ / 3.2L NA."],
      ["xc90", 2016, 2017, "high", 3200, "Early SPA supercharger/turbo & infotainment glitches", "Prefer 2018+ XC90 or Lexus RX 350."],
    ],
    s: [["s60,xc60", 2017, 2021, "Fixed piston rings + top-tier crash safety & seats."]],
    alt: { xc60: ["Lexus RX 350", "Mazda CX-5 Signature", "Acura RDX"], s60: ["Lexus ES 350", "Lexus GS 350"] },
  },
  gmc: {
    base: 3.4, timing: "chain",
    p: [
      ["terrain,acadia", 2010, 2017, "high", 2800, "2.4L Ecotec oil burn & early 3.6L timing chains", "Avoid 10-17 2.4L Terrain."],
      ["sierra,canyon", 2015, 2019, "high", 3600, "GM 8L45/8L90 shudder & AFM lifters", "Test 35-55 mph; check ATF flush."],
    ],
    s: [["sierra", 2014, 2018, "5.3L + 6L80 6AT (avoid 8AT) with AFM service history."]],
    alt: { terrain: ["Mazda CX-5", "Honda CR-V"], sierra: ["Ford F-150 5.0", "Toyota Tundra"] },
  },
  dodge: {
    base: 3.1, timing: "chain",
    p: [
      ["dart,journey,caliber", 2011, 2020, "critical", 3500, "Chronic transmission, electrical & cooling failures", "Hard pass — superior options at every price."],
      ["charger,challenger,durango", 2012, 2021, "medium", 2200, "5.7L Hemi lifter tick / 3.6L oil cooler leak + high theft/insurance rates", "Quote VIN insurance first; inspect idle tick."],
    ],
    s: [["charger,challenger", 2015, 2022, "ZF 8-speed auto is tough; inspect hard-driven wear."]],
    alt: { charger: ["Lexus GS 350", "Infiniti Q50 3.7", "Toyota Avalon"] },
  },
  cadillac: {
    base: 3.3, timing: "chain",
    p: [
      ["cts,ats,srx", 2010, 2016, "medium", 1800, "CUE touchscreen delamination & early 3.6L timing chain/2.0T pistons", "Verify CUE screen replacement & oil-change intervals."],
    ],
    s: [["cts,ats", 2016, 2019, "Sharp Alpha-chassis handling at steep luxury depreciation."]],
    alt: { cts: ["Lexus GS 350", "Infiniti Q50 3.7", "Genesis G80"] },
  },
};

export function estimateDeferredMaintenance({ model = "", year, mileage = 0, timingType = "chain", engineText = "" }) {
  const mi = Number(mileage) || 0, age = year ? Math.max(0, new Date().getFullYear() - Number(year)) : 0, txt = `${engineText} ${model}`.toLowerCase();
  const isEv = timingType === "ev" || /electric|bolt|model [3ysx]/.test(txt), isHybrid = /hybrid|prius|300h/.test(txt);
  const needsBelt = timingType === "belt" || (timingType === "chain_i4_belt_v6" && /6-cyl|v6|3\.5|odyssey|pilot|mdx|ridgeline/.test(txt)) || (timingType === "chain_2012plus" && +year > 0 && +year <= 2012);
  const items = [];
  if (needsBelt && (mi >= 85000 || age >= 8)) items.push({ item: "Timing Belt + Water Pump", estCost: 1350, trigger: `${mi.toLocaleString("en-US")} mi/${age} yr` });
  if (!isEv && mi >= 55000 && mi <= 72000) items.push({ item: "60k Major Fluid/Filter Service", estCost: 550, trigger: "60k" });
  else if (!isEv && mi >= 92000 && mi <= 115000) items.push({ item: "100k Plugs/Coolant/ATF Service", estCost: 750, trigger: "100k" });
  if (mi >= 35000 && mi % 45000 >= 32000) items.push({ item: "Tires Window (verify >=5/32\" & DOT)", estCost: 800, trigger: "tread" });
  if (!isEv && mi >= 45000 && mi % 55000 >= 40000) items.push({ item: "Brakes Window (verify pad mm)", estCost: 650, trigger: "brakes" });
  if (isHybrid && (age >= 10 || mi >= 145000)) items.push({ item: "Hybrid HV Battery Aging (run SOH)", estCost: 2200, trigger: `${age}yr/${mi}` });
  return { isEv, isHybrid, items, totalExposure: items.reduce((a, x) => a + x.estCost, 0) };
}

export function checkModelIntelligence({ make = "", model = "", year, mileage = 0, engine = "" }) {
  const mk = String(make).trim().toLowerCase(), mod = String(model).trim().toLowerCase(), yr = Number(year) || 0, prof = DB[mk];
  if (!prof) return { known: false, make, model, year: yr, recommendedReliabilityRating: 3.5, pitfalls: [], sweetSpots: [], sisterCars: [], deferredMaintenance: estimateDeferredMaintenance({ model, year: yr, mileage, engineText: engine }), summary: "Not in curated DB — check NHTSA complaints/recalls." };
  const hit = (csv) => csv.split(",").some((m) => mod === m || mod.includes(m) || m.includes(mod));
  const pitfalls = prof.p.filter(([c, lo, hi]) => hit(c) && (!yr || (yr >= lo && yr <= hi))).map(([, , , severity, estCost, issue, advice]) => ({ severity, estCost, issue, advice }));
  const sweetSpots = prof.s.filter(([c, lo, hi]) => hit(c) && (!yr || (yr >= lo && yr <= hi))).map(([, , , note]) => ({ note }));
  const sisterCars = Object.entries(prof.alt || {}).find(([k]) => mod.includes(k) || k.includes(mod))?.[1] || [];
  let r = prof.base;
  for (const p of pitfalls) r = p.severity === "critical" ? Math.min(r, 1.5) : r + ({ high: -1, medium: -0.4, low: -0.15 }[p.severity] || 0);
  if (sweetSpots.length && !pitfalls.some((p) => p.severity === "critical")) r = Math.min(5, r + 0.25);
  r = +Math.max(1, Math.min(5, r)).toFixed(2);
  return {
    known: true, make, model, year: yr, recommendedReliabilityRating: r, pitfalls, sweetSpots, sisterCars,
    deferredMaintenance: estimateDeferredMaintenance({ model, year: yr, mileage, timingType: prof.timing, engineText: engine }),
    summary: pitfalls.some((p) => p.severity === "critical") ? "CRITICAL POWERTRAIN WARNING!" : sweetSpots.length ? `Sweet-spot (${r}/5).` : `Standard (${r}/5).`,
  };
}
