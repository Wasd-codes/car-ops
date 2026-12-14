/**
 * 50-State (+ DC) Used Car Tax, Doc-Fee Cap, Trade-In Credit & Rust-Belt Rules + Shared Formatters.
 * Tuple: [code, name, baseTaxPct, docFeeCap, typicalDocFee, tradeTaxCredit, estTitleReg, rustBelt, notes]
 */
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const interp = (v, pts) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [[x1, y1], [x2, y2]] = [pts[i], pts[i + 1]];
    if ((x1 <= x2 && v <= x1) || (x1 > x2 && v >= x1)) return y1;
    if ((x1 <= x2 && v <= x2) || (x1 > x2 && v >= x2)) return y1 + ((v - x1) / (x2 - x1)) * (y2 - y1);
  }
  return pts.at(-1)[1];
};
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  }));
  return out;
}
export const num = (v, fb = 0) => {
  if (v == null || v === "" || v === true) return fb;
  const x = Number(String(v).replace(/[$,%\s,]/g, ""));
  return Number.isFinite(x) ? x : fb;
};
export const money = (v) => `${Number(v) < 0 ? "-" : ""}$${Math.round(Math.abs(Number(v) || 0)).toLocaleString("en-US")}`;
export const money2 = (v) => `${Number(v) < 0 ? "-" : ""}$${Math.abs(Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const loanPmt = (P, apr, m) => (m <= 0 || P <= 0 ? 0 : apr === 0 ? +(P / m).toFixed(2) : +((P * (apr / 1200) * (1 + apr / 1200) ** m) / ((1 + apr / 1200) ** m - 1)).toFixed(2));

const ROWS = [
  ["AL", "Alabama", 2, null, 499, 1, 150, 0, "+1-3% local"],
  ["AK", "Alaska", 0, null, 300, 1, 165, 1, "No state tax"],
  ["AZ", "Arizona", 5.6, null, 499, 1, 350, 0, "Private tax-exempt"],
  ["AR", "Arkansas", 6.5, 129, 129, 1, 120, 0, "$129 cap; <$4k exempt"],
  ["CA", "California", 7.25, 85, 85, 0, 475, 0, "$85 cap; no trade credit; local 7.75-10.75%"],
  ["CO", "Colorado", 2.9, null, 699, 1, 380, 0, "+2-5% local; high reg"],
  ["CT", "Connecticut", 6.35, null, 599, 1, 245, 1, "7.75% >$50k; salt"],
  ["DE", "Delaware", 4.25, null, 499, 1, 115, 0, "4.25% DMV doc tax"],
  ["DC", "District of Columbia", 6, null, 500, 0, 225, 0, "Weight/MPG excise (0% EV)"],
  ["FL", "Florida", 6, null, 899, 1, 425, 0, "Uncapped doc ($799-$1,199); flood risk"],
  ["GA", "Georgia", 7, null, 699, 1, 120, 0, "7% TAVT; uncapped doc"],
  ["HI", "Hawaii", 4, null, 395, 0, 325, 0, "No trade credit; coastal salt"],
  ["ID", "Idaho", 6, null, 399, 1, 145, 0, "Flat 6%"],
  ["IL", "Illinois", 6.25, 358, 358, 1, 316, 1, "Indexed doc cap; Cook local"],
  ["IN", "Indiana", 7, 235, 235, 1, 200, 1, "Flat 7%; salt"],
  ["IA", "Iowa", 5, 180, 180, 1, 215, 1, "$180 doc cap"],
  ["KS", "Kansas", 6.5, null, 499, 1, 165, 0, "+1-4% local"],
  ["KY", "Kentucky", 6, null, 499, 1, 125, 0, "6% usage tax"],
  ["LA", "Louisiana", 4.45, 425, 425, 1, 185, 0, "+4-5.5% parish; flood risk"],
  ["ME", "Maine", 5.5, null, 499, 1, 185, 1, "Heavy winter salt"],
  ["MD", "Maryland", 6, 500, 500, 1, 320, 0, "Doc cap; strict safety check"],
  ["MA", "Massachusetts", 6.25, null, 495, 1, 210, 1, "Used lemon law; salt"],
  ["MI", "Michigan", 6, 260, 260, 1, 215, 1, "Trade credit capped; heavy salt"],
  ["MN", "Minnesota", 6.875, 275, 275, 1, 275, 1, "Doc cap; heavy salt"],
  ["MS", "Mississippi", 5, null, 425, 1, 150, 0, "5% auto tax"],
  ["MO", "Missouri", 4.225, 565, 500, 1, 145, 0, "Tax paid at DMV; +3-5% local"],
  ["MT", "Montana", 0, null, 299, 1, 245, 0, "0% tax"],
  ["NE", "Nebraska", 5.5, null, 399, 1, 175, 1, "+0.5-2% local"],
  ["NV", "Nevada", 6.85, null, 499, 1, 325, 0, "Private tax-exempt; Clark 8.375%"],
  ["NH", "New Hampshire", 0, null, 495, 1, 250, 1, "0% tax; heavy salt"],
  ["NJ", "New Jersey", 6.625, null, 699, 1, 350, 1, "Uncapped doc; salt/flood"],
  ["NM", "New Mexico", 4, null, 399, 1, 120, 0, "4% excise; dry climate"],
  ["NY", "New York", 4, 175, 175, 1, 265, 1, "$175 doc cap; +4-4.875% local; salt"],
  ["NC", "North Carolina", 3, null, 699, 1, 195, 0, "3% HUT; uncapped doc"],
  ["ND", "North Dakota", 5, null, 299, 1, 165, 1, "5% excise"],
  ["OH", "Ohio", 5.75, 387, 250, 1, 155, 1, "Doc cap $387; +county; salt"],
  ["OK", "Oklahoma", 4.5, null, 499, 0, 165, 0, "No trade credit"],
  ["OR", "Oregon", 0.5, 250, 200, 1, 295, 0, "$250 doc cap; no sales tax"],
  ["PA", "Pennsylvania", 6, 464, 464, 1, 235, 1, "$464 cap; Philly 8%; salt"],
  ["RI", "Rhode Island", 7, 400, 400, 1, 205, 1, "$400 doc cap"],
  ["SC", "South Carolina", 5, null, 499, 1, 145, 0, "Tax CAPPED at $500 max!"],
  ["SD", "South Dakota", 4, null, 299, 1, 145, 1, "4% excise"],
  ["TN", "Tennessee", 7, null, 599, 1, 145, 0, "Uncapped doc"],
  ["TX", "Texas", 6.25, 225, 225, 1, 235, 0, "6.25% flat; $225 cap; Gulf flood risk"],
  ["UT", "Utah", 6.85, null, 399, 1, 215, 0, "Local ~7.25-8.75%"],
  ["VT", "Vermont", 6, null, 495, 1, 195, 1, "Heavy road salt"],
  ["VA", "Virginia", 4.15, null, 899, 0, 195, 0, "No trade credit; $799-$999 uncapped doc"],
  ["WA", "Washington", 6.8, 200, 200, 1, 325, 0, "$200 doc cap; Seattle ~10.35%"],
  ["WV", "West Virginia", 6, 175, 175, 1, 165, 1, "$175 doc cap"],
  ["WI", "Wisconsin", 5, null, 399, 1, 275, 1, "Heavy winter salt"],
  ["WY", "Wyoming", 4, null, 299, 1, 145, 0, "+1-2% local"],
];

export const US_STATE_RULES = Object.fromEntries(
  ROWS.map(([c, name, baseTaxPct, docFeeCap, typicalDocFee, tc, estTitleReg, rb, notes]) => [
    c, { name, baseTaxPct, docFeeCap, typicalDocFee, tradeTaxCredit: Boolean(tc), estTitleReg, rustBelt: Boolean(rb), notes },
  ])
);
const BY_NAME = new Map(ROWS.map(([c, name]) => [name.toUpperCase(), c]));
const RUST_RE = new RegExp(`(?:,\\s*|\\b)(?:${ROWS.filter((r) => r[7]).flatMap(([c, n]) => [c, n.toUpperCase()]).join("|")})\\b`);

export function getStateRule(code) {
  if (!code) return null;
  const q = String(code).trim().toUpperCase();
  const c = US_STATE_RULES[q] ? q : BY_NAME.get(q);
  return c ? { code: c, ...US_STATE_RULES[c] } : null;
}

export function isRustBeltLocation(loc) {
  return Boolean(loc) && RUST_RE.test(String(loc).toUpperCase());
}
