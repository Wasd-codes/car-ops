/**
 * Market Valuation, Ownership Cost (Maint/Ins/Fuel), Alert Batch Ingest & Live Inventory Engine.
 */
import fs from "node:fs";
import path from "node:path";
import { num, interp, mapLimit } from "./state-rules.mjs";
import { extractListingText } from "./ingest.mjs";
import { checkModelIntelligence } from "./reliability-db.mjs";

const RETENTION = {
  toyota: 1.14, lexus: 1.10, honda: 1.10, scion: 1.09, subaru: 1.07, mazda: 1.03, acura: 1.01, porsche: 1.16,
  ford: 0.95, chevrolet: 0.93, gmc: 0.96, buick: 0.90, cadillac: 0.86, dodge: 0.90, hyundai: 0.91, kia: 0.91,
  genesis: 0.92, volkswagen: 0.90, nissan: 0.86, infiniti: 0.86, bmw: 0.84, "mercedes-benz": 0.83, audi: 0.84,
  tesla: 0.87, volvo: 0.85, jeep: 1.02, ram: 0.98,
};

const LUXURY_MAKES = new Set(["lexus", "acura", "bmw", "mercedes-benz", "audi", "porsche", "volvo", "infiniti", "cadillac", "lincoln", "genesis", "land rover", "jaguar"]);
const EURO_MAKES = new Set(["bmw", "mercedes-benz", "audi", "porsche", "volvo", "volkswagen", "land rover", "jaguar", "mini"]);
const ICON_BOF = /\b(gx\s*4[67]0|lx\s*[45]70|4runner|tacoma|land\s*cruiser|wrangler|fj\s*cruiser)\b/i;
const LOW_INS_STATES = new Set(["ME", "NH", "VT", "ID", "IA", "WI", "OH", "NC", "VA", "IN", "UT", "MA", "HI"]);
const HIGH_INS_STATES = new Set(["FL", "LA", "MI", "NY", "NJ", "CA", "TX", "NV", "CO", "GA", "MD", "DC", "DE", "AZ"]);

// Unified [baseMsrp, combinedMpg, premiumFuel] catalog — pre-indexed once at load for O(1) exact / zero-alloc substring lookup
const MODEL_SPECS = {
  civic: [26500, 33, 0], accord: [30500, 31, 0], "cr-v": [33500, 29, 0], pilot: [42000, 22, 0], odyssey: [41000, 22, 0], fit: [19500, 35, 0],
  corolla: [24500, 34, 0], camry: [29500, 31, 0], rav4: [33000, 30, 0], prius: [30500, 49, 0], highlander: [42500, 23, 0], tacoma: [38000, 20, 0], "4runner": [45000, 17, 0], avalon: [38500, 25, 0], sienna: [41000, 24, 0],
  mazda3: [26500, 31, 0], mazda6: [28500, 29, 0], "cx-5": [32500, 27, 0], "cx-30": [28000, 28, 0], "cx-50": [34000, 27, 0], "cx-9": [39500, 22, 0],
  outback: [33500, 27, 0], forester: [31500, 28, 0], crosstrek: [28500, 29, 0], impreza: [24500, 30, 0], legacy: [28000, 29, 0], ascent: [39000, 22, 0],
  "es 350": [45000, 25, 0], "gs 350": [52000, 21, 1], "is 350": [45000, 22, 1], "is 300": [41500, 22, 1], "is 250": [39000, 24, 1], "ls 400": [54000, 19, 1], "ls 430": [58000, 19, 1], "ls 460": [72000, 18, 1], "gx 470": [54000, 15, 1], "gx 460": [60000, 16, 1], "rx 350": [52000, 22, 0],
  ilx: [30000, 28, 1], tlx: [42000, 24, 1], mdx: [52000, 21, 1],
  altima: [28000, 30, 0], sentra: [22500, 32, 0], rogue: [31500, 28, 0], frontier: [35000, 19, 0],
  focus: [21500, 30, 0], fiesta: [17500, 31, 0], fusion: [26500, 27, 0], escape: [31000, 27, 0], "f-150": [46000, 20, 0], maverick: [27500, 37, 0],
  elantra: [24000, 34, 0], sonata: [29000, 30, 0], tucson: [31500, 26, 0], "santa fe": [36000, 23, 0], forte: [22500, 33, 0], optima: [27500, 28, 0], sportage: [31000, 25, 0], niro: [30000, 48, 0],
  "bolt ev": [28500, 110, 0], "bolt euv": [30000, 110, 0], equinox: [30500, 26, 0], silverado: [46000, 19, 0],
  golf: [28000, 30, 0], gti: [34000, 27, 1], jetta: [24500, 32, 0], tiguan: [31500, 25, 0],
  g37: [41000, 21, 1], q50: [44000, 22, 1], qx60: [49000, 22, 0], tc: [21500, 26, 0], xb: [19500, 24, 0], xd: [17500, 29, 0], im: [20500, 31, 0],
  lesabre: [30000, 23, 0], lacrosse: [36000, 24, 0], lucerne: [35000, 21, 0], regal: [32000, 25, 0],
  wrangler: [40000, 18, 0], "grand cherokee": [44000, 20, 0], cherokee: [33000, 24, 0], patriot: [21000, 23, 0], compass: [28000, 25, 0],
  g70: [44000, 24, 1], g80: [54000, 22, 1], s60: [43000, 26, 1], xc60: [49000, 24, 1], xc90: [58000, 23, 1],
  charger: [36000, 22, 0], challenger: [36000, 21, 0], durango: [43000, 19, 0], sierra: [48000, 19, 0], terrain: [32000, 25, 0], cts: [48000, 22, 1],
  "330i": [46500, 28, 1], "3 series": [46500, 26, 1], x3: [50000, 24, 1], "model 3": [42000, 120, 0], "model y": [48000, 115, 0],
};

