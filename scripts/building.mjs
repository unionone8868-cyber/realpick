// 건축물대장(건축HUB)으로 공매 호실의 '전유면적·층·사용승인연도'를 정확히 받아 온다
// - 실거래가는 전용(전유)면적 기준인데, 온비드 면적은 공용 포함일 때가 있어 비교가 틀어진다
// - DATA_GO_KR_KEY(건축HUB 활용신청 필요)를 쓰고, 결과는 실거래 캐시에 영구 저장
const BASE = "https://apis.data.go.kr/1613000/BldRgstHubService";
const MAX_CALLS = 1500;
const num = v => (v === undefined || v === null || v === "" || isNaN(+v) ? null : +v);

export function unitOf(title) {
  const t = String(title || "");
  const ho = t.match(/(?:제\s*)?([A-Za-z]?\d{1,5}(?:-\d{1,3})?)\s*호(?![가-힣]*실)/)?.[1] || null;
  const dm = t.match(/제\s*([A-Za-z가-힣]{0,3}\d{0,4})\s*동/) || t.match(/(?<![가-힣\d])(\d{1,4})\s*동(?=\s|제|$)/);
  const dong = dm && dm[1] ? dm[1] : null;
  let floor = null;
  const b = t.match(/지하\s*(\d{1,2})\s*층/); if (b) floor = -Number(b[1]);
  else { const f = t.match(/(?:제\s*)?(\d{1,3})\s*층/); if (f) floor = Number(f[1]); else { const bb = t.match(/\bB\s*(\d)\b/i); if (bb) floor = -Number(bb[1]); } }
  // 호수에서 층을 짐작한 경우(101호→1층)는 표시만 해 두고, 상가 층 보정에는 쓰지 않는다
  let fi = 0;
  if (floor == null && ho) { if (/^B\d/i.test(ho)) { floor = -Number(ho[1]); fi = 1; } else if (/^\d{3,4}$/.test(ho)) { floor = Math.floor(Number(ho) / 100) || null; fi = 1; } }
  return { ho, dong, floor, ...(fi ? { fi } : {}) };
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 120)}`);
  try { return JSON.parse(text); } catch { const m = text.match(/<returnAuthMsg>([^<]*)/)?.[1] || text.match(/<resultMsg>([^<]*)/)?.[1]; throw new Error(m || "JSON 아님"); }
}
const itemsOf = j => { const x = j?.response?.body?.items?.item; return Array.isArray(x) ? x : x ? [x] : []; };

async function exposArea(key, pnu, dong, ho) {
  const p = pnu, plat = p[10] === "2" ? "1" : "0";
  const q = (extra) => `${BASE}/getBrExposPubuseAreaInfo?serviceKey=${encodeURIComponent(key)}&sigunguCd=${p.slice(0, 5)}&bjdongCd=${p.slice(5, 10)}&platGbCd=${plat}&bun=${p.slice(11, 15)}&ji=${p.slice(15, 19)}&numOfRows=100&pageNo=1&_type=json${extra}`;
  let calls = 0;
  for (const h of [ho + "호", ho]) {
    for (const d of dong ? [dong + "동", dong, ""] : [""]) {
      calls++;
      const rows = itemsOf(await getJson(q(`&hoNm=${encodeURIComponent(h)}${d ? `&dongNm=${encodeURIComponent(d)}` : ""}`)));
      const mine = rows.filter(r => String(r.hoNm || "").replace(/호$/, "") === String(ho) && (!d || !r.dongNm || String(r.dongNm).replace(/동$/, "") === String(dong)));
      const exc = mine.filter(r => /전유/.test(r.exposPubuseGbCdNm || "") || String(r.exposPubuseGbCd) === "1");
      if (exc.length) {
        const a = exc.reduce((s, r) => s + (num(r.area) || 0), 0);
        const r0 = exc[0], fl = num(r0.flrNo);
        return { r: { a: Math.round(a * 100) / 100, f: fl == null ? null : (/지하/.test(r0.flrGbCdNm || "") ? -fl : fl), u: String(r0.mainPurpsCdNm || r0.etcPurps || "").trim() || null }, calls };
      }
      if (calls >= 4) return { r: null, calls };
    }
  }
  return { r: null, calls };
}
async function useYear(key, pnu) {
  const p = pnu, plat = p[10] === "2" ? "1" : "0";
  const u = `${BASE}/getBrTitleInfo?serviceKey=${encodeURIComponent(key)}&sigunguCd=${p.slice(0, 5)}&bjdongCd=${p.slice(5, 10)}&platGbCd=${plat}&bun=${p.slice(11, 15)}&ji=${p.slice(15, 19)}&numOfRows=10&pageNo=1&_type=json`;
  const rows = itemsOf(await getJson(u));
  const ys = rows.map(r => Number(String(r.useAprDay || "").slice(0, 4))).filter(y => y > 1900);
  return ys.length ? Math.max(...ys) : null;
}

export async function addBuildingInfo(items, cache, key, { log = console.log } = {}) {
  const bc = cache.bld ||= {};
  let calls = 0, hit = 0, errors = 0, firstErr = "";
  for (const it of items) {
    const u = unitOf(it.title);
    it.unit = u;                                   // 층·호는 제목에서 (대장 결과가 있으면 덮어씀)
    if (it.cat === "land" || !/^\d{19}$/.test(String(it.pnu || ""))) continue;
    const ck = `${it.pnu}|${u.dong || ""}|${u.ho || ""}`;
    let c = bc[ck];
    if (!c && calls < MAX_CALLS && errors < 20) {
      try {
        c = {};
        if (u.ho && ["apt", "offi", "rh", "nrg", "indu"].includes(it.cat)) { const r = await exposArea(key, it.pnu, u.dong, u.ho); calls += r.calls; if (r.r) Object.assign(c, r.r); }
        calls++; c.y = await useYear(key, it.pnu);
        c.t = Date.now(); bc[ck] = c;
      } catch (e) { errors++; firstErr ||= e.message; c = null; }
    }
    if (!c) continue;
    if (c.a) { it.unitArea = c.a; hit++; }
    if (c.f != null) it.unit = { ...u, floor: c.f, fi: 0 };
    if (c.y) it.useYear = c.y;
  }
  log(`  건축물대장: 호출 ${calls}회, 전유면적 확인 ${hit}건${errors ? `, 오류 ${errors}건: ${firstErr}` : ""}`);
}
