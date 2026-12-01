// 온비드 물건상세로 '필지번호(PNU)'와 '감정평가일'을 받아 둔다 (물건마다 한 번, 영구 저장)
// - 목록 자료에는 PNU가 빠진 물건이 많아 건축물대장·공시지가 조회를 못 하고 있었다
// - 감정평가일은 '감정가를 오늘 가격으로 고치기'에 쓴다
const BASE = "https://apis.data.go.kr/B010003/OnbidRlstDtlSrvc2";
const OPS = ["getRlstDtlInf2", "getRlstCltrDtlInf2", "getRlstDtl2", ""];
const MAX_CALLS = 800;     // 상세 화면(이용자)도 같은 한도를 쓰므로 여유를 남긴다

const itemsOf = j => { const b = j?.response?.body ?? j?.body ?? j; const x = b?.items?.item ?? b?.items ?? b?.item; return Array.isArray(x) ? x : x ? [x] : []; };
const ymd = v => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 8 && /^(19|20)/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null; };
function findDates(raw) {
  // 감정평가 목록(apslEvlClgList 등) 안의 평가일 중 가장 최근 것
  const out = [];
  const walk = (o, depth) => {
    if (!o || typeof o !== "object" || depth > 3) return;
    for (const [k, v] of Object.entries(o)) {
      if (/apslEvl(Ymd|Dt|Day)|evlYmd|apslYmd/i.test(k)) { const d = ymd(v); if (d) out.push(d); }
      else if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(raw, 0);
  return out.sort().pop() || null;
}

export async function addOnbidDetails(items, cache, key, { log = console.log } = {}) {
  const od = cache.od ||= {};
  let calls = 0, got = 0, errors = 0, firstErr = "", op = cache.odOp ?? null;
  const todo = items.filter(it => !od[it.id]).sort((a, b) => (a.bidEnd || "9").localeCompare(b.bidEnd || "9"));
  for (const it of todo) {
    if (calls >= MAX_CALLS || errors >= 15) break;
    const cond = Array.isArray(it.link) ? it.link[3] : "";
    const qs = `serviceKey=${encodeURIComponent(key)}&pageNo=1&numOfRows=10&resultType=json&cltrMngNo=${encodeURIComponent(it.id)}${cond ? `&pbctCdtnNo=${encodeURIComponent(cond)}` : ""}`;
    let raw = null;
    for (const o of op != null ? [op] : OPS) {
      calls++;
      try {
        const res = await fetch(`${BASE}${o ? "/" + o : ""}?${qs}`);
        const text = await res.text();
        if (/LIMITED_NUMBER|EXCEEDS/.test(text)) { errors = 99; firstErr = "하루 조회 한도 초과"; break; }
        if (/SERVICE_KEY|NOT_REGISTERED|ACCESS_DENIED/.test(text)) { errors = 99; firstErr = "활용신청·인증키 확인 필요"; break; }
        let j = null; try { j = JSON.parse(text); } catch { continue; }
        const x = itemsOf(j); if (x.length) { raw = x[0]; op = o; break; }
      } catch (e) { errors++; firstErr ||= e.message; }
    }
    if (errors >= 99) break;
    const pnu = raw ? String(raw.ltnoPnu ?? raw.lnmPnu ?? raw.pnu ?? raw.jibunPnu ?? "").replace(/\D/g, "") : "";
    od[it.id] = { p: /^\d{19}$/.test(pnu) ? pnu : null, d: raw ? findDates(raw) : null, t: Date.now() };
    if (raw) got++;
  }
  if (op != null) cache.odOp = op;
  // 화면·비교에 반영
  let withPnu = 0, withDate = 0;
  for (const it of items) {
    const o = od[it.id]; if (!o) continue;
    if (!/^\d{19}$/.test(String(it.pnu || "")) && o.p) it.pnu = o.p;
    if (o.d) { it.apslDate = o.d; withDate++; }
    if (/^\d{19}$/.test(String(it.pnu || ""))) withPnu++;
  }
  // 끝난 물건 정리 (90일 지난 기록)
  const live = new Set(items.map(i => i.id)), cut = Date.now() - 90 * 864e5;
  for (const [k, v] of Object.entries(od)) if (!live.has(k) && v.t < cut) delete od[k];
  log(`  온비드 상세: 호출 ${calls}회, 새로 받은 물건 ${got}건, 남은 물건 ${items.filter(it => !od[it.id]).length}건 · 필지번호 있는 물건 ${withPnu}건, 감정평가일 ${withDate}건${firstErr ? ` (${firstErr})` : ""}`);
}
