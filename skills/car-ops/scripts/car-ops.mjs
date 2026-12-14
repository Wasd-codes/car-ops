#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { getStateRule, isRustBeltLocation, num, money, money2, loanPmt } from "./lib/state-rules.mjs";
import { checkModelIntelligence } from "./lib/reliability-db.mjs";
import { buildSearchUrls, scanCraigslistRss, parseCraigslistRss } from "./lib/portals.mjs";
import { extractListingText, extractFromJsonLd, detectTrimAndSpecFraud, fetchListingUrl } from "./lib/ingest.mjs";
import { auditDealerQuote, draftOutreach } from "./lib/quote-audit.mjs";
import { renderCliDashboard, generateHtmlDashboard } from "./lib/dashboard.mjs";
import { estimateFairMarket, estimateOwnershipCosts, parseAlertEmailOrBatch, scanLiveInventoryApi, filterQualifyingLeads, parseISeeCarsHtml, parseCraigslistSapiJson, parseCraigslistDetailHtml, expandCraigslistRegions, loadEnvFile } from "./lib/market-engine.mjs";

export {
  getStateRule, isRustBeltLocation, checkModelIntelligence, buildSearchUrls, parseCraigslistRss,
  extractListingText, extractFromJsonLd, detectTrimAndSpecFraud, auditDealerQuote, draftOutreach,
  renderCliDashboard, generateHtmlDashboard, estimateFairMarket, estimateOwnershipCosts, parseAlertEmailOrBatch, scanLiveInventoryApi, filterQualifyingLeads, parseISeeCarsHtml, parseCraigslistSapiJson, parseCraigslistDetailHtml, expandCraigslistRegions, loadEnvFile,
};

const __filename = fileURLToPath(import.meta.url);
const SKILL_DIR = path.resolve(path.dirname(__filename), "..");
const TEMPLATES_DIR = path.join(SKILL_DIR, "templates");

export const VALID_STATUSES = ["discovered", "vetted", "contacted", "otd_received", "inspected", "negotiating", "purchased", "passed", "sold"];
const DEALS_H = ["id", "added_at", "updated_at", "status", "grade", "score", "year", "make", "model", "trim", "asking", "market", "otd", "mileage", "vin", "title", "accidents", "owners", "dom", "seller_type", "seller_name", "location", "source", "url", "notes"];
const HIST_H = ["timestamp", "id", "vin", "old_price", "new_price", "delta", "delta_pct", "note"];
const GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C", "D+", "D", "F"];
const CLOSED = new Set(["passed", "sold", "purchased"]);

export function parseArgs(argv) {
  const positionals = [], flags = {};
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith("--")) {
      const eq = t.indexOf("=");
      if (eq !== -1) flags[t.slice(2, eq)] = t.slice(eq + 1);
      else flags[t.slice(2)] = argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    } else if (t.startsWith("-") && t.length === 2) {
      flags[t[1]] = argv[i + 1] !== undefined && !argv[i + 1].startsWith("-") ? argv[++i] : true;
    } else positionals.push(t);
  }
  return { positionals, flags };
}

const camelFlags = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cleanTsv = (v) => (v == null ? "" : String(v).replace(/[\t\r\n]+/g, " ").trim());
const today = () => new Date().toISOString().slice(0, 10);
const die = (msg) => { console.error(msg); process.exit(1); };
const emit = (flags, obj, fn) => (flags.json ? console.log(JSON.stringify(obj, null, 2)) : fn(obj));

function writeAtomic(p, content) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  try { fs.renameSync(tmp, p); } catch { fs.copyFileSync(tmp, p); try { fs.unlinkSync(tmp); } catch {} }
}

export function resolveDataDir(explicit) {
  if (explicit) return path.resolve(String(explicit));
  if (process.env.CAR_OPS_HOME) return path.resolve(process.env.CAR_OPS_HOME);
  const local = path.resolve(process.cwd(), "car-ops-data");
  return fs.existsSync(path.join(local, "buyer-profile.yml")) || fs.existsSync(path.join(local, "data", "deals.tsv")) ? local : path.join(os.homedir(), ".car-ops");
}

function renderTable(headers, rows) {
  const w = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length)));
  const row = (c) => "| " + c.map((x, i) => String(x ?? "").padEnd(w[i])).join(" | ") + " |";
  return [row(headers), "|-" + w.map((n) => "-".repeat(n)).join("-|-") + "-|", ...rows.map(row)].join("\n");
}

