/**
 * Zero-Friction Listing Ingestor (JSON-LD / Raw Text), Red-Flag Scanner, Trim-Fraud Detector & Liveness Checker.
 */

const MAKES = "Toyota|Honda|Mazda|Subaru|Lexus|Acura|Nissan|Infiniti|Ford|Chevrolet|Chevy|GMC|Buick|Cadillac|Dodge|Ram|Jeep|Chrysler|Hyundai|Kia|Genesis|Volkswagen|VW|Audi|BMW|Mercedes-Benz|Mercedes|Porsche|Volvo|Tesla|Rivian|Lucid|Polestar|Mini|Mitsubishi|Pontiac|Scion";
const MAKE_RES = MAKES.split("|").map((mk) => [mk, new RegExp(`\\b${mk}\\b`, "i")]);
const YM_RE = new RegExp(`\\b(199\\d|20[0-2]\\d)\\s+(${MAKES})\\s+([A-Za-z0-9\\-]+)(?:\\s+([A-Za-z0-9\\-\\.]+(?:\\s+[A-Za-z0-9\\-\\.]+)?))?`, "i");
const YEAR_RE = /\b(199\d|20[0-2]\d)\b/;
const DOM_RE = /\b(\d{1,3})\s+days?\s+(?:on\s+(?:market|cargurus|lot|autotrader|site)|listed)\b/i;
const MILE_RES = [
  [/\b(\d{1,3}(?:,\d{3})+)\s*(?:mi(?:les)?|mileage|odometer)\b/i, 1],
  [/\b(\d{2,3})\s*k\s*(?:mi(?:les)?|mileage)\b/i, 1000],
  [/(?:odometer|mileage)\s*[:\-]?\s*(\d{1,3}(?:,\d{3})+|\d{4,6})\b/i, 1],
];

const RED_FLAGS = [
  [/\bsalvage\b/i, "critical", "Salvage title"],
  [/\brebuilt\s+title\b|\bprior\s+salvage\b/i, "high", "Rebuilt/prior salvage"],
  [/\bflood\b|\bwater\s+damage\b/i, "critical", "Flood/water damage"],
  [/\blemon\s+(?:law|buyback)\b|\bmanufacturer\s+buyback\b/i, "high", "Lemon buyback"],
  [/\bno\s+title\b|\blost\s+title\b|\bbill\s+of\s+sale\s+only\b/i, "critical", "Missing title"],
  [/\bmechanic(?:'s)?\s+special\b|\bneeds?\s+(?:engine|transmission|trans|motor|head\s+gasket)\b/i, "high", "Major mechanical defect"],
  [/\bcheck\s+engine\s+light\b|\bcel\s+on\b/i, "medium", "Check Engine Light"],
  [/\bselling\s+for\s+(?:my\s+)?(?:uncle|cousin|friend|brother|dad|neighbor)\b/i, "medium", "Possible curbstoner"],
  [/\bmust\s+finance\s+(?:with|through)\s+(?:us|dealer)\b|\bprice\s+includes\s+\$[\d,]+\s+(?:down|trade)\b/i, "high", "Finance/down-payment trap"],
  [/\breconditioning\s+fee\b|\bdealer\s+prep\b|\bmandatory\s+(?:package|protection|add-?on)\b/i, "medium", "Junk dealer fees"],
  [/\bha[il]+\s+damage\b/i, "medium", "Hail damage"],
  [/\bframe\s+damage\b|\bstructural\s+damage\b|\bairbag(?:s)?\s+deployed\b/i, "high", "Structural/airbag history"],
  [/\bas-?is\b/i, "low", "Sold AS-IS"],
];

export function extractFromJsonLd(html) {
  const blocks = [];
  for (const [, body] of String(html || "").matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const p = JSON.parse(body.trim());
      blocks.push(...(Array.isArray(p) ? p : Array.isArray(p["@graph"]) ? p["@graph"] : [p]));
    } catch { /* ignore malformed JSON-LD */ }
  }
  const v = blocks.find((b) => /\b(Vehicle|Car|Automobile|Product)\b/i.test(String(b["@type"] || "")) && (b.vehicleIdentificationNumber || b.model || b.offers || b.mileageFromOdometer));
  if (!v) return null;
  const offer = Array.isArray(v.offers) ? v.offers[0] : v.offers || {};
  const miles = typeof v.mileageFromOdometer === "object" ? v.mileageFromOdometer?.value : v.mileageFromOdometer;
  return {
    titleText: v.name || "",
    year: v.vehicleModelDate || v.modelDate || null,
    make: (typeof v.brand === "object" ? v.brand?.name : v.brand) || v.manufacturer || "",
    model: v.model || "",
    trim: v.vehicleConfiguration || "",
    vin: v.vehicleIdentificationNumber || "",
    asking: offer.price ? Number(String(offer.price).replace(/[^0-9.]/g, "")) : null,
    mileage: miles ? Number(String(miles).replace(/[^0-9]/g, "")) : null,
    seller_name: offer.seller?.name || "",
    url: v.url || offer.url || "",
    availability: offer.availability || "",
  };
}

export function extractListingText(rawText, { sourceUrl = "" } = {}) {
  const clean = String(rawText || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const vin = (clean.match(/\b[A-HJ-NPR-Z0-9]{17}\b/g) || []).find((v) => /\d/.test(v) && /[A-HJ-NPR-Z]/.test(v)) || "";
  const asking = [...clean.matchAll(/\$\s?([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})\b/g)]
    .map((m) => Number(m[1].replace(/,/g, ""))).find((n) => n >= 1500 && n <= 250000) ?? null;

  let mileage = null;
  for (const [re, mult] of MILE_RES) {
    const m = clean.match(re);
    const val = m ? Number(m[1].replace(/,/g, "")) * mult : 0;
    if (val >= 100 && val <= 500000) { mileage = val; break; }
  }

  let year = null, make = "", model = "", trim = "";
  const ym = clean.match(YM_RE);
  if (ym) {
    year = Number(ym[1]);
    make = ym[2].replace(/^vw$/i, "Volkswagen").replace(/^chevy$/i, "Chevrolet");
    model = ym[3];
    const t = (ym[4] || "").trim();
    if (t && !/^(for|sale|with|miles|mi|clean|title|auto|sedan|suv|\$)/i.test(t)) trim = t.split(/\s+/).slice(0, 2).join(" ");
  } else {
    const yrM = clean.match(YEAR_RE);
    year = yrM ? Number(yrM[1]) : null;
    make = MAKE_RES.find(([, re]) => re.test(clean))?.[0] || "";
  }

  const title = /\bsalvage\b/i.test(clean) ? "salvage" : /\brebuilt\b/i.test(clean) ? "rebuilt" : /\bflood\b/i.test(clean) ? "flood" : /\blemon\b|\bbuyback\b/i.test(clean) ? "lemon" : "clean";
  const accidents = /\b(?:0|zero|no)\s+(?:reported\s+)?accidents?\b|\baccident[- ]free\b/i.test(clean) ? "0" : (clean.match(/\b([1-5])\s+(?:reported\s+)?accidents?\b/i)?.[1] || "");
  const owners = /\b(?:1|one|single)[- ]owner\b/i.test(clean) ? "1" : (clean.match(/\b([2-6])\s*(?:previous\s+)?owners?\b/i)?.[1] || "");
  const domM = clean.match(DOM_RE);
  const dom = domM ? Number(domM[1]) : "";
  const seller_type = /\bcertified\s+pre-?owned\b|\bcpo\b/i.test(clean) ? "cpo" : /\bby\s+owner\b|\bprivate\s+(?:seller|party)\b/i.test(clean) ? "private" : /\bdealer(?:ship)?\b|\bdoc\s+fee\b|\bstock\s*#/i.test(clean) ? "dealer" : "";
  const locM = clean.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?),\s*([A-Z]{2})\b/);
  let source = "";
  try { if (sourceUrl) { const h = new URL(sourceUrl).hostname.replace(/^www\./, "").split(".")[0]; source = h[0].toUpperCase() + h.slice(1); } } catch {}

  return {
    year, make, model, trim, asking, mileage, vin, title, accidents, owners, dom, seller_type,
    location: locM ? `${locM[1]}, ${locM[2]}` : "", source, url: sourceUrl,
    redFlags: RED_FLAGS.filter(([re]) => re.test(clean)).map(([, severity, label]) => ({ severity, label })),
  };
}

