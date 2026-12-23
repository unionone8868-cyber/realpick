// 매각이 끝난 법원경매 물건: "리얼픽 예상 낙찰가 → 실제 낙찰가"를 court-done.json에 모은다 (화면: 시장 리포트 > 법원경매)
// - 예상가는 매각 전에 사이트가 보여준 값(court-snap.json)을 먼저 쓰고,
//   기록이 없던 날(기록 시작 전)은 그 매각기일 '이전'의 낙찰 결과만으로 계산한 값을 쓴다 (나중 결과를 미리 보고 맞히는 일 없음)
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
const rd = async (f, d) => { try { return JSON.parse(await readFile(new URL("../" + f, import.meta.url), "utf8")); } catch { return d; } };
const cr = await rd("court-results.json", { rows: [] }), snap = (await rd("court-snap.json", { ids: {} })).ids || {};
const rows = cr.rows.filter((r) => r[1] && r[4] && r[5]);
const dates = [...new Set(rows.map((r) => r[1]))].sort();
const med = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };
const keys = (r) => { const f = Math.min(r[9] || 0, 3); return [`${r[6]}|${r[7]}|${r[8]}|${f}`, `${r[6]}|${r[8]}|${f}`, `*|${r[8]}|${f}`, `*|*|${f}`]; };
function model(train) {
  const g = {};
  for (const r of train) { if (!r[2] || !r[3]) continue; const q = r[3] / r[4]; if (!(q > 0.5 && q < 5)) continue; for (const k of keys(r)) (g[k] ||= []).push(q); }
  const m = {}; for (const [k, a] of Object.entries(g)) if (a.length >= (k.split("|").length === 4 && !k.startsWith("*") ? 5 : 8)) m[k] = med(a);
  return m;
}
const cutDate = new Date(Date.now() + 9 * 3600e3 - 30 * 864e5).toISOString().slice(0, 10);
const out = [];
for (const D of dates) {
  if (D < cutDate) continue;
  const before = rows.filter((r) => r[1] < D);
  const M = before.filter((r) => r[2]).length >= 300 ? model(before) : null;
  for (const r of rows.filter((x) => x[1] === D && x[2] && x[3])) {
    const [id, date, , amt, minp, apsl, sido, sgg, cat, fails, area] = r;
    const s = snap[id]; let pred = null, src = "";
    if (s && s[5] && s[0] === date.slice(2).replace(/-/g, "") && Math.abs(s[1] - minp / 1e4) <= 1) { pred = s[5] * 1e4; src = "s"; }
    else if (M) { const k = keys(r).find((k) => M[k]); if (k) { pred = Math.round(minp * M[k] / 1e4) * 1e4; src = "b"; } }
    if (!pred) continue;
    out.push([id, date, sido, sgg, cat, area || null, apsl, minp, amt, pred, fails || 0, src]);
  }
}
out.sort((a, b) => b[1].localeCompare(a[1]) || b[8] - a[8]);
const err = out.map((x) => Math.abs(x[9] - x[8]) / x[8] * 100);
const pct = (f) => err.length ? Math.round(err.filter(f).length / err.length * 100) : null;
const sum = { n: out.length, w10: pct((e) => e <= 10), w20: pct((e) => e <= 20), med: err.length ? Math.round(med(err) * 10) / 10 : null, from: out.at(-1)?.[1] || null, to: out[0]?.[1] || null };
await writeFile(new URL("../court-done.json", import.meta.url), JSON.stringify({
  updatedAt: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + "+09:00",
  note: "최근 30일 매각(낙찰)된 법원경매 물건의 리얼픽 예상 낙찰가와 실제 낙찰가. src s=매각 전 사이트 표시값, b=그 매각기일 이전 결과만으로 계산",
  fields: ["id", "date", "sido", "sgg", "cat", "area", "apsl", "minp", "amt", "pred", "fails", "src"], sum, rows: out.slice(0, 5000),
}));
console.log("court-done.json:", sum);
// 홈 배너용 요약 (court-acc.json): 매각 전 사이트에 실제로 보여 준 예상가(src s)만으로 계산
//   hit = 100 − 평균 절대오차(%), ratio = 예상가 ÷ 낙찰가 평균(%), w10 = 오차 ±10% 이내 비율
{
  const S = out.filter((x) => x[11] === "s"), e = S.map((x) => (x[9] - x[8]) / x[8] * 100), a = e.map(Math.abs);
  const avg = (v) => v.reduce((t, x) => t + x, 0) / v.length, r1 = (x) => Math.round(x * 10) / 10;
  const acc = S.length ? { n: S.length, hit: r1(100 - avg(a)), ratio: r1(100 + avg(e)), w10: r1(a.filter((x) => x <= 10).length / a.length * 100),
    from: S.at(-1)[1], to: S[0][1] } : null;
  // 주간 거의 적중 5건: 지난주(월~일, 한국 시간) 매각 중 예상가와 낙찰가 차이가 10만 원 이하인 물건
  //   - 아주 싼 물건(낙찰가 3천만 원 미만)은 빼고, 같은 시군구·같은 종류는 1건만 (한 매수자가 같은 비율로 사들인 묶음이 몰리지 않게)
  //   - 지난주에 5건이 안 되면 최근 14일로 넓힌다. 차이가 작은 순
  const today = new Date(Date.now() + 9 * 3600e3), dow = (today.getUTCDay() + 6) % 7;
  const wkEnd = new Date(today - (dow + 1) * 864e5).toISOString().slice(0, 10), wkStart = new Date(today - (dow + 7) * 864e5).toISOString().slice(0, 10);
  const pickHits = (from, to) => {
    const seen = new Set(), H = [];
    for (const x of S.filter((x) => x[1] >= from && x[1] <= to && x[8] >= 3e7 && Math.abs(x[9] - x[8]) <= 1e5).sort((a, b) => Math.abs(a[9] - a[8]) - Math.abs(b[9] - b[8]) || b[8] - a[8])) {
      const k = x[2] + "|" + x[3] + "|" + x[4]; if (seen.has(k)) continue; seen.add(k);
      const m = String(x[0]).match(/^C[A-Z]\d+-(\d{4})0130(\d+)-(\d+)$/);
      H.push({ case: m ? `${m[1]}타경${+m[2]}${+m[3] > 1 ? `(${m[3]})` : ""}` : x[0], date: x[1], sido: x[2], sgg: x[3], cat: x[4], pred: x[9], amt: x[8] });
      if (H.length >= 5) break;
    }
    return H;
  };
  let hits = pickHits(wkStart, wkEnd), hitFrom = wkStart, hitTo = wkEnd;
  if (hits.length < 5) { hitTo = S[0]?.[1] || wkEnd; hitFrom = new Date(Date.parse(hitTo) - 13 * 864e5).toISOString().slice(0, 10); hits = pickHits(hitFrom, hitTo); }
  // 아파트는 최소 1건: 위에서 아파트가 안 뽑혔으면, 같은 기간 아파트 중 차이가 가장 작은 1건(낙찰가의 0.3% 이내)을 마지막 칸에 넣는다
  if (!hits.some((h) => h.cat === "apt")) {
    const ap = S.filter((x) => x[4] === "apt" && x[1] >= hitFrom && x[1] <= hitTo && x[8] >= 3e7 && Math.abs(x[9] - x[8]) <= x[8] * 0.003)
      .sort((a, b) => Math.abs(a[9] - a[8]) / a[8] - Math.abs(b[9] - b[8]) / b[8])[0];
    if (ap) {
      const m = String(ap[0]).match(/^C[A-Z]\d+-(\d{4})0130(\d+)-(\d+)$/);
      const h = { case: m ? `${m[1]}타경${+m[2]}${+m[3] > 1 ? `(${m[3]})` : ""}` : ap[0], date: ap[1], sido: ap[2], sgg: ap[3], cat: ap[4], pred: ap[9], amt: ap[8] };
      if (hits.length >= 5) hits[4] = h; else hits.push(h);
    }
  }
  if (acc) Object.assign(acc, { hits, hitFrom, hitTo });
  await writeFile(new URL("../court-acc.json", import.meta.url), JSON.stringify({ updatedAt: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + "+09:00",
    note: "매각 전 리얼픽 화면에 표시한 예상 낙찰가와 실제 낙찰가 비교 (최근 30일). hit=100-평균 절대오차, ratio=예상가/낙찰가 평균, hits=지난주 예상가·낙찰가 차이 10만 원 이하 물건(아파트 1건은 0.3% 이내 허용)", acc }));
  console.log("court-acc.json:", acc);
}