function parseScalar(raw) {
  const s = raw.trim();
  if (!s || s === "null" || s === "~") return null;
  if (s === "true" || s === "false") return s === "true";
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'")) return s.slice(1, -1);
  if (s[0] === "[" && s.at(-1) === "]") {
    const inner = s.slice(1, -1).trim();
    return inner ? (inner.match(/(?:"[^"]*"|'[^']*'|[^,])+/g) || []).map(parseScalar) : [];
  }
  return s;
}

export function parseSimpleYaml(text) {
  const scan = (s, stop) => {
    let q = null;
    for (let i = 0; i < s.length; i++) {
      if (q) { if (s[i] === q && s[i - 1] !== "\\") q = null; }
      else if (s[i] === '"' || s[i] === "'") q = s[i];
      else if (stop(s, i)) return i;
    }
    return -1;
  };
  const lines = text.replace(/\r\n/g, "\n").split("\n")
    .map((l) => { const c = scan(l, (s, i) => s[i] === "#" && (i === 0 || /\s/.test(s[i - 1]))); return c === -1 ? l : l.slice(0, c); })
    .filter((l) => l.trim()).map((l) => ({ ind: l.match(/^ */)[0].length, t: l.trim() }));
  const col = (s) => scan(s, (str, i) => str[i] === ":" && (i === str.length - 1 || str[i + 1] === " "));
  let i = 0;
  const blk = (min) => (i >= lines.length || lines[i].ind < min ? {} : lines[i].t.startsWith("- ") ? list(lines[i].ind) : map(lines[i].ind));
  const val = (v, ind) => (v !== "" ? parseScalar(v) : i < lines.length && lines[i].ind > ind ? blk(lines[i].ind) : null);
  const list = (ind) => {
    const a = [];
    while (i < lines.length && lines[i].ind === ind && lines[i].t.startsWith("- ")) {
      const rest = lines[i++].t.slice(2).trim(), c = col(rest);
      if (c === -1) { a.push(parseScalar(rest)); continue; }
      const o = { [rest.slice(0, c).trim()]: val(rest.slice(c + 1).trim(), ind) };
      while (i < lines.length && lines[i].ind > ind) {
        const s = lines[i++], sc = col(s.t);
        if (sc !== -1) o[s.t.slice(0, sc).trim()] = val(s.t.slice(sc + 1).trim(), s.ind);
      }
      a.push(o);
    }
    return a;
  };
  const map = (ind) => {
    const o = {};
    while (i < lines.length && lines[i].ind >= ind) {
      if (lines[i].ind > ind) { i++; continue; }
      if (lines[i].t.startsWith("- ")) break;
      const l = lines[i++], c = col(l.t);
      if (c !== -1) o[l.t.slice(0, c).trim()] = val(l.t.slice(c + 1).trim(), ind);
    }
    return o;
  };
  return blk(0);
}

const loadYaml = (p) => (fs.existsSync(p) ? parseSimpleYaml(fs.readFileSync(p, "utf8")) : null);

const VIN_MAP = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const VIN_W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export function validateVinCheckDigit(raw) {
  const vin = String(raw || "").trim().toUpperCase();
  if (vin.length !== 17 || /[IOQ]/.test(vin) || !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))
    return { vin, validFormat: false, validCheckDigit: false, expectedCheckDigit: null, actualCheckDigit: vin[8] || null, reason: vin.length !== 17 ? `Expected 17 chars, got ${vin.length}` : "Disallowed VIN chars (I/O/Q/symbols)" };
  const sum = [...vin].reduce((a, ch, i) => a + (/\d/.test(ch) ? Number(ch) : VIN_MAP[ch]) * VIN_W[i], 0);
  const exp = sum % 11 === 10 ? "X" : String(sum % 11), ok = exp === vin[8];
  return { vin, validFormat: true, validCheckDigit: ok, expectedCheckDigit: exp, actualCheckDigit: vin[8], reason: ok ? "Valid ISO 3779 / DOT check digit" : `Mismatch: expected '${exp}', got '${vin[8]}'` };
}

const fetchJson = async (url, ms = 12000) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "User-Agent": "car-ops-cli/2.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export async function auditVin(rawVin, { offline = false, mileage = 0 } = {}) {
  const validation = validateVinCheckDigit(rawVin), vin = validation.vin;
  const out = {
    vin, validation, decoded: null, modelIntelligence: null, recalls: [], complaintsSummary: null, warnings: [],
    verificationLinks: { nhtsaRecallByVin: `https://www.nhtsa.gov/recalls?vin=${encodeURIComponent(vin)}`, nicbVinCheck: "https://www.nicb.org/vincheck", googleAuctionSearch: `https://www.google.com/search?q=${encodeURIComponent(`"${vin}"`)}` },
  };
  if (!validation.validFormat || offline) { out.warnings.push(!validation.validFormat ? validation.reason : "Offline mode"); return out; }
  if (!validation.validCheckDigit) out.warnings.push(validation.reason);

  try {
    const r = (await fetchJson(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`))?.Results?.[0];
    if (!r) return out;
    const d = (out.decoded = {
      year: r.ModelYear || "", make: r.Make || "", model: r.Model || "", trim: [r.Trim, r.Trim2, r.Series].filter(Boolean).join(" / "),
      bodyClass: r.BodyClass || "", vehicleType: r.VehicleType || "", driveType: r.DriveType || "",
      transmission: [r.TransmissionStyle, r.TransmissionSpeeds && `${r.TransmissionSpeeds}-Speed`].filter(Boolean).join(" "),
      engine: [r.DisplacementL && `${Number(r.DisplacementL).toFixed(1)}L`, r.EngineCylinders && `${r.EngineCylinders}-Cyl`, r.EngineModel, r.FuelTypePrimary, r.ElectrificationLevel].filter(Boolean).join(" "),
      plant: [r.PlantCity, r.PlantState, r.PlantCountry].filter(Boolean).join(", "),
      safety: { abs: r.ABS || "", backupCamera: r.RearVisibilitySystem || "", blindSpot: r.BlindSpotMon || "", forwardCollision: r.ForwardCollisionWarning || "", laneKeep: r.LaneKeepSystem || "", adaptiveCruise: r.AdaptiveCruiseControl || "" },
    });
    if (d.make && d.model) out.modelIntelligence = checkModelIntelligence({ make: d.make, model: d.model, year: d.year, mileage, engine: d.engine });
    if (d.make && d.model && d.year) {
      const q = `make=${encodeURIComponent(d.make)}&model=${encodeURIComponent(d.model)}&modelYear=${encodeURIComponent(d.year)}`;
      const [rec, cmp] = await Promise.allSettled([fetchJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${q}`), fetchJson(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${q}`)]);
      if (rec.status === "fulfilled" && Array.isArray(rec.value?.results))
        out.recalls = rec.value.results.map((x) => ({ campaign: x.NHTSACampaignNumber || "", date: x.ReportReceivedDate || "", component: x.Component || "", summary: x.Summary || "", remedy: x.Remedy || "", parkIt: Boolean(x.parkIt), parkOutside: Boolean(x.parkOutSide) }));
      if (cmp.status === "fulfilled" && Array.isArray(cmp.value?.results)) {
        const rows = cmp.value.results, byC = new Map(); let crashes = 0, fires = 0;
        for (const c of rows) { const k = (c.components || "UNKNOWN").split(":")[0].trim(); byC.set(k, (byC.get(k) || 0) + 1); if (c.crash) crashes++; if (c.fire) fires++; }
        out.complaintsSummary = { total: rows.length, crashes, fires, topComponents: [...byC.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([component, count]) => ({ component, count })) };
      }
    }
  } catch (err) { out.warnings.push(`NHTSA failed: ${err.message}`); }
  return out;
}

export function calculateOtd(o = {}) {
  const sr = getStateRule(o.state);
  const taxRate = o.taxRate !== undefined && o.taxRate !== "" ? num(o.taxRate) : (sr?.baseTaxPct ?? 0);
  const docFee = o.docFee !== undefined && o.docFee !== "" ? num(o.docFee) : (sr?.typicalDocFee ?? 0);
  const titleReg = o.titleReg !== undefined && o.titleReg !== "" ? num(o.titleReg) : (sr?.estTitleReg ?? 0);
  const addons = num(o.addons), tradeIn = num(o.tradeIn), down = num(o.down), apr = num(o.apr), term = Math.max(0, Math.round(num(o.term)));
  const tradeTaxCredit = o.tradeTaxCredit !== undefined ? Boolean(o.tradeTaxCredit) : Boolean(sr?.tradeTaxCredit);
  let price = num(o.price);
  if (o.reverseOtd != null && o.reverseOtd !== false) {
    const t = taxRate / 100;
    price = Math.max(0, Math.floor((num(o.reverseOtd) - titleReg - (docFee + addons) * (1 + t) + (tradeTaxCredit ? tradeIn : 0) * t) / (1 + t)));
  }
  const preTax = price + docFee + addons, taxableBase = Math.max(0, preTax - (tradeTaxCredit ? tradeIn : 0));
  let salesTax = +(taxableBase * (taxRate / 100)).toFixed(2);
  if (sr?.code === "SC" && salesTax > 500) salesTax = 500;
  const otdTotal = +(preTax + salesTax + titleReg).toFixed(2), amountFinanced = Math.max(0, +(otdTotal - tradeIn - down).toFixed(2));
  const monthlyPayment = loanPmt(amountFinanced, apr, term);
  const totalInterest = monthlyPayment > 0 ? Math.max(0, +(monthlyPayment * term - amountFinanced).toFixed(2)) : 0;
  return { state: sr?.code || null, price, docFee, addons, taxRate, tradeIn, tradeTaxCredit, taxableBase, salesTax, titleReg, otdTotal, down, amountFinanced, apr, term, monthlyPayment, totalInterest, totalFinancedCost: +(otdTotal + totalInterest).toFixed(2) };
}

export function calculateTco(o = {}) {
  const purchaseOtd = num(o.price), mpg = Math.max(1, num(o.mpg, 28)), milesPerYear = num(o.milesPerYear, 12000), gasPrice = num(o.gasPrice, 3.5);
  const insuranceYr = num(o.insuranceYr, 1500), maintYr = num(o.maintYr, 900), years = Math.max(1, num(o.years, 5)), interestTotal = num(o.interestTotal);
  const resalePct = o.resalePct !== undefined ? clamp(num(o.resalePct), 0, 95) : clamp(100 - years * 10.5, 20, 85);
  const totalMiles = milesPerYear * years, fuelTotal = +((totalMiles / mpg) * gasPrice).toFixed(2), insuranceTotal = +(insuranceYr * years).toFixed(2), maintTotal = +(maintYr * years).toFixed(2);
  const estResaleValue = +(purchaseOtd * (resalePct / 100)).toFixed(2), netDepreciation = +(purchaseOtd - estResaleValue).toFixed(2);
  const netTco = +(netDepreciation + fuelTotal + insuranceTotal + maintTotal + interestTotal).toFixed(2);
  return { purchaseOtd, years, milesPerYear, totalMiles, mpg, gasPrice, fuelTotal, insuranceTotal, maintTotal, interestTotal, resalePct, estResaleValue, netDepreciation, grossOutflow: +(purchaseOtd + fuelTotal + insuranceTotal + maintTotal + interestTotal).toFixed(2), netTco, monthlyTrueCost: +(netTco / (years * 12)).toFixed(2), costPerMile: totalMiles > 0 ? +(netTco / totalMiles).toFixed(3) : 0 };
}

export const gradeFromScore = (s) => (s >= 92 ? "A+" : s >= 86 ? "A" : s >= 82 ? "A-" : s >= 78 ? "B+" : s >= 73 ? "B" : s >= 68 ? "B-" : s >= 60 ? "C" : s >= 55 ? "D+" : s >= 50 ? "D" : "F");

export function calculateDealScore(o = {}) {
  const asking = num(o.asking ?? o.price), market = num(o.market, asking), mileage = num(o.mileage), nowYr = new Date().getFullYear(), year = num(o.year, nowYr - 4);
  const age = Math.max(1, nowYr - year);
  const title = String(o.title || "clean").toLowerCase(), acc = Math.max(0, num(o.accidents)), own = Math.max(1, num(o.owners, 1)), rec = Math.max(0, num(o.recalls)), dom = Math.max(0, num(o.dom, 20));
  const ownership = o.ownership || (o.make && o.model ? estimateOwnershipCosts({ make: o.make, model: o.model, year, mileage, price: asking, trim: o.trim || "", state: o.state || "", title, driverAge: o.driverAge, drivingRecord: o.drivingRecord, coverage: o.coverage, modelIntel: o.modelIntel }) : null);
  const deferredMaint = ownership ? ownership.deferredMaint : num(o.deferredMaint);
  const effectiveAsking = asking + deferredMaint * 0.6;
  const disc = market > 0 ? ((market - effectiveAsking) / market) * 100 : 0;
  const interp = (v, pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [[x1, y1], [x2, y2]] = [pts[i], pts[i + 1]];
      if ((x1 <= x2 && v <= x1) || (x1 > x2 && v >= x1)) return y1;
      if ((x1 <= x2 && v <= x2) || (x1 > x2 && v >= x2)) return y1 + ((v - x1) / (x2 - x1)) * (y2 - y1);
    }
    return pts.at(-1)[1];
  };
  const priceR = interp(disc, [[12, 5], [6, 4.2], [0, 3.2], [-5, 2.2], [-12, 1]]);
  let histR = clamp(5 - (title !== "clean" ? 3 : 0) - (acc === 1 ? 1 : acc >= 2 ? 2.2 : 0) - (o.structuralAccident ? 1.5 : 0) - (own === 2 ? 0.3 : own === 3 ? 0.8 : own >= 4 ? 1.4 : 0), 1, 5);
  if (o.historyUnverified) histR = Math.min(histR, 3.2);
  const expectedMiles = Math.min(age, 12) * 12000 + Math.max(0, age - 12) * 8000;
  const relMileR = mileage > 0 ? interp(mileage / expectedMiles, [[0.75, 5], [1, 3.8], [1.35, 2.2], [1.75, 1]]) : 2.5;
  const absMileCap = mileage > 0 ? interp(mileage, [[50000, 5], [85000, 4.3], [110000, 3.6], [135000, 2.8], [160000, 2.1], [190000, 1.4], [225000, 1]]) : 2.5;
  const mileR = Math.min(relMileR, absMileCap);
  const relR = clamp(clamp(num(o.reliability, 3.5), 1, 5) - (rec >= 3 ? 0.8 : rec * 0.3), 1, 5);
  const recR = clamp(num(o.records, 2.8), 1, 5);
  const maintR = ownership ? clamp(ownership.maintRating * 0.72 + recR * 0.28, 1, 5) : recR;
  const insTcoR = o.tcoScore !== undefined ? clamp(num(o.tcoScore), 1, 5) : (ownership ? ownership.runningRating : 3.2);
  const domR = interp(dom, [[60, 5], [30, 4], [14, 3.2], [0, 2.5]]);

  const dimensions = [
    ["priceVsMarket", "Eff. Price vs Mkt", 22, priceR], ["history", "Title/Acc/Owners", 14, histR], ["mileageForAge", "Mileage (Age+Abs)", 14, mileR],
    ["reliability", "Reliability/Recalls", 12, relR], ["maintRisk", "Maint & Records", 10, maintR], ["insuranceTco", "Insurance & Fuel", 10, insTcoR],
    ["feeTransparency", "Fee Transparency", 6, clamp(num(o.fees, 3), 1, 5)], ["buyerFit", "Profile/Trim Fit", 5, clamp(num(o.fit, 3.5), 1, 5)],
    ["rustLocation", "Location/Rust", 4, clamp(num(o.rustRisk, 3.5), 1, 5)], ["domLeverage", "DOM Leverage", 3, domR],
  ].map(([key, label, weight, r]) => ({ key, label, weight, rating: +r.toFixed(2), points: +((r / 5) * weight).toFixed(2) }));

  const rawScore = +dimensions.reduce((a, d) => a + d.points, 0).toFixed(2);
  let score = Math.round(rawScore);
  const penalties = [];
  if (o.missingVin) { score = Math.max(0, score - 8); penalties.push("-8 pts: Missing VIN"); }
  if (!o.allowRebuilt && ["salvage", "flood", "fire", "junk", "odometer"].includes(title) && score > 39) { score = 39; penalties.push(`Hard cap 39 (F): '${title}' title`); }
  else if (!o.allowRebuilt && ["rebuilt", "lemon", "buyback"].includes(title) && score > 64) { score = 64; penalties.push(`Hard cap 64: '${title}' title`); }
  if (o.structuralAccident && score > 69) { score = 69; penalties.push("Hard cap 69: Structural accident"); }
  if (o.modelIntel?.pitfalls?.some((p) => p.severity === "critical") && score > 58) { score = 58; penalties.push("Hard cap 58 (D+): Critical powertrain defect"); }
  if (mileage >= 180000 && score > 72) { score = 72; penalties.push("Hard cap 72 (B-): High mileage (>=180k mi)"); }
  else if (mileage >= 150000 && score > 79) { score = 79; penalties.push("Hard cap 79 (B+): Elevated mileage (>=150k mi)"); }
  if (o.historyUnverified && score > 84) { score = 84; penalties.push("Soft cap 84 (A-): Unverified Carfax/PPI"); }

  const grade = gradeFromScore(score);
  const verdict = grade[0] === "A" ? "Strong buy — verify VIN, request OTD & book PPI." : grade[0] === "B" ? "Solid/fair deal — negotiate fees or cross-shop." : "Weak value or major red flags — pass unless deeply discounted.";
  return { score, rawScore, grade, verdict, effectiveAsking: Math.round(effectiveAsking), marketDelta: +(market - effectiveAsking).toFixed(2), discountPct: +disc.toFixed(2), expectedMiles, ownership, dimensions, penalties };
}

const dealsFile = (d) => path.join(d, "data", "deals.tsv");
const histFile = (d) => path.join(d, "data", "price-history.tsv");

function readTsv(p, headers) {
  if (!fs.existsSync(p)) return [];
  const lines = fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n").trim().split("\n");
  if (lines.length <= 1) return [];
  const fh = lines[0].split("\t");
  return lines.slice(1).filter((l) => l.trim()).map((l) => {
    const c = l.split("\t");
    return Object.fromEntries(headers.map((h) => [h, fh.indexOf(h) !== -1 ? (c[fh.indexOf(h)] ?? "") : ""]));
  });
}

const writeTsv = (p, h, rows) => writeAtomic(p, [h.join("\t"), ...rows.map((r) => h.map((k) => cleanTsv(r[k])).join("\t"))].join("\n") + "\n");

export function initWorkspace(dataDir, { force = false } = {}) {
  const created = [], skipped = [];
  for (const sub of ["", "data", "reports", "outreach"]) fs.mkdirSync(path.join(dataDir, sub), { recursive: true });
  for (const [s, d] of [["buyer-profile.example.yml", "buyer-profile.yml"], ["sources.example.yml", "sources.yml"]]) {
    const src = path.join(TEMPLATES_DIR, s), dst = path.join(dataDir, d);
    if ((force || !fs.existsSync(dst)) && fs.existsSync(src)) { fs.copyFileSync(src, dst); created.push(dst); } else skipped.push(dst);
  }
  for (const [p, h] of [[dealsFile(dataDir), DEALS_H], [histFile(dataDir), HIST_H]]) {
    if (force || !fs.existsSync(p)) { writeTsv(p, h, []); created.push(p); } else skipped.push(p);
  }
  return { dataDir, created, skipped };
}

const patchRow = (row, src, skipEmpty = false) => {
  for (const k of DEALS_H) if (k !== "id" && k !== "added_at" && src[k] != null && (!skipEmpty || src[k] !== "")) row[k] = cleanTsv(src[k]);
  if (src.price !== undefined) row.asking = cleanTsv(src.price);
  row.updated_at = today();
};

export function addOrUpsertDeal(dataDir, e, { allowDuplicate = false } = {}) {
  initWorkspace(dataDir);
  const dp = dealsFile(dataDir), rows = readTsv(dp, DEALS_H);
  const vin = (e.vin || "").trim().toUpperCase(), url = (e.url || "").trim();
  const hit = !allowDuplicate && rows.find((r) => (vin && r.vin.toUpperCase() === vin) || (url && r.url === url));
  if (hit) { patchRow(hit, e, true); if (vin) hit.vin = vin; writeTsv(dp, DEALS_H, rows); return { action: "updated", row: hit }; }
  const maxId = rows.reduce((m, r) => Math.max(m, Number(/^CAR-(\d+)$/i.exec(r.id)?.[1] || 0)), 0);
  const row = Object.assign(Object.fromEntries(DEALS_H.map((k) => [k, cleanTsv(e[k])])), {
    id: `CAR-${String(maxId + 1).padStart(3, "0")}`, added_at: today(), updated_at: today(),
    status: VALID_STATUSES.includes(e.status) ? e.status : "discovered",
    asking: cleanTsv(e.asking ?? e.price), seller_type: cleanTsv(e.seller_type ?? e.seller), vin, url, title: cleanTsv(e.title || "clean"),
  });
  rows.push(row); writeTsv(dp, DEALS_H, rows);
  return { action: "added", row };
}

export function updateDeal(dataDir, id, patch) {
  const dp = dealsFile(dataDir), rows = readTsv(dp, DEALS_H), row = rows.find((r) => r.id.toUpperCase() === String(id).toUpperCase());
  if (!row) throw new Error(`Vehicle ID '${id}' not found`);
  if (patch.status && !VALID_STATUSES.includes(patch.status)) throw new Error(`Invalid status '${patch.status}'`);
  patchRow(row, patch); writeTsv(dp, DEALS_H, rows);
  return row;
}

export function recordPriceDrop(dataDir, id, newPrice, note = "") {
  const dp = dealsFile(dataDir), rows = readTsv(dp, DEALS_H), row = rows.find((r) => r.id.toUpperCase() === String(id).toUpperCase());
  if (!row) throw new Error(`Vehicle ID '${id}' not found`);
  const oldP = num(row.asking), newP = num(newPrice), delta = +(newP - oldP).toFixed(2);
  patchRow(row, { asking: newP }); writeTsv(dp, DEALS_H, rows);
  const hp = histFile(dataDir), hist = readTsv(hp, HIST_H);
  const event = { timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), id: row.id, vin: row.vin, old_price: String(oldP), new_price: String(newP), delta: String(delta), delta_pct: String(oldP > 0 ? +((delta / oldP) * 100).toFixed(2) : 0), note: cleanTsv(note) };
  hist.push(event); writeTsv(hp, HIST_H, hist);
  return { row, event };
}

const ctx = (f) => {
  const d = resolveDataDir(f.dir);
  return { d, prof: loadYaml(f.profile || path.join(d, "buyer-profile.yml")), src: loadYaml(f.sources || path.join(d, "sources.yml")), rows: () => readTsv(dealsFile(d), DEALS_H), drops: () => readTsv(histFile(d), HIST_H) };
};
const byId = (rows, id, u) => rows.find((r) => r.id.toUpperCase() === String(id || "").toUpperCase()) || die(u);
const profOtd = (prof, price, extra = {}) => calculateOtd({ state: prof?.buyer?.state || "", price, taxRate: prof?.buyer?.sales_tax_rate_pct, docFee: prof?.buyer?.est_doc_fee_cap, titleReg: prof?.buyer?.est_title_reg_fee, ...extra });
const profOwn = (prof, extra = {}) => ({ state: prof?.buyer?.state || "", milesPerYear: prof?.ownership?.miles_per_year || 12000, gasPrice: prof?.ownership?.gas_price_per_gal || 3.5, driverAge: prof?.ownership?.driver_age_bracket || "25_35", drivingRecord: prof?.ownership?.driving_record || "clean", coverage: prof?.ownership?.insurance_coverage || "full", ...extra });
const targetsOf = (f, p) => (f.make && f.model ? [{ make: f.make, model: f.model, min_year: num(f["min-year"], p?.criteria?.min_year || 2018), max_year: num(f["max-year"], p?.criteria?.max_year || new Date().getFullYear()), max_price: num(f["max-price"], p?.budget?.max_otd || 25000), max_mileage: num(f["max-miles"], p?.criteria?.max_mileage || 80000) }] : p?.targets?.length ? p.targets : die("No targets. Run 'init' or pass --make & --model."));

const COMMANDS = {
  async doctor(_, f) {
    const { d } = ctx(f), h = os.homedir(), env = loadEnvFile(d);
    const skillPaths = [["Claude Code", ".claude"], ["Gemini CLI", ".gemini"], ["Agent Skills", ".agents"]].map(([agent, x]) => { const p = path.join(h, x, "skills", "car-ops"); return { agent, path: p, installed: fs.existsSync(path.join(p, "SKILL.md")) }; });
    let nhtsaReachable = "not tested (--online)";
    if (f.online) try { await fetchJson("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/1HGCM82633A004352?format=json", 6000); nhtsaReachable = "OK"; } catch (e) { nhtsaReachable = `FAILED (${e.message})`; }
    const liveApis = { marketcheck: Boolean(env.MARKETCHECK_API_KEY), autoDev: Boolean(env.AUTO_DEV_API_KEY) };
    const info = { version: "2.3.0", os: `${process.platform} (${os.release()})`, node: process.version, skillDir: SKILL_DIR, dataDir: d, profileExists: fs.existsSync(path.join(d, "buyer-profile.yml")), dealsLedgerExists: fs.existsSync(dealsFile(d)), skillPaths, liveApis, nhtsaReachable };
    emit(f, info, () => console.log(`Car-Ops Doctor (v2.3.0) | ${info.os} | Node ${info.node} | NHTSA: ${nhtsaReachable}\nLive APIs: Marketcheck=${liveApis.marketcheck ? "SET" : "unset"}, Auto.dev=${liveApis.autoDev ? "SET" : "unset"}\n` + skillPaths.map((s) => `  [${s.installed ? "OK" : "--"}] ${s.agent}: ${s.path}`).join("\n")));
  },
  init(_, f) { const r = initWorkspace(resolveDataDir(f.dir), { force: Boolean(f.force) }); emit(f, r, () => console.log(`Ready: ${r.dataDir} (+${r.created.length}, =${r.skipped.length})`)); },
  state(pos, f) { const r = getStateRule(pos[0] || f.state) || die("Usage: state <ST>"); emit(f, r, () => console.log(`${r.name} (${r.code}): Tax ${r.baseTaxPct}% | Doc Cap ${r.docFeeCap ?? "UNCAPPED"} | TradeCredit ${r.tradeTaxCredit} | Reg ${money(r.estTitleReg)} | Rust ${r.rustBelt}\n${r.notes}`)); },
  "check-model"(_, f) {
    if (!f.make || !f.model) die("Usage: check-model --make X --model Y");
    const r = checkModelIntelligence(camelFlags(f));
    emit(f, r, () => console.log([`${r.year || ""} ${r.make} ${r.model}: ${r.recommendedReliabilityRating}/5 — ${r.summary}`.trim(), ...r.pitfalls.map((p) => `  [${p.severity.toUpperCase()}] ${p.issue} (~${money(p.estCost)}) -> ${p.advice}`), ...r.sweetSpots.map((s) => `  + ${s.note}`), r.deferredMaintenance.items.length && `  Maint (~${money(r.deferredMaintenance.totalExposure)}): ${r.deferredMaintenance.items.map((x) => x.item).join("; ")}`, r.sisterCars.length && `  Sisters: ${r.sisterCars.join(" | ")}`].filter(Boolean).join("\n")));
  },
  async vin(pos, f) {
    const r = await auditVin(pos[0] || f.vin || die("Usage: vin <VIN>"), { offline: Boolean(f.offline), mileage: num(f.mileage) });
    emit(f, r, () => console.log([`VIN ${r.vin} | Check: ${r.validation.validCheckDigit ? "PASS" : "FAIL"} (${r.validation.reason})`, r.decoded && `${r.decoded.year} ${r.decoded.make} ${r.decoded.model} ${r.decoded.trim} | ${r.decoded.engine} | ${r.decoded.transmission} | ${r.decoded.plant}`, r.modelIntelligence?.known && `Intel: ${r.modelIntelligence.recommendedReliabilityRating}/5 — ${r.modelIntelligence.summary}`, r.recalls.length && `Recalls (${r.recalls.length}):\n` + r.recalls.slice(0, 6).map((x) => `  - [${x.campaign}] ${x.component}`).join("\n"), r.complaintsSummary && `Complaints: ${r.complaintsSummary.total} (crashes:${r.complaintsSummary.crashes}, fires:${r.complaintsSummary.fires}) | ` + r.complaintsSummary.topComponents.map((c) => `${c.component}(${c.count})`).join(", "), r.warnings.length && `Warnings: ${r.warnings.join(" | ")}`].filter(Boolean).join("\n")));
  },
  "search-urls"(_, f) {
    const { prof, src } = ctx(f), country = f.country || prof?.buyer?.country || "US", zip = f.zip || prof?.buyer?.zip || "78701", radius = num(f.radius, prof?.buyer?.search_radius_miles || 150), cl = f["cl-region"] || src?.craigslist_region || "austin";
    const out = targetsOf(f, prof).map((t) => ({ target: t, urls: buildSearchUrls({ make: t.make, model: t.model, country, zip, radius, minYear: num(t.min_year, prof?.criteria?.min_year || 2018), maxYear: num(t.max_year, prof?.criteria?.max_year || new Date().getFullYear()), maxPrice: num(t.max_price, prof?.budget?.max_otd || 25000), maxMileage: num(t.max_mileage, prof?.criteria?.max_mileage || 80000), craigslistRegion: cl, portals: src?.portals || {} }) }));
    emit(f, out, () => out.forEach((x) => { console.log(`\n### ${x.target.make} ${x.target.model}`); x.urls.forEach((u) => console.log(`- **${u.portal}**: ${u.url}`)); }));
  },
  market(_, f) {
    if (!f.make || !f.model) die("Usage: market --make Mazda --model CX-5 --year 2021 --mileage 44500 [--trim Touring] [--title clean] [--seller dealer]");
    const { rows } = ctx(f);
    const est = estimateFairMarket({ ...camelFlags(f), sellerType: f.seller || f["seller-type"] || "dealer", trackedRows: rows() });
    emit(f, est, () => console.log(`Fair Market (${est.confidence} conf, ${est.source}): ${money(est.fairMarket)} (range ${money(est.lowRange)}-${money(est.highRange)}) | Dealer ${money(est.dealerRetail)} | Private ${money(est.privateParty)}`));
  },
  async "scan-live"(_, f) {
    const { d, prof, src, rows } = ctx(f), env = loadEnvFile(d), zip = f.zip || prof?.buyer?.zip || "78701", radius = num(f.radius, prof?.buyer?.search_radius_miles || 150);
    const clRegion = f["cl-region"] || src?.craigslist_region || "richmond";
    const maxOtd = num(f["max-otd"], prof?.budget?.max_otd || 0);
    const privateMaxAsk = maxOtd ? calculateOtd({ state: prof?.buyer?.state || "", reverseOtd: maxOtd, taxRate: prof?.buyer?.sales_tax_rate_pct, docFee: 0, titleReg: prof?.buyer?.est_title_reg_fee }).price : 0;
    const tracked = rows(), res = [];
    for (const t of targetsOf(f, prof)) {
      const capPrice = num(f["max-price"], privateMaxAsk || t.max_price || 25000);
      const maxMiles = num(f["max-miles"], t.max_mileage || prof?.criteria?.max_mileage || 125000);
      const minYr = num(f["min-year"], t.min_year || prof?.criteria?.min_year || 2012);
      const r = await scanLiveInventoryApi({ make: t.make, model: t.model, zip, radius, minYear: minYr, maxYear: num(t.max_year, new Date().getFullYear()), maxPrice: capPrice, maxMileage: maxMiles, limit: num(f.limit, 15), craigslistRegion: clRegion, env });
      const enriched = (r.items || []).map((it) => {
        const asking = num(it.asking ?? it.price);
        const otd = asking ? Math.round(profOtd(prof, asking, { ...(it.seller_type === "private" && { docFee: 0 }) }).otdTotal) : 0;
        const mkt = estimateFairMarket({ make: it.make || t.make, model: it.model || t.model, year: it.year, mileage: it.mileage, sellerType: it.seller_type || "dealer", trim: it.trim, trackedRows: tracked });
        const mi = checkModelIntelligence({ make: it.make || t.make, model: it.model || t.model, year: it.year, mileage: it.mileage });
        const own = estimateOwnershipCosts(profOwn(prof, { make: it.make || t.make, model: it.model || t.model, year: it.year, mileage: it.mileage, price: asking, trim: it.trim, title: it.title || "clean", modelIntel: mi }));
        const crit = mi.pitfalls.find((p) => p.severity === "critical");
        const sc = asking ? calculateDealScore({ make: it.make || t.make, model: it.model || t.model, trim: it.trim, state: prof?.buyer?.state || "", asking, market: mkt.fairMarket, mileage: it.mileage, year: it.year, title: it.title || "clean", reliability: mi.recommendedReliabilityRating, ownership: own, modelIntel: mi, historyUnverified: true, fees: it.seller_type === "private" ? 4.8 : 3, rustRisk: isRustBeltLocation(it.location) ? 2 : 4, dom: it.dom || 14, missingVin: !it.vin }) : null;
        return { ...it, asking, otd, fairMarket: mkt.fairMarket, reliability: mi.recommendedReliabilityRating, ownership: own, hasCriticalPitfall: Boolean(crit), warning: crit?.issue || "", grade: sc?.grade || "", score: sc?.score ?? "" };
      });
      const qualifying = filterQualifyingLeads(enriched, { maxOtd, maxMileage: maxMiles, minYear: minYr, allowRisky: Boolean(f["include-risky"]), allowOverBudget: Boolean(f["allow-over-budget"]) }).sort((a, b) => num(b.score, -1) - num(a.score, -1));
      res.push({ target: `${t.make} ${t.model}`, provider: r.provider || "live", ok: r.ok, error: r.error, filteredOut: enriched.length - qualifying.length, items: qualifying });
      if (f.save && r.ok) qualifying.forEach((it) => addOrUpsertDeal(d, { ...it, make: it.make || t.make, model: it.model || t.model, market: it.fairMarket, status: "discovered", notes: it.notes || it.warning || "" }));
    }
    emit(f, res, () => {
      res.forEach((r) => {
        console.log(`\n${r.target} [${r.provider}]: ${r.ok ? `${r.items.length} qualifying listing(s)${r.filteredOut ? ` (${r.filteredOut} filtered for OTD/reliability)` : ""}` : r.error}`);
        r.items.forEach((i) => console.log(`  - [${i.grade || "-"} ${i.score || "-"}] Ask ${money(i.asking)} / OTD ${money(i.otd)} (mkt ${money(i.fairMarket)}) | ${i.year} ${i.make} ${i.model} ${i.trim || ""} | ${i.mileage ? `${Number(i.mileage).toLocaleString("en-US")} mi` : "mi TBD"} | Run ~${money(i.ownership?.monthlyRunningCost)}/mo (Maint ${money(i.ownership?.maintYr)}/yr, Ins ${money(i.ownership?.insuranceYr)}/yr) | ${i.location || ""} -> ${i.url || ""}`));
      });
    });
  },
  "ingest-alerts"(pos, f) {
    const { d, prof, rows } = ctx(f), tracked = rows(), targetPath = pos[0] || f.file;
    let raw = "";
    if (f.stdin) raw = fs.readFileSync(0, "utf8");
    else if (targetPath) {
      const p = path.resolve(targetPath);
      const files = fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter((x) => /\.(eml|txt|html?|mbox)$/i.test(x)).map((x) => path.join(p, x)) : [p];
      raw = files.map((fp) => fs.readFileSync(fp, "utf8")).join("\n\n");
    } else die("Usage: ingest-alerts <alert.eml|folder> | --stdin [--save] [--min-grade B]");

    const maxOtd = num(f["max-otd"], prof?.budget?.max_otd || 0), maxPrice = num(f["max-price"], 0), maxMiles = num(f["max-miles"], prof?.criteria?.max_mileage || 0), minYear = num(f["min-year"], prof?.criteria?.min_year || 0);
    const minGradeIdx = f["min-grade"] ? GRADES.indexOf(String(f["min-grade"]).toUpperCase()) : -1;

    const allParsed = parseAlertEmailOrBatch(raw).map((ex) => {
      const mkt = estimateFairMarket({ make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage, title: ex.title, sellerType: ex.seller_type || "dealer", trim: ex.trim, trackedRows: tracked });
      const mi = checkModelIntelligence({ make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage });
      const own = estimateOwnershipCosts(profOwn(prof, { make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage, price: ex.asking, trim: ex.trim, title: ex.title, modelIntel: mi }));
      const crit = mi.pitfalls.find((p) => p.severity === "critical");
      const rustBelt = isRustBeltLocation(ex.location);
      const otdEst = ex.asking ? profOtd(prof, ex.asking, { ...(ex.seller_type === "private" && { docFee: 0 }) }) : null;
      const sc = ex.asking ? calculateDealScore({ make: ex.make, model: ex.model, trim: ex.trim, state: prof?.buyer?.state || "", asking: ex.asking, market: mkt.fairMarket, mileage: ex.mileage, year: ex.year, title: ex.title, accidents: ex.accidents || 0, owners: ex.owners || 1, reliability: mi.recommendedReliabilityRating, ownership: own, modelIntel: mi, historyUnverified: !ex.owners && !ex.accidents, rustRisk: rustBelt ? 2 : 4, dom: ex.dom || 20, missingVin: !ex.vin }) : null;
      return { ...ex, market: mkt.fairMarket, marketSource: mkt.source, otd: otdEst ? Math.round(otdEst.otdTotal) : "", grade: sc?.grade || "", score: sc?.score ?? "", reliability: mi.recommendedReliabilityRating, ownership: own, hasCriticalPitfall: Boolean(crit), rustBelt };
    });
    const leads = filterQualifyingLeads(allParsed, { maxOtd: maxPrice ? 0 : maxOtd, maxMileage: maxMiles, minYear, allowRisky: Boolean(f["include-risky"]), allowOverBudget: Boolean(f["allow-over-budget"]) }).filter((x) => {
      if (maxPrice && x.asking && x.asking > maxPrice) return false;
      if (minGradeIdx !== -1 && (!x.grade || GRADES.indexOf(x.grade) > minGradeIdx)) return false;
      return true;
    }).sort((a, b) => num(b.score, -1) - num(a.score, -1));

    const saved = f.save ? leads.map((l) => addOrUpsertDeal(d, { ...l, status: "discovered", notes: [l.redFlags?.length && `Flags: ${l.redFlags.map((x) => x.label).join(", ")}`, l.rustBelt && "Rust-belt", `Est mkt (${l.marketSource})`].filter(Boolean).join(" | ") })) : [];
    emit(f, { totalParsed: leads.length, savedCount: saved.length, leads }, () => {
      console.log(`=== Alert Batch Ingest: ${leads.length} qualifying lead(s)${f.save ? ` (${saved.length} saved)` : ""} ===`);
      if (leads.length) console.log(renderTable(["Gr", "Scr", "Vehicle", "Ask", "Est Mkt", "Est OTD", "Miles", "Flags"], leads.map((l) => [l.grade || "-", l.score || "-", `${l.year} ${l.make} ${l.model} ${l.trim}`.trim().slice(0, 26), money(l.asking), money(l.market), money(l.otd), l.mileage || "-", l.redFlags?.map((x) => x.label).join("; ").slice(0, 24) || "-"])));
    });
  },
  async ingest(pos, f) {
    const { d, prof, rows } = ctx(f), url = /^https?:\/\//i.test(pos[0] || "") ? pos[0] : f.url || "";
    let ex, meta = null;
    if (url) { meta = await fetchListingUrl(url); if (!meta.ok) return f.json ? console.log(JSON.stringify(meta, null, 2)) : die(meta.error); ex = meta.extracted; }
    else if (f.file || f.text || f.stdin) ex = extractListingText(f.stdin ? fs.readFileSync(0, "utf8") : f.file ? fs.readFileSync(path.resolve(f.file), "utf8") : f.text, { sourceUrl: f.url || "" });
    else die("Usage: ingest <URL> | --text '<ad>' | --file <path> | --stdin");
    let vinAudit = null, fraudFlags = [];
    if (ex.vin) {
      vinAudit = await auditVin(ex.vin, { offline: Boolean(f.offline), mileage: ex.mileage || 0 });
      if (vinAudit.decoded) { fraudFlags = detectTrimAndSpecFraud(ex, vinAudit.decoded); ex.year ||= Number(vinAudit.decoded.year) || null; ex.make ||= vinAudit.decoded.make; ex.model ||= vinAudit.decoded.model; ex.trim ||= vinAudit.decoded.trim; }
    }
    const modelIntel = ex.make && ex.model ? checkModelIntelligence({ make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage || 0, engine: vinAudit?.decoded?.engine || "" }) : null;
    const marketEst = ex.make && ex.model ? estimateFairMarket({ make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage, title: ex.title, sellerType: ex.seller_type || "dealer", trim: ex.trim, trackedRows: rows() }) : null;
    const ownershipEst = ex.make && ex.model ? estimateOwnershipCosts(profOwn(prof, { make: ex.make, model: ex.model, year: ex.year, mileage: ex.mileage, price: ex.asking, trim: ex.trim, state: f.state || prof?.buyer?.state || "", title: ex.title, modelIntel })) : null;
    const rustBelt = isRustBeltLocation(ex.location);
    const otdEst = ex.asking ? profOtd(prof, ex.asking, { state: f.state || prof?.buyer?.state || "", ...(ex.seller_type === "private" && { docFee: 0 }) }) : null;
    const adjustedTrueCost = Math.round((otdEst?.otdTotal || 0) + (modelIntel?.deferredMaintenance?.totalExposure || 0));
    const autoScore = ex.asking && marketEst ? calculateDealScore({ make: ex.make, model: ex.model, trim: ex.trim, state: f.state || prof?.buyer?.state || "", asking: ex.asking, market: num(f.market, marketEst.fairMarket), mileage: ex.mileage, year: ex.year, title: ex.title, accidents: ex.accidents || 0, owners: ex.owners || 1, recalls: vinAudit?.recalls?.length || 0, reliability: modelIntel?.recommendedReliabilityRating ?? 3.5, ownership: ownershipEst, modelIntel, rustRisk: rustBelt ? 2 : 4, dom: ex.dom || 20, missingVin: !ex.vin }) : null;
    const saved = f.save ? addOrUpsertDeal(d, { ...ex, market: num(f.market, marketEst?.fairMarket || ""), otd: otdEst ? Math.round(otdEst.otdTotal) : "", grade: autoScore?.grade || "", score: autoScore?.score ?? "", status: "discovered", notes: [fraudFlags.length && `SPEC FRAUD: ${fraudFlags.join("; ")}`, ex.redFlags.length && `Flags: ${ex.redFlags.map((x) => x.label).join(", ")}`, rustBelt && "Rust-belt"].filter(Boolean).join(" | ") }) : null;
    const payload = { extracted: ex, usedJsonLd: Boolean(meta?.usedJsonLd), soldDetected: Boolean(meta?.sold), vinAudit, fraudFlags, modelIntel, marketEst, ownershipEst, autoScore, rustBelt, otdEst, adjustedTrueCost, saved };
    emit(f, payload, () => console.log([
      `${ex.year || "?"} ${ex.make || "?"} ${ex.model || "?"} ${ex.trim || ""} | ${ex.asking ? money(ex.asking) : "?"} | ${ex.mileage?.toLocaleString("en-US") || "?"} mi | VIN ${ex.vin || "MISSING"}${rustBelt ? " [RUST BELT]" : ""}`,
      marketEst && `Est Fair Market: ${money(marketEst.fairMarket)} (${money(marketEst.lowRange)}-${money(marketEst.highRange)}, ${marketEst.source})${autoScore ? ` -> Auto-Score: ${autoScore.grade} (${autoScore.score}/100)` : ""}`,
      `Est OTD: ${otdEst ? money2(otdEst.otdTotal) : "?"} | Adjusted True Cost (+Maint): ~${money(adjustedTrueCost)}${saved ? ` | Saved ${saved.row.id}` : ""}`,
      ownershipEst && `Est Ownership: ~${money(ownershipEst.monthlyRunningCost)}/mo (Maint ${money(ownershipEst.maintYr)}/yr, Ins ${money(ownershipEst.insuranceFullYr)}/yr full / ${money(ownershipEst.insuranceLiabilityYr)}/yr liab, Fuel ${money(ownershipEst.fuelYr)}/yr @ ${ownershipEst.mpg} mpg${ownershipEst.premiumFuel ? " prem" : ""})`,
      modelIntel?.known && `Model Intel: ${modelIntel.recommendedReliabilityRating}/5 — ${modelIntel.summary}`,
      fraudFlags.length && `!! SPEC FRAUD: ${fraudFlags.join(" | ")}`,
      ex.redFlags.length && `Red Flags: ${ex.redFlags.map((x) => `[${x.severity.toUpperCase()}] ${x.label}`).join(", ")}`,
    ].filter(Boolean).join("\n")));
  },
  async watch(_, f) {
    const { d, rows } = ctx(f), rep = [];
    for (const r of rows().filter((x) => x.url && !CLOSED.has(x.status))) {
      const c = await fetchListingUrl(r.url, 9000), oldP = num(r.asking), liveP = c.extracted?.asking || null;
      let state = "ok", note = "Unchanged";
      if (c.blocked) { state = "bot_gated"; note = "Anti-bot gate"; }
      else if (c.sold) { state = "sold"; note = "Sold/removed"; if (f.apply) updateDeal(d, r.id, { status: "sold" }); }
      else if (!c.ok) { state = "unreachable"; note = c.error || `HTTP ${c.status}`; }
      else if (liveP && oldP && liveP !== oldP) { state = liveP < oldP ? "price_drop" : "price_increase"; note = `${money(oldP)}->${money(liveP)}`; if (f.apply) recordPriceDrop(d, r.id, liveP, "watch"); }
      rep.push({ id: r.id, vehicle: `${r.year} ${r.make} ${r.model}`.trim(), state, note });
    }
    emit(f, rep, () => console.log(rep.length ? renderTable(["ID", "Vehicle", "State", "Details"], rep.map((x) => [x.id, x.vehicle, x.state.toUpperCase(), x.note])) : "No active URLs."));
  },
  otd(_, f) { const r = calculateOtd({ state: ctx(f).prof?.buyer?.state || "", ...camelFlags(f) }); emit(f, r, () => console.log(`OTD: ${money2(r.otdTotal)} (Sale ${money2(r.price)}, Doc ${money2(r.docFee)}, Tax ${money2(r.salesTax)}, Reg ${money2(r.titleReg)})${r.monthlyPayment ? ` | ${money2(r.monthlyPayment)}/mo` : ""}`)); },
  tco(_, f) { const r = calculateTco({ ...camelFlags(f), interestTotal: f.interest }); emit(f, r, () => console.log(`${r.years}yr TCO: ${money2(r.netTco)} (${money2(r.monthlyTrueCost)}/mo | $${r.costPerMile.toFixed(3)}/mi)`)); },
  score(_, f) {
    const { prof } = ctx(f);
    const r = calculateDealScore({ ...profOwn(prof), ...camelFlags(f) });
    emit(f, r, () => console.log([
      `Score: ${r.grade} (${r.score}/100) — ${r.verdict}`,
      r.ownership && `Est Ownership: ~${money(r.ownership.monthlyRunningCost)}/mo | Maint ${money(r.ownership.maintYr)}/yr (+${money(r.ownership.deferredMaint)} deferred) | Ins ${money(r.ownership.insuranceFullYr)}/yr full (${money(r.ownership.insuranceLiabilityYr)}/yr liab) | Fuel ${money(r.ownership.fuelYr)}/yr (${r.ownership.mpg} mpg${r.ownership.premiumFuel ? " prem" : ""})`,
      r.penalties.length && `Penalties: ${r.penalties.join(" | ")}`,
      renderTable(["Dim", "Wt", "/5", "Pts"], r.dimensions.map((d) => [d.label, `${d.weight}%`, d.rating.toFixed(2), d.points.toFixed(2)])),
    ].filter(Boolean).join("\n")));
  },
  "audit-quote"(_, f) {
    const { prof } = ctx(f), r = auditDealerQuote({ state: prof?.buyer?.state || "", taxRate: prof?.buyer?.sales_tax_rate_pct, ...camelFlags(f) });
    emit(f, r, () => console.log([`Audit [${r.state}]: ${r.verdict}`, `Quoted ${money2(r.dealerQuotedOtd)} | Zero-Fluff ${money2(r.fairZeroFluffOtd)} | Save ${money2(r.potentialSavings)}`, ...r.findings.map((x) => `  [${x.severity.toUpperCase()}] ${x.category} (${money2(x.amount)}) -> ${x.detail}`), `Anchors: Open ${money(r.negotiationAnchors.openingOtd)} | Target ${money(r.negotiationAnchors.targetOtd)} | Walk-Away ${money(r.negotiationAnchors.walkAwayOtd)}`].join("\n")));
  },
  draft(pos, f) {
    const { d, prof, rows } = ctx(f), list = rows(), car = byId(list, pos[0], "Usage: draft <CAR-ID>"), stage = f.stage || "initial";
    const msg = draftOutreach({ stage, car, competitor: f.competitor ? list.find((r) => r.id.toUpperCase() === String(f.competitor).toUpperCase()) : null, buyer: prof?.buyer || {}, targetOtd: f["target-otd"], fluffNote: f["fluff-note"] || "" });
    if (f.save) { msg.savedTo = path.join(d, "outreach", `${car.id}-${stage}-${today()}.md`); writeAtomic(msg.savedTo, `# ${msg.subject}\n\n${msg.body}\n`); }
    emit(f, msg, () => console.log(`Subject: ${msg.subject}\n\n${msg.body}`));
  },
  report(pos, f) {
    const { d, prof, rows } = ctx(f), car = byId(rows(), pos[0], "Usage: report <CAR-ID>");
    const mi = checkModelIntelligence({ make: car.make, model: car.model, year: car.year, mileage: car.mileage });
    const own = estimateOwnershipCosts(profOwn(prof, { make: car.make, model: car.model, year: car.year, mileage: car.mileage, price: num(car.asking), trim: car.trim, title: car.title, modelIntel: mi }));
    const otd = profOtd(prof, car.asking, { ...(car.seller_type === "private" && { docFee: 0 }), down: prof?.budget?.down_payment, apr: prof?.budget?.target_apr_pct, term: prof?.budget?.max_term_months });
    const tco = calculateTco({ price: Number(car.otd) || otd.otdTotal, mpg: own.mpg, milesPerYear: prof?.ownership?.miles_per_year || 12000, gasPrice: own.premiumFuel ? (prof?.ownership?.gas_price_per_gal || 3.5) + 0.75 : (prof?.ownership?.gas_price_per_gal || 3.5), insuranceYr: own.insuranceYr, maintYr: own.maintYr, years: prof?.ownership?.years_to_own || 5, interestTotal: otd.totalInterest });
    const reportPath = path.join(d, "reports", `${car.id}-${car.year}-${car.make}-${car.model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".md");
    writeAtomic(reportPath, `# Deal Dossier: ${car.id} — ${car.year} ${car.make} ${car.model} ${car.trim}\n\n- Status: \`${car.status}\` | Grade: **${car.grade || "-"}** (${car.score || "-"}/100) | VIN: \`${car.vin || "UNKNOWN"}\`\n- Asking: ${money(car.asking)} | OTD: ${money2(otd.otdTotal)} | ${tco.years}yr TCO: ${money2(tco.netTco)} ($${tco.costPerMile.toFixed(3)}/mi)\n- Est Running Cost: **~${money(own.monthlyRunningCost)}/mo** (Maint ${money(own.maintYr)}/yr, Ins ${money(own.insuranceFullYr)}/yr full / ${money(own.insuranceLiabilityYr)}/yr liab, Fuel ${money(own.fuelYr)}/yr @ ${own.mpg} mpg${own.premiumFuel ? " prem" : ""})\n- Reliability: ${mi.recommendedReliabilityRating}/5 | Deferred Maint: ~${money(mi.deferredMaintenance.totalExposure)}\n\n${mi.pitfalls.map((p) => `- [${p.severity.toUpperCase()}] ${p.issue}`).join("\n")}\n${car.notes || ""}\n`);
    emit(f, { id: car.id, reportPath, ownership: own }, () => console.log(`Dossier: ${reportPath}`));
  },
  dashboard(_, f) {
    const { d, prof, rows, drops } = ctx(f), r = rows(), dr = drops();
    if (f.html || f.open) {
      const htmlPath = f.out ? path.resolve(f.out) : path.join(d, "dashboard.html");
      writeAtomic(htmlPath, generateHtmlDashboard({ rows: r, drops: dr, profile: prof }));
      if (f.open) { const [c, a] = process.platform === "darwin" ? ["open", [htmlPath]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", htmlPath]] : ["xdg-open", [htmlPath]]; spawn(c, a, { detached: true, stdio: "ignore" }).unref(); }
      return emit(f, { htmlPath, rows: r.length }, () => console.log(`HTML Dashboard: ${htmlPath}`));
    }
    console.log(renderCliDashboard({ rows: r, drops: dr, profile: prof, noColor: Boolean(f["no-color"]) }));
  },
  export(_, f) {
    const rows = ctx(f).rows(), fmt = String(f.format || "csv").toLowerCase();
    const out = fmt === "json" ? JSON.stringify(rows, null, 2) + "\n"
      : fmt === "csv" ? [DEALS_H.join(","), ...rows.map((r) => DEALS_H.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n") + "\n"
      : fmt === "md" ? renderTable(["ID", "Gr", "Vehicle", "Ask", "OTD", "Miles", "Status"], rows.map((r) => [r.id, r.grade || "-", `${r.year} ${r.make} ${r.model}`.trim(), money(r.asking), money(r.otd), r.mileage || "-", r.status])) + "\n"
      : die(`Unknown format '${fmt}'`);
    if (f.out) { writeAtomic(path.resolve(f.out), out); console.log(`Exported ${rows.length} rows`); } else process.stdout.write(out);
  },
  track(pos, f) {
    const sub = pos[0] || "list", { d, rows } = ctx(f);
    if (sub === "add") { const r = addOrUpsertDeal(d, { ...f, asking: f.asking ?? f.price, seller_type: f["seller-type"] ?? f.seller, seller_name: f["seller-name"] }, { allowDuplicate: Boolean(f["allow-duplicate"]) }); return emit(f, r, () => console.log(`${r.action} ${r.row.id}`)); }
    if (sub === "update") { const u = updateDeal(d, pos[1] || die("Usage: track update <ID>"), { ...Object.fromEntries(DEALS_H.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])), ...(f.price !== undefined && { asking: f.price }), ...(f["seller-type"] !== undefined && { seller_type: f["seller-type"] }), ...(f["seller-name"] !== undefined && { seller_name: f["seller-name"] }) }); return emit(f, u, () => console.log(`Updated ${u.id}`)); }
    if (sub === "price-drop") { if (!pos[1] || f.price === undefined) die("Usage: track price-drop <ID> --price <N>"); const r = recordPriceDrop(d, pos[1], f.price, f.note || ""); return emit(f, r, () => console.log(`${r.row.id}: ${r.event.delta_pct}%`)); }
    if (sub === "get") { const row = byId(rows(), pos[1], `Not found: ${pos[1]}`); return emit(f, row, () => DEALS_H.filter((h) => row[h]).forEach((h) => console.log(`${h}: ${row[h]}`))); }
    if (sub === "list") {
      let list = rows();
      if (f.status) list = list.filter((r) => r.status === f.status);
      if (f.active) list = list.filter((r) => !CLOSED.has(r.status));
      if (f.make) list = list.filter((r) => r.make.toLowerCase() === String(f.make).toLowerCase());
      if (f["min-grade"]) { const m = GRADES.indexOf(String(f["min-grade"]).toUpperCase()); if (m !== -1) list = list.filter((r) => { const g = GRADES.indexOf((r.grade || "").toUpperCase()); return g !== -1 && g <= m; }); }
      list.sort((a, b) => num(b.score, -1) - num(a.score, -1));
      return emit(f, list, () => console.log(list.length ? renderTable(["ID", "Gr", "Scr", "Vehicle", "Asking", "OTD", "Miles", "Status"], list.map((r) => [r.id, r.grade || "-", r.score || "-", `${r.year} ${r.make} ${r.model}`.trim().slice(0, 28), money(r.asking), r.otd ? money(r.otd) : "-", r.mileage || "-", r.status])) : "No matches."));
    }
    die(`Unknown track subcommand '${sub}'`);
  },
  compare(pos, f) {
    const all = ctx(f).rows(), sel = f.top ? all.filter((r) => !["passed", "sold"].includes(r.status)).sort((a, b) => num(b.score, -1) - num(a.score, -1)).slice(0, Math.max(2, num(f.top, 3))) : pos.map((id) => all.find((r) => r.id.toUpperCase() === id.toUpperCase())).filter(Boolean);
    if (sel.length < 2) die("Provide >=2 IDs or --top 3.");
    emit(f, sel, () => console.log(renderTable(["Metric", ...sel.map((r) => `${r.id}(${r.grade || "-"})`)], [["Vehicle", ...sel.map((r) => `${r.year} ${r.make} ${r.model}`.trim())], ["Score", ...sel.map((r) => r.score || "-")], ["Ask/OTD", ...sel.map((r) => `${money(r.asking)}/${money(r.otd)}`)], ["Miles", ...sel.map((r) => r.mileage || "-")], ["Status", ...sel.map((r) => r.status)]])));
  },
  stats(_, f) {
    const { rows, drops } = ctx(f), list = rows(), dr = drops(), byStatus = {}, byGrade = {}, bySource = {};
    let askS = 0, askN = 0, dS = 0, dN = 0;
    for (const r of list) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      if (r.grade) byGrade[r.grade] = (byGrade[r.grade] || 0) + 1;
      const s = (bySource[r.source || "Unknown"] ||= { count: 0, s: 0, n: 0 }); s.count++; if (r.score) { s.s += num(r.score); s.n++; }
      if (r.asking) { askS += num(r.asking); askN++; }
      if (r.asking && r.market && num(r.market) > 0) { dS += ((num(r.market) - num(r.asking)) / num(r.market)) * 100; dN++; }
    }
    const out = { totalTracked: list.length, active: list.filter((r) => !CLOSED.has(r.status)).length, avgAsking: askN ? Math.round(askS / askN) : 0, avgDiscountVsMarketPct: dN ? +(dS / dN).toFixed(2) : 0, byStatus, byGrade, bySource: Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, { count: v.count, avgScore: v.n ? +(v.s / v.n).toFixed(1) : null }])), priceDropsLogged: dr.length };
    emit(f, out, () => console.log(`Stats: ${out.totalTracked} (${out.active} active) | Avg ${money(out.avgAsking)} | Drops ${out.priceDropsLogged}`));
  },
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const { positionals: [cmd, ...rest], flags } = parseArgs(process.argv.slice(2));
  if (!cmd || cmd === "help" || flags.help || flags.h) console.log(`Car-Ops v2 | Commands: ${Object.keys(COMMANDS).join(", ")} | Flags: --dir --json`);
  else if (!COMMANDS[cmd]) die(`Unknown command '${cmd}'`);
  else Promise.resolve(COMMANDS[cmd](rest, flags)).catch((e) => die(`Error: ${e.message}`));
}
