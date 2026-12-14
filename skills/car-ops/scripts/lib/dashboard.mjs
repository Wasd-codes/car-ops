import { money as fmtMoney } from "./state-rules.mjs";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (v) => (Number(v) ? fmtMoney(v) : "-");

function statsOf(rows, profile) {
  const active = rows.filter((r) => !["passed", "sold", "purchased"].includes(r.status));
  const sorted = [...active].sort((a, b) => Number(b.score || -1) - Number(a.score || -1));
  const discs = rows.filter((r) => +r.asking > 0 && +r.market > 0).map((r) => ((r.market - r.asking) / r.market) * 100);
  const otds = active.map((r) => Number(r.otd || r.asking)).filter((v) => v > 0);
  return { active, sorted, top: sorted[0] || null, avgDisc: discs.length ? (discs.reduce((a, b) => a + b, 0) / discs.length).toFixed(1) : "0.0", maxOtd: Number(profile?.budget?.max_otd || 0), lowestOtd: otds.length ? Math.min(...otds) : 0 };
}

export function renderCliDashboard({ rows = [], drops = [], profile = null, noColor = false }) {
  const [B, D, G, C, Y, R, X] = noColor ? Array(7).fill("") : ["\x1b[1m", "\x1b[2m", "\x1b[32m", "\x1b[36m", "\x1b[33m", "\x1b[31m", "\x1b[0m"];
  const s = statsOf(rows, profile), cg = (g) => (!g ? `${D}-${X}` : `${g[0] === "A" ? G : g[0] === "B" ? C : g[0] === "C" ? Y : R}${B}${g}${X}`);
  const line = `${B}${C}${"=".repeat(72)}${X}`;
  return [
    line,
    `${B}  CAR-OPS COMMAND CENTER${X}  ${D}(Active: ${s.active.length} | Total: ${rows.length} | Drops: ${drops.length})${X}`,
    line,
    `  Top: ${s.top ? `${cg(s.top.grade)} ${s.top.id} ${s.top.year} ${s.top.make} ${s.top.model} (${money(s.top.asking)})` : "None"} | Avg vs Mkt: ${+s.avgDisc >= 0 ? "-" : "+"}${Math.abs(+s.avgDisc)}% | Cap: ${money(s.maxOtd)}`,
    ...(s.sorted.length ? s.sorted.slice(0, 8).map((r) => `  ${r.id.padEnd(7)} ${cg((r.grade || "-").padEnd(2))} ${String(r.score || "-").padStart(3)}/100 ${`${r.year} ${r.make} ${r.model}`.slice(0, 26).padEnd(26)} Ask:${money(r.asking).padStart(8)} OTD:${money(r.otd).padStart(8)} [${r.status}]`) : [`  ${D}No active vehicles yet.${X}`]),
    ...drops.slice(-3).reverse().map((d) => `  DROP ${d.id}: ${money(d.old_price)}->${money(d.new_price)} (${d.delta_pct}%)`),
    line,
  ].join("\n");
}

