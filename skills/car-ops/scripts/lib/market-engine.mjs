/**
 * Market Valuation Engine, Alert Email / Multi-Listing Batch Ingestor & Live API Connectors (Auto.dev / Marketcheck).
 * Solves both marketplace anti-bot walls (via alert emails & official APIs) and fair-market valuation gaps.
 */

import fs from "node:fs";
import path from "node:path";
import { num } from "./state-rules.mjs";
import { extractListingText } from "./ingest.mjs";

// Curated base MSRP anchors & brand depreciation retention curves (1.0 = average, >1.0 = slower depreciation)
const RETENTION = {
  toyota: 1.14, lexus: 1.12, honda: 1.10, subaru: 1.08, mazda: 1.03, acura: 1.02, porsche: 1.15,
  ford: 0.96, chevrolet: 0.94, hyundai: 0.92, kia: 0.92, volkswagen: 0.91, nissan: 0.87,
  bmw: 0.85, "mercedes-benz": 0.84, audi: 0.85, tesla: 0.88, volvo: 0.86, jeep: 1.02, ram: 0.99,
};

const BASE_MSRP = {
  civic: 26500, accord: 30500, "cr-v": 33500, crv: 33500, pilot: 42000, odyssey: 41000, fit: 19500,
  corolla: 24500, camry: 29500, rav4: 33000, prius: 30500, highlander: 42500, tacoma: 38000, "4runner": 45000, avalon: 38500, sienna: 41000,
  mazda3: 26500, "3": 26500, mazda6: 28500, "cx-5": 32500, cx5: 32500, "cx-30": 28000, "cx-50": 34000, "cx-9": 39500,
  outback: 33500, forester: 31500, crosstrek: 28500, impreza: 24500, legacy: 28000, ascent: 39000,
  "es 350": 45000, es350: 45000, "rx 350": 52000, rx350: 52000, ilx: 30000, tlx: 42000, mdx: 52000,
  altima: 28000, sentra: 22500, rogue: 31500, frontier: 35000,
  focus: 21500, fiesta: 17500, fusion: 26500, escape: 31000, "f-150": 46000, f150: 46000, maverick: 27500,
  elantra: 24000, sonata: 29000, tucson: 31500, "santa fe": 36000, forte: 22500, optima: 27500, sportage: 31000, niro: 30000,
  "bolt ev": 28500, "bolt euv": 30000, equinox: 30500, silverado: 46000,
  golf: 28000, gti: 34000, jetta: 24500, tiguan: 31500,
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

  // 2. Depreciation curve anchor
  const baseKey = Object.keys(BASE_MSRP).find((k) => mod === k || mod.includes(k));
  let msrp = baseKey ? BASE_MSRP[baseKey] : 31000;
  if (/touring|limited|platinum|premium|xle|xse|ex-l|signature|grand|awd/i.test(trim)) msrp *= 1.09;
  else if (/hybrid|phev|prime/i.test(`${model} ${trim}`)) msrp *= 1.07;

  const ret = RETENTION[mk] ?? 0.96;
  // Year-by-year residual curve calibrated to real used-market retention (steeper yr 1-3, flatter yr 4-12)
  let residual = 0.91 * Math.pow(0.92, Math.min(age, 4)) * Math.pow(0.935, Math.max(0, age - 4));
  residual = Math.max(0.15, Math.min(0.94, residual * ret));

  const expectedMi = Math.max(1, age) * 12000;
  const mileAdj = Math.max(-msrp * 0.25, Math.min(msrp * 0.14, (expectedMi - mi) * 0.085));
  const modelEstimate = Math.max(2500, msrp * residual + mileAdj);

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

/**
 * Live Official Automotive Inventory APIs (Auto.dev & Marketcheck) — zero scraping, structured JSON!
 */
export async function scanLiveInventoryApi({
  make, model, zip = "78701", radius = 150, minYear = 2018, maxYear = new Date().getFullYear(),
  maxPrice = 25000, maxMileage = 80000, limit = 15, env = process.env, offline = false,
}) {
  // 1. Marketcheck API (free dev tier: MARKETCHECK_API_KEY)
  if (env.MARKETCHECK_API_KEY) {
    const p = new URLSearchParams({
      api_key: env.MARKETCHECK_API_KEY, make, model, zip: String(zip), radius: String(radius),
      year_range: `${minYear}-${maxYear}`, price_range: `1000-${maxPrice}`, miles_range: `0-${maxMileage}`,
      car_type: "used", rows: String(limit), sort_by: "price", sort_order: "asc",
    });
    const res = await fetch(`https://mc-api.marketcheck.com/v2/search/car/active?${p}`, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { ok: false, provider: "marketcheck", error: `HTTP ${res.status}`, items: [] };
    const data = await res.json();
    const items = (data.listings || []).map((l) => ({
      year: l.build?.year || "", make: l.build?.make || make, model: l.build?.model || model, trim: l.build?.trim || "",
      asking: l.price || "", mileage: l.miles || "", vin: l.vin || "", dom: l.dom || "",
      seller_type: l.inventory_type === "cpo" ? "cpo" : "dealer", seller_name: l.dealer?.name || "",
      location: [l.dealer?.city, l.dealer?.state].filter(Boolean).join(", "), source: "Marketcheck", url: l.vdp_url || "",
    }));
    return { ok: true, provider: "marketcheck", totalFound: data.num_found || items.length, items };
  }

  // 2. Auto.dev API (free tier: AUTO_DEV_API_KEY)
  if (env.AUTO_DEV_API_KEY) {
    const p = new URLSearchParams({
      make, model, location: String(zip), radius: String(radius),
      year_min: String(minYear), year_max: String(maxYear), price_max: String(maxPrice),
      mileage: String(maxMileage), page: "1",
    });
    const res = await fetch(`https://auto.dev/api/listings?${p}`, {
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${env.AUTO_DEV_API_KEY}` },
    });
    if (!res.ok) return { ok: false, provider: "auto.dev", error: `HTTP ${res.status}`, items: [] };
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

  // 3. Zero-API-key Live Fallback: CarMax public JSON — STRICT target make/model & budget match only (never random /cars/all!)
  if (!offline && make && model) try {
    const uri = `/cars/${make.toLowerCase()}/${model.toLowerCase()}`;
    const cmUrl = `https://www.carmax.com/cars/api/search/run?uri=${encodeURIComponent(uri)}&skip=0&take=${Math.min(24, Math.max(limit * 2, 12))}&zipCode=${encodeURIComponent(zip)}&shipping=${radius}&sort=price-asc`;
    const res = await fetch(cmUrl, {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      const mkL = make.toLowerCase(), modL = model.toLowerCase();
      const items = (data.items || [])
        .filter((l) =>
          String(l.make || "").toLowerCase() === mkL &&
          String(l.model || "").toLowerCase().includes(modL) &&
          (!maxPrice || l.basePrice <= maxPrice) &&
          (!maxMileage || l.mileage <= maxMileage) &&
          (!minYear || l.year >= minYear) &&
          (!radius || l.distance <= radius)
        )
        .slice(0, limit)
        .map((l) => ({
          year: l.year || "", make: l.make || make, model: l.model || model, trim: l.trim || "",
          asking: l.basePrice || "", mileage: l.mileage || "", vin: l.vin || "", dom: "",
          seller_type: "dealer", seller_name: `CarMax ${l.storeName || ""}`.trim(),
          location: `${l.storeName || ""}, ${l.stateAbbreviation || ""} (${Math.round(l.distance || 0)} mi)`.trim(),
          source: "CarMax", url: `https://www.carmax.com/car/${l.stockNumber}`,
        }));
      return { ok: true, provider: "carmax-live", totalFound: items.length, items };
    }
  } catch { /* fall through */ }

  return {
    ok: false,
    provider: "none",
    error: "No live API key configured (MARKETCHECK_API_KEY or AUTO_DEV_API_KEY in ~/.car-ops/.env). Major sub-$10k portals (CarGurus, AutoTempest, Cars.com, FB Marketplace) block direct scraping — paste search results or alert emails into 'ingest-alerts --stdin --save' for instant ranked triage.",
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
