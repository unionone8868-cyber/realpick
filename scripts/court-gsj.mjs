// 법원경매 물건의 개별공시지가 (화면 '매각 정보'에 표기)
// 1) 주소(지번) → 카카오 주소 검색으로 필지번호(PNU 19자리) — 결과는 geo-cache.json에 "pnu:주소" 로 기억 (GitHub 캐시)
// 2) PNU → land-price 서버 함수(서울 리전)가 브이월드에서 받아 gsj_cache 표에 쌓아 두고 돌려준다 (브이월드는 해외 IP를 막음)
//    GitHub 서명 토큰(OIDC)으로만 부를 수 있다 · 한 번 받은 값은 1년 동안 다시 안 받음
// 3) 물건에 gsj = [기준연도, ㎡당 공시지가(원)] 를 붙여 court-list.json / court-plan-list.json 에 다시 쓴다
//    + 주택 공시가격 hpc = [기준연도, 원] (아파트·빌라·오피스텔은 공동주택가격 '동·호'로, 단독주택은 개별주택가격 필지로)
//    + 근처 실거래가 없어 시세 비교를 못 한 토지는 '공시지가 × 시·도 토지 시세 배율'로 시세를 추정 (compare.src = "gsj")
//    매각기일이 가까운 물건부터 채운다 (하루 카카오 최대 KAKAO_MAX건, 브이월드 최대 VW_MAX건)
const FN = "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/land-price";
const KAKAO = "https://dapi.kakao.com/v2/local/search/address.json";
const KAKAO_MAX = +(process.env.GSJ_KAKAO_MAX || 8000), VW_MAX = +(process.env.GSJ_VW_MAX || 4000);

