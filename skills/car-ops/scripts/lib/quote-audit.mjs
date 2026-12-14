/**
 * Dealer Quote / Four-Square Auditor, Payment-Packing Detector & Outreach Drafter.
 */
import { getStateRule, num, money, money2, loanPmt } from "./state-rules.mjs";

const pv = (pay, apr, m) => (m <= 0 || pay <= 0 ? 0 : apr === 0 ? +(pay * m).toFixed(2) : +((pay * ((1 + apr / 1200) ** m - 1)) / ((apr / 1200) * (1 + apr / 1200) ** m)).toFixed(2));

export function auditDealerQuote(o = {}) {
  const sr = getStateRule(o.state);
  const price = num(o.price), docFee = num(o.docFee, sr?.typicalDocFee ?? 0), addons = num(o.addons), recon = num(o.reconFee), prep = num(o.prepFee);
  const titleReg = num(o.titleReg, sr?.estTitleReg ?? 250), taxRate = num(o.taxRate, sr?.baseTaxPct ?? 0), tradeIn = num(o.tradeIn);
  const tc = o.tradeTaxCredit !== undefined ? Boolean(o.tradeTaxCredit) : (sr ? sr.tradeTaxCredit : true);
  const qTax = o.quotedTax !== undefined && o.quotedTax !== "" ? num(o.quotedTax) : null;
  const qOtd = o.quotedOtd !== undefined && o.quotedOtd !== "" ? num(o.quotedOtd) : null;
  const down = num(o.down), apr = num(o.apr), term = Math.max(0, Math.round(num(o.term)));
  const qMo = o.quotedMonthly !== undefined && o.quotedMonthly !== "" ? num(o.quotedMonthly) : null;

  const findings = [], addF = (severity, category, amount, detail) => findings.push({ severity, category, amount: +amount.toFixed(2), detail });
  let excessDoc = 0;
  if (sr?.docFeeCap != null && docFee > sr.docFeeCap) { excessDoc = docFee - sr.docFeeCap; addF("critical", "Illegal/Excess Doc Fee", excessDoc, `${sr.name} caps doc at ${money(sr.docFeeCap)}, quote charges ${money(docFee)}.`); }
  else if (sr?.docFeeCap == null && docFee > 350) { excessDoc = docFee - 250; addF("high", "Inflated Uncapped Doc Fee", excessDoc, `Uncapped doc fee ${money(docFee)}; deduct ${money(excessDoc)} from sale price.`); }
  if (addons > 0) addF("high", "Dealer Add-On Pack", addons, `${money(addons)} add-ons. Demand $0.`);
  if (recon > 0) addF("high", "Bogus Reconditioning Fee", recon, `${money(recon)} recon fee double-dips on ad price.`);
  if (prep > 0) addF("high", "Bogus Used-Car Prep Fee", prep, `${money(prep)} prep/freight doesn't apply to used cars.`);

  let totalJunkFluff = addons + recon + prep + excessDoc;
  const preTax = price + docFee + addons + recon + prep, expTax = +(Math.max(0, preTax - (tc ? tradeIn : 0)) * (taxRate / 100)).toFixed(2);
  if (qTax !== null && qTax - expTax > 35) addF("high", "Sales Tax Discrepancy", qTax - expTax, `Quoted tax ${money2(qTax)} > expected ${money2(expTax)}.`);
  const computedOtd = +(preTax + (qTax ?? expTax) + titleReg).toFixed(2), dealerOtd = qOtd ?? computedOtd;
  if (qOtd !== null && qOtd - computedOtd > 50) { totalJunkFluff += qOtd - computedOtd; addF("critical", "Unexplained OTD Math Gap", qOtd - computedOtd, `Quoted OTD exceeds sum of lines by ${money2(qOtd - computedOtd)}.`); }

  const cleanDoc = sr?.docFeeCap != null ? Math.min(docFee, sr.docFeeCap) : Math.min(docFee, 250);
  const fairZeroFluffOtd = +(price + cleanDoc + +(Math.max(0, price + cleanDoc - (tc ? tradeIn : 0)) * (taxRate / 100)).toFixed(2) + titleReg).toFixed(2);
  const potentialSavings = Math.max(0, +(dealerOtd - fairZeroFluffOtd).toFixed(2));

  let paymentAudit = null;
  if (term > 0 && qMo !== null) {
    const fin = Math.max(0, +(dealerOtd - tradeIn - down).toFixed(2)), exactMonthly = loanPmt(fin, apr, term), diff = +(qMo - exactMonthly).toFixed(2), packed = diff > 5;
    const estHidden = packed ? Math.max(0, +(pv(qMo, apr, term) - fin).toFixed(2)) : 0;
    if (packed) addF("critical", "PAYMENT PACKING DETECTED", estHidden, `Quotes ${money2(qMo)}/mo vs exact ${money2(exactMonthly)}/mo — hides ~${money(estHidden)} of packed F&I.`);
    paymentAudit = { packed, exactMonthly, quotedMonthly: qMo, monthlyDiff: diff, estimatedHiddenPrincipal: estHidden };
  }

  const r50 = (v) => Math.round(v / 50) * 50;
  return {
    state: sr ? `${sr.code} (${sr.name})` : o.state || "Unspecified", stateNotes: sr?.notes || "",
    dealerQuotedOtd: dealerOtd, fairZeroFluffOtd, totalJunkFluff: +totalJunkFluff.toFixed(2), potentialSavings, findings, paymentAudit,
    negotiationAnchors: { openingOtd: r50(fairZeroFluffOtd - Math.min(1200, price * 0.04)), targetOtd: r50(fairZeroFluffOtd), walkAwayOtd: r50(fairZeroFluffOtd + 300) },
    verdict: findings.some((f) => f.severity === "critical") ? "RED ALERT: Illegal fee, math gap, or payment packing — do NOT sign." : findings.length ? `NEGOTIABLE FLUFF: Strip ${money(potentialSavings)} first.` : "CLEAN QUOTE.",
  };
}

