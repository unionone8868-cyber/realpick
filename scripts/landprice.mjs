// 토지 공매의 '공시지가 기반 시세 추정'
// - 브이월드 개별공시지가 API(VWORLD_KEY)로 필지(PNU)별 ㎡당 공시지가를 받는다
// - 같은 시·도에서 실거래 시세 비교가 된 토지들로 '실거래 ÷ 공시지가' 배율을 구해 곱한다
// - 키가 없으면 아무것도 하지 않는다
const API = "https://api.vworld.kr/ned/data/getIndvdLandPriceAttr";
const MAX_CALLS = 1500;
const median = a => { a = a.filter(x => isFinite(x)).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };

async function fetchPrice(key, domain, pnu, year) {
  const u = `${API}?key=${encodeURIComponent(key)}&domain=${encodeURIComponent(domain)}&pnu=${pnu}&stdrYear=${year}&format=json&numOfRows=10&pageNo=1`;
  const res = await fetch(u, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const j = await res.json().catch(() => null);
  const err = j?.indvdLandPrices?.resultMsg || j?.response?.error?.text;
  const rows = j?.indvdLandPrices?.field || [];
  if (!rows.length) { if (err && !/정상|NORMAL/i.test(err)) throw new Error(err); return null; }
  const r = rows.find(x => String(x.lastUpdtDt || "").length) || rows[0];
  const v = Number(r.pblntfPclnd);
  return v > 0 ? { y: Number(r.stdrYear) || year, p: v } : null;
}

export async function addLandPrices(items, cache, { log = console.log } = {}) {
  const key = (process.env.VWORLD_KEY || "").trim();   // 앞뒤 공백이 붙어 저장된 경우 대비
  if (!key) { log("  공시지가: VWORLD_KEY가 없어 건너뜁니다"); return { calls: 0, added: 0 }; }
  const domain = process.env.VWORLD_DOMAIN || "unionone8868-cyber.github.io";
  const gsj = cache.gsj ||= {};
  const thisYear = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
  const land = items.filter(it => it.cat === "land" && /^\d{19}$/.test(String(it.pnu || "")) && it.landArea > 0 && !it.share);
  let calls = 0, errors = 0, firstErr = "";
  for (const it of land) {
    const hit = gsj[it.pnu];
    if (hit && (hit.y >= thisYear - 1 || hit.miss && hit.t > Date.now() - 30 * 864e5)) continue;
    if (calls >= MAX_CALLS) break;
    try {
      let r = null;
      for (const y of [thisYear, thisYear - 1, thisYear - 2]) { calls++; r = await fetchPrice(key, domain, it.pnu, y); if (r) break; }
      gsj[it.pnu] = r || { miss: 1, t: Date.now() };
    } catch (e) { errors++; firstErr ||= e.message; if (errors >= 3) break; /* 접속 자체가 막힌 경우 시간 낭비 방지 */ }
  }
  // 시·도별 '실거래 ÷ 공시지가' 배율 (실거래 비교가 된 토지 10건 이상일 때만, 아니면 전국 값)
  const ratioOf = it => { const g = gsj[it.pnu]; const c = it.compare; return g?.p && c && !c.skip && c.perM2 ? c.perM2 / g.p : null; };
  const all = land.map(ratioOf).filter(r => r && r > 0.3 && r < 10);
  const nat = median(all) || 1.5;
  const bySido = {};
  for (const it of land) { const r = ratioOf(it); if (r && r > 0.3 && r < 10) (bySido[it.sido] ||= []).push(r); }
  const ratio = s => (bySido[s]?.length >= 10 ? median(bySido[s]) : nat);
  let added = 0;
  for (const it of land) {
    if (it.compare && !it.compare.skip) continue;           // 실거래 비교가 이미 된 물건은 그대로
    if (it.bundle) continue;                                 // 여러 필지 묶음은 이번엔 제외
    const g = gsj[it.pnu]; if (!g?.p || !it.minp) continue;
    const k = ratio(it.sido), perM2 = Math.round(g.p * k), est = Math.round(perM2 * it.landArea);
    if (it.apsl && (est > it.apsl * 3 || est < it.apsl / 3)) continue;
    it.compare = {
      src: "gsj", basis: `공시지가(${g.y}년 ㎡당 ${g.p.toLocaleString()}원) × ${it.sido} 토지 시세 배율 ${k.toFixed(2)}`,
      count: 0, perM2, est, area: it.landArea,
      minVsEst: Math.round((it.minp / est - 1) * 1000) / 10,
      apslVsEst: it.apsl ? Math.round((it.apsl / est - 1) * 1000) / 10 : null, samples: []
    };
    added++;
  }
  log(`  공시지가: 대상 토지 ${land.length}건, 호출 ${calls}회, 추정 추가 ${added}건, 전국 배율 ${nat.toFixed(2)} (표본 ${all.length})${errors ? `, 오류 ${errors}건: ${firstErr}` : ""}`);
  return { calls, added };
}