export function lotAddress(text) {
  const s = String(text || "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim();
  const m = s.match(/^(.+?(?:동|리|가|읍|면)\d*\s+(?:산\s*)?\d+(?:-\d+)?)(?=\s|,|외|번지|$)/);
  if (m) return m[1];
  const r = s.match(/^(.+?(?:로|길)\s*\d+(?:-\d+)?)(?=\s|,|$)/);
  return r ? r[1] : null;
}
// 주소의 '동·층·호' (공동주택가격 조회용). 예: "… 106동 26층2603호" → { dong: "106", floor: "26", ho: "2603" }
export function unitOf(text) {
  const s = String(text || "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim();
  let floor = "", ho = "";
  const fh = [...s.matchAll(/(?:제\s*)?(지하\s*)?(\d{1,3})\s*층\s*(?:제\s*)?(\d{1,5})\s*호/g)].pop();
  if (fh) { floor = (fh[1] ? "-" : "") + fh[2]; ho = fh[3]; }
  else { const h = [...s.matchAll(/(?:^|\s)(?:제\s*)?(\d{1,5})\s*호(?=\s|$|,)/g)].pop(); if (h) ho = h[1]; }
  if (!ho) {
    // 공매 주소 모양: "… 우만동 484 201 다세대주택" (번지 뒤 숫자만, '호' 없음)
    const m = s.match(/\d+(?:-\d+)?\s+(?:([0-9A-Za-z가-힣]{1,6})동\s+)?(\d{3,5})\s+(?:아파트|다세대주택|연립주택|오피스텔|주상복합|도시형생활주택|공동주택|빌라)\s*$/);
    if (m) return { dong: m[1] || "", floor: "", ho: m[2] };
  }
  if (!ho) return null;
  const d = s.match(/(?:^|\s)(?:제\s*)?([0-9A-Za-z가-힣]{1,6}?)동\s+(?=(?:제\s*)?(?:지하\s*)?\d{1,3}\s*층|(?:제\s*)?\d{1,5}\s*호)/);
  return { dong: d ? d[1] : "", floor, ho };
}
// 주택 공시가격을 물어볼 열쇠 (land-price 서버 함수와 같은 모양)
export function houseKey(it, pnu) {
  if (!pnu) return null;
  if (it.cat === "sh") return "H|" + pnu;
  if (!/^(apt|rh|offi)$/.test(it.cat || "")) return null;
  const u = unitOf(it.title); if (!u) return null;
  const a = +it.area > 0 && +it.area < 1e4 ? String(Math.round(+it.area * 100) / 100) : "";
  return ["A", pnu, u.dong, u.ho, a, u.floor].join("|");
}
const median = (a) => { a = a.filter((x) => isFinite(x)).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
// 실거래 비교를 못 한 토지에 공시지가 기반 시세 추정 (법원경매·공매 공통)
//  배율 = 같은 시·도에서 실거래 비교가 된 토지들의 '실거래 ㎡당 ÷ 공시지가' 가운데 값 (10건 미만이면 전국 값)
//  감정가와 2배 넘게 차이 나면 면적·필지가 안 맞는 경우가 많아 쓰지 않는다 · 지분·여러 필지 묶음 제외
export function gsjCompare(items, ref = items) {
  // ref: 배율을 구할 물건들 (예정물건 목록은 시세 비교가 없어 진행 물건 목록의 배율을 함께 쓴다)
  const areaOf = (it) => +(it.landArea || it.area) || 0;   // 공매는 landArea, 법원경매는 area
  const land = items.filter((it) => it.cat === "land" && it.gsj?.[1] > 0 && areaOf(it) > 0);
  const pool = ref.filter((it) => it.cat === "land" && it.gsj?.[1] > 0 && areaOf(it) > 0);
  const real = (it) => it.compare && !it.compare.skip && !it.compare.src && it.compare.perM2 > 0;
  const r = (it) => it.compare.perM2 / it.gsj[1];
  const all = pool.filter(real).map(r).filter((x) => x > 0.3 && x < 10), nat = median(all) || 1.5, by = {};
  for (const it of pool.filter(real)) { const x = r(it); if (x > 0.3 && x < 10) (by[it.sido] ||= []).push(x); }
  let n = 0;
  for (const it of land) {
    if (it.compare?.src === "gsj") delete it.compare;          // 다시 계산
    if (real(it) || it.compare?.bundle || it.bundle || it.share || /지분/.test(it.title || "") || /외\s*\d*\s*필지|\d+\s*필지|일괄/.test(it.title || "")) continue;
    if (!it.minp || !it.apsl) continue;
    const k = by[it.sido]?.length >= 10 ? median(by[it.sido]) : nat, perM2 = Math.round(it.gsj[1] * k), est = Math.round(perM2 * areaOf(it));
    if (est > it.apsl * 2 || est < it.apsl / 2) continue;
    it.compare = {
      src: "gsj", basis: `공시지가(${it.gsj[0]}년 ㎡당 ${it.gsj[1].toLocaleString()}원) × ${by[it.sido]?.length >= 10 ? it.sido : "전국"} 토지 시세 배율 ${k.toFixed(2)}`,
      count: 0, perM2, est, area: areaOf(it), samples: [],
      minVsEst: Math.round((it.minp / est - 1) * 1000) / 10, apslVsEst: Math.round((it.apsl / est - 1) * 1000) / 10,
    };
    n++;
  }
  return { n, nat, sidos: Object.keys(by).filter((s) => by[s].length >= 10).length };
}
async function oidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error("GitHub 서명 토큰을 받을 수 없어요 (id-token: write 권한 필요)");
  return (await (await fetch(u + "&audience=realpick-land-price", { headers: { Authorization: "Bearer " + t } })).json()).value;
}

// 법원경매(진행·예정)와 온비드 공매 목록 모두 (2026-12-26: 공매도 추가 — 예전 scripts/landprice.mjs는 해외 접속 차단으로 작동하지 않았음)
export async function courtLandPrices(kakaoKey, { readJson, writeJson, log = console.log }) {
  const files = ["court-list.json", "court-plan-list.json", "auctions.json"];
  const docs = []; for (const f of files) { const d = await readJson(f, null); if (d?.items?.length) docs.push([f, d]); }
  if (!docs.length) { log("공시지가: 법원경매 목록 없음"); return; }
  const items = docs.flatMap(([, d]) => d.items).sort((a, b) => String(a.bidEnd || "9").localeCompare(String(b.bidEnd || "9")));
  const geo = await readJson("geo-cache.json", {});
  // 1) 필지번호
  let asked = 0, found = 0, authErr = "";
  const todo = items.filter((it) => { const q = lotAddress(it.title); it._q = q; return q && !(("pnu:" + q) in geo); });
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < todo.length && asked < KAKAO_MAX && !authErr) {
      const it = todo[i++], k = "pnu:" + it._q; if (k in geo) continue; asked++;
      try {
        const r = await fetch(`${KAKAO}?size=1&query=${encodeURIComponent(it._q)}`, { headers: { Authorization: `KakaoAK ${kakaoKey.trim()}` } });
        if (r.status === 401 || r.status === 403 || r.status === 429) { authErr = "카카오 HTTP " + r.status; break; }
        if (!r.ok) continue;
        const d = (await r.json()).documents?.[0]?.address;
        geo[k] = d?.b_code ? d.b_code + (d.mountain_yn === "Y" ? "2" : "1") + String(d.main_address_no || 0).padStart(4, "0") + String(d.sub_address_no || 0).padStart(4, "0") : 0;
        if (geo[k]) found++;
      } catch { /* 다음 실행 때 다시 */ }
    }
  }));
  await writeJson("geo-cache.json", geo, true);
  // 2) 공시지가 (매각기일 가까운 순으로 PNU를 보내고, 서버가 모르는 것만 브이월드에서 받음)
  const pnuOf = (it) => { const v = geo["pnu:" + it._q]; return typeof v === "string" && /^\d{19}$/.test(v) ? v : null; };
  const order = [...new Set(items.flatMap((it) => { const p = pnuOf(it); return p ? [p, houseKey(it, p)] : []; }).filter(Boolean))];
  const prices = {}; let calls = 0, fetched = 0, left = 0, err = "";
  try {
    let tok = await oidc(), tokAt = Date.now();
    for (let s = 0; s < order.length; s += 1500) {
      const chunk = order.slice(s, s + 1500);
      for (let round = 0; round < 12; round++) {
        if (Date.now() - tokAt > 240e3) { tok = await oidc(); tokAt = Date.now(); }
        const budget = Math.max(0, Math.min(400, Math.floor((VW_MAX - calls) / 2)));
        const r = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, "x-region": "ap-northeast-2" }, body: JSON.stringify({ pnus: chunk, max: budget || -1 }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) {
          err = `${r.status} ${j.error || ""} ${String(j.detail || "").slice(0, 120)}`.trim(); Object.assign(prices, j.prices || {});
          // 서버가 잠깐 실패하면 새로 조회 없이(max -1 → 서버에서 0건) 저장된 값만 한 번 더 받아 둔다 → 이미 있던 공시지가가 화면에서 빠지지 않게
          if (!/nokey|auth/i.test(err)) { try { const r2 = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, "x-region": "ap-northeast-2" }, body: JSON.stringify({ pnus: chunk, max: -1 }) }); const j2 = await r2.json().catch(() => ({})); Object.assign(prices, j2.prices || {}); } catch {} }
          break;
        }
        Object.assign(prices, j.prices || {}); calls += j.calls || 0; fetched += j.fetched || 0; left = j.left || 0;
        if (j.firstErr) err = j.firstErr;
        if (!j.left || !budget || !j.fetched || j.errors >= 15) break;
      }
      if (err && /nokey|auth|KEY|LIMIT/i.test(err) || calls >= VW_MAX) break;
    }
  } catch (e) { err = e.message; }
  // 3) 물건에 붙이기
  let n = 0, nh = 0, ge = null;
  for (const [f, d] of docs) {
    for (const it of d.items) {
      const p = pnuOf(it); delete it._q;
      const g = p && prices[p]; if (g) { it.gsj = g; n++; } else delete it.gsj;
      const h = p && prices[houseKey(it, p)]; if (h) { it.hpc = h; nh++; } else delete it.hpc;
    }
    const r = gsjCompare(d.items, docs.flatMap(([, x]) => x.items)); ge = ge ? { ...r, n: ge.n + r.n } : r;
    await writeJson(f, d, true);
  }
  log(`공시지가: 필지번호 새로 찾기 ${asked}건(찾음 ${found}) · 브이월드 호출 ${calls}회(새로 받음 ${fetched}) · 공시지가 붙은 물건 ${n}/${items.length} · 주택 공시가격 ${nh}건 · 공시지가로 시세 추정한 토지 ${ge?.n || 0}건(전국 배율 ${(ge?.nat || 0).toFixed(2)})${left ? ` · 남은 조회 ${left}` : ""}${authErr ? " · " + authErr : ""}${err ? " · 오류: " + err : ""}`);
}
