// 법원경매 물건의 개별공시지가 (화면 '매각 정보'에 표기)
// 1) 주소(지번) → 카카오 주소 검색으로 필지번호(PNU 19자리) — 결과는 geo-cache.json에 "pnu:주소" 로 기억 (GitHub 캐시)
// 2) PNU → land-price 서버 함수(서울 리전)가 브이월드에서 받아 gsj_cache 표에 쌓아 두고 돌려준다 (브이월드는 해외 IP를 막음)
//    GitHub 서명 토큰(OIDC)으로만 부를 수 있다 · 한 번 받은 값은 1년 동안 다시 안 받음
// 3) 물건에 gsj = [기준연도, ㎡당 공시지가(원)] 를 붙여 court-list.json / court-plan-list.json 에 다시 쓴다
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
async function oidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error("GitHub 서명 토큰을 받을 수 없어요 (id-token: write 권한 필요)");
  return (await (await fetch(u + "&audience=realpick-land-price", { headers: { Authorization: "Bearer " + t } })).json()).value;
}

export async function courtLandPrices(kakaoKey, { readJson, writeJson, log = console.log }) {
  const files = ["court-list.json", "court-plan-list.json"];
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
  const order = [...new Set(items.map(pnuOf).filter(Boolean))];
  const prices = {}; let calls = 0, fetched = 0, left = 0, err = "";
  try {
    let tok = await oidc(), tokAt = Date.now();
    for (let s = 0; s < order.length; s += 1500) {
      const chunk = order.slice(s, s + 1500);
      for (let round = 0; round < 12; round++) {
        if (Date.now() - tokAt > 240e3) { tok = await oidc(); tokAt = Date.now(); }
        const budget = Math.max(0, Math.min(400, Math.floor((VW_MAX - calls) / 2)));
        const r = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, "x-region": "ap-northeast-2" }, body: JSON.stringify({ pnus: chunk, max: budget }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) { err = `${r.status} ${j.error || ""} ${j.detail || ""}`.trim(); Object.assign(prices, j.prices || {}); break; }
        Object.assign(prices, j.prices || {}); calls += j.calls || 0; fetched += j.fetched || 0; left = j.left || 0;
        if (j.firstErr) err = j.firstErr;
        if (!j.left || !budget || !j.fetched || j.errors >= 15) break;
      }
      if (err && /nokey|auth|KEY|LIMIT/i.test(err) || calls >= VW_MAX) break;
    }
  } catch (e) { err = e.message; }
  // 3) 물건에 붙이기
  let n = 0;
  for (const [f, d] of docs) {
    for (const it of d.items) { const p = pnuOf(it); delete it._q; const g = p && prices[p]; if (g) { it.gsj = g; n++; } else delete it.gsj; }
    await writeJson(f, d, true);
  }
  log(`공시지가: 필지번호 새로 찾기 ${asked}건(찾음 ${found}) · 브이월드 호출 ${calls}회(새로 받음 ${fetched}) · 공시지가 붙은 물건 ${n}/${items.length}${left ? ` · 남은 필지 ${left}` : ""}${authErr ? " · " + authErr : ""}${err ? " · 오류: " + err : ""}`);
}
