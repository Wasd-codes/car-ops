/**
 * Market Valuation Engine, Alert Email / Multi-Listing Batch Ingestor & Live API Connectors (Auto.dev / Marketcheck).
 * Solves both marketplace anti-bot walls (via alert emails & official APIs) and fair-market valuation gaps.
 */

import fs from "node:fs";
import path from "node:path";
import { num } from "./state-rules.mjs";
import { extractListingText } from "./ingest.mjs";
import { checkModelIntelligence } from "./reliability-db.mjs";

// Curated base MSRP anchors & brand depreciation retention curves (1.0 = average, >1.0 = slower depreciation)
const RETENTION = {
  toyota: 1.14, lexus: 1.10, honda: 1.10, scion: 1.09, subaru: 1.07, mazda: 1.03, acura: 1.01, porsche: 1.16,
  ford: 0.95, chevrolet: 0.93, gmc: 0.96, buick: 0.90, cadillac: 0.86, dodge: 0.90, hyundai: 0.91, kia: 0.91,
  genesis: 0.92, volkswagen: 0.90, nissan: 0.86, infiniti: 0.86, bmw: 0.84, "mercedes-benz": 0.83, audi: 0.84,
  tesla: 0.87, volvo: 0.85, jeep: 1.02, ram: 0.98,
};

const LUXURY_MAKES = new Set(["lexus", "acura", "bmw", "mercedes-benz", "audi", "porsche", "volvo", "infiniti", "cadillac", "lincoln", "genesis", "land rover", "jaguar"]);
const EURO_MAKES = new Set(["bmw", "mercedes-benz", "audi", "porsche", "volvo", "volkswagen", "land rover", "jaguar", "mini"]);
const ICON_BOF = /\b(gx\s*4[67]0|lx\s*[45]70|4runner|tacoma|land\s*cruiser|wrangler|fj\s*cruiser)\b/i;

const MPG_TABLE = {
  prius: [49, false], niro: [48, false], "bolt ev": [110, false], "bolt euv": [110, false], "model 3": [120, false], "model y": [115, false],
  corolla: [34, false], civic: [33, false], fit: [35, false], mazda3: [31, false], elantra: [34, false], forte: [33, false], sentra: [32, false], jetta: [32, false], impreza: [30, false],
  camry: [31, false], accord: [31, false], mazda6: [29, false], sonata: [30, false], optima: [28, false], altima: [30, false], legacy: [29, false], fusion: [27, false], avalon: [25, false],
  "cr-v": [29, false], crv: [29, false], rav4: [30, false], "cx-5": [27, false], cx5: [27, false], "cx-30": [28, false], forester: [28, false], outback: [27, false], crosstrek: [29, false], rogue: [28, false], escape: [27, false], tucson: [26, false], sportage: [25, false], equinox: [26, false], tiguan: [25, false],
  pilot: [22, false], odyssey: [22, false], highlander: [23, false], sienna: [24, false], "cx-9": [22, false], "santa fe": [23, false], ascent: [22, false],
  tacoma: [20, false], "4runner": [17, false], frontier: [19, false], "f-150": [20, false], f150: [20, false], silverado: [19, false], maverick: [37, false],
  "es 350": [25, false], es350: [25, false], "rx 350": [22, false], rx350: [22, false], ilx: [28, true], tlx: [24, true], mdx: [21, true],
  "gs 350": [21, true], gs350: [21, true], "is 350": [22, true], is350: [22, true], "is 300": [22, true], is300: [22, true], "is 250": [24, true], is250: [24, true],
  "ls 400": [19, true], ls400: [19, true], "ls 430": [19, true], ls430: [19, true], "ls 460": [18, true], ls460: [18, true],
  "gx 470": [15, true], gx470: [15, true], "gx 460": [16, true], gx460: [16, true],
  g37: [21, true], q50: [22, true], qx60: [22, false], tc: [26, false], xb: [24, false], xd: [29, false], im: [31, false],
  lesabre: [23, false], lacrosse: [24, false], lucerne: [21, false], regal: [25, false],
  wrangler: [18, false], "grand cherokee": [20, false], cherokee: [24, false], patriot: [23, false], compass: [25, false],
  g70: [24, true], g80: [22, true], s60: [26, true], xc60: [24, true], xc90: [23, true],
  charger: [22, false], challenger: [21, false], durango: [19, false], sierra: [19, false], terrain: [25, false], cts: [22, true],
  golf: [30, false], gti: [27, true], "330i": [28, true], "3 series": [26, true], x3: [24, true],
};

const LOW_INS_STATES = new Set(["ME", "NH", "VT", "ID", "IA", "WI", "OH", "NC", "VA", "IN", "UT", "MA", "HI"]);
const HIGH_INS_STATES = new Set(["FL", "LA", "MI", "NY", "NJ", "CA", "TX", "NV", "CO", "GA", "MD", "DC", "DE", "AZ"]);

