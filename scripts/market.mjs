// 온비드 입찰결과 → market.json (공매 시장 리포트의 낙찰가율·낙찰률·경쟁 추이)
// 공공데이터포털 "한국자산관리공사_차세대 온비드 물건 입찰결과목록 조회서비스" (DATA_GO_KR_KEY)
// - 월 단위로 모아 시·도 × 종류별 통계만 저장 (화면에 올리는 파일을 작게 유지)
// - 매일: 지난달 1일 ~ 어제를 다시 받아 그 두 달을 새로 계산, 그 이전 달은 비어 있으면 채움(최대 12개월)
import { categoryOf, sidoOf, normKey } from "./auctions.mjs";

const BASE = "https://apis.data.go.kr/B010003/OnbidCltrBidRsltListSrvc2";
const OPS = ["getCltrBidRsltList2", "getCltrBidRsltList", "getOnbidCltrBidRsltList2", "getOnbidCltrBidRsltList"];
const PRPT = "0002,0003,0005,0006,0007,0008,0010,0011,0013";
const MONTHS = 12, ROWS = 1000;
const MAX_CALLS = Number(process.env.MARKET_MAX_CALLS || 600);
const CATS = ["apt", "offi", "rh", "sh", "land", "nrg", "indu", "etc"];
const FB = [0, 1, 2, 3, 4, 5, 6, 10];            // 유찰 횟수 구간 시작값 (0,1,2,3,4,5,6~9,10+)
const RB = [0, 30, 40, 50, 60, 70, 80, 90, 100, 110, 130]; // 낙찰가율 구간 시작값 (%)

const num = v => { if (v === null || v === undefined || v === "") return null; const n = Number(String(v).replace(/[,\s%]/g, "")); return Number.isFinite(n) ? n : null; };
const digits = v => String(v || "").replace(/\D/g, "");
const kst = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
const bucketIdx = (arr, v) => { let i = 0; while (i + 1 < arr.length && v >= arr[i + 1]) i++; return i; };

// 응답 항목 이름을 문서로 확인할 수 없어 후보·패턴으로 찾는다 (찾은 이름은 market.json의 fields에 기록)
const FIELD = {
  no: [/^cltrMngNo$/i],
  date: [/^opbdDt/i, /opbd.*(dt|dtm|de)$/i, /opbd/i],
  status: [/^pbctStatNm$/i, /StatNm$/i],
  statusCd: [/^pbctStatCd$/i, /StatCd$/i],
  apsl: [/^apslEvlAmt$/i, /apsl/i],
  minp: [/^lowstBidPrc$/i, /^lowstBidPrcIndctCont$/i, /lowstBidPrc/i, /lowst/i],
  win: [/^scfbAmt$/i, /^(scsbd|sccbd|scbd)(Amt|Prc)/i, /(scsbd|sccbd|scbd|sucs).*(amt|prc)/i, /bidAmt$/i],
  rate: [/^apslPrcCtrsScfbPrcRto$/i, /^(scsbd|sccbd|scbd).*(Rt|Rate)$/i, /(scsbd|sccbd|scbd).*(rt|rate)/i],
  bidders: [/^(vld|valid)/i, /vld.*(cnt|nmpr|num|co)/i],
  fails: [/^usbdNft$/i, /usbd/i],
  round: [/^pbctNsq$/i],
  sd: [/^lctnSdnm$/i], sgg: [/^lctnSggnm$/i],
  usgM: [/^cltrUsgMclsCtgrNm$/i], usgS: [/^cltrUsgSclsCtgrNm$/i],
  name: [/^onbidCltrNm$/i, /CltrNm$/i],
  method: [/^dspsMthodNm$/i]
};
// 아파트 면적대 (ratioA 열쇠)
const aptBand = (a) => (a < 60 ? 's' : a < 85 ? 'm' : 'l');

function findFields(sample) {
  const keys = Object.keys(sample || {}), out = {};
  for (const [f, pats] of Object.entries(FIELD)) {
    for (const p of pats) { const k = keys.find(k => p.test(k) && !(f === "win" && /rt$|rate/i.test(k)) && !(f === "bidders" && /invld|nvld/i.test(k))); if (k) { out[f] = k; break; } }
  }
  return out;
}