const normId = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const SPEC_EXACT = new Map();
const SPEC_LIST = [];
for (const [k, v] of Object.entries(MODEL_SPECS)) {
  const nk = normId(k);
  SPEC_EXACT.set(k, v);
  SPEC_EXACT.set(nk, v);
  if (nk.length >= 3) SPEC_LIST.push([k, nk, v]);
}
SPEC_LIST.sort((a, b) => b[1].length - a[1].length);
const lookupSpec = (mod) => {
  const m = String(mod || "").trim().toLowerCase(), nm = normId(m);
  return SPEC_EXACT.get(m) || SPEC_EXACT.get(nm) || SPEC_LIST.find(([k, nk]) => m.includes(k) || nm.includes(nk))?.[2] || null;
};

export function loadEnvFile(dataDir) {
  const env = { ...process.env }, p = path.join(dataDir, ".env");
  if (!fs.existsSync(p)) return env;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.trim().match(/^([A-Z0-9_]+)\s*=\s*(.+)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return env;
}

const TITLE_MULT = { clean: 1.0, rebuilt: 0.68, lemon: 0.78, buyback: 0.78, salvage: 0.5, flood: 0.45 };
const r50 = (v) => Math.round(v / 50) * 50;
const r25 = (v) => Math.round(v / 25) * 25;

export function estimateFairMarket({
  make = "", model = "", year, mileage = 0, title = "clean", sellerType = "dealer", trim = "", trackedRows = [],
}) {
  const nowYr = new Date().getFullYear(), yr = num(year, nowYr - 4), age = Math.max(0, nowYr - yr);
  const mi = Math.max(0, num(mileage, age * 12000)), mk = String(make).trim().toLowerCase(), mod = String(model).trim().toLowerCase();

  const comps = (trackedRows || []).filter((r) =>
    Number(r.asking) > 1500 && String(r.make || "").toLowerCase() === mk && String(r.model || "").toLowerCase() === mod &&
    Math.abs(Number(r.year || 0) - yr) <= 2 && String(r.title || "clean").toLowerCase() === "clean"
  );

  const spec = lookupSpec(mod);
  let msrp = spec ? spec[0] : 31000;
  if (/touring|limited|platinum|premium|xle|xse|ex-l|signature|grand|awd/i.test(trim)) msrp *= 1.09;
  else if (/hybrid|phev|prime/i.test(`${model} ${trim}`)) msrp *= 1.07;

  const ret = RETENTION[mk] ?? 0.96, isIconBof = ICON_BOF.test(mod);
  let residual = 0.92 * Math.pow(0.89, Math.min(age, 3)) * Math.pow(0.905, Math.max(0, Math.min(age - 3, 7))) * Math.pow(0.91, Math.max(0, age - 10));
  if (isIconBof && age >= 8) residual *= 1.28;
  else if (LUXURY_MAKES.has(mk) && age >= 8) residual *= /\bls\s*4[036]0\b/i.test(mod) ? 0.72 : 0.82;
  residual = Math.max(isIconBof ? 0.11 : (ret >= 1.08 ? 0.085 : 0.065), Math.min(0.93, residual * ret));

  const expectedMi = Math.max(1, Math.min(age, 12)) * 12000 + Math.max(0, age - 12) * 8000;
  const relFactor = Math.max(-0.26, Math.min(0.14, ((expectedMi - mi) / 100000) * 0.22));
  const absWear = mi > 180000 ? -0.18 : mi > 150000 ? -0.12 : mi > 120000 ? -0.06 : 0;
  const modelEstimate = Math.max(2500, msrp * residual * (1 + relFactor + absWear));

  let fairDealer = modelEstimate, source = "depreciation_model", confidence = spec ? "medium" : "low";
  if (comps.length >= 2) {
    const adjusted = comps.map((c) => Number(c.asking) * (1 + (yr - Number(c.year || yr)) * 0.075) + (Number(c.mileage || mi) - mi) * 0.075).sort((a, b) => a - b);
    const medianComp = adjusted[Math.floor(adjusted.length / 2)];
    fairDealer = comps.length >= 4 ? medianComp * 0.8 + modelEstimate * 0.2 : medianComp * 0.65 + modelEstimate * 0.35;
    source = `pipeline_comps (${comps.length} peers) + depreciation_model`;
    confidence = comps.length >= 4 ? "high" : "medium";
  }

  const titleMult = TITLE_MULT[String(title).toLowerCase()] ?? 1.0;
  const sellerMult = sellerType === "private" ? 0.91 : sellerType === "cpo" ? 1.05 : 1.0;
  const dealerRetail = r50(fairDealer * titleMult), privateParty = r50(fairDealer * titleMult * 0.91), fairMarket = r50(fairDealer * titleMult * sellerMult);
  return { fairMarket, lowRange: r50(fairMarket * 0.93), highRange: r50(fairMarket * 1.07), dealerRetail, privateParty, source, confidence, compsUsed: comps.length };
}

const AGE_INS = { under_25: 1.55, "25_35": 1.05, "35_60": 0.92, "60_plus": 0.95 };
const REC_INS = { clean: 1.0, minor_ticket: 1.18, accident_dui: 1.45 };

export function estimateOwnershipCosts({
  make = "", model = "", year, mileage = 0, price = 0, trim = "", state = "", title = "clean",
  milesPerYear = 12000, gasPrice = 3.5, driverAge = "25_35", drivingRecord = "clean", coverage = "full", modelIntel = null,
}) {
  const nowYr = new Date().getFullYear(), yr = num(year, nowYr - 6), age = Math.max(0, nowYr - yr);
  const mi = Math.max(0, num(mileage, age * 12000)), mk = String(make).trim().toLowerCase(), mod = String(model).trim().toLowerCase();
  const txt = `${mk} ${mod} ${trim}`.toLowerCase(), st = String(state || "").trim().toUpperCase();
  const miIntel = modelIntel || checkModelIntelligence({ make, model, year: yr, mileage: mi });

  const spec = lookupSpec(mod);
  const isEv = miIntel.deferredMaintenance?.isEv || /\b(ev|electric|bolt|model [3ysx]|ioniq [56])\b/.test(txt);
  const isHybrid = miIntel.deferredMaintenance?.isHybrid || /\b(hybrid|prius|300h|niro|phev)\b/.test(txt);
  const isV8 = /\b(v8|ls\s*4[036]0|gx\s*4[67]0|lx\s*[45]70|tundra|sequoia|mustang gt|camaro ss)\b/.test(txt);
  let mpg = spec ? spec[1] : (isEv ? 110 : isHybrid ? 44 : isV8 ? 17 : 27);
  const premiumFuel = spec ? Boolean(spec[2]) : (isV8 ? LUXURY_MAKES.has(mk) : EURO_MAKES.has(mk));
  if (isHybrid && !spec) mpg = Math.max(mpg, 42);
  const effGas = isEv ? 1.45 : (premiumFuel ? num(gasPrice, 3.5) + 0.75 : num(gasPrice, 3.5));
  const fuelYr = Math.round((num(milesPerYear, 12000) / Math.max(10, mpg)) * effGas);

  let baseMaint = isEv ? 450 : EURO_MAKES.has(mk) ? 1650 : LUXURY_MAKES.has(mk) ? (isV8 || /\b(ls|gx|lx)\b/.test(mod) ? 1300 : 950) : (["toyota", "honda", "mazda", "scion"].includes(mk) ? 620 : 760);
  if (/\bf[\s-]?sport\b|\bamg\b|\bm[\s-]?sport\b|\bturbo\b/i.test(txt)) baseMaint *= 1.12;
  const wearMult = Math.max(
    mi >= 200000 ? 2.15 : mi >= 165000 ? 1.85 : mi >= 135000 ? 1.55 : mi >= 100000 ? 1.28 : mi >= 60000 ? 1.05 : 0.85,
    age >= 18 ? 1.55 : age >= 14 ? 1.35 : age >= 10 ? 1.15 : 0.85
  );
  const pitfallReserveYr = Math.min(1000, Math.round(miIntel.pitfalls.filter((p) => p.severity === "high" || p.severity === "critical").reduce((a, p) => a + (p.estCost || 0) * 0.18, 0)));
  const maintYr = r25(baseMaint * wearMult + pitfallReserveYr), deferredMaint = miIntel.deferredMaintenance?.totalExposure || 0;

  const stMult = LOW_INS_STATES.has(st) ? 0.88 : HIGH_INS_STATES.has(st) ? 1.22 : 1.0;
  const ageInsMult = AGE_INS[String(driverAge || "25_35").toLowerCase()] ?? 1.0;
  const recInsMult = REC_INS[String(drivingRecord || "clean").toLowerCase()] ?? 1.0;
  let vehInsMult = isEv && mk === "tesla" ? 1.34 : EURO_MAKES.has(mk) ? 1.26 : LUXURY_MAKES.has(mk) ? (isV8 ? 1.22 : 1.15) : 0.96;
  if (/\bf[\s-]?sport\b|\bgti\b|\bwrx\b|\bsi\b|\btype r\b/i.test(txt)) vehInsMult *= 1.08;
  const theftSurcharge = ["hyundai", "kia"].includes(mk) && yr >= 2011 && yr <= 2021;
  if (theftSurcharge) vehInsMult *= 1.35;
  const valMult = price > 0 && price <= 9500 ? 0.86 : price > 0 && price <= 18000 ? 0.94 : price >= 32000 ? 1.12 : 1.0;
  const titleInsMult = ["rebuilt", "salvage", "flood", "lemon"].includes(String(title).toLowerCase()) ? 1.22 : 1.0;

  const insuranceFullYr = r25(1650 * stMult * ageInsMult * recInsMult * vehInsMult * valMult * titleInsMult);
  const insuranceLiabilityYr = r25(740 * stMult * ageInsMult * recInsMult * (theftSurcharge ? 1.15 : 1.0));
  const covMode = String(coverage || "full").toLowerCase();
  const activeCoverage = covMode === "liability" || (covMode === "auto" && price > 0 && price <= 6500) ? "liability" : "full";
  const insuranceYr = activeCoverage === "liability" ? insuranceLiabilityYr : insuranceFullYr;

  const annualRunningCost = maintYr + insuranceYr + fuelYr;
  const maintRating = +interp(maintYr + deferredMaint * 0.25, [[650, 5], [1000, 4.2], [1500, 3.2], [2200, 2.0], [3200, 1]]).toFixed(2);
  const runningRating = +interp(insuranceYr + fuelYr, [[2400, 5], [3200, 4.1], [4100, 3.1], [5200, 2.0], [6500, 1]]).toFixed(2);

  return {
    mpg, premiumFuel, fuelYr, maintYr, deferredMaint, pitfallReserveYr,
    insuranceYr, insuranceFullYr, insuranceLiabilityYr, activeCoverage, driverAge, drivingRecord, theftSurcharge,
    annualRunningCost, monthlyRunningCost: Math.round(annualRunningCost / 12), fiveYearRunningCost: annualRunningCost * 5 + deferredMaint,
    maintRating, runningRating,
  };
}

const VEHICLE_SPLIT_RE = /(?=\b(?:199\d|20[0-2]\d)\s+(?:Toyota|Honda|Mazda|Subaru|Lexus|Acura|Nissan|Infiniti|Ford|Chevrolet|Chevy|Hyundai|Kia|Genesis|Volkswagen|VW|Audi|BMW|Mercedes|Tesla|Volvo|Jeep|Ram|GMC|Buick|Cadillac|Dodge|Porsche|Scion|Rivian|Polestar)\b)/gi;

export function parseAlertEmailOrBatch(rawContent) {
  let text = String(rawContent || "").replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  text = text.replace(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, " $2 $1 ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<(?:br|\/p|\/div|\/tr|\/li|hr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ");

  const seenVin = new Set(), seenUrl = new Set(), seenFp = new Set(), out = [];
  for (const part of text.split(VEHICLE_SPLIT_RE)) {
    if (part.trim().length <= 12) continue;
    const snippet = part.slice(0, 500), url = (snippet.match(/https?:\/\/[^\s<>")']+/i)?.[0] || "").replace(/[.,;]+$/, "");
    const ex = extractListingText(snippet.replace(/https?:\/\/[^\s<>")']+/gi, " "), { sourceUrl: url });
    if (!ex.year || !ex.make || (!ex.asking && !ex.vin && !ex.url)) continue;
    const fp = `${ex.year}|${ex.make}|${ex.model}|${ex.asking}|${ex.mileage}`;
    if ((ex.vin && seenVin.has(ex.vin)) || (ex.url && seenUrl.has(ex.url)) || seenFp.has(fp)) continue;
    if (ex.vin) seenVin.add(ex.vin);
    if (ex.url) seenUrl.add(ex.url);
    seenFp.add(fp);
    out.push(ex);
  }
  return out;
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ISEE_CARD_RE = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>([\s\S]{0,4500}?)(?=<script[^>]+type=["']application\/ld\+json["']|$)/gi;
const ISEE_LI_RE = /<li>([^<]+)<\/li>/gi;

export function parseISeeCarsHtml(html, fallbackMake = "", fallbackModel = "") {
  const out = [], s = String(html || "");
  ISEE_CARD_RE.lastIndex = 0;
  let m;
  while ((m = ISEE_CARD_RE.exec(s)) !== null) {
    let v;
    try { v = JSON.parse(m[1]); } catch { continue; }
    if (!v || v["@type"] !== "Vehicle") continue;
    const after = m[2] || "", url = after.match(/data-listing-url=["'](https?:\/\/[^"']+)["']/i)?.[1] || "";
    const loc = [...after.matchAll(ISEE_LI_RE)].map((x) => x[1].trim()).find((x) => /,\s*[A-Z]{2}\b/.test(x)) || "";
    const name = String(v.name || ""), year = Number(name.match(/\b(199\d|20[0-2]\d)\b/)?.[1]) || "";
    const make = v.brand?.name || v.brand || fallbackMake, model = v.model || fallbackModel;
    const prefix = `${year} ${make} ${model}`.toLowerCase(), stripped = name.replace(/\s*-\s*[\d,]+\s*mi.*$/i, "").trim();
    const trim = stripped.toLowerCase().startsWith(prefix) ? stripped.slice(prefix.length).trim() : "";
    const asking = num(v.offers?.price);
    const mileage = num(typeof v.mileageFromOdometer === "object" ? v.mileageFromOdometer?.value : v.mileageFromOdometer);
    if (asking >= 1500) {
      out.push({ year, make, model, trim, asking, mileage, vin: String(v.vehicleIdentificationNumber || "").trim().toUpperCase(), dom: "", seller_type: "dealer", seller_name: "", location: loc, source: "iSeeCars", url });
    }
  }
  return out;
}

export function parseCraigslistSapiJson(json, fallbackMake = "", fallbackModel = "", fallbackSub = "richmond") {
  const dec = json?.data?.decode, items = json?.data?.items;
  if (!dec || !Array.isArray(items)) return [];
  const normMod = normId(fallbackModel), normMk = normId(fallbackMake);
  return items.flatMap((it) => {
    const price = Number(it[3]) || 0;
    if (price < 1500) return [];
    const pid = dec.minPostingId + it[0], [locIdxStr, rest = ""] = String(it[4] || "0:0").split(":");
    const loc = dec.locations?.[Number(locIdxStr)], sub = loc?.[1] || fallbackSub, subarea = loc?.[2] ? `${loc[2]}/` : "";
    const locName = typeof dec.locationDescriptions?.[Number(rest.split("~")[0] || 0)] === "string" ? dec.locationDescriptions[Number(rest.split("~")[0] || 0)] : sub;
    const slug = it.find((x) => Array.isArray(x) && x[0] === 6)?.[1] || "car";
    const title = it.find((x, idx) => idx > 5 && typeof x === "string") || "";
    const normHay = normId(`${title} ${slug}`);
    if ((normMod && !normHay.includes(normMod)) || (normMk && !normHay.includes(normMk))) return [];
    const year = Number(title.match(/\b(199\d|20[0-2]\d)\b/)?.[1] || slug.match(/\b(199\d|20[0-2]\d)\b/)?.[1]) || "";
    return [{ year, make: fallbackMake, model: fallbackModel, trim: "", asking: price, mileage: "", vin: "", dom: "", seller_type: "private", seller_name: "Private Owner", location: locName, source: "Craigslist", url: `https://${sub}.craigslist.org/${subarea}cto/d/${slug}/${pid}.html`, title: "clean", notes: title.slice(0, 120) }];
  });
}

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
  const base = normId(primaryRegion) || "richmond";
  const maxRegions = radius >= 200 ? 6 : radius >= 100 ? 4 : radius >= 50 ? 2 : 1;
  return [...new Set([base, ...(CL_NEIGHBORS[base] || [])])].slice(0, maxRegions);
}

const CL_ODO_RE = /odometer\s*:\s*(?:<[^>]+>\s*)*([^<\n]{1,40})/i;
const CL_TITLE_RE = /title status\s*:\s*(?:<[^>]+>\s*)*([^<\n]{1,40})/i;
const CL_VIN_RE = /VIN\s*:\s*(?:<[^>]+>\s*)*([^<\n]{1,40})/i;
const CL_TRANS_RE = /transmission\s*:\s*(?:<[^>]+>\s*)*([^<\n]{1,40})/i;

export function parseCraigslistDetailHtml(html) {
  const s = String(html || "");
  let mileage = num((s.match(CL_ODO_RE)?.[1] || "").replace(/[^\d]/g, ""));
  if (mileage > 0 && mileage < 400) mileage *= 1000;
  const tRaw = (s.match(CL_TITLE_RE)?.[1] || "").trim().toLowerCase();
  const title = /salvage|missing|parts/.test(tRaw) ? "salvage" : /rebuilt/.test(tRaw) ? "rebuilt" : /lien/.test(tRaw) ? "lien" : tRaw ? "clean" : "";
  const vRaw = (s.match(CL_VIN_RE)?.[1] || "").replace(/[^A-HJ-NPR-Z0-9]/gi, "").toUpperCase();
  const vin = vRaw.length === 17 ? vRaw : (s.match(/\b([A-HJ-NPR-Z0-9]{17})\b/)?.[1] || "");
  return { mileage: mileage >= 500 && mileage <= 500000 ? mileage : "", title, vin, transmission: (s.match(CL_TRANS_RE)?.[1] || "").trim().toLowerCase() };
}

let iSeeLock = Promise.resolve(), lastISeeAt = 0;
async function scanISeeCars({ make, model, zip, radius, minYear, maxPrice, maxMileage, limit }) {
  await (iSeeLock = iSeeLock.then(async () => {
    const wait = 2400 - (Date.now() - lastISeeAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastISeeAt = Date.now();
  }));
  const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const p = new URLSearchParams({ Location: String(zip), Radius: String(radius), Price_max: String(maxPrice), Year_min: String(minYear), Mileage_max: String(maxMileage) });
  const res = await fetch(`https://www.iseecars.com/used-cars/used-${slug(make)}-${slug(model)}-for-sale?${p}`, { signal: AbortSignal.timeout(12000), headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
  if (!res.ok) return [];
  const normMk = normId(make), normMod = normId(model);
  return parseISeeCarsHtml(await res.text(), make, model).filter((x) => {
    const xMod = normId(x.model);
    return normId(x.make) === normMk && (xMod.includes(normMod) || normMod.includes(xMod)) &&
      (!maxPrice || x.asking <= maxPrice) && (!maxMileage || !x.mileage || x.mileage <= maxMileage) && (!minYear || !x.year || x.year >= minYear);
  }).slice(0, limit);
}

const clAreaCache = new Map();
async function scanCraigslistOneRegion({ region = "richmond", make, model, minYear, maxPrice, maxMileage, limit }) {
  const reg = normId(region) || "richmond";
  let areaId = clAreaCache.get(reg);
  if (!areaId) {
    const html = await (await fetch(`https://${reg}.craigslist.org/search/cto`, { signal: AbortSignal.timeout(7000), headers: { "User-Agent": BROWSER_UA } })).text();
    areaId = html.match(/areaId["':\s=]+(\d+)/i)?.[1];
    if (areaId) clAreaCache.set(reg, areaId);
  }
  if (!areaId) return [];
  const p = new URLSearchParams({ batch: `${areaId}-0-360-0-0`, cc: "US", lang: "en", max_price: String(maxPrice), min_auto_year: String(minYear), max_auto_miles: String(maxMileage), auto_title_status: "1", purveyor: "owner", query: `${make} ${model}`.trim(), searchPath: "cto" });
  const res = await fetch(`https://sapi.craigslist.org/web/v8/postings/search/full?${p}`, { signal: AbortSignal.timeout(9000), headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } });
  if (!res.ok) return [];
  return parseCraigslistSapiJson(await res.json(), make, model, reg).filter((x) => (!maxPrice || x.asking <= maxPrice) && (!minYear || !x.year || x.year >= minYear)).slice(0, limit);
}

async function scanCraigslistSapi({ region = "richmond", radius = 150, make, model, minYear, maxPrice, maxMileage, limit, enrichDetails = true }) {
  const settled = await Promise.allSettled(expandCraigslistRegions(region, radius).map((reg) => scanCraigslistOneRegion({ region: reg, make, model, minYear, maxPrice, maxMileage, limit: Math.min(6, limit) })));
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
  if (enrichDetails && top.length) {
    await mapLimit(top.slice(0, 6), 4, async (it) => {
      if (!it.url || it.mileage) return;
      try {
        const res = await fetch(it.url, { signal: AbortSignal.timeout(6500), headers: { "User-Agent": BROWSER_UA, Accept: "text/html" } });
        if (!res.ok) return;
        const d = parseCraigslistDetailHtml(await res.text());
        if (d.mileage) it.mileage = d.mileage;
        if (d.title) it.title = d.title;
        if (d.vin) it.vin = d.vin;
      } catch { /* ignore individual post timeout */ }
    });
  }
  return top;
}

export async function scanLiveInventoryApi({
  make, model, zip = "78701", radius = 150, minYear = 2018, maxYear = new Date().getFullYear(),
  maxPrice = 25000, maxMileage = 80000, limit = 15, craigslistRegion = "richmond", env = process.env, offline = false,
}) {
  if (env.MARKETCHECK_API_KEY) {
    const p = new URLSearchParams({ api_key: env.MARKETCHECK_API_KEY, make, model, zip: String(zip), radius: String(radius), year_range: `${minYear}-${maxYear}`, price_range: `1000-${maxPrice}`, miles_range: `0-${maxMileage}`, car_type: "used", rows: String(limit), sort_by: "price", sort_order: "asc" });
    const res = await fetch(`https://mc-api.marketcheck.com/v2/search/car/active?${p}`, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const data = await res.json();
      const items = (data.listings || []).map((l) => ({ year: l.build?.year || "", make: l.build?.make || make, model: l.build?.model || model, trim: l.build?.trim || "", asking: l.price || "", mileage: l.miles || "", vin: l.vin || "", dom: l.dom || "", seller_type: l.inventory_type === "cpo" ? "cpo" : "dealer", seller_name: l.dealer?.name || "", location: [l.dealer?.city, l.dealer?.state].filter(Boolean).join(", "), source: "Marketcheck", url: l.vdp_url || "" }));
      return { ok: true, provider: "marketcheck", totalFound: data.num_found || items.length, items };
    }
  }
  if (env.AUTO_DEV_API_KEY) {
    const p = new URLSearchParams({ make, model, location: String(zip), radius: String(radius), year_min: String(minYear), year_max: String(maxYear), price_max: String(maxPrice), mileage: String(maxMileage), page: "1" });
    const res = await fetch(`https://auto.dev/api/listings?${p}`, { signal: AbortSignal.timeout(12000), headers: { Authorization: `Bearer ${env.AUTO_DEV_API_KEY}` } });
    if (res.ok) {
      const data = await res.json();
      const items = (data.records || []).slice(0, limit).map((l) => ({ year: l.year || "", make: l.make || make, model: l.model || model, trim: l.trim || "", asking: num(l.priceUnformatted ?? l.price), mileage: num(l.mileageUnformatted ?? l.mileage), vin: l.vin || "", dom: l.createdAt ? Math.max(0, Math.round((Date.now() - Date.parse(l.createdAt)) / 86400000)) : "", seller_type: "dealer", seller_name: l.dealerName || "", location: [l.city, l.state].filter(Boolean).join(", "), source: "Auto.dev", url: l.clickoffUrl || "" }));
      return { ok: true, provider: "auto.dev", totalFound: data.totalCount || items.length, items };
    }
  }
  if (!offline && make && model) {
    const [iseeRes, clRes] = await Promise.allSettled([
      scanISeeCars({ make, model, zip, radius, minYear, maxPrice, maxMileage, limit }),
      scanCraigslistSapi({ region: craigslistRegion, radius, make, model, minYear, maxPrice, maxMileage, limit: Math.min(10, limit) }),
    ]);
    const iseeItems = iseeRes.status === "fulfilled" ? iseeRes.value : [], clItems = clRes.status === "fulfilled" ? clRes.value : [];
    const combined = [...iseeItems, ...clItems];
    return { ok: true, provider: [iseeItems.length && "iSeeCars", clItems.length && "Craigslist"].filter(Boolean).join("+") || "iSeeCars+Craigslist", totalFound: combined.length, items: combined };
  }
  return { ok: false, provider: "none", error: "Offline mode or missing make/model.", items: [] };
}

const BAD_TITLES = new Set(["salvage", "flood", "fire", "junk", "rebuilt", "lemon"]);
export function filterQualifyingLeads(leads, { maxOtd = 0, maxMileage = 0, minYear = 0, allowRisky = false, allowOverBudget = false } = {}) {
  return (leads || []).filter((l) =>
    (allowOverBudget || !maxOtd || Number(l.otd || l.asking) <= maxOtd) &&
    (!maxMileage || !Number(l.mileage) || Number(l.mileage) <= maxMileage) &&
    (!minYear || !Number(l.year) || Number(l.year) >= minYear) &&
    (allowRisky || (!l.hasCriticalPitfall && !BAD_TITLES.has(String(l.title || "clean").toLowerCase())))
  );
}