// 같은 건물·단지 지난 경매 이력: court-hist/00~31.json (건물 열쇠 bk로 나눔). 물건 상세에서 그 물건의 열쇠가 든 파일 하나만 받는다
const HN = 32, hshard = (k) => { let h = 0; for (const ch of String(k)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % HN; };
const H = Array.from({ length: HN }, () => ({}));
for (const r of cr.rows) {
  const bk = r[11]; if (!bk) continue;
  (H[hshard(bk)][bk] ||= []).push([r[0], r[1], r[2] ? 1 : 0, r[3] || 0, r[4] || 0, r[5] || 0, r[9] || 0, r[10] || null, r[8]]);
}
await rm(new URL("../court-hist/", import.meta.url), { recursive: true, force: true });
await mkdir(new URL("../court-hist/", import.meta.url), { recursive: true });
for (let i = 0; i < HN; i++) {
  for (const k in H[i]) H[i][k].sort((a, b) => b[1].localeCompare(a[1]));
  await writeFile(new URL(`../court-hist/${String(i).padStart(2, "0")}.json`, import.meta.url), JSON.stringify({ f: ["id", "date", "won", "amt", "minp", "apsl", "fails", "area", "cat"], k: H[i] }));
}
console.log("court-hist:", H.reduce((s, h) => s + Object.keys(h).length, 0), "개 건물");
