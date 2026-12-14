import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  parseSimpleYaml,
  validateVinCheckDigit,
  calculateOtd,
  calculateTco,
  calculateDealScore,
  buildSearchUrls,
  parseCraigslistRss,
  getStateRule,
  isRustBeltLocation,
  checkModelIntelligence,
  extractListingText,
  extractFromJsonLd,
  detectTrimAndSpecFraud,
  auditDealerQuote,
  draftOutreach,
  renderCliDashboard,
  generateHtmlDashboard,
  estimateFairMarket,
  estimateOwnershipCosts,
  parseAlertEmailOrBatch,
  scanLiveInventoryApi,
  filterQualifyingLeads,
  parseISeeCarsHtml,
  parseCraigslistSapiJson,
  parseCraigslistDetailHtml,
  expandCraigslistRegions,
  loadEnvFile,
  initWorkspace,
  addOrUpsertDeal,
  updateDeal,
  recordPriceDrop,
} from "../car-ops.mjs";
import { runInstaller } from "../../../../install.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, "..", "car-ops.mjs");
const TEMPLATES_DIR = path.resolve(__dirname, "..", "..", "templates");

function mkTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("YAML parser reads buyer-profile.example.yml and sources.example.yml cleanly", () => {
  const profile = parseSimpleYaml(
    fs.readFileSync(path.join(TEMPLATES_DIR, "buyer-profile.example.yml"), "utf8")
  );
  assert.equal(profile.buyer.country, "US");
  assert.equal(profile.buyer.zip, "78701");
  assert.equal(profile.buyer.sales_tax_rate_pct, 6.25);
  assert.equal(profile.targets.length, 3);
  assert.deepEqual(profile.targets[0].trims, ["EX", "EX-L", "Touring", "Sport Touring"]);

  const sources = parseSimpleYaml(
    fs.readFileSync(path.join(TEMPLATES_DIR, "sources.example.yml"), "utf8")
  );
  assert.equal(sources.portals.autotempest, true);
  assert.equal(sources.portals.facebook_marketplace, true);
  assert.equal(sources.portals.bring_a_trailer, false);
});

test("50-state tax, statutory doc-fee cap, SC $500 tax cap & rust-belt detection", () => {
  const ca = getStateRule("CA");
  assert.equal(ca.docFeeCap, 85);
  assert.equal(ca.tradeTaxCredit, false);

  const tx = getStateRule("TX");
  assert.equal(tx.docFeeCap, 225);
  assert.equal(tx.tradeTaxCredit, true);

  // South Carolina caps motor vehicle sales tax at $500!
  const scOtd = calculateOtd({ state: "SC", price: 30000, docFee: 400, titleReg: 145 });
  assert.equal(scOtd.salesTax, 500);

  assert.equal(isRustBeltLocation("Cleveland, OH"), true);
  assert.equal(isRustBeltLocation("Buffalo, NY"), true);
  assert.equal(isRustBeltLocation("Austin, TX"), false);
  assert.equal(isRustBeltLocation("Phoenix, AZ"), false);
});

test("Powertrain reliability DB flags critical defects, deferred maintenance & sister-car arbitrage", () => {
  const nissan = checkModelIntelligence({ make: "Nissan", model: "Altima", year: 2015, mileage: 82000 });
  assert.equal(nissan.known, true);
  assert.ok(nissan.pitfalls.some((p) => p.severity === "critical" && /Jatco CVT/i.test(p.issue)));
  assert.ok(nissan.recommendedReliabilityRating <= 2.0);

  const odyssey = checkModelIntelligence({ make: "Honda", model: "Odyssey", year: 2016, mileage: 98000 });
  assert.ok(odyssey.deferredMaintenance.items.some((i) => /Timing Belt/i.test(i.item)));
  assert.ok(odyssey.deferredMaintenance.totalExposure >= 1350);

  const rav4 = checkModelIntelligence({ make: "Toyota", model: "RAV4", year: 2021, mileage: 42000 });
  assert.ok(rav4.sisterCars.some((s) => /Mazda CX-5/i.test(s)));
});

test("VIN check digit validation catches valid VINs, bad check digits, and invalid characters", () => {
  assert.equal(validateVinCheckDigit("1HGCM82633A004352").validCheckDigit, true);
  assert.equal(validateVinCheckDigit("1M8GDM9AXKP042788").validCheckDigit, true);
  assert.equal(validateVinCheckDigit("1HGCM82603A004352").validCheckDigit, false);
  assert.equal(validateVinCheckDigit("1HGCM82633A00435O").validFormat, false);
});

