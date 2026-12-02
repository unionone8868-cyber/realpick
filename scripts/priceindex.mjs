// 감정가를 '오늘 가격'으로 고치기: 한국부동산원 R-ONE 월간 통계(REB_KEY)
// - 토지·상가·공장: (월) 지역별 지가변동률 → 감정평가 다음 달부터 지난달까지 누적
// - 아파트·빌라·오피스텔·주택: (월) 매매가격지수 → 지난달 지수 ÷ 감정평가 달 지수
// - 표가 바뀌거나 못 찾으면 아무것도 고치지 않는다 (실행 기록에 이유를 남김)
const API = "https://www.reb.or.kr/r-one/openapi";
const LAND_TBL = "A_2024_00903";                 // (월) 지역별 지가변동률
const norm = s => String(s || "").replace(/\s+/g, "").replace(/(특별자치시|특별자치도|특별시|광역시|자치시)$/, "")
  .replace(/^(서울|부산|대구|인천|광주|대전|울산|세종)(특별시|광역시|특별자치시)?/, "$1")
  .replace(/^(경기|강원|충청북|충청남|전라북|전북|전라남|경상북|경상남|제주)(특별자치)?도?/, m => ({ 충청북: "충북", 충청남: "충남", 전라북: "전북", 전라남: "전남", 경상북: "경북", 경상남: "경남" })[m.replace(/(특별자치)?도$/, "")] || m.replace(/(특별자치)?도$/, ""));
const ymOf = d => String(d || "").replace(/\D/g, "").slice(0, 6);
const ymFromDesc = r => { const s = String(r.WRTTIME_IDTFR_ID || r.WRTTIME_DESC || ""); const m = s.match(/(\d{4})\D*(\d{1,2})/); return m ? m[1] + m[2].padStart(2, "0") : null; };

async function getRows(key, params, log) {
  const rows = [];
  for (let p = 1; p <= 80; p++) {
    const qs = new URLSearchParams({ KEY: key, Type: "json", pIndex: String(p), pSize: "1000", ...params });
    let j = null;
    for (let t = 0; t < 3 && !j; t++) {          // 한 페이지가 끊겨도 전체를 버리지 않도록 3번까지 다시 시도
      try { const res = await fetch(`${API}/SttsApiTblData.do?${qs}`, { signal: AbortSignal.timeout(30000) }); j = await res.json().catch(() => null); }
      catch (e) { if (t === 2) throw e; }
      if (!j) await new Promise(r => setTimeout(r, 1500 * (t + 1)));
    }
    if (!j) throw new Error("응답이 JSON이 아님");
    if (j.RESULT && !j.SttsApiTblData) { if (p === 1) throw new Error(j.RESULT.MESSAGE || j.RESULT.CODE || "결과 없음"); break; }
    const arr = j.SttsApiTblData || [];
    const total = Number(arr[0]?.head?.[0]?.list_total_count || 0);
    const got = arr[1]?.row || [];
    rows.push(...got);
    if (!got.length || rows.length >= total) break;
  }
  return rows;
}
async function tableList(key) {
  const res = await fetch(`${API}/SttsApiTbl.do?${new URLSearchParams({ KEY: key, Type: "json", pIndex: "1", pSize: "1000" })}`);
  const j = await res.json().catch(() => null);
  const arr = j?.SttsApiTbl || [];
  return arr[1]?.row || [];
}
// 행 → { 지역키: { YYYYMM: 값 } }
function byRegion(rows, itemRe) {
  const out = {};
  for (const r of rows) {
    if (itemRe && r.ITM_NM && !itemRe.test(r.ITM_NM)) continue;
    const ym = ymFromDesc(r); const v = Number(r.DTA_VAL);
    if (!ym || !isFinite(v)) continue;
    const full = String(r.CLS_FULLNM || r.CLS_NM || "").split(">").map(norm).filter(Boolean).join(">");
    (out[full] ||= {})[ym] = v;
  }
  return out;
}