function parse(text) {
  const t = text.trim();
  if (t.startsWith("<")) {
    const m = t.match(/<returnAuthMsg>([^<]*)/)?.[1] || t.match(/<resultMsg>([^<]*)/)?.[1] || t.slice(0, 120);
    if (/NO_?DATA/i.test(m)) return { items: [], total: 0 };
    throw new Error(m);
  }
  const j = JSON.parse(t), d = j?.response ?? j;
  const h = d?.header || d?.result || {};
  const rc = String(h.resultCode ?? "00"), msg = String(h.resultMsg ?? "");
  if (rc === "03" || /NODATA/i.test(msg)) return { items: [], total: 0 };
  if (!["00", "0", "000", ""].includes(rc)) throw new Error(`${rc} ${msg}`);
  let items = d?.body?.items ?? [];
  if (items && !Array.isArray(items)) items = items.item ?? [];
  if (items && !Array.isArray(items)) items = [items];
  return { items: items.filter(i => i && typeof i === "object"), total: num(d?.body?.totalCount) };
}

export async function buildMarket(rawKey, { readJson, writeJson, nowKST, log = console.log }) {
  const key = normKey(rawKey);
  const prev = await readJson("market.json", null);
  const VERSION = 2;                                 // 계산 방식이 바뀌면 올려서 12개월을 다시 받는다
  const months = prev?.v === VERSION ? (prev.months || {}) : {};   // "YYYYMM" → { "시도|cat": bucket }
  let op = prev?.op || null, fields = null, sample = prev?.sample || null, calls = 0;
  const errors = [];

  async function call(params) {
    const tryOps = op ? [op] : OPS;
    const errs = [];
    for (const o of tryOps) {
      const u = new URL(`${BASE}/${o}`);
      Object.entries({ serviceKey: key, resultType: "json", cltrTypeCd: "0001", prptDivCd: PRPT, dspsMthodCd: "0001", ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
      calls++;
      try {
        const res = await fetch(u.href);
        const text = await res.text();
        if (res.status === 404 || /API not found|Unexpected errors/i.test(text.slice(0, 200))) { errs.push(`${o}: HTTP ${res.status}`); continue; }
        if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 120)}`);
        const r = parse(text);
        op = o; return r;
      } catch (e) { errs.push(`${o}: ${e.message}`); if (op) break; }
    }
    throw new Error(errs.join(" | ") || "호출 실패");
  }

  // 한 달(또는 기간) 전체 행 받기
  async function fetchRange(from, to) {
    const rows = [];
    for (let page = 1; page <= 200; page++) {
      if (calls >= MAX_CALLS) throw new Error(`호출 한도 ${MAX_CALLS}회 도달`);
      const { items, total } = await call({ pageNo: page, numOfRows: ROWS, opbdDtStart: from, opbdDtEnd: to });
      rows.push(...items);
      if (items.length < ROWS || (total != null && rows.length >= total)) break;
    }
    return rows;
  }

  function aggregate(rows) {
    if (rows.length && !fields) { fields = findFields(rows[0]); sample = rows[0]; }
    const F = fields || {}, g = r => k => (F[k] ? r[F[k]] : undefined);
    const byMonth = {}, seen = new Set(), recent = [], results = [];
    for (const r of rows) {
      const v = g(r);
      const date = digits(v("date")).slice(0, 8);
      if (date.length < 8) continue;
      const id = `${v("no")}|${date}|${r.pbctCdtnNo ?? ""}`;
      if (seen.has(id)) continue; seen.add(id);
      const st = String(v("status") || ""), cd = String(v("statusCd") || "");
      const won = cd === "0010" || /낙찰/.test(st), failed = cd === "0011" || /유찰/.test(st);
      if (!won && !failed) continue;
      // 입찰결과 API에는 시·도 항목이 없어 물건명(주소로 시작) 첫 낱말로 시·도를 정한다
      const nm = String(v("name") || "").trim();
      const sido = sidoOf(v("sd"), nm) || "기타";
      const cat = categoryOf(v("usgM"), v("usgS"), v("name")) || "etc";
      const apsl = num(v("apsl")), minp = num(v("minp")), win = num(v("win"));
      const round = num(v("round"));
      const fails = num(v("fails")) ?? (round && round > 1 ? round - 1 : 0);   // 회차 n = 앞서 n-1번 유찰
      let rate = num(v("rate"));
      if ((rate == null || rate <= 0) && win && apsl) rate = win / apsl * 100;
      const b = ((byMonth[date.slice(0, 6)] ||= {})[`${sido}|${cat}`] ||= { a: 0, f: 0, r: 0, rn: 0, m: 0, b: 0, bn: 0, fr: FB.map(() => [0, 0]), h: RB.map(() => 0) });
      { const no = String(v("no") || ""); if (no) results.push([no, `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`, won ? 1 : 0, win || 0, minp || 0, apsl || 0, num(v("bidders")) ?? null]); }
      if (failed) { b.f++; continue; }
      b.a++;
      const bidders = num(v("bidders"));
      if (bidders != null) { b.b += bidders; b.bn++; }
      if (rate != null && rate >= 10 && rate <= 300) {
        b.r += rate; b.rn++; b.h[bucketIdx(RB, rate)]++;
        const fi = bucketIdx(FB, fails); b.fr[fi][0]++; b.fr[fi][1] += rate;
        if (win && minp) b.m += win / minp * 100;       // 최저가 대비 낙찰가 (rn과 같은 개수 기준)
      }
      recent.push({ d: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`, t: nm.slice(0, 60), sido, sgg: String(v("sgg") || nm.split(/\s+/)[1] || ""), cat, apsl, win, rate: rate == null ? null : Math.round(rate * 10) / 10, n: bidders, fails });
    }
    for (const m of Object.values(byMonth)) for (const b of Object.values(m)) { b.r = Math.round(b.r * 10) / 10; b.m = Math.round(b.m * 10) / 10; b.fr = b.fr.map(([n, s]) => [n, Math.round(s * 10) / 10]); }
    return { byMonth, recent, results };
  }

  const today = kst(), y = kst(Date.now() - 864e5);
  const ym = (d, back) => { const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1 - back, 1)); return dt.toISOString().slice(0, 7).replace("-", ""); };
  const lastDay = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(4, 6), 0)).toISOString().slice(0, 10).replace(/-/g, "");
  const want = [...Array(MONTHS)].map((_, i) => ym(today, i));       // 이번 달부터 거꾸로 12개월
  const refresh = new Set(want.slice(0, 2));                        // 이번 달·지난달은 매일 새로
  let recentAll = [], resultsAll = [];

  for (const m of want) {
    if (!refresh.has(m) && months[m]) continue;
    const from = m + "01", to = refresh.has(m) && m === want[0] ? y : lastDay(m);
    if (from > to) { months[m] = months[m] || {}; continue; }
    try {
      const rows = await fetchRange(from, to);
      const { byMonth, recent, results } = aggregate(rows);
      resultsAll.push(...results);
      months[m] = byMonth[m] || {};
      if (refresh.has(m)) recentAll.push(...recent);
      log(`  입찰결과 ${m}: ${rows.length}행 (호출 누적 ${calls})`);
      if (!rows.length && !fields) errors.push(`${m}: 결과 0건`);
    } catch (e) { errors.push(`${m}: ${e.message}`); if (/한도|SERVICE_KEY|NOT_REGISTERED|등록되지|LIMITED/i.test(e.message)) break; }
  }
  for (const k of Object.keys(months)) if (!want.includes(k)) delete months[k];

  recentAll.sort((a, b) => b.d.localeCompare(a.d));
  const out = {
    v: VERSION, source: "한국자산관리공사 온비드 입찰결과 (공공데이터포털)", updatedAt: nowKST(), op, fields: fields || prev?.fields || null, sample,
    fb: FB, rb: RB, cats: CATS, months,
    recent: recentAll.length ? recentAll.filter(r => r.rate != null).slice(0, 400) : (prev?.recent || []),
    calls, errors,
    // 법원경매 통계는 buildCourtMarket이 채운다 (여기서는 지우지 않고 그대로 둔다)
    ...(prev?.monthsC ? { monthsC: prev.monthsC, recentC: prev.recentC || [], sourceC: prev.sourceC, updatedAtC: prev.updatedAtC } : {})
  };
  await writeJson("market.json", out, true);
  // 등급 검증용 결과 모음: [물건번호, 개찰일, 낙찰1/유찰0, 낙찰가, 최저가, 감정가, 응찰자] (200일 보관)
  try {
    const prevR = await readJson("bid-results.json", { rows: [] }), map = new Map();
    for (const r of [...(prevR.rows || []), ...resultsAll]) map.set(r[0] + "|" + r[1], r);
    const cut = new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10);
    const rowsR = [...map.values()].filter(r => r[1] >= cut).sort((a, b) => b[1].localeCompare(a[1]));
    await writeJson("bid-results.json", { updatedAt: nowKST(), fields: ["no", "date", "won", "win", "minp", "apsl", "bidders"], rows: rowsR }, true);
  } catch (e) { log("  bid-results 저장 실패: " + e.message); }
  log(`market.json: ${Object.keys(months).length}개월, 호출 ${calls}회${errors.length ? ", 오류 " + errors.slice(0, 3).join(" / ") : ""}`);
  if (!op) throw new Error("입찰결과 API 주소를 찾지 못했어요: " + errors.slice(0, 2).join(" / "));
}