test("OTD, TCO & 10-dimension deal scorer math", () => {
  const otd = calculateOtd({
    price: 20000,
    taxRate: 7,
    docFee: 500,
    titleReg: 300,
    down: 5000,
    apr: 6,
    term: 60,
  });
  assert.equal(otd.otdTotal, 22235);
  assert.equal(otd.monthlyPayment, 333.2);

  const rev = calculateOtd({ reverseOtd: 22000, state: "TX" });
  assert.ok(rev.otdTotal <= 22000 && rev.otdTotal >= 21990);

  const tco = calculateTco({
    price: 20000,
    mpg: 40,
    milesPerYear: 12000,
    gasPrice: 3.5,
    insuranceYr: 1500,
    maintYr: 800,
    years: 5,
    resalePct: 50,
  });
  assert.equal(tco.netTco, 26750);
  assert.equal(tco.costPerMile, 0.446);

  const salvage = calculateDealScore({ asking: 10000, market: 20000, mileage: 30000, year: 2023, title: "salvage" });
  assert.equal(salvage.score, 39);
  assert.equal(salvage.grade, "F");
});

test("Dealer quote auditor catches CA doc-fee violation, junk fees & payment packing", () => {
  // CA statutory cap is $85; dealer charges $599 doc + $1,495 addons + $895 recon
  const caAudit = auditDealerQuote({
    state: "CA",
    price: 20000,
    docFee: 599,
    addons: 1495,
    reconFee: 895,
    taxRate: 8.25,
    titleReg: 475,
  });
  assert.ok(caAudit.findings.some((f) => f.category.includes("Illegal/Excess Doc Fee")));
  assert.ok(caAudit.findings.some((f) => f.category.includes("Reconditioning")));
  assert.ok(caAudit.potentialSavings > 2900);

  // Payment packing test: exact monthly on $20k OTD w/ $4k down ($16k financed, 6% APR, 60 mo) is $309.33.
  // Dealer quotes $359/mo (~$2,570 hidden principal packed!).
  const packAudit = auditDealerQuote({
    state: "TX",
    price: 18400,
    docFee: 225,
    taxRate: 6.25,
    titleReg: 235,
    quotedOtd: 20000,
    down: 4000,
    apr: 6,
    term: 60,
    quotedMonthly: 359,
  });
  assert.equal(packAudit.paymentAudit.packed, true);
  assert.ok(packAudit.paymentAudit.estimatedHiddenPrincipal > 2400);
  assert.ok(packAudit.findings.some((f) => f.category.includes("PAYMENT PACKING")));
});

test("Smart ingestor extracts JSON-LD, raw ad text, red flags & detects trim-inflation fraud", () => {
  const html = `<html><head><script type="application/ld+json">
  {"@type":"Car","name":"2021 Honda Civic Touring","brand":{"name":"Honda"},"model":"Civic","vehicleModelDate":"2021","vehicleConfiguration":"Touring","vehicleIdentificationNumber":"1HGCM82633A004352","mileageFromOdometer":{"value":42500},"offers":{"price":"19450","seller":{"name":"Metro Honda"}}}
  </script></head><body>Clean title 1-owner Austin, TX</body></html>`;
  const ld = extractFromJsonLd(html);
  assert.equal(ld.make, "Honda");
  assert.equal(ld.asking, 19450);
  assert.equal(ld.mileage, 42500);

  const rawAd = `2021 Honda Civic Touring $17,900 48,200 miles VIN 1HGCM82633A004352. 1-owner, 0 accidents, 52 days on market, Cleveland, OH. Must finance with dealer; mandatory $1,295 reconditioning fee.`;
  const parsed = extractListingText(rawAd, { sourceUrl: "https://www.cargurus.com/listing/123" });
  assert.equal(parsed.year, 2021);
  assert.equal(parsed.make, "Honda");
  assert.equal(parsed.model, "Civic");
  assert.equal(parsed.asking, 17900);
  assert.equal(parsed.mileage, 48200);
  assert.equal(parsed.vin, "1HGCM82633A004352");
  assert.equal(parsed.dom, 52);
  assert.equal(parsed.location, "Cleveland, OH");
  assert.ok(parsed.redFlags.some((f) => /finance/i.test(f.label)));
  assert.ok(parsed.redFlags.some((f) => /Junk dealer fees/i.test(f.label)));

  // Trim fraud detector catches ad claiming "Touring" vs VIN decoding "LX"
  const fraud = detectTrimAndSpecFraud(parsed, { year: "2021", make: "HONDA", model: "Civic", trim: "LX" });
  assert.ok(fraud.some((f) => /TRIM INFLATION/i.test(f)));
});