const BASE_MSRP = {
  civic: 26500, accord: 30500, "cr-v": 33500, crv: 33500, pilot: 42000, odyssey: 41000, fit: 19500,
  corolla: 24500, camry: 29500, rav4: 33000, prius: 30500, highlander: 42500, tacoma: 38000, "4runner": 45000, avalon: 38500, sienna: 41000,
  mazda3: 26500, mazda6: 28500, "cx-5": 32500, cx5: 32500, "cx-30": 28000, "cx-50": 34000, "cx-9": 39500,
  outback: 33500, forester: 31500, crosstrek: 28500, impreza: 24500, legacy: 28000, ascent: 39000,
  "es 350": 45000, es350: 45000, "gs 350": 52000, gs350: 52000, "is 350": 45000, is350: 45000, "is 300": 41500, is300: 41500, "ls 400": 54000, ls400: 54000, "ls 430": 58000, ls430: 58000, "ls 460": 72000, ls460: 72000, "gx 470": 54000, gx470: 54000, "gx 460": 60000, gx460: 60000, "rx 350": 52000, rx350: 52000, ilx: 30000, tlx: 42000, mdx: 52000,
  altima: 28000, sentra: 22500, rogue: 31500, frontier: 35000,
  focus: 21500, fiesta: 17500, fusion: 26500, escape: 31000, "f-150": 46000, f150: 46000, maverick: 27500,
  elantra: 24000, sonata: 29000, tucson: 31500, "santa fe": 36000, forte: 22500, optima: 27500, sportage: 31000, niro: 30000,
  "bolt ev": 28500, "bolt euv": 30000, equinox: 30500, silverado: 46000,
  golf: 28000, gti: 34000, jetta: 24500, tiguan: 31500,
  g37: 41000, q50: 44000, qx60: 49000, tc: 21500, xb: 19500, xd: 17500, im: 20500,
  lesabre: 30000, lacrosse: 36000, lucerne: 35000, regal: 32000,
  wrangler: 40000, "grand cherokee": 44000, cherokee: 33000, patriot: 21000, compass: 28000,
  g70: 44000, g80: 54000, s60: 43000, xc60: 49000, xc90: 58000,
  charger: 36000, challenger: 36000, durango: 43000, sierra: 48000, terrain: 32000, cts: 48000,
  "330i": 46500, "3 series": 46500, x3: 50000, "model 3": 42000, "model y": 48000,
};

/**
 * Load simple KEY=VALUE secrets from <dataDir>/.env without overriding existing process.env.
 */
