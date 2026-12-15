// AI 의견 자동 채점: 매각기일이 지난 법원경매 물건의 AI 의견(입찰가 범위·예상 낙찰가)을 실제 결과와 비교해 ai-score.json에 남긴다.
// - auction_ai 표는 누구나 읽을 수 있는 표라, 사이트와 같은 공개 키(config.js)로 읽는다 (비밀 키 필요 없음)
// - 실제 결과는 court-results.json (법원경매정보 매각결과)
import { readFile, writeFile } from "node:fs/promises";

const cfgTxt = await readFile(new URL("../config.js", import.meta.url), "utf8");
const pick = (k) => (cfgTxt.match(new RegExp(k + "\\s*:\\s*['\"]([^'\"]+)['\"]")) || [])[1];
const URL_ = pick("supabaseUrl"), KEY = pick("supabaseAnonKey");
if (!URL_ || !KEY) { console.log("config.js에 Supabase 주소/공개 키가 없어 건너뜀"); process.exit(0); }

const res = await fetch(`${URL_}/rest/v1/auction_ai?select=id,data,created_at&id=like.C*`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } }).catch((e) => ({ ok: false, status: String(e) }));
if (!res.ok) { console.log("auction_ai 읽기 실패", res.status); process.exit(0); }
const ops = await res.json();
const cr = JSON.parse(await readFile(new URL("../court-results.json", import.meta.url), "utf8"));
// 같은 물건의 결과 중, 의견을 만든 날 이후의 첫 매각기일 결과
const byId = new Map();
for (const r of cr.rows) { const a = byId.get(r[0]) || []; a.push(r); byId.set(r[0], a); }
const out = [];
for (const o of ops) {
  const d = o.data || {}; if ((d.v || 0) < 5) continue;
  const made = String(o.created_at).slice(0, 10);
  const r = (byId.get(o.id) || []).filter((x) => x[1] >= made).sort((a, b) => a[1].localeCompare(b[1]))[0];
  if (!r) continue;
  const [, date, won, amt, minp] = r, rg = d.range;
  const row = { id: o.id, made, date, minp: d.minp, sold: !!won };
  if (won && amt) {
    row.amt = amt;
    if (rg) { row.inRange = amt >= rg.lo && amt <= rg.hi; row.err = Math.round(Math.abs(rg.mid - amt) / amt * 1000) / 10; row.side = amt < rg.lo ? "낮게" : amt > rg.hi ? "높게" : "범위 안"; }
  }
  out.push(row);
}
const sold = out.filter((x) => x.sold), withR = sold.filter((x) => x.inRange != null);
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
const sum = { updatedAt: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + "+09:00",
  note: "AI 의견을 만든 뒤 열린 매각기일 결과와 비교 (범위 = 입찰가 가이드 보수적~적극적, 오차 = 보통(중간값) 금액 기준)",
  scored: out.length, sold: sold.length, unsold: out.length - sold.length,
  inRangePct: withR.length ? Math.round(withR.filter((x) => x.inRange).length / withR.length * 100) : null,
  medianErrPct: med(withR.map((x) => x.err)), items: out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200) };
await writeFile(new URL("../ai-score.json", import.meta.url), JSON.stringify(sum));
console.log("AI 의견 채점", sum.scored, "건 · 낙찰", sum.sold, "· 범위 적중", sum.inRangePct, "% · 중간 오차", sum.medianErrPct, "%");