test("Multi-region portal URL engine (US/CA/UK/EU/AU) & Craigslist RSS XML parser", () => {
  const usUrls = buildSearchUrls({ make: "Mazda", model: "CX-5", country: "US", zip: "78701", portals: { hertz_sales: true, bring_a_trailer: true } });
  assert.ok(usUrls.length >= 12);
  assert.ok(usUrls.some((u) => u.portal.includes("Facebook Marketplace")));
  assert.ok(usUrls.some((u) => u.portal.includes("Hertz")));
  for (const u of usUrls) assert.doesNotThrow(() => new URL(u.url));

  const caUrls = buildSearchUrls({ make: "Honda", model: "Civic", country: "CA", zip: "M5V" });
  assert.ok(caUrls.some((u) => u.url.includes("autotrader.ca")));
  const ukUrls = buildSearchUrls({ make: "Ford", model: "Fiesta", country: "UK", zip: "SW1A" });
  assert.ok(ukUrls.some((u) => u.url.includes("autotrader.co.uk")));
  const euUrls = buildSearchUrls({ make: "VW", model: "Golf", country: "EU" });
  assert.ok(euUrls.some((u) => u.url.includes("mobile.de")));
  const auUrls = buildSearchUrls({ make: "Toyota", model: "Corolla", country: "AU" });
  assert.ok(auUrls.some((u) => u.url.includes("carsales.com.au")));

  const sampleXml = `<rdf:RDF><item><title><![CDATA[2020 Honda Civic EX - clean title &#x24;17,500]]></title><link>https://austin.craigslist.org/cto/d/123.html</link><description>One owner 51k miles</description></item></rdf:RDF>`;
  const rssItems = parseCraigslistRss(sampleXml);
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].price, 17500);
  assert.equal(rssItems[0].year, 2020);
});