export function loadEnvFile(dataDir) {
  const env = { ...process.env };
  const p = path.join(dataDir, ".env");
  if (!fs.existsSync(p)) return env;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.trim().match(/^([A-Z0-9_]+)\s*=\s*(.+)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return env;
}

/**
 * Algorithmic + Pipeline-Comps Fair Market Estimator.
 * Blends real tracked comps from deals.tsv (when >=2 matching make/model rows exist) with nonlinear brand depreciation.
 */
export function estimateFairMarket({
  make = "", model = "", year, mileage = 0, title = "clean", sellerType = "dealer",
  trim = "", trackedRows = [],
}) {
  const nowYr = new Date().getFullYear();
  const yr = num(year, nowYr - 4);
  const age = Math.max(0, nowYr - yr);
  const mi = Math.max(0, num(mileage, age * 12000));
  const mk = String(make).trim().toLowerCase();
  const mod = String(model).trim().toLowerCase();

  // 1. Check real tracked pipeline comps first (same make & model within +/- 2 years)
  const comps = (trackedRows || []).filter((r) =>
    Number(r.asking) > 1500 &&
    String(r.make || "").toLowerCase() === mk &&
    String(r.model || "").toLowerCase() === mod &&
    Math.abs(Number(r.year || 0) - yr) <= 2 &&
    String(r.title || "clean").toLowerCase() === "clean"
  );

const findModelKey = (tbl, mod) => {
  if (tbl[mod]) return mod;
  const norm = mod.replace(/[^a-z0-9]/g, "");
  return Object.keys(tbl)
    .sort((a, b) => b.length - a.length)
    .find((k) => {
      const nk = k.replace(/[^a-z0-9]/g, "");
      return norm === nk || (nk.length >= 3 && (mod.includes(k) || norm.includes(nk)));
    });
};

  // 2. Depreciation curve anchor
  const baseKey = findModelKey(BASE_MSRP, mod);
  let msrp = baseKey ? BASE_MSRP[baseKey] : 31000;
  if (/touring|limited|platinum|premium|xle|xse|ex-l|signature|grand|awd/i.test(trim)) msrp *= 1.09;
  else if (/hybrid|phev|prime/i.test(`${model} ${trim}`)) msrp *= 1.07;

  const ret = RETENTION[mk] ?? 0.96;
  const isIconBof = ICON_BOF.test(mod);
  const isLuxury = LUXURY_MAKES.has(mk);
  // Realistic multi-stage residual curve (steeper yr 1-3, steady yr 4-10, realistic aging yr 11+)
  let residual = 0.92 * Math.pow(0.89, Math.min(age, 3)) * Math.pow(0.905, Math.max(0, Math.min(age - 3, 7))) * Math.pow(0.91, Math.max(0, age - 10));
  // Out-of-warranty luxury sedans/crossovers depreciate steeper after yr 8; body-on-frame icons (GX/4Runner/Tacoma) hold stronger
  if (isIconBof && age >= 8) residual *= 1.28;
  else if (isLuxury && age >= 8) residual *= /\bls\s*4[036]0\b/i.test(mod) ? 0.72 : 0.82;
  const floor = isIconBof ? 0.11 : (ret >= 1.08 ? 0.085 : 0.065);
  residual = Math.max(floor, Math.min(0.93, residual * ret));

  const ageValue = msrp * residual;
  // Scale mileage adjustment proportionally to depreciated value + apply absolute high-mileage wear discount
  const expectedMi = Math.max(1, Math.min(age, 12)) * 12000 + Math.max(0, age - 12) * 8000;
  const relDelta = (expectedMi - mi) / 100000;
  const relFactor = Math.max(-0.26, Math.min(0.14, relDelta * 0.22));
  const absWearDiscount = mi > 180000 ? -0.18 : mi > 150000 ? -0.12 : mi > 120000 ? -0.06 : 0;
  const modelEstimate = Math.max(2500, ageValue * (1 + relFactor + absWearDiscount));

  // Blend with pipeline comps if >=2 real peers exist (adjusting each comp for year & mileage delta)
  let fairDealer = modelEstimate;
  let source = "depreciation_model";
  let confidence = baseKey ? "medium" : "low";
  if (comps.length >= 2) {
    const adjusted = comps.map((c) => {
      const yrDiff = yr - Number(c.year || yr);
      const miDiff = Number(c.mileage || mi) - mi;
      return Number(c.asking) * (1 + yrDiff * 0.075) + miDiff * 0.075;
    }).sort((a, b) => a - b);
    const medianComp = adjusted[Math.floor(adjusted.length / 2)];
    fairDealer = comps.length >= 4 ? medianComp * 0.8 + modelEstimate * 0.2 : medianComp * 0.65 + modelEstimate * 0.35;
    source = `pipeline_comps (${comps.length} peers) + depreciation_model`;
    confidence = comps.length >= 4 ? "high" : "medium";
  }

  // Title & Seller-Type multipliers
  const titleMult = { clean: 1.0, rebuilt: 0.68, lemon: 0.78, buyback: 0.78, salvage: 0.5, flood: 0.45 }[String(title).toLowerCase()] ?? 1.0;
  const sellerMult = sellerType === "private" ? 0.91 : sellerType === "cpo" ? 1.05 : 1.0;

  const dealerRetail = Math.round((fairDealer * titleMult) / 50) * 50;
  const privateParty = Math.round((fairDealer * titleMult * 0.91) / 50) * 50;
  const fairMarket = Math.round((fairDealer * titleMult * sellerMult) / 50) * 50;

  return {
    fairMarket,
    lowRange: Math.round((fairMarket * 0.93) / 50) * 50,
    highRange: Math.round((fairMarket * 1.07) / 50) * 50,
    dealerRetail,
    privateParty,
    source,
    confidence,
    compsUsed: comps.length,
  };
}

/**
 * Realistic Annual Ownership Cost Estimator: Maintenance, Insurance (Full & Liability), Fuel & Deferred Maint.
 * Feeds directly into calculateDealScore() so high-upkeep/high-insurance cars cannot masquerade as cheap deals.
 */
export function estimateOwnershipCosts({
  make = "", model = "", year, mileage = 0, price = 0, trim = "", state = "", title = "clean",
  milesPerYear = 12000, gasPrice = 3.5, driverAge = "25_35", drivingRecord = "clean", coverage = "full", modelIntel = null,
}) {
  const nowYr = new Date().getFullYear();
  const yr = num(year, nowYr - 6);
  const age = Math.max(0, nowYr - yr);
  const mi = Math.max(0, num(mileage, age * 12000));
  const mk = String(make).trim().toLowerCase();
  const mod = String(model).trim().toLowerCase();
  const txt = `${mk} ${mod} ${trim}`.toLowerCase();
  const st = String(state || "").trim().toUpperCase();
  const miIntel = modelIntel || checkModelIntelligence({ make, model, year: yr, mileage: mi });

  // 1. Fuel & MPG
  const mpgKey = Object.keys(MPG_TABLE).sort((a, b) => b.length - a.length).find((k) => mod === k || (k.length >= 3 && (mod.includes(k) || mod.replace(/[^a-z0-9]/g, "").includes(k.replace(/[^a-z0-9]/g, "")))));
  const isEv = miIntel.deferredMaintenance?.isEv || /\b(ev|electric|bolt|model [3ysx]|ioniq [56])\b/.test(txt);
  const isHybrid = miIntel.deferredMaintenance?.isHybrid || /\b(hybrid|prius|300h|niro|phev)\b/.test(txt);
  const isV8 = /\b(v8|ls\s*4[036]0|gx\s*4[67]0|lx\s*[45]70|tundra|sequoia|mustang gt|camaro ss)\b/.test(txt);
  let [mpg, premiumFuel] = mpgKey ? MPG_TABLE[mpgKey] : (isEv ? [110, false] : isHybrid ? [44, false] : isV8 ? [17, LUXURY_MAKES.has(mk)] : [27, EURO_MAKES.has(mk)]);
  if (isHybrid && !mpgKey) mpg = Math.max(mpg, 42);
  const effGas = isEv ? 1.45 : (premiumFuel ? num(gasPrice, 3.5) + 0.75 : num(gasPrice, 3.5));
  const fuelYr = Math.round((num(milesPerYear, 12000) / Math.max(10, mpg)) * effGas);

  // 2. Annual Maintenance & Repair Reserve (brand tier * mileage/age wear + known pitfall reserve)
  let baseMaint = isEv ? 450 : EURO_MAKES.has(mk) ? 1650 : LUXURY_MAKES.has(mk) ? (isV8 || /\b(ls|gx|lx)\b/.test(mod) ? 1300 : 950) : (["toyota", "honda", "mazda", "scion"].includes(mk) ? 620 : 760);
  if (/\bf[\s-]?sport\b|\bamg\b|\bm[\s-]?sport\b|\bturbo\b/i.test(txt)) baseMaint *= 1.12;
  const miMult = mi >= 200000 ? 2.15 : mi >= 165000 ? 1.85 : mi >= 135000 ? 1.55 : mi >= 100000 ? 1.28 : mi >= 60000 ? 1.05 : 0.85;
  const ageFloor = age >= 18 ? 1.55 : age >= 14 ? 1.35 : age >= 10 ? 1.15 : 0.85;
  const wearMult = Math.max(miMult, ageFloor);
  const pitfallReserveYr = Math.min(1000, Math.round(miIntel.pitfalls.filter((p) => p.severity === "high" || p.severity === "critical").reduce((a, p) => a + (p.estCost || 0) * 0.18, 0)));
  const maintYr = Math.round((baseMaint * wearMult + pitfallReserveYr) / 25) * 25;
  const deferredMaint = miIntel.deferredMaintenance?.totalExposure || 0;

  // 3. Annual Insurance Estimate (Full Coverage & Liability-Only, tuned by state, vehicle & driver profile)
  const stMult = LOW_INS_STATES.has(st) ? 0.88 : HIGH_INS_STATES.has(st) ? 1.22 : 1.0;
  const ageInsMult = { under_25: 1.55, "25_35": 1.05, "35_60": 0.92, "60_plus": 0.95 }[String(driverAge || "25_35").toLowerCase()] ?? 1.0;
  const recInsMult = { clean: 1.0, minor_ticket: 1.18, accident_dui: 1.45 }[String(drivingRecord || "clean").toLowerCase()] ?? 1.0;
  let vehInsMult = isEv && mk === "tesla" ? 1.34 : EURO_MAKES.has(mk) ? 1.26 : LUXURY_MAKES.has(mk) ? (isV8 ? 1.22 : 1.15) : 0.96;
  if (/\bf[\s-]?sport\b|\bgti\b|\bwrx\b|\bsi\b|\btype r\b/i.test(txt)) vehInsMult *= 1.08;
  const theftSurcharge = ["hyundai", "kia"].includes(mk) && yr >= 2011 && yr <= 2021;
  if (theftSurcharge) vehInsMult *= 1.35;
  const valMult = price > 0 && price <= 9500 ? 0.86 : price > 0 && price <= 18000 ? 0.94 : price >= 32000 ? 1.12 : 1.0;
  const titleInsMult = ["rebuilt", "salvage", "flood", "lemon"].includes(String(title).toLowerCase()) ? 1.22 : 1.0;

  const insuranceFullYr = Math.round((1650 * stMult * ageInsMult * recInsMult * vehInsMult * valMult * titleInsMult) / 25) * 25;
  const insuranceLiabilityYr = Math.round((740 * stMult * ageInsMult * recInsMult * (theftSurcharge ? 1.15 : 1.0)) / 25) * 25;
  const covMode = String(coverage || "full").toLowerCase();
  const activeCoverage = covMode === "liability" || (covMode === "auto" && price > 0 && price <= 6500) ? "liability" : "full";
  const insuranceYr = activeCoverage === "liability" ? insuranceLiabilityYr : insuranceFullYr;

  const annualRunningCost = maintYr + insuranceYr + fuelYr;
  const monthlyRunningCost = Math.round(annualRunningCost / 12);
  const interp = (v, pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [[x1, y1], [x2, y2]] = [pts[i], pts[i + 1]];
      if (v <= x1) return y1;
      if (v <= x2) return y1 + ((v - x1) / (x2 - x1)) * (y2 - y1);
    }
    return pts.at(-1)[1];
  };
  // Deterministic 1-5 ratings for scoring rubric
  const maintRating = +interp(maintYr + deferredMaint * 0.25, [[650, 5], [1000, 4.2], [1500, 3.2], [2200, 2.0], [3200, 1]]).toFixed(2);
  const runningRating = +interp(insuranceYr + fuelYr, [[2400, 5], [3200, 4.1], [4100, 3.1], [5200, 2.0], [6500, 1]]).toFixed(2);

  return {
    mpg, premiumFuel, fuelYr, maintYr, deferredMaint, pitfallReserveYr,
    insuranceYr, insuranceFullYr, insuranceLiabilityYr, activeCoverage, driverAge, drivingRecord, theftSurcharge,
    annualRunningCost, monthlyRunningCost, fiveYearRunningCost: annualRunningCost * 5 + deferredMaint,
    maintRating, runningRating,
  };
}

