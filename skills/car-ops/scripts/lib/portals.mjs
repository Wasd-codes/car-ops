/**
 * Declarative Multi-Region Portal Engine (20+ US & CA/UK/EU/AU Portals) + Public Craigslist RSS Scanner.
 */

const slug = (s, sep = "-") => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^${sep}+|${sep}+$`, "g"), "");
const qs = (obj) => new URLSearchParams(Object.entries(obj).map(([k, v]) => [k, String(v)])).toString();

const US_PORTALS = [
  ["autotempest", true, "AutoTempest", "aggregator", (c) => `https://www.autotempest.com/results?${qs({ make: c.m, model: c.mod, zip: c.zip, radius: c.rad, minyear: c.y1, maxyear: c.y2, maxprice: c.p, maxmiles: c.mi, title: "clean" })}`],
  ["cargurus", true, "CarGurus", "dealer", (c) => `https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?${qs({ zip: c.zip, distance: c.rad, minYear: c.y1, maxYear: c.y2, maxPrice: c.p, maxMileage: c.mi, q: c.q })}`],
  ["cars_com", true, "Cars.com", "dealer", (c) => `https://www.cars.com/shopping/results/?${qs({ "makes[]": c.mu, "models[]": `${c.mu}-${c.modu}`, zip: c.zip, maximum_distance: c.rad, year_min: c.y1, year_max: c.y2, list_price_max: c.p, mileage_max: c.mi, stock_type: "used", sort: "best_deal" })}`],
  ["autotrader", true, "Autotrader", "mixed", (c) => `https://www.autotrader.com/cars-for-sale/all-cars/${c.m}/${c.mod}?${qs({ zip: c.zip, searchRadius: c.rad, startYear: c.y1, endYear: c.y2, maxPrice: c.p, maxMileage: c.mi, sortBy: "derivedpriceASC" })}`],
  ["autolist", true, "Autolist", "aggregator", (c) => `https://www.autolist.com/listings?${qs({ make: c.make, model: c.model, location: c.zip, radius: c.rad, year_min: c.y1, year_max: c.y2, price_max: c.p, mileage: c.mi })}`],
  ["craigslist", true, (c) => `Craigslist (${c.cl})`, "private", (c) => `https://${slug(c.cl)}.craigslist.org/search/cto?${qs({ query: c.q, min_auto_year: c.y1, max_auto_year: c.y2, max_price: c.p, max_auto_miles: c.mi, auto_title_status: 1, purveyor: "owner" })}`],
  ["facebook_marketplace", true, "Facebook Marketplace", "private", (c) => `https://www.facebook.com/marketplace/category/vehicles?${qs({ query: c.q, maxPrice: c.p, minYear: c.y1, maxYear: c.y2, maxMileage: c.mi, exact: "false" })}`],
  ["ebay_motors", true, "eBay Motors", "mixed", (c) => `https://www.ebay.com/sch/Cars-Trucks/6001/i.html?${qs({ _nkw: c.q, _udhi: c.p, _sadis: c.rad, _stpos: c.zip, LH_ItemCondition: 3000 })}`],
  ["carmax", true, "CarMax", "no-haggle", (c) => `https://www.carmax.com/cars/${c.m}/${c.mod}?price=0-${c.p}&year=${c.y1}-${c.y2}&mileage=0-${c.mi}`],
  ["carvana", true, "Carvana", "no-haggle", (c) => `https://www.carvana.com/cars/${c.m}-${c.mod}?price-max=${c.p}&year-min=${c.y1}&mileage-max=${c.mi}`],
  ["echopark", false, "EchoPark", "no-haggle", (c) => `https://www.echopark.com/used-cars?${qs({ make: c.make, model: c.model, maxPrice: c.p, minYear: c.y1, maxMileage: c.mi })}`],
  ["truecar", true, "TrueCar", "dealer", (c) => `https://www.truecar.com/used-cars-for-sale/listings/${c.m}/${c.mod}/location-${c.zip}/?${qs({ budget: c.p, mileageHigh: c.mi, yearLow: c.y1, yearHigh: c.y2 })}`],
  ["edmunds", true, "Edmunds", "dealer", (c) => `https://www.edmunds.com/inventory/srp.html?${qs({ make: c.m, model: `${c.m}|${c.mod}`, zip: c.zip, radius: c.rad, year: `${c.y1}-${c.y2}`, price: `*-${c.p}`, mileage: `*-${c.mi}` })}`],
  ["hertz_sales", false, "Hertz Car Sales", "fleet", (c) => `https://www.hertzcarsales.com/used-cars-for-sale.htm?${qs({ make: c.make, model: c.model, geoZip: c.zip, geoRadius: c.rad })}`],
  ["enterprise_sales", false, "Enterprise Car Sales", "fleet", (c) => `https://www.enterprisecarsales.com/list/buy-a-car/make-${c.m}/model-${c.mod}/`],
  ["bring_a_trailer", false, "Bring a Trailer", "auction", (c) => `https://bringatrailer.com/search/?${qs({ s: c.q })}`],
  ["cars_and_bids", false, "Cars & Bids", "auction", (c) => `https://carsandbids.com/search?${qs({ q: c.q })}`],
  ["hemmings", false, "Hemmings", "auction", (c) => `https://www.hemmings.com/classifieds/cars-for-sale/${c.m}/${c.mod}`],
];