test("End-to-end CLI v2 workflow: ingest, draft, report, dashboard (TUI + HTML), export, compare, stats", () => {
  const tmpDir = mkTempDir("car-ops-v2-test-");
  try {
    initWorkspace(tmpDir);

    // Smart ingest from pasted ad text (--offline to avoid network flakiness in unit test)
    const ingJson = JSON.parse(
      execFileSync(
        process.execPath,
        [
          CLI_PATH,
          "ingest",
          "--text",
          "2021 Mazda Mazda3 Preferred $18,400 38,500 miles clean title 1-owner 0 accidents Austin, TX",
          "--dir",
          tmpDir,
          "--offline",
          "--save",
          "--json",
        ],
        { encoding: "utf8" }
      )
    );
    assert.equal(ingJson.saved.row.id, "CAR-001");
    assert.equal(ingJson.extracted.asking, 18400);

    updateDeal(tmpDir, "CAR-001", { grade: "A", score: 89, market: 20500, status: "vetted" });

    addOrUpsertDeal(tmpDir, {
      year: 2021,
      make: "Honda",
      model: "Civic",
      trim: "EX",
      asking: 19500,
      market: 21200,
      otd: 21100,
      mileage: 44000,
      vin: "1HGCM82633A004352",
      grade: "A-",
      score: 85,
      source: "CarGurus",
      status: "contacted",
      location: "Austin, TX",
      seller_type: "dealer",
    });

    recordPriceDrop(tmpDir, "CAR-002", 18900, "Weekend markdown");

    // Draft outreach & save
    const draftRes = JSON.parse(
      execFileSync(
        process.execPath,
        [CLI_PATH, "draft", "CAR-002", "--stage", "cross-shop", "--competitor", "CAR-001", "--target-otd", "19900", "--dir", tmpDir, "--save", "--json"],
        { encoding: "utf8" }
      )
    );
    assert.ok(draftRes.body.includes("$19,900"));
    assert.ok(fs.existsSync(draftRes.savedTo));

    // Generate Deal Dossier report
    const repRes = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, "report", "CAR-001", "--dir", tmpDir, "--json"], { encoding: "utf8" })
    );
    assert.ok(fs.existsSync(repRes.reportPath));
    assert.ok(fs.readFileSync(repRes.reportPath, "utf8").includes("Deal Dossier: CAR-001"));

    // Generate Interactive HTML Dashboard + ANSI TUI
    const dashRes = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, "dashboard", "--html", "--dir", tmpDir, "--json"], { encoding: "utf8" })
    );
    assert.ok(fs.existsSync(dashRes.htmlPath));
    const htmlContent = fs.readFileSync(dashRes.htmlPath, "utf8");
    assert.ok(htmlContent.includes("Car-Ops Command Center"));
    assert.ok(htmlContent.includes("<svg"));
    assert.ok(htmlContent.includes("CAR-001"));

    const tuiOut = renderCliDashboard({ rows: [{ id: "CAR-001", grade: "A", score: "89", year: "2021", make: "Mazda", model: "Mazda3", asking: "18400", otd: "19900", status: "vetted" }], noColor: true });
    assert.ok(tuiOut.includes("CAR-OPS COMMAND CENTER"));

    // CSV & Markdown Export
    const csvOut = execFileSync(process.execPath, [CLI_PATH, "export", "--format", "csv", "--dir", tmpDir], { encoding: "utf8" });
    assert.ok(csvOut.includes("CAR-001") && csvOut.includes("CAR-002"));

    // Check outreach helper directly for all 5 stages
    for (const st of ["initial", "counter", "cross-shop", "private", "ppi-request"]) {
      const m = draftOutreach({ stage: st, car: { year: 2021, make: "Honda", model: "Civic", asking: 19000 } });
      assert.ok(m.subject.length > 5 && m.body.length > 30);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Cross-platform installer copies lib/ modules, preserves _custom.md on upgrade, and uninstalls cleanly", () => {
  const fakeHome = mkTempDir("car-ops-home-v2-");
  try {
    runInstaller({ homeDir: fakeHome, target: "all" });
    const claudeSkill = path.join(fakeHome, ".claude", "skills", "car-ops");
    const geminiSkill = path.join(fakeHome, ".gemini", "skills", "car-ops");
    assert.ok(fs.existsSync(path.join(claudeSkill, "SKILL.md")));
    assert.ok(fs.existsSync(path.join(claudeSkill, "scripts", "lib", "state-rules.mjs")));
    assert.ok(fs.existsSync(path.join(geminiSkill, "scripts", "lib", "dashboard.mjs")));

    // Preserve _custom.md across upgrade
    const customFile = path.join(claudeSkill, "modes", "_custom.md");
    fs.writeFileSync(customFile, "# CUSTOM: ONLY MANUAL TRANSMISSION\n", "utf8");
    const upgraded = runInstaller({ homeDir: fakeHome, target: "claude" });
    assert.ok(upgraded.actions[0].action.includes("preserved"));
    assert.ok(fs.readFileSync(customFile, "utf8").includes("ONLY MANUAL TRANSMISSION"));

    runInstaller({ homeDir: fakeHome, target: "all", uninstall: true });
    assert.equal(fs.existsSync(claudeSkill), false);
    assert.ok(fs.existsSync(path.join(fakeHome, ".car-ops", "buyer-profile.yml")));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test("Fair-market valuation engine models brand retention, title/seller multipliers & pipeline-comps blending", () => {
  const toyota = estimateFairMarket({ make: "Toyota", model: "Camry", year: 2021, mileage: 45000, sellerType: "dealer" });
  const nissan = estimateFairMarket({ make: "Nissan", model: "Altima", year: 2021, mileage: 45000, sellerType: "dealer" });
  assert.ok(toyota.fairMarket > nissan.fairMarket);
  assert.ok(toyota.privateParty < toyota.dealerRetail);

  const rebuilt = estimateFairMarket({ make: "Honda", model: "Civic", year: 2021, mileage: 45000, title: "rebuilt" });
  const clean = estimateFairMarket({ make: "Honda", model: "Civic", year: 2021, mileage: 45000, title: "clean" });
  assert.ok(rebuilt.fairMarket < clean.fairMarket * 0.75);

  // Blending with real tracked pipeline peers elevates source to pipeline_comps
  const peers = [
    { year: "2021", make: "Mazda", model: "CX-5", asking: "22500", mileage: "42000", title: "clean" },
    { year: "2021", make: "Mazda", model: "CX-5", asking: "23200", mileage: "38000", title: "clean" },
    { year: "2021", make: "Mazda", model: "CX-5", asking: "21900", mileage: "48000", title: "clean" },
  ];
  const blended = estimateFairMarket({ make: "Mazda", model: "CX-5", year: 2021, mileage: 44000, trackedRows: peers });
  assert.ok(blended.source.includes("pipeline_comps"));
  assert.equal(blended.compsUsed, 3);
  assert.ok(blended.fairMarket >= 20000 && blended.fairMarket <= 25000);
});

test("Alert email / multi-listing batch ingestor parses quoted-printable .eml, auto-scores & ranks deals", async () => {
  const sampleEml = `Subject: Daily CarGurus Saved Search Alert
Content-Transfer-Encoding: quoted-printable

<html><body>
<div><a href=3D"https://www.cargurus.com/listing/101">2021 Mazda CX-5 Touring</a> $17,900 - 41,000 miles - 1-owner, 0 accidents, 58 days on market, Austin, TX VIN JM3KFBCM8M0123456</div>
<div><a href=3D"https://www.cargurus.com/listing/102">2021 Honda Civic EX</a> $21,800 - 52,000 miles - Austin, TX</div>
<div><a href=3D"https://www.cargurus.com/listing/103">2016 Nissan Altima SV</a> $9,500 - 95,000 miles - rebuilt title, Cleveland, OH</div>
<div><a href=3D"https://www.cargurus.com/listing/101">2021 Mazda CX-5 Touring</a> $17,900 - 41,000 miles - duplicate row</div>
</body></html>`;

  const parsed = parseAlertEmailOrBatch(sampleEml);
  assert.equal(parsed.length, 3); // deduplicated!
  assert.equal(parsed[0].asking, 17900);
  assert.equal(parsed[0].url, "https://www.cargurus.com/listing/101");

  const tmpDir = mkTempDir("car-ops-alerts-");
  try {
    initWorkspace(tmpDir);
    const emlPath = path.join(tmpDir, "daily-alert.eml");
    fs.writeFileSync(emlPath, sampleEml, "utf8");

    // Strict default filters out rebuilt/critical-pitfall Altima AND keeps cars within max_otd ($22,000)
    const strictRes = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, "ingest-alerts", emlPath, "--dir", tmpDir, "--max-miles", "100000", "--min-year", "2015", "--json"], { encoding: "utf8" })
    );
    assert.equal(strictRes.leads.some((l) => l.make === "Nissan"), false);
    assert.equal(strictRes.leads[0].make, "Mazda");

    // With --include-risky --allow-over-budget, all 3 parsed leads are kept and ranked best-to-worst
    const res = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, "ingest-alerts", emlPath, "--dir", tmpDir, "--max-miles", "100000", "--min-year", "2015", "--include-risky", "--allow-over-budget", "--save", "--json"], { encoding: "utf8" })
    );
    assert.equal(res.totalParsed, 3);
    assert.equal(res.savedCount, 3);
    assert.equal(res.leads[0].make, "Mazda");
    assert.ok(res.leads[0].score > res.leads[res.leads.length - 1].score);

    // Direct guardrail unit check: rejects over-budget OTD, rebuilt titles, and critical pitfalls
    const guarded = filterQualifyingLeads([
      { make: "Mazda", model: "Mazda3", year: 2016, asking: 8400, otd: 9100, mileage: 95000, title: "clean", hasCriticalPitfall: false },
      { make: "Toyota", model: "Scion tC", year: 2014, asking: 11998, otd: 13128, mileage: 112940, title: "clean", hasCriticalPitfall: false },
      { make: "Nissan", model: "Versa", year: 2015, asking: 8200, otd: 9400, mileage: 110000, title: "clean", hasCriticalPitfall: true },
      { make: "Honda", model: "Civic", year: 2016, asking: 7900, otd: 8600, mileage: 98000, title: "rebuilt", hasCriticalPitfall: false },
    ], { maxOtd: 10000, maxMileage: 125000, minYear: 2012 });
    assert.equal(guarded.length, 1);
    assert.equal(guarded[0].make, "Mazda");

    // Autonomous live feed parsers: iSeeCars JSON-LD+card HTML & Craigslist SAPI JSON
    const iseeSample = `<script type="application/ld+json">{"@type":"Vehicle","vehicleIdentificationNumber":"3MZBM1W76GM303683","name":"2016 Mazda MAZDA3 i Touring - 108,584 mi","brand":"Mazda","model":"MAZDA3","mileageFromOdometer":108584,"offers":{"price":8479}}</script><div data-listing-url="https://www.iseecars.com/cars-for-sale#id=abc"><ul><li>Sedan</li><li>Dunn, NC</li></ul></div>`;
    const iseeParsed = parseISeeCarsHtml(iseeSample, "Mazda", "Mazda3");
    assert.equal(iseeParsed.length, 1);
    assert.equal(iseeParsed[0].vin, "3MZBM1W76GM303683");
    assert.equal(iseeParsed[0].asking, 8479);
    assert.equal(iseeParsed[0].location, "Dunn, NC");
    assert.equal(iseeParsed[0].url, "https://www.iseecars.com/cars-for-sale#id=abc");

    const clSample = { data: { decode: { minPostingId: 8000000000, locations: [0, [10, "washingtondc", "nva"]], locationDescriptions: [0, "northern virginia"] }, items: [[100, 0, 145, 5950, "1:1~38.6~-77.3", "x", [6, "woodbridge-2012-honda-civic-lx"], "2012 Honda Civic LX"]] } };
    const clParsed = parseCraigslistSapiJson(clSample, "Honda", "Civic", "richmond");
    assert.equal(clParsed.length, 1);
    assert.equal(clParsed[0].asking, 5950);
    assert.equal(clParsed[0].seller_type, "private");
    assert.equal(clParsed[0].url, "https://washingtondc.craigslist.org/nva/cto/d/woodbridge-2012-honda-civic-lx/8000000100.html");

    // .env loader + graceful no-key live API response
    fs.writeFileSync(path.join(tmpDir, ".env"), "AUTO_DEV_API_KEY=demo_key_123\n", "utf8");
    const env = loadEnvFile(tmpDir);
    assert.equal(env.AUTO_DEV_API_KEY, "demo_key_123");
    const noKeyRes = await scanLiveInventoryApi({ make: "Honda", model: "Civic", env: {}, offline: true });
    assert.equal(noKeyRes.ok, false);
    assert.equal(noKeyRes.provider, "none");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Realistic grading calibration: absolute mileage caps, old luxury depreciation & maintenance/insurance impact", () => {
  // 1. Old luxury cars must not get absurdly inflated fair-market values
  const ls460Mkt = estimateFairMarket({ make: "Lexus", model: "LS 460", year: 2007, mileage: 146000, sellerType: "dealer" });
  const gx470Mkt = estimateFairMarket({ make: "Lexus", model: "GX 470", year: 2004, mileage: 198000, sellerType: "dealer" });
  assert.ok(ls460Mkt.fairMarket <= 12500, `Expected 2007 LS 460 <= $12.5k, got $${ls460Mkt.fairMarket}`);
  assert.ok(gx470Mkt.fairMarket <= 12500, `Expected 2004 GX 470 <= $12.5k, got $${gx470Mkt.fairMarket}`);

  // 2. Ownership cost engine differentiates economy vs V8 luxury vs Kia/Hyundai theft surcharge
  const mazdaOwn = estimateOwnershipCosts({ make: "Mazda", model: "Mazda3", year: 2016, mileage: 85000, price: 8500, state: "VA" });
  const lsOwn = estimateOwnershipCosts({ make: "Lexus", model: "LS 460", year: 2007, mileage: 146000, price: 8500, state: "VA" });
  const kiaOwn = estimateOwnershipCosts({ make: "Kia", model: "Optima", year: 2016, mileage: 85000, price: 8500, state: "VA" });
  assert.ok(lsOwn.maintYr > mazdaOwn.maintYr * 2, "2007 LS 460 maint should be >2x 2016 Mazda3");
  assert.ok(lsOwn.fuelYr > mazdaOwn.fuelYr * 1.5, "V8 premium fuel should cost >1.5x compact");
  assert.equal(kiaOwn.theftSurcharge, true);
  assert.ok(kiaOwn.insuranceFullYr > mazdaOwn.insuranceFullYr * 1.25, "2016 Kia should carry theft insurance surcharge");

  // 3. 198k-mile car can NEVER score an A (even with a 50% discount, hard-capped <= 72 B-) and mileage dim is penalized
  const highMileScore = calculateDealScore({
    make: "Lexus", model: "GX 470", year: 2004, mileage: 198000, asking: 4500, market: gx470Mkt.fairMarket,
    reliability: 4.7, records: 5, fees: 5, fit: 5, rustRisk: 5, dom: 60, state: "VA",
  });
  assert.ok(highMileScore.score <= 72, `198k-mile car should be capped <= 72, got ${highMileScore.score}`);
  assert.ok(highMileScore.dimensions.find((d) => d.key === "mileageForAge").rating <= 1.5);
  assert.ok(highMileScore.penalties.some((p) => /180k/i.test(p)));

  // 4. Clean lower-mileage economy bargain outscores high-mileage V8 luxury car at same asking price
  const mazdaScore = calculateDealScore({
    make: "Mazda", model: "Mazda3", year: 2016, mileage: 85000, asking: 8200, market: 9600,
    reliability: 4.5, state: "VA", historyUnverified: true,
  });
  assert.ok(mazdaScore.score <= 84, "Unverified listing should be soft-capped at 84 (A-)");
  assert.ok(mazdaScore.score > highMileScore.score, "Clean 85k-mi Mazda3 should outscore 198k-mi GX 470");
});