export async function loadPriceIndex(cache, { log = console.log } = {}) {
  const key = process.env.REB_KEY;
  if (!key) { log("  가격지수: REB_KEY가 없어 건너뜁니다"); return null; }
  const c = cache.reb ||= {};
  if (c.t && Date.now() - c.t < 6 * 864e5 && c.land && !c.landErr) return c;     // 1주일에 한 번만 새로 받는다
  const y0 = new Date().getFullYear() - 12, y1 = new Date().getFullYear();
  // 지가변동률: 표가 커서(한 달에 읍·면·동까지 약 5,400행) 달 단위로 나눠 받고, 받은 달은 쌓아 둔다
  //  - 2023년 1월부터 지난달까지. 한 번 실행에 최대 LAND_PAGES쪽만 받고 나머지는 다음 실행에 이어서 받음
  //  - 읍·면·동 행은 버리고 시·도·시군구(구)까지만 남긴다
  try {
    const lm = c.landM ||= {};
    const months = [];
    const now = new Date(Date.now() + 9 * 3600e3);
    for (let d = new Date(Date.UTC(2023, 0, 1)); d < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7).replace("-", ""));
    const recent = new Set(months.slice(-2));               // 최근 두 달은 고쳐서 다시 나올 수 있어 매번 다시 받음
    let pages = 0, got = 0; const LAND_PAGES = 200;
    for (const ym of months.slice().reverse()) {
      if (lm[ym] && !recent.has(ym)) continue;
      if (pages >= LAND_PAGES) break;
      let rows = [];
      try { rows = await getRows(key, { STATBL_ID: LAND_TBL, DTACYCLE_CD: "MM", ITM_ID: "100001", START_WRTTIME: ym, END_WRTTIME: ym }, log); }
      catch (e) { if (/없/.test(e.message)) continue; throw e; }   // 아직 발표 전인 달은 건너뜀
      pages += Math.max(1, Math.ceil(rows.length / 1000));
      const keep = rows.filter(r => !/(동|가|읍|면|리|\d가)$/.test(String(r.CLS_FULLNM || "").split(">").pop().replace(/\(.*?\)/g, "")));
      const m = byRegion(keep, /변동률/), flat = {};
      for (const [k, v] of Object.entries(m)) if (v[ym] != null) flat[k] = v[ym];
      if (Object.keys(flat).length) { lm[ym] = flat; got++; }
    }
    const land = {};
    for (const [ym, regs] of Object.entries(lm)) for (const [k, v] of Object.entries(regs)) (land[k] ||= {})[ym] = v;
    c.land = Object.keys(land).length ? land : null;
    c.landMonths = Object.keys(lm).length; c.landNew = got;
    c.landErr = Object.keys(lm).length < months.length ? `아직 ${months.length - Object.keys(lm).length}달 남음 (다음 실행에 이어서)` : null;
  } catch (e) { c.landErr = e.message; }
  try {
    if (!c.houseTbl) {
      const tbls = await tableList(key);
      const pick = re => tbls.filter(t => re.test(t.STATBL_NM || "")).sort((a, b) => String(a.STATBL_NM).length - String(b.STATBL_NM).length)[0];
      const t = pick(/\(월\).*매매가격지수.*주택종합/) || pick(/\(월\).*주택종합.*매매가격지수/) || pick(/\(월\).*매매가격지수/);
      c.houseTbl = t ? { id: t.STATBL_ID, nm: t.STATBL_NM } : null;
    }
    if (c.houseTbl) {
      let rows = [];
      for (const [s, e] of [[`${y0}01`, `${y1}12`], [String(y0), String(y1)]]) {
        try { rows = await getRows(key, { STATBL_ID: c.houseTbl.id, DTACYCLE_CD: "MM", START_WRTTIME: s, END_WRTTIME: e }, log); if (rows.length) break; } catch (er) { c.houseErr = er.message; }
      }
      if (rows.length) { c.house = byRegion(rows, /지수/); c.houseErr = null; }
    } else c.houseErr = "주택 매매가격지수 표를 찾지 못함";
  } catch (e) { c.houseErr = e.message; }
  c.t = Date.now();
  const n = o => o ? Object.keys(o).length : 0;
  log(`  가격지수: 지가변동률 지역 ${n(c.land)}곳 · ${c.landMonths || 0}개월치(이번에 ${c.landNew || 0}개월 받음)${c.landErr ? ` (오류: ${c.landErr})` : ""}, 주택 매매가격지수(${c.houseTbl?.nm || "-"}) 지역 ${n(c.house)}곳${c.houseErr ? ` (오류: ${c.houseErr})` : ""}`);
  return c;
}

// 지역 찾기: 시군구(구까지) → 시 → 시·도 → 전국
function seriesFor(tbl, sido, sgg) {
  if (!tbl) return null;
  const sd = norm(sido), parts = String(sgg || "").split(/\s+/).filter(Boolean).map(norm);
  const keys = Object.keys(tbl);
  const flat = x => x.replace(/>/g, "");
  // 정확히 같은 이름 → 같은 시·도 안에서 '마지막 단계 이름'이 정확히 같은 지역 (예: 경기>동부1권>남양주시). 양주시≠남양주시
  const last = x => x.split(">").pop();
  const tryKey = cands => { for (const k of cands) { const hit = keys.find(x => flat(x) === flat(k)) || (k.includes(">") && keys.find(x => x.split(">")[0] === sd && (last(x) === last(k) || last(x) === k.split(">").slice(1).join("")))); if (hit) return [hit, tbl[hit]]; } return null; };
  return tryKey([[sd, ...parts].join(">"), parts.length ? [sd, parts[0]].join(">") : null, sd].filter(Boolean)) || tryKey(["전국"]);
}

export function applyPriceIndex(items, idx, { log = console.log } = {}) {
  if (!idx || (!idx.land && !idx.house)) return;
  let n = 0;
  const lastYm = s => Object.keys(s).sort().pop();
  for (const it of items) {
    if (!it.apsl || !it.apslDate) continue;
    const from = ymOf(it.apslDate);
    const useLand = ["land", "nrg", "indu"].includes(it.cat) || !idx.house;
    const hit = seriesFor(useLand ? idx.land : idx.house, it.sido, it.sgg);
    if (!hit) continue;
    const [region, s] = hit, to = lastYm(s);
    if (!to || to <= from) continue;
    let f = 1;
    if (useLand) { for (const ym of Object.keys(s).sort()) if (ym > from && ym <= to) f *= 1 + s[ym] / 100; }
    else { const a = s[from] ?? s[Object.keys(s).sort().filter(x => x <= from).pop()]; if (!a) continue; f = s[to] / a; }
    if (!isFinite(f) || f < 0.5 || f > 2) continue;
    if (Math.abs(f - 1) < 0.005) continue;
    it.apslAdj = Math.round(it.apsl * f);
    it.apslAdjNote = `${it.apslDate.slice(0, 7)} 감정 → ${to.slice(0, 4)}-${to.slice(4)} ${useLand ? "지가변동률" : "매매가격지수"}(${region.replace(/>/g, " ")}) ${f >= 1 ? "+" : ""}${((f - 1) * 100).toFixed(1)}%`;
    n++;
  }
  log(`  감정가 환산: ${n}건`);
}