// 법원경매 매각결과(court-results.json) → market.json 의 monthsC·recentC (온비드 months와 같은 모양)
// - court-results.json은 60일치만 남기므로, 달마다 새로 계산한 값이 예전 값보다 건수가 적으면 예전 값을 유지한다
export async function buildCourtMarket({ readJson, writeJson, nowKST, log = console.log }) {
  const cr = await readJson("court-results.json", null);
  const mk = await readJson("market.json", null);
  if (!cr?.rows?.length || !mk) { log("법원경매 시장 통계: 결과 파일이 없어 건너뜀"); return; }
  const byMonth = {}, recent = [];
  for (const [id, date, won, amt, minp, apsl, sido, sgg, cat, fails] of cr.rows) {
    const b = ((byMonth[date.slice(0, 7).replace("-", "")] ||= {})[`${sido || "기타"}|${cat || "etc"}`] ||= { a: 0, f: 0, r: 0, rn: 0, m: 0, b: 0, bn: 0, fr: FB.map(() => [0, 0]), h: RB.map(() => 0) });
    if (!won) { b.f++; continue; }
    b.a++;
    const rate = amt && apsl ? amt / apsl * 100 : null;
    if (rate != null && rate >= 10 && rate <= 300) {
      b.r += rate; b.rn++; b.h[bucketIdx(RB, rate)]++;
      const fi = bucketIdx(FB, fails || 0); b.fr[fi][0]++; b.fr[fi][1] += rate;
      if (minp) b.m += amt / minp * 100;
      recent.push({ d: date, t: "", sido, sgg, cat, apsl, win: amt, rate: Math.round(rate * 10) / 10, n: null, fails, id });
    }
  }
  for (const m of Object.values(byMonth)) for (const b of Object.values(m)) { b.r = Math.round(b.r * 10) / 10; b.m = Math.round(b.m * 10) / 10; b.fr = b.fr.map(([n, s]) => [n, Math.round(s * 10) / 10]); }
  const tot = cells => Object.values(cells || {}).reduce((s, b) => s + b.a + b.f, 0);
  const monthsC = { ...(mk.monthsC || {}) };
  for (const [m, cells] of Object.entries(byMonth)) if (tot(cells) >= tot(monthsC[m])) monthsC[m] = cells;
  const keep = Object.keys(monthsC).sort().slice(-12);
  for (const k of Object.keys(monthsC)) if (!keep.includes(k)) delete monthsC[k];
  recent.sort((a, b) => b.d.localeCompare(a.d));
  // 예상 낙찰가용: 최저가 대비 낙찰가 비율의 중간값을 지역·종류·유찰횟수(0,1,2,3회 이상)별로 (최근 60일 낙찰)
  // 2026-12 검증: 지역·종류 평균만 쓸 때 오차 중간값 12% → 유찰횟수까지 나누면 8.8% (아파트 31% → 8.5%)
  const grp = {};
  for (const [id, date, won, amt, minp, apsl, sido, sgg, cat, fails] of cr.rows) {
    if (!won || !amt || !minp) continue;
    const v = amt / minp; if (v < 0.5 || v > 5) continue;
    const f = Math.min(fails || 0, 3);
    for (const k of [`${sido}|${sgg}|${cat}|${f}`, `${sido}|${cat}|${f}`, `*|${cat}|${f}`, `*|*|${f}`]) (grp[k] ||= []).push(v);
  }
  const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  // 시군구 칸은 5건 이상, 나머지는 8건 이상일 때만 쓴다 (2026-12 교차검증: 시군구 단계를 더하면 오차 중간값 7.4% → 7.0%)
  // [중간값, 건수, 하위20%, 상위20%] — 20%·80% 값은 AI 의견의 입찰가 범위(보수적·적극적)에 쓴다 (교차검증 적중 약 53%, 목표 50%)
  const qt = (a, q) => { const b = [...a].sort((x, y) => x - y), p = (b.length - 1) * q, i = Math.floor(p); return b[i] + (b[Math.min(i + 1, b.length - 1)] - b[i]) * (p - i); };
  const r1 = v => Math.round(v * 1000) / 10;
  // 2026-12-22 개선: 칸 값을 그대로 쓰지 않고, 한 단계 넓은 칸(시군구→시도→전국 종류→전국 전체) 값 쪽으로 건수만큼 당겨 쓴다
  //   (가중치 = 건수/(건수+20), 로그 기준 · 칸은 전처럼 시군구 5건, 나머지 8건 이상일 때만 둔다)
  //   매각 전 기준 교차검증(12/1~12/21 낙찰 5,072건): ±10% 이내 58.5% → 59.9%, ±20% 이내 89.0% → 90.6% · 기간을 앞뒤로 나눠도 둘 다 좋아짐
  const SHR = 20, parentOf = (k) => { const p = k.split('|'); return p.length === 4 ? `${p[0]}|${p[2]}|${p[3]}` : p[0] !== '*' ? `*|${p[1]}|${p[2]}` : p[1] !== '*' ? `*|*|${p[2]}` : null; };
  const depth = (k) => { let d = 0, x = k; while ((x = parentOf(x))) d++; return d; };
  const RC = {};
  for (const k of Object.keys(grp).sort((a, b) => depth(a) - depth(b))) {
    const a = grp[k], n = a.length;
    if (n < (k.split('|').length === 4 ? 5 : 8)) continue;
    let pk = parentOf(k); while (pk && !RC[pk]) pk = parentOf(pk);
    const md = med(a), par = pk ? RC[pk] : null, w = n / (n + SHR);
    const m = par ? Math.exp(w * Math.log(md) + (1 - w) * Math.log(par._m)) : md;
    RC[k] = { _m: m, _lo: qt(a, .2) / md, _hi: qt(a, .8) / md, n };
  }
  mk.ratioC = Object.fromEntries(Object.entries(RC).map(([k, v]) => [k, [r1(v._m), v.n, r1(v._m * v._lo), r1(v._m * v._hi)]]));
  // 2026-12-23 추가: 아파트는 전용면적대(60㎡ 미만 s · 60~85㎡ m · 85㎡ 이상 l)로 한 번 더 나눈 값 [중간값, 건수]
  //   쓰는 쪽에서 위 ratioC 값에서 시작해 전국→시도→시군구 면적대 칸 쪽으로 건수만큼 당긴다 (가중치 = 건수/(건수+20), 로그 기준)
  //   매각 전 기준 순차 검증(12/7~12/22 낙찰 4,939건): 아파트 ±10% 이내 61.9% → 63.7%, 전체 58.4% → 59.2% · 앞뒤 기간 둘 다 좋아짐, ±20%는 그대로
  const ga = {};
  for (const [id, date, won, amt, minp, apsl, sido, sgg, cat, fails, area] of cr.rows) {
    if (!won || !amt || !minp || cat !== 'apt' || !area) continue;
    const v = amt / minp; if (v < 0.5 || v > 5) continue;
    const f = Math.min(fails || 0, 3), A = aptBand(area);
    for (const k of [`${sido}|${sgg}|apt|${f}|${A}`, `${sido}|apt|${f}|${A}`, `*|apt|${f}|${A}`]) (ga[k] ||= []).push(v);
  }
  mk.ratioA = Object.fromEntries(Object.entries(ga).filter(([k, a]) => a.length >= (k.startsWith('*') || k.split('|').length < 5 ? 8 : 5)).map(([k, a]) => [k, [r1(med(a)), a.length]]));
  // 유찰 횟수별로 실제 매각된 비율 [매각, 전체] (같은 기일에 유찰된 것 포함)
  const sell = {};
  for (const [id, date, won, amt, minp, apsl, sido, sgg, cat, fails] of cr.rows) {
    // 유찰 줄의 유찰 횟수는 이번 유찰까지 센 값이라 하나 빼서 '이번 기일 전 유찰 횟수'로 맞춘다
    const f = Math.min(Math.max((fails || 0) - (won ? 0 : 1), 0), 3);
    for (const k of [`${sido}|${cat}|${f}`, `*|${cat}|${f}`, `*|*|${f}`]) { const x = (sell[k] ||= [0, 0]); x[1]++; if (won) x[0]++; }
  }
  mk.sellC = Object.fromEntries(Object.entries(sell).filter(([, x]) => x[1] >= 20));
  mk.monthsC = monthsC; mk.recentC = recent.slice(0, 400); mk.sourceC = "대법원 법원경매정보 매각결과"; mk.updatedAtC = nowKST();
  await writeJson("market.json", mk, true);
  log(`법원경매 시장 통계: ${Object.keys(monthsC).length}개월, 최근 결과 ${recent.length}건`);
}