test("Multi-metro Craigslist fan-out, detail-page odometer/VIN parser, driver-profile insurance & expanded 23-make DB", () => {
  // 1. Multi-metro expansion scales with search radius
  const r250 = expandCraigslistRegions("richmond", 250);
  assert.equal(r250[0], "richmond");
  assert.ok(r250.includes("washingtondc") && r250.includes("norfolk") && r250.length === 6);
  const r40 = expandCraigslistRegions("richmond", 40);
  assert.deepEqual(r40, ["richmond"]);

  // 2. Craigslist detail page parser extracts odometer, title status & VIN
  const clDetailHtml = `<p class="attrgroup"><span class="attr important">odometer: <b>114,200</b></span><span>title status: <b>rebuilt</b></span><span>VIN: <b>JTHBE1BL4D5012345</b></span><span>transmission: <b>automatic</b></span></p>`;
  const parsedDetail = parseCraigslistDetailHtml(clDetailHtml);
  assert.equal(parsedDetail.mileage, 114200);
  assert.equal(parsedDetail.title, "rebuilt");
  assert.equal(parsedDetail.vin, "JTHBE1BL4D5012345");
  assert.equal(parsedDetail.transmission, "automatic");

  // 3. Driver-profile insurance tuning (under_25 + minor_ticket vs 35_60 clean + liability mode)
  const youngRisk = estimateOwnershipCosts({ make: "Lexus", model: "GS 350", trim: "F Sport", year: 2013, mileage: 115000, price: 9500, state: "VA", driverAge: "under_25", drivingRecord: "minor_ticket", coverage: "full" });
  const matureClean = estimateOwnershipCosts({ make: "Lexus", model: "GS 350", trim: "F Sport", year: 2013, mileage: 115000, price: 9500, state: "VA", driverAge: "35_60", drivingRecord: "clean", coverage: "full" });
  const liabOnly = estimateOwnershipCosts({ make: "Lexus", model: "GS 350", trim: "F Sport", year: 2013, mileage: 115000, price: 5800, state: "VA", driverAge: "35_60", drivingRecord: "clean", coverage: "auto" });
  assert.ok(youngRisk.insuranceFullYr > matureClean.insuranceFullYr * 1.8);
  assert.equal(liabOnly.activeCoverage, "liability");
  assert.equal(liabOnly.insuranceYr, liabOnly.insuranceLiabilityYr);

  // 4. Expanded reliability DB coverage (Infiniti, Scion, Buick, Jeep, Genesis, Volvo)
  const qx60 = checkModelIntelligence({ make: "Infiniti", model: "QX60", year: 2016, mileage: 95000 });
  assert.ok(qx60.pitfalls.some((p) => p.severity === "critical" && /CVT/i.test(p.issue)));
  const q50 = checkModelIntelligence({ make: "Infiniti", model: "Q50", year: 2015, mileage: 88000 });
  assert.ok(q50.sweetSpots.length >= 1 && q50.recommendedReliabilityRating >= 4.0);
  const scion = checkModelIntelligence({ make: "Scion", model: "tC", year: 2014, mileage: 92000 });
  assert.ok(scion.known && scion.recommendedReliabilityRating >= 4.5);
  const patriot = checkModelIntelligence({ make: "Jeep", model: "Patriot", year: 2014, mileage: 85000 });
  assert.ok(patriot.pitfalls.some((p) => p.severity === "critical"));
});