const INTL_PORTALS = {
  CA: [
    ["AutoTrader.ca", "mixed", (c) => `https://www.autotrader.ca/cars/${c.m}/${c.mod}/?${qs({ prx: c.rad, loc: c.zip, yRng: `${c.y1},${c.y2}`, pRng: `,${c.p}`, oRng: `,${c.mi}` })}`],
    ["Kijiji Autos Canada", "mixed", (c) => `https://www.kijijiautos.ca/cars/${c.m}/${c.mod}/#yc=${c.y1}:${c.y2}&p=:${c.p}&ml=:${c.mi}`],
    ["CarGurus.ca", "dealer", (c) => `https://www.cargurus.ca/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?${qs({ zip: c.zip, distance: c.rad, maxPrice: c.p, q: c.q })}`],
    ["Clutch.ca (Online Retail)", "no-haggle", (c) => `https://www.clutch.ca/cars?${qs({ makes: c.make, models: c.model, maxPrice: c.p })}`],
    ["Facebook Marketplace Canada", "private", (c) => `https://www.facebook.com/marketplace/category/vehicles?${qs({ query: c.q, maxPrice: c.p })}`],
  ],
  UK: [
    ["AutoTrader UK", "mixed", (c) => `https://www.autotrader.co.uk/car-search?${qs({ postcode: c.zip, make: c.make, model: c.model, "price-to": c.p, "year-from": c.y1, "year-to": c.y2, "maximum-mileage": c.mi })}`],
    ["Cinch UK", "no-haggle", (c) => `https://www.cinch.co.uk/used-cars/${c.m}/${c.mod}?maxPrice=${c.p}`],
    ["Motors.co.uk", "dealer", (c) => `https://www.motors.co.uk/search/car/?${qs({ Make: c.make, Model: c.model, MaxPrice: c.p, PostCode: c.zip })}`],
    ["Gumtree UK", "private", (c) => `https://www.gumtree.com/search?${qs({ search_category: "cars", q: c.q, max_price: c.p })}`],
  ],
  EU: [
    ["AutoScout24 (Europe)", "mixed", (c) => `https://www.autoscout24.com/lst/${c.m}/${c.mod}?${qs({ fregfrom: c.y1, fregto: c.y2, priceto: c.p, kmto: c.mi })}`],
    ["Mobile.de (Germany/EU)", "mixed", (c) => `https://suchen.mobile.de/fahrzeuge/search.html?${qs({ s: "Car", vc: "Car", p: `:${c.p}`, fr: `${c.y1}:${c.y2}`, ml: `:${c.mi}`, q: c.q })}`],
  ],
  AU: [
    ["Carsales Australia", "mixed", (c) => `https://www.carsales.com.au/cars/${c.m}/${c.mod}/under-${c.p}/`],
    ["Gumtree Australia", "private", (c) => `https://www.gumtree.com.au/s-cars-vans-utes/${c.m}-${c.mod}/k0c18320?price=__${c.p}`],
  ],
};

export function buildSearchUrls({
  make, model, country = "US", zip = "78701", radius = 150,
  minYear = 2018, maxYear = new Date().getFullYear(), maxPrice = 25000, maxMileage = 80000,
  craigslistRegion = "austin", portals = {},
}) {
  const ctx = {
    make, model, m: slug(make), mod: slug(model), mu: slug(make, "_"), modu: slug(model, "_"),
    q: `${make} ${model}`.trim(), zip, rad: radius, y1: minYear, y2: maxYear, p: maxPrice, mi: maxMileage, cl: craigslistRegion,
  };
  const region = String(country || "US").toUpperCase();
  if (region !== "US") {
    return (INTL_PORTALS[region] || []).map(([portal, category, fn]) => ({ portal, category, url: fn(ctx) }));
  }
  return US_PORTALS
    .filter(([key, def]) => (portals[key] === undefined ? def : Boolean(portals[key])))
    .map(([, , label, category, fn]) => ({ portal: typeof label === "function" ? label(ctx) : label, category, url: fn(ctx) }));
}

export function parseCraigslistRss(xmlText) {
  const decode = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#(?:x24|36);/g, "$").replace(/&#39;/g, "'").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const tag = (blk, t) => decode(blk.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, "i"))?.[1] || "");

  return (String(xmlText || "").match(/<item\b[\s\S]*?<\/item>/gi) || []).flatMap((blk) => {
    const title = tag(blk, "title");
    const link = tag(blk, "link");
    if (!title || !link) return [];
    const desc = tag(blk, "description");
    const priceM = title.match(/\$([\d,]+)/) || desc.match(/\$([\d,]+)/);
    const yearM = title.match(/\b(199\d|20[0-2]\d)\b/);
    return [{
      title, link,
      price: priceM ? Number(priceM[1].replace(/,/g, "")) : null,
      year: yearM ? Number(yearM[1]) : null,
      date: tag(blk, "dc:date") || tag(blk, "pubDate"),
      snippet: desc.slice(0, 200),
    }];
  });
}

export async function scanCraigslistRss({ region = "austin", make, model, minYear = 2018, maxYear = new Date().getFullYear(), maxPrice = 25000, maxMileage = 80000, limit = 15 }) {
  const feedUrl = `https://${slug(region)}.craigslist.org/search/cto?${qs({
    query: `${make} ${model}`.trim(), min_auto_year: minYear, max_auto_year: maxYear,
    max_price: maxPrice, max_auto_miles: maxMileage, auto_title_status: 1, purveyor: "owner", format: "rss",
  })}`;
  try {
    const res = await fetch(feedUrl, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": "car-ops-cli/2.0" } });
    if (!res.ok) return { ok: false, feedUrl, status: res.status, error: `HTTP ${res.status}`, items: [] };
    return { ok: true, feedUrl, status: res.status, items: parseCraigslistRss(await res.text()).slice(0, limit) };
  } catch (err) {
    return { ok: false, feedUrl, status: 0, error: err.message, items: [] };
  }
}