export function detectTrimAndSpecFraud(ex, dec) {
  if (!ex || !dec) return [];
  const out = [];
  if (ex.year && dec.year && String(ex.year) !== String(dec.year)) out.push(`YEAR MISMATCH: Ad=${ex.year}, VIN=${dec.year}`);
  if (ex.make && dec.make && !dec.make.toLowerCase().includes(ex.make.toLowerCase())) out.push(`MAKE MISMATCH: Ad='${ex.make}', VIN='${dec.make}'`);
  if (ex.model && dec.model && !dec.model.toLowerCase().includes(ex.model.toLowerCase()) && !ex.model.toLowerCase().includes(dec.model.toLowerCase()))
    out.push(`MODEL MISMATCH: Ad='${ex.model}', VIN='${dec.model}'`);
  if (ex.trim && dec.trim) {
    const toks = ex.trim.toLowerCase().split(/[\s/-]+/).filter((t) => t.length >= 2);
    if (toks.length && !toks.some((t) => dec.trim.toLowerCase().includes(t)))
      out.push(`POSSIBLE TRIM INFLATION: Listing claims '${ex.trim}', VIN decodes to '${dec.trim}' — verify window sticker!`);
  }
  return out;
}

export async function fetchListingUrl(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; car-ops-cli/2.0)", Accept: "text/html,application/xhtml+xml" },
    });
    const html = await res.text();
    const blocked = res.status === 403 || res.status === 429 || /captcha|cf-browser-verification|access denied|verify you are human|perimeterx|datadome/i.test(html.slice(0, 6000));
    if (blocked) return { ok: false, blocked: true, status: res.status, sold: false, error: `HTTP ${res.status} / anti-bot gate (paste listing text into 'ingest --text' instead).`, extracted: null };

    const ld = extractFromJsonLd(html);
    const fb = extractListingText(html, { sourceUrl: url });
    const sold = res.status === 404 || res.status === 410 ||
      /\b(?:vehicle\s+(?:is\s+)?(?:no\s+longer\s+available|has\s+been\s+sold)|this\s+listing\s+(?:has\s+expired|was\s+removed|is\s+no\s+longer\s+available)|listing\s+sold)\b/i.test(html) ||
      Boolean(ld?.availability && /OutOfStock|SoldOut|Discontinued/i.test(ld.availability));

    return {
      ok: res.ok, blocked: false, status: res.status, sold, usedJsonLd: Boolean(ld),
      extracted: {
        ...fb, year: ld?.year ? Number(ld.year) : fb.year, make: ld?.make || fb.make, model: ld?.model || fb.model,
        trim: ld?.trim || fb.trim, vin: ld?.vin || fb.vin, asking: ld?.asking || fb.asking,
        mileage: ld?.mileage || fb.mileage, seller_name: ld?.seller_name || "", url,
      },
    };
  } catch (err) {
    return { ok: false, blocked: false, status: 0, sold: false, error: err.message, extracted: null };
  }
}