export function generateHtmlDashboard({ rows = [], drops = [], profile = null }) {
  const s = statsOf(rows, profile), pts = rows.filter((r) => +r.asking > 0 && +r.mileage > 0);
  const W = 700, H = 240, pL = 62, pR = 20, pT = 18, pB = 34;
  const maxMi = Math.max(80000, ...pts.map((p) => +p.mileage * 1.1)), maxPr = Math.max(s.maxOtd || 25000, ...pts.map((p) => +p.asking * 1.12));
  const xS = (v) => (pL + (v / maxMi) * (W - pL - pR)).toFixed(1), yS = (v) => (H - pB - (v / maxPr) * (H - pT - pB)).toFixed(1);
  const col = (g) => (!g ? "#94a3b8" : g[0] === "A" ? "#34d399" : g[0] === "B" ? "#38bdf8" : g[0] === "C" ? "#fbbf24" : "#fb7185");
  const grid = [0.25, 0.5, 0.75, 1].map((f) => `<line x1="${pL}" y1="${yS(maxPr * f)}" x2="${W - pR}" y2="${yS(maxPr * f)}" stroke="#1e293b"/><text x="${pL - 6}" y="${+yS(maxPr * f) + 4}" text-anchor="end" fill="#64748b" font-size="11">${money(maxPr * f)}</text><text x="${xS(maxMi * f)}" y="${H - 10}" text-anchor="middle" fill="#64748b" font-size="11">${Math.round((maxMi * f) / 1000)}k</text>`).join("");
  const dots = pts.map((p) => `<circle cx="${xS(+p.mileage)}" cy="${yS(+p.asking)}" r="6.5" fill="${col(p.grade)}" stroke="#0f172a" stroke-width="2"><title>${esc(`${p.id} ${p.year} ${p.make} ${p.model} ${money(p.asking)}`)}</title></circle><text x="${+xS(+p.mileage) + 8}" y="${+yS(+p.asking) + 4}" fill="#cbd5e1" font-size="11">${esc(p.id)}</text>`).join("");
  const cap = s.maxOtd > 0 && s.maxOtd <= maxPr ? `<line x1="${pL}" y1="${yS(s.maxOtd)}" x2="${W - pR}" y2="${yS(s.maxOtd)}" stroke="#f43f5e" stroke-dasharray="5,4"/>` : "";
  const counts = rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
  const funnel = Object.entries(counts).map(([st, n]) => `<div style="margin:6px 0;font-size:.84rem">${esc(st)}: <b>${n}</b></div>`).join("") || '<div class="m">Empty</div>';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Car-Ops Command Center</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0b1120;color:#f1f5f9;padding:20px}.w{max-width:1200px;margin:auto}.m{color:#94a3b8;font-size:.85rem}.k{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:14px 0}.c{background:#111827;border:1px solid #1f2937;border-radius:10px;padding:12px 14px}.g{display:grid;grid-template-columns:2fr 1fr;gap:12px;margin-bottom:14px}table{width:100%;border-collapse:collapse;font-size:.85rem}th,td{padding:8px 6px;border-bottom:1px solid #1e293b;text-align:left}th{color:#94a3b8;cursor:pointer}input,select{background:#0f172a;color:#f1f5f9;border:1px solid #334155;border-radius:6px;padding:5px 8px;margin-right:6px}a{color:#38bdf8}svg{width:100%;height:auto}</style></head>
<body><div class="w"><h1>Car-Ops Command Center</h1><div class="m">ZIP ${esc(profile?.buyer?.zip || "—")} | OTD Cap ${money(s.maxOtd)}</div>
<div class="k"><div class="c"><div class="m">ACTIVE</div><b>${s.active.length}/${rows.length}</b></div><div class="c"><div class="m">TOP DEAL</div><b>${s.top ? esc(`${s.top.grade || "-"} ${s.top.id}`) : "—"}</b></div><div class="c"><div class="m">AVG VS MKT</div><b>${+s.avgDisc >= 0 ? "-" : "+"}${Math.abs(+s.avgDisc)}%</b></div><div class="c"><div class="m">LOWEST OTD</div><b>${money(s.lowestOtd)}</b></div><div class="c"><div class="m">DROPS</div><b>${drops.length}</b></div></div>
<div class="g"><div class="c"><h3>Price vs. Mileage</h3><svg viewBox="0 0 ${W} ${H}">${grid}${cap}${dots}</svg></div><div class="c"><h3>Funnel</h3>${funnel}</div></div>
<div class="c"><div style="margin-bottom:10px"><input id="q" placeholder="Search..."/><select id="sf"><option value="active">Active</option><option value="all">All</option></select></div>
<table><thead><tr><th data-k="id">ID</th><th data-k="score">Grade</th><th data-k="year">Vehicle</th><th data-k="asking">Ask</th><th data-k="otd">OTD</th><th data-k="mileage">Miles</th><th data-k="status">Status</th><th>VIN</th></tr></thead><tbody id="tb"></tbody></table></div></div>
<script>const R=${JSON.stringify(rows).replace(/</g, "\\u003c")};let sk="score",sa=false;const mo=v=>+v?"$"+Math.round(Math.abs(+v)).toLocaleString("en-US"):"-";const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;");
function draw(){const q=document.getElementById("q").value.toLowerCase(),sf=document.getElementById("sf").value;
const f=R.filter(r=>(sf=="all"||!["passed","sold","purchased"].includes(r.status))&&(!q||Object.values(r).join(" ").toLowerCase().includes(q))).sort((a,b)=>(["score","asking","otd","mileage","year"].includes(sk)?(+a[sk]||0)-(+b[sk]||0):String(a[sk]||"").localeCompare(String(b[sk]||"")))*(sa?1:-1));
document.getElementById("tb").innerHTML=f.map(r=>'<tr><td><b>'+e(r.id)+'</b></td><td>'+e(r.grade||"-")+' '+e(r.score)+'</td><td>'+(r.url?'<a href="'+e(r.url)+'" target="_blank">'+e(r.year+' '+r.make+' '+r.model)+'</a>':e(r.year+' '+r.make+' '+r.model))+'</td><td>'+mo(r.asking)+'</td><td><b>'+mo(r.otd)+'</b></td><td>'+e(r.mileage||"-")+'</td><td>'+e(r.status)+'</td><td><code>'+e(r.vin||"-")+'</code></td></tr>').join("");}
["q","sf"].forEach(i=>document.getElementById(i).oninput=draw);document.querySelectorAll("th[data-k]").forEach(t=>t.onclick=()=>{sk=t.dataset.k;sa=!sa;draw();});draw();</script></body></html>`;
}