export function draftOutreach({ stage = "initial", car, competitor = null, buyer = {}, targetOtd = null, fluffNote = "" }) {
  const veh = `${car.year} ${car.make} ${car.model} ${car.trim || ""}`.trim(), vin = car.vin ? ` (VIN: ${car.vin})` : "";
  const me = buyer.name && buyer.name !== "Your Name" ? buyer.name : "[Your Name]", zip = buyer.zip || "[ZIP]";
  const ask = car.asking ? money(car.asking) : "listed price", tgt = targetOtd ? money(targetOtd) : car.otd ? money(car.otd) : "[Target OTD]";
  const to = car.seller_name || "Sales Team", comp = competitor ? `${competitor.year} ${competitor.make} ${competitor.model} at ${money(competitor.otd || competitor.asking)} OTD` : "a competing local OTD quote";
  const T = {
    initial: [`OTD Quote Request: ${veh}${vin}`, `Hi ${to},\n\nInterested in the ${veh}${vin} (${ask}). Please email: (1) itemized OTD quote for ZIP ${zip}, (2) confirmation of zero mandatory add-ons/recon fees, (3) Carfax/AutoCheck PDF, and (4) OK for a 1-hr independent PPI.\n\nBest,\n${me}`],
    counter: [`Re: OTD Offer on ${veh}${vin}`, `Hi ${to},\n\nThanks for the breakdown${fluffNote ? ` (${fluffNote})` : ""}. I won't pay for dealer add-ons, recon fees, or inflated doc fees. Ready to leave a deposit today at **${tgt} OTD** (all-in, zero add-ons), contingent on a clean PPI.\n\nBest,\n${me}`],
    "cross-shop": [`Ready to Decide Today: ${veh}${vin}`, `Hi ${to},\n\nDeciding today between your ${veh}${vin} and ${comp}. I prefer yours — match or beat **${tgt} OTD** for ZIP ${zip} (zero add-ons) and I'll deposit today pending PPI.\n\nBest,\n${me}`],
    private: [`Interested in your ${veh}`, `Hi! Interested in your ${veh} (${ask}). Quick questions: clean title in your name (no liens)? Service records, both keys & VIN? OK meeting at a local mechanic for a 1-hr PPI at my expense? Serious local buyer with bank funds ready.\n\nThanks,\n${me}`],
    "ppi-request": [`PPI Request: ${veh}`, `Hi [Shop],\n\nNeed a PPI on a ${veh}${vin}: OBD-II + readiness monitors, lift check (rust/leaks/suspension), brake mm & tire tread/DOT, paint/flood signs, written repair estimate. Fee & earliest opening?\n\nThanks,\n${me}`],
  };
  if (!T[stage]) throw new Error(`Unknown stage '${stage}'`);
  return { subject: T[stage][0], body: T[stage][1] };
}