/**
 * Parse Saved-Search Alert Emails (.eml / .html / .txt) or copy-pasted multi-listing search results
 * from CarGurus, AutoTempest, Autotrader, Cars.com, Craigslist, or FB Marketplace into individual leads.
 * Bypasses zero bot walls — uses the user's own email alerts or copied pages cleanly.
 */
export function parseAlertEmailOrBatch(rawContent) {
  let text = String(rawContent || "");
  // Decode quoted-printable (=3D, soft line breaks =\n) common in .eml alert emails
  text = text.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  // Preserve href URLs before stripping HTML tags
  text = text.replace(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, " $2 $1 ");
  text = text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<(?:br|\/p|\/div|\/tr|\/li|hr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ");

  // Split into candidate listing chunks on each "YYYY Make" boundary or double-newline block
  const chunks = [];
  const vehicleStart = /(?=\b(?:199\d|20[0-2]\d)\s+(?:Toyota|Honda|Mazda|Subaru|Lexus|Acura|Nissan|Ford|Chevrolet|Chevy|Hyundai|Kia|Volkswagen|VW|Audi|BMW|Mercedes|Tesla|Volvo|Jeep|Ram|GMC|Buick|Dodge|Porsche|Rivian|Polestar)\b)/gi;
  const parts = text.split(vehicleStart).filter((p) => p.trim().length > 12);

  for (const part of parts) {
    const snippet = part.slice(0, 500);
    const urlM = snippet.match(/https?:\/\/[^\s<>")']+/i);
    const url = urlM ? urlM[0].replace(/[.,;]+$/, "") : "";
    const textOnly = snippet.replace(/https?:\/\/[^\s<>")']+/gi, " ");
    const ex = extractListingText(textOnly, { sourceUrl: url });
    if (ex.year && ex.make && (ex.asking || ex.vin || ex.url)) {
      chunks.push(ex);
    }
  }

  // Deduplicate by VIN, URL, or vehicle+price+miles fingerprint
  const seenVin = new Set(), seenUrl = new Set(), seenFp = new Set();
  return chunks.filter((c) => {
    const fp = `${c.year}|${c.make}|${c.model}|${c.asking}|${c.mileage}`;
    if ((c.vin && seenVin.has(c.vin)) || (c.url && seenUrl.has(c.url)) || seenFp.has(fp)) return false;
    if (c.vin) seenVin.add(c.vin);
    if (c.url) seenUrl.add(c.url);
    seenFp.add(fp);
    return true;
  });
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/**
 * Parse iSeeCars search HTML (structured schema.org/Vehicle JSON-LD + card URL & city/state).
 */
export function parseISeeCarsHtml(html, fallbackMake = "", fallbackModel = "") {
  const out = [];
  const cardRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>([\s\S]{0,4500}?)(?=<script[^>]+type=["']application\/ld\+json["']|$)/gi;
  let m;
  while ((m = cardRe.exec(String(html || ""))) !== null) {
    let v;
    try { v = JSON.parse(m[1]); } catch { continue; }
    if (!v || v["@type"] !== "Vehicle") continue;
    const after = m[2] || "";
    const url = after.match(/data-listing-url=["'](https?:\/\/[^"']+)["']/i)?.[1] || "";
    const listItems = [...after.matchAll(/<li>([^<]+)<\/li>/gi)].map((x) => x[1].trim());
    const loc = listItems.find((x) => /,\s*[A-Z]{2}\b/.test(x)) || "";
    const name = String(v.name || "");
    const year = Number(name.match(/\b(199\d|20[0-2]\d)\b/)?.[1]) || "";
    const make = v.brand?.name || v.brand || fallbackMake;
    const model = v.model || fallbackModel;
    // Extract trim cleanly from "2016 Mazda MAZDA3 i Touring - 108,584 mi"
    const cleanTitle = name.replace(/\s*-\s*[\d,]+\s*mi.*$/i, "").replace(new RegExp(`^\\s*${year}\\s+${make}\\s+${model}\\s*`, "i"), "").trim();
    const asking = num(v.offers?.price);
    const mileage = num(typeof v.mileageFromOdometer === "object" ? v.mileageFromOdometer?.value : v.mileageFromOdometer);
    if (asking >= 1500) {
      out.push({
        year, make, model, trim: cleanTitle, asking, mileage,
        vin: String(v.vehicleIdentificationNumber || "").trim().toUpperCase(),
        dom: "", seller_type: "dealer", seller_name: "", location: loc,
        source: "iSeeCars", url,
      });
    }
  }
  return out;
}

/**
 * Parse Craigslist SAPI v8 JSON response into clean private-party by-owner leads.
 */
export function parseCraigslistSapiJson(json, fallbackMake = "", fallbackModel = "", fallbackSub = "richmond") {
  const dec = json?.data?.decode;
  const items = json?.data?.items;
  if (!dec || !Array.isArray(items)) return [];
  return items.flatMap((it) => {
    const price = Number(it[3]) || 0;
    if (price < 1500) return [];
    const pid = dec.minPostingId + it[0];
    const [locIdxStr, rest = ""] = String(it[4] || "0:0").split(":");
    const loc = dec.locations?.[Number(locIdxStr)];
    const sub = loc?.[1] || fallbackSub;
    const subarea = loc?.[2] ? `${loc[2]}/` : "";
    const descIdx = Number(rest.split("~")[0] || 0);
    const locName = typeof dec.locationDescriptions?.[descIdx] === "string" ? dec.locationDescriptions[descIdx] : sub;
    const slug = it.find((x) => Array.isArray(x) && x[0] === 6)?.[1] || "car";
    const title = it.find((x, idx) => idx > 5 && typeof x === "string") || "";
    const hay = `${title} ${slug}`.toLowerCase();
    const normHay = hay.replace(/[^a-z0-9]/g, "");
    const normMod = String(fallbackModel || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const normMk = String(fallbackMake || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    // Filter out Craigslist keyword-spam ads (require model match + make match if provided)
    if (normMod && !normHay.includes(normMod)) return [];
    if (normMk && !normHay.includes(normMk)) return [];
    const year = Number(title.match(/\b(199\d|20[0-2]\d)\b/)?.[1]) || Number(slug.match(/\b(199\d|20[0-2]\d)\b/)?.[1]) || "";
    return [{
      year, make: fallbackMake, model: fallbackModel, trim: "", asking: price, mileage: "",
      vin: "", dom: "", seller_type: "private", seller_name: "Private Owner", location: locName,
      source: "Craigslist", url: `https://${sub}.craigslist.org/${subarea}cto/d/${slug}/${pid}.html`,
      title: "clean", notes: title.slice(0, 120),
    }];
  });
}

let lastISeeAt = 0;
async function scanISeeCars({ make, model, zip, radius, minYear, maxPrice, maxMileage, limit }) {
  const wait = 2400 - (Date.now() - lastISeeAt);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastISeeAt = Date.now();
  const mkSlug = String(make).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const modSlug = String(model).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const p = new URLSearchParams({
    Location: String(zip), Radius: String(radius), Price_max: String(maxPrice),
    Year_min: String(minYear), Mileage_max: String(maxMileage),
  });
  const url = `https://www.iseecars.com/used-cars/used-${mkSlug}-${modSlug}-for-sale?${p}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
  if (!res.ok) return [];
  const items = parseISeeCarsHtml(await res.text(), make, model);
  const normMk = String(make).toLowerCase().replace(/[^a-z0-9]/g, "");
  const normMod = String(model).toLowerCase().replace(/[^a-z0-9]/g, "");
  return items.filter((x) => {
    const xMk = String(x.make || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const xMod = String(x.model || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return xMk === normMk && (xMod.includes(normMod) || normMod.includes(xMod)) &&
      (!maxPrice || x.asking <= maxPrice) &&
      (!maxMileage || !x.mileage || x.mileage <= maxMileage) &&
      (!minYear || !x.year || x.year >= minYear);
  }).slice(0, limit);
}

// Regional Craigslist metro clusters for automatic multi-metro fan-out based on search radius
const CL_NEIGHBORS = {
  richmond: ["washingtondc", "norfolk", "charlottesville", "fredericksburg", "raleigh", "roanoke"],
  washingtondc: ["baltimore", "richmond", "fredericksburg", "charlottesville", "harrisburg", "philadelphia"],
  norfolk: ["richmond", "raleigh", "outerbanks", "washingtondc"],
  raleigh: ["greensboro", "charlotte", "fayetteville", "richmond", "norfolk"],
  charlotte: ["greensboro", "raleigh", "greenville", "columbia", "asheville"],
  austin: ["sanantonio", "houston", "dallas", "waco", "killeen"],
  dallas: ["austin", "houston", "waco", "oklahomacity", "shreveport"],
  houston: ["austin", "sanantonio", "dallas", "beaumont", "galveston"],
  atlanta: ["athensga", "macon", "chattanooga", "bham", "greenville", "charlotte"],
  miami: ["tampa", "orlando", "fortmyers", "treasure", "westpalmbeach"],
  tampa: ["orlando", "sarasota", "fortmyers", "miami", "gainesville"],
  losangeles: ["orangecounty", "inlandempire", "sandiego", "ventura", "bakersfield"],
  sfbay: ["sacramento", "stockton", "monterey", "fresno", "modesto"],
  seattle: ["portland", "bellingham", "olympic", "yakima", "spokane"],
  newyork: ["newjersey", "hudsonvalley", "hartford", "philadelphia", "newhaven"],
  philadelphia: ["newjersey", "delaware", "baltimore", "allentown", "lancaster", "newyork"],
  chicago: ["milwaukee", "rockford", "southbend", "indianapolis", "madison"],
  boston: ["providence", "worcester", "nh", "hartford", "maine"],
  denver: ["boulder", "cosprings", "fortcollins", "pueblo"],
  phoenix: ["tucson", "flagstaff", "prescott", "lasvegas"],
};

export function expandCraigslistRegions(primaryRegion = "richmond", radius = 150) {
  const base = String(primaryRegion || "richmond").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!base) return ["richmond"];
  const neighbors = CL_NEIGHBORS[base] || [];
  const maxRegions = radius >= 200 ? 6 : radius >= 100 ? 4 : radius >= 50 ? 2 : 1;
  return [...new Set([base, ...neighbors])].slice(0, maxRegions);
}

/**
 * Parse individual Craigslist posting HTML to recover odometer mileage, title status, VIN & transmission.
 */
export function parseCraigslistDetailHtml(html) {
  const s = String(html || "");
  const attr = (label) => {
    const m = s.match(new RegExp(`${label}\\s*:\\s*(?:<[^>]+>\\s*)*([^<\\n]{1,40})`, "i"));
    return m ? m[1].trim() : "";
  };
  const odoRaw = attr("odometer");
  let mileage = num(odoRaw.replace(/[^\d]/g, ""));
  if (mileage > 0 && mileage < 400) mileage *= 1000; // sellers typing "118" meaning 118,000
  const titleRaw = attr("title status").toLowerCase();
  const title = /salvage/.test(titleRaw) ? "salvage" : /rebuilt/.test(titleRaw) ? "rebuilt" : /lien/.test(titleRaw) ? "lien" : /missing|parts/.test(titleRaw) ? "salvage" : titleRaw ? "clean" : "";
  const vinRaw = attr("VIN").replace(/[^A-HJ-NPR-Z0-9]/gi, "").toUpperCase();
  const vin = vinRaw.length === 17 ? vinRaw : (s.match(/\b([A-HJ-NPR-Z0-9]{17})\b/)?.[1] || "");
  const transmission = attr("transmission").toLowerCase();
  return { mileage: mileage >= 500 && mileage <= 500000 ? mileage : "", title, vin, transmission };
}

const clAreaCache = new Map();
async function scanCraigslistOneRegion({ region = "richmond", make, model, minYear, maxPrice, maxMileage, limit }) {
  const reg = String(region || "richmond").toLowerCase().replace(/[^a-z0-9]/g, "");
  let areaId = clAreaCache.get(reg);
  if (!areaId) {
    const html = await (await fetch(`https://${reg}.craigslist.org/search/cto`, { signal: AbortSignal.timeout(7000), headers: { "User-Agent": BROWSER_UA } })).text();
    areaId = html.match(/areaId["':\s=]+(\d+)/i)?.[1];
    if (areaId) clAreaCache.set(reg, areaId);
  }
  if (!areaId) return [];
  const p = new URLSearchParams({
    batch: `${areaId}-0-360-0-0`, cc: "US", lang: "en",
    max_price: String(maxPrice), min_auto_year: String(minYear), max_auto_miles: String(maxMileage),
    auto_title_status: "1", purveyor: "owner", query: `${make} ${model}`.trim(), searchPath: "cto",
  });
  const res = await fetch(`https://sapi.craigslist.org/web/v8/postings/search/full?${p}`, { signal: AbortSignal.timeout(9000), headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } });
  if (!res.ok) return [];
  const items = parseCraigslistSapiJson(await res.json(), make, model, reg);
  return items.filter((x) => (!maxPrice || x.asking <= maxPrice) && (!minYear || !x.year || x.year >= minYear)).slice(0, limit);
}

async function scanCraigslistSapi({ region = "richmond", radius = 150, make, model, minYear, maxPrice, maxMileage, limit, enrichDetails = true }) {
  const regions = expandCraigslistRegions(region, radius);
  const settled = await Promise.allSettled(
    regions.map((reg) => scanCraigslistOneRegion({ region: reg, make, model, minYear, maxPrice, maxMileage, limit: Math.min(6, limit) }))
  );
  const seenUrl = new Set(), seenFp = new Set(), combined = [];
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const item of r.value) {
      const fp = `${item.year}|${item.asking}|${(item.notes || "").toLowerCase().slice(0, 32)}`;
      if ((item.url && seenUrl.has(item.url)) || seenFp.has(fp)) continue;
      if (item.url) seenUrl.add(item.url);
      seenFp.add(fp);
      combined.push(item);
    }
  }
  const top = combined.slice(0, limit);
  // Politely enrich top private-party hits with real odometer, title status & VIN from posting page
  if (enrichDetails && top.length) {
    await Promise.allSettled(top.slice(0, 6).map(async (it) => {
      if (!it.url || it.mileage) return;
      const res = await fetch(it.url, { signal: AbortSignal.timeout(6500), headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
      if (!res.ok) return;
      const d = parseCraigslistDetailHtml(await res.text());
      if (d.mileage) it.mileage = d.mileage;
      if (d.title) it.title = d.title;
      if (d.vin) it.vin = d.vin;
    }));
  }
  return top;
}

/**
 * Autonomous Multi-Source Live Inventory Scanner:
 * 1. Marketcheck / Auto.dev official JSON APIs (if API keys configured in ~/.car-ops/.env)
 * 2. Zero-API-key live nationwide feeds: iSeeCars (dealers w/ real VINs) + Craigslist SAPI (private-party $0 doc fee!)
 */
export async function scanLiveInventoryApi({
  make, model, zip = "78701", radius = 150, minYear = 2018, maxYear = new Date().getFullYear(),
  maxPrice = 25000, maxMileage = 80000, limit = 15, craigslistRegion = "richmond", env = process.env, offline = false,
}) {
  // 1. Marketcheck API (optional free dev tier: MARKETCHECK_API_KEY)
  if (env.MARKETCHECK_API_KEY) {
    const p = new URLSearchParams({
      api_key: env.MARKETCHECK_API_KEY, make, model, zip: String(zip), radius: String(radius),
      year_range: `${minYear}-${maxYear}`, price_range: `1000-${maxPrice}`, miles_range: `0-${maxMileage}`,
      car_type: "used", rows: String(limit), sort_by: "price", sort_order: "asc",
    });
    const res = await fetch(`https://mc-api.marketcheck.com/v2/search/car/active?${p}`, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const data = await res.json();
      const items = (data.listings || []).map((l) => ({
        year: l.build?.year || "", make: l.build?.make || make, model: l.build?.model || model, trim: l.build?.trim || "",
        asking: l.price || "", mileage: l.miles || "", vin: l.vin || "", dom: l.dom || "",
        seller_type: l.inventory_type === "cpo" ? "cpo" : "dealer", seller_name: l.dealer?.name || "",
        location: [l.dealer?.city, l.dealer?.state].filter(Boolean).join(", "), source: "Marketcheck", url: l.vdp_url || "",
      }));
      return { ok: true, provider: "marketcheck", totalFound: data.num_found || items.length, items };
    }
  }

  // 2. Auto.dev API (optional free tier: AUTO_DEV_API_KEY)
  if (env.AUTO_DEV_API_KEY) {
    const p = new URLSearchParams({
      make, model, location: String(zip), radius: String(radius),
      year_min: String(minYear), year_max: String(maxYear), price_max: String(maxPrice), mileage: String(maxMileage), page: "1",
    });
    const res = await fetch(`https://auto.dev/api/listings?${p}`, {
      signal: AbortSignal.timeout(12000), headers: { Authorization: `Bearer ${env.AUTO_DEV_API_KEY}` },
    });
    if (res.ok) {
      const data = await res.json();
      const items = (data.records || []).slice(0, limit).map((l) => ({
        year: l.year || "", make: l.make || make, model: l.model || model, trim: l.trim || "",
        asking: num(l.priceUnformatted ?? l.price), mileage: num(l.mileageUnformatted ?? l.mileage),
        vin: l.vin || "", dom: l.createdAt ? Math.max(0, Math.round((Date.now() - Date.parse(l.createdAt)) / 86400000)) : "",
        seller_type: "dealer", seller_name: l.dealerName || "",
        location: [l.city, l.state].filter(Boolean).join(", "), source: "Auto.dev", url: l.clickoffUrl || "",
      }));
      return { ok: true, provider: "auto.dev", totalFound: data.totalCount || items.length, items };
    }
  }

  // 3. Zero-API-key Autonomous Live Feeds: iSeeCars (dealers w/ real VINs) + Craigslist SAPI (private-party $0 doc!)
  if (!offline && make && model) {
    const [iseeRes, clRes] = await Promise.allSettled([
      scanISeeCars({ make, model, zip, radius, minYear, maxPrice, maxMileage, limit }),
      scanCraigslistSapi({ region: craigslistRegion, radius, make, model, minYear, maxPrice, maxMileage, limit: Math.min(10, limit) }),
    ]);
    const iseeItems = iseeRes.status === "fulfilled" ? iseeRes.value : [];
    const clItems = clRes.status === "fulfilled" ? clRes.value : [];
    const combined = [...iseeItems, ...clItems];
    const providers = [iseeItems.length && "iSeeCars", clItems.length && "Craigslist"].filter(Boolean).join("+") || "iSeeCars+Craigslist";
    return { ok: true, provider: providers, totalFound: combined.length, items: combined };
  }

  return {
    ok: false,
    provider: "none",
    error: "Offline mode or missing make/model.",
    items: [],
  };
}

/**
 * Hard Guardrail Filter: strictly enforces OTD budget cap, mileage/year bounds, and critical powertrain dealbreakers.
 */
export function filterQualifyingLeads(leads, { maxOtd = 0, maxMileage = 0, minYear = 0, allowRisky = false, allowOverBudget = false } = {}) {
  return (leads || []).filter((l) => {
    if (!allowOverBudget && maxOtd > 0 && Number(l.otd || l.asking) > maxOtd) return false;
    if (maxMileage > 0 && Number(l.mileage) > maxMileage) return false;
    if (minYear > 0 && Number(l.year) > 0 && Number(l.year) < minYear) return false;
    if (!allowRisky && (l.hasCriticalPitfall || ["salvage", "flood", "fire", "junk", "rebuilt", "lemon"].includes(String(l.title || "clean").toLowerCase()))) return false;
    return true;
  });
}
