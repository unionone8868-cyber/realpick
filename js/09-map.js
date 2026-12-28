/* 리얼픽 매물 검색 지도·분양 공고 상세·북마크
 * 들어 있는 부분: 매물 검색: 공매 + 분양·임대 공고 + 중개사 매물을 한 지도에 · 내 북마크 (오른쪽 떠 있는 영역 위쪽 / 휴대폰은 AI 창 위쪽)
 * 주요 함수: houseCat, mapPoints, ensureKakao, pinImage, mapListHtml, inBoundsFn, refreshMapList, viewMap, clearLayer, bubble, groupBubbles, drawLayer, drawLayerInner, sizeAppMap 외 8개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ---------- 매물 검색: 공매 + 분양·임대 공고 + 중개사 매물을 한 지도에 ---------- */
let HOUSING = { updatedAt: null, items: [], loaded: false };
let DEALS = { top: [], regions: [] };
const MF = { src: "전체", cat: "전체", sido: "전체", cheap: false, loss: false, q: "", sel: null, center: null, level: null, inView: true };
const MSRC = [
  ["전체", "전체"],
  ["court", "경매"],
  ["auc", "공매"],
  ["house", "분양·임대"],
  ["agent", "중개사 매물"],
];
const MCATS = [
  ["전체", null],
  ["아파트", "apt"],
  ["오피스텔", "offi"],
  ["빌라·다세대", "rh"],
  ["단독·다가구", "sh"],
  ["토지", "land"],
  ["상가·업무", "nrg"],
  ["공장·창고", "indu"],
];
const LKIND = {
  아파트: "apt",
  오피스텔: "offi",
  상가: "nrg",
  사무실: "nrg",
  꼬마빌딩: "nrg",
  다가구: "sh",
  단독주택: "sh",
  토지: "land",
  "공장·창고": "indu",
};
function houseCat(h) {
  const k = (h.kind || "") + " " + (h.group || "");
  return /아파트|APT|민영|국민|분양주택|공공분양|신혼희망/.test(k)
    ? "apt"
    : /오피스텔/.test(k)
      ? "offi"
      : /도시형|다세대|연립/.test(k)
        ? "rh"
        : /토지/.test(k)
          ? "land"
          : /상가/.test(k)
            ? "nrg"
            : /임대|행복|전세/.test(k)
              ? "apt"
              : null;
}
const hDday = (h) => {
  if (!h.end) return h.notice && h.notice > new Date(TODAY).toISOString().slice(0, 10) ? ["공고 예정", "upcoming"] : ["공고 중", "open"];
  const d = Math.round((Date.parse(h.end + "T00:00:00+09:00") - TODAY) / 864e5);
  if (h.start && Date.parse(h.start + "T00:00:00+09:00") > TODAY) return ["접수 예정", "upcoming"];
  return d < 0 ? ["접수 마감", "closed"] : [d === 0 ? "오늘 마감" : "D-" + d, d <= 3 ? "soon" : "open"];
};
const manwon = (v) => (v ? wonKRW(v * 1e4) : "");
// 최저가가 추정 시세의 15% 미만이면(85% 넘게 싸다고 나오면) 지분·일부 면적 등 비교가 맞지 않는 경우가 대부분이라 표시하지 않는다
const okCmp = (i) => cheapOK(i) && i.compare.minVsEst > -85;
function mapPoints() {
  const pts = [];
  // 법원경매는 전체 목록을 받아야 지도에 다 찍힌다
  const SV = srvMapOn();
  if ((MF.src === "전체" || MF.src === "court") && !COURT.loaded && !SV) AFTER.push(loadCourt);
  if (SV && (MF.src === "전체" || MF.src === "court"))
    for (const q of KMAP.srv?.pts || []) {
      // 서버 방식: 지금 화면 범위의 법원경매 물건만 서버에서
      const ok = q.cheap && q.mve > -85;
      pts.push({
        key: "a" + q.id,
        t: "court",
        la: q.la,
        lo: q.lo,
        g2: (q.sido || "") + " " + (q.sgg || ""),
        approx: q.geo === "d",
        cat: q.cat,
        sido: q.sido,
        href: "#auc-" + q.id,
        title: q.title || "",
        text: (q.title || "") + " " + (q.addr || "") + " " + (q.org || ""),
        line: `${esc(q.sido || "")} · ${esc(q.usage || "")}`,
        price: wonKRW(q.minp),
        dday: aucDday({ bidEnd: q.bidEnd, plan: q.plan, src: "court" }),
        badge: ok && q.mve < 0 ? `시세보다 ${Math.abs(q.mve).toFixed(0)}% 낮음` : "",
        cheap: !!(ok && q.mve <= -30),
        sort: ok ? q.mve : q.mve >= 0 ? q.mve : 99,
        srv: 1,
      });
    }
  if (MF.src === "전체" || MF.src === "auc" || MF.src === "court")
    for (const i of AUC.items) {
      if (aucDday(i)[1] === "closed") continue;
      if (SV && i.src === "court") continue;
      const tt = i.src === "court" ? "court" : "auc";
      if (MF.src !== "전체" && MF.src !== tt) continue;
      pts.push({
        key: "a" + i.id,
        t: tt,
        la: i.la,
        lo: i.lo,
        g2: (i.sido || "") + " " + (i.sgg || ""),
        approx: i.geo === "d",
        cat: i.cat,
        sido: i.sido,
        href: "#auc-" + i.id,
        title: i.title,
        text: i.title + " " + i.addr + " " + (i.org || ""),
        line: `${esc(i.sido || "")} · ${esc((i.usage || "").split(" > ").pop())}`,
        price: wonKRW(i.minp),
        dday: aucDday(i),
        badge: okCmp(i) && i.compare.minVsEst < 0 ? `시세보다 ${Math.abs(i.compare.minVsEst).toFixed(0)}% 낮음` : "",
        cheap: !!(okCmp(i) && i.compare.minVsEst <= -30),
        sort: okCmp(i) ? i.compare.minVsEst : 99,
      });
    }
  if (MF.src === "전체" || MF.src === "house")
    for (const h of HOUSING.items) {
      const dd = hDday(h);
      if (dd[1] === "closed") continue;
      pts.push({
        key: "h" + h.id,
        t: "house",
        la: h.la,
        lo: h.lo,
        g2: (h.sido || "") + " " + ((h.addr || "").split(/\s+/)[1] || ""),
        approx: h.geo === "d",
        cat: houseCat(h),
        sido: h.sido,
        href: "#h-" + h.id,
        title: h.name,
        text: h.name + " " + (h.addr || h.region || "") + " " + (h.org || ""),
        line: `${esc(h.sido || h.region || "")} · ${esc(h.src)} ${esc(h.kind || h.group || "")}`,
        price: h.priceMin
          ? `분양가 ${manwon(h.priceMin)}${h.priceMax && h.priceMax !== h.priceMin ? " ~ " + manwon(h.priceMax) : ""}`
          : h.households
            ? `${h.households.toLocaleString()}세대`
            : "",
        dday: dd,
        badge: h.households && h.priceMin ? `${h.households.toLocaleString()}세대` : "",
        sort: 50,
      });
    }
  if (MF.src === "전체" || MF.src === "agent")
    for (const l of MARKET.items) {
      const loss = lossInfo(l);
      pts.push({
        key: "l" + l.id,
        t: "agent",
        la: l.lat,
        lo: l.lng,
        g2: (l.sido || "") + " " + (l.sigungu || ""),
        cat: LKIND[l.kind] || null,
        sido: l.sido,
        href: "#l-" + l.id,
        title: l.title,
        text: l.title + " " + l.address + " " + l.sigungu + " " + (l.agent?.office_name || ""),
        line: `${esc(l.sido)} ${esc(l.sigungu)} · ${esc(l.kind)}`,
        price: priceText(l),
        dday: null,
        badge: loss ? `직전 거래가 -${loss.pct}%` : "",
        loss: !!loss,
        sort: loss ? -loss.pct : 60,
      });
    }
  const { sidos, words } = splitRegionQuery(MF.q);
  const cat = MCATS.find((c) => c[0] === MF.cat)?.[1];
  if (MF.fav && AUTH.session) return pts.filter((p) => FAV.set.has(favKey(FKIND[p.t], p.key.slice(1))));
  return pts.filter(
    (p) =>
      p.srv ||
      ((!cat || p.cat === cat) &&
        (MF.sido === "전체" || p.sido === MF.sido) &&
        (!sidos || sidos.includes(p.sido)) &&
        (!MF.cheap || (p.t !== "auc" && p.t !== "court") || p.cheap) &&
        (!MF.loss || p.t !== "agent" || p.loss) &&
        (!words.length || textHit(p.text, words))),
  );
}
const KMAP = { map: null, clusterer: null, markers: new Map(), overlay: null, ready: false, failed: false, loading: null, pts: [] };
/* 서버 방식(?srv=1): 법원경매 점은 지금 지도 화면 범위·확대 정도에 맞춰 서버(court_map)가 골라 보낸다. 관심 물건만 보기는 예전 방식 */
const srvMapOn = () => typeof SRV !== "undefined" && SRV && !SRV_FAIL && !MF.fav;
let SRVM_SEQ = 0;
async function srvMapFetch() {
  if (!srvMapOn() || !(MF.src === "전체" || MF.src === "court")) return;
  const { sidos, words } = splitRegionQuery(MF.q),
    p = {
      lv: KMAP.map ? KMAP.map.getLevel() : MF.level || 13,
      inView: MF.inView,
      words,
      sidos: sidos || undefined,
      sido: MF.sido !== "전체" ? MF.sido : undefined,
      cat: MCATS.find((c) => c[0] === MF.cat)?.[1] || undefined,
      cheap: MF.cheap || undefined,
    };
  if (KMAP.map) {
    const b = KMAP.map.getBounds(),
      sw = b.getSouthWest(),
      ne = b.getNorthEast();
    Object.assign(p, { s: sw.getLat(), w: sw.getLng(), n: ne.getLat(), e: ne.getLng() });
  }
  const key = JSON.stringify(p);
  if (key === KMAP.srvKey) return;
  KMAP.srvKey = key;
  const seq = ++SRVM_SEQ;
  try {
    const j = await srvRpc("court_map", { p });
    if (seq !== SRVM_SEQ) return;
    if (!j) throw new Error("no data");
    KMAP.srv = j;
    KMAP.pts = mapPoints();
    const c = document.querySelector('[data-msrc="court"] .num');
    if (c) c.textContent = (j.total || 0).toLocaleString();
    if (KMAP.fitSrv && KMAP.ready) {
      KMAP.fitSrv = false;
      fitPoints();
      return;
    }
    drawLayer();
    refreshMapList();
    if (MF.sel) selectPoint(MF.sel, false);
  } catch (e) {
    KMAP.srvKey = null;
    if (seq === SRVM_SEQ) {
      srvFail(e);
      KMAP.pts = mapPoints();
      drawLayer();
      refreshMapList();
    }
  }
}
function ensureKakao() {
  const key = (CFG.kakaoJsKey || "").trim();
  if (!key) return Promise.resolve(false);
  if (window.kakao?.maps?.LatLng) return Promise.resolve(true);
  if (KMAP.loading) return KMAP.loading;
  KMAP.loading = new Promise((res) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`;
    s.onload = () => {
      try {
        kakao.maps.load(() => res(true));
      } catch (e) {
        res(false);
      }
    };
    s.onerror = () => res(false);
    document.head.appendChild(s);
    setTimeout(() => res(!!window.kakao?.maps?.LatLng), 9000);
  }).then((ok) => {
    if (!ok) KMAP.failed = true;
    return ok;
  });
  return KMAP.loading;
}
const PIN_COLOR = { court: "#7a4dff", auc: "#ff6b3d", house: "#12a26a", agent: "#3366ff" };
function pinImage(t, sel) {
  const c = PIN_COLOR[t] || "#3366ff",
    r = sel ? 13 : 9,
    s = r * 2 + 6;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="${c}" stroke="#fff" stroke-width="3"/></svg>`;
  return new kakao.maps.MarkerImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg), new kakao.maps.Size(s, s), {
    offset: new kakao.maps.Point(s / 2, s / 2),
  });
}
const FKIND = { court: "auction", auc: "auction", house: "house", agent: "listing" };
const mitemHtml = (p) => `<a class="mitem ${p.key === MF.sel ? "sel" : ""}" href="${p.href}" data-mkey="${esc(p.key)}">
      <span class="mtop">${AUTH.session && sb ? `<span style="margin-left:auto;order:9">${heartBtn(FKIND[p.t], p.key.slice(1), p.title)}</span>` : ""}<span class="mdot ${p.t}"></span><span class="note">${p.t === "court" ? "경매" : p.t === "auc" ? "공매" : p.t === "house" ? "분양·임대" : "중개사 매물"}</span>${p.dday ? `<span class="dday ${p.dday[1]}">${esc(p.dday[0])}</span>` : ""}${p.approx ? '<span class="note" title="번지를 찾지 못해 동 중심에 표시">· 위치 대략</span>' : ""}</span>
      <span class="mt">${esc(p.title)}</span><span class="note">${p.line}</span>
      <span class="mp"><b class="num">${esc(p.price || "")}</b>${p.badge ? `<span class="mbadge ${p.t}">${esc(p.badge)}</span>` : ""}</span></a>`;
function mapListHtml(rows, total, noXY = [], extra = 0) {
  const shown = rows.slice(0, 120),
    N = rows.length + extra;
  return (
    `<div class="mlist-h"><b class="num">${N.toLocaleString()}</b>건${KMAP.ready && MF.inView ? ' <span class="note">· 지금 지도 화면 기준</span>' : ""}</div>` +
    (shown.length
      ? shown.map(mitemHtml).join("") +
        (N > shown.length
          ? `<p class="note" style="padding:10px 4px">${(N - shown.length).toLocaleString()}건 더 있어요. 지도를 확대하거나 조건을 좁혀 보세요.</p>`
          : "")
      : `<div class="empty" style="margin:8px">${KMAP.ready && MF.inView ? "이 화면 안에는 지도에 찍힌 물건이 없어요. 지도를 옮기거나 축소해 보세요." : "조건에 맞는 물건이 없어요."}</div>`) +
    (noXY.length
      ? `<div class="mlist-sep">지도에 위치가 없는 ${noXY.length.toLocaleString()}건 <span class="note">(LH 공고처럼 시·도까지만 공개되거나, 위치를 아직 못 찾은 물건)</span>
       <button type="button" class="btn sm" data-noxy>${MF.noxy ? "접기" : "펼쳐 보기"}</button></div>${MF.noxy ? noXY.slice(0, 150).map(mitemHtml).join("") : ""}`
      : "")
  );
}
function inBoundsFn() {
  const b = KMAP.map.getBounds(),
    sw = b.getSouthWest(),
    ne = b.getNorthEast();
  const s = sw.getLat(),
    w = sw.getLng(),
    n = ne.getLat(),
    e = ne.getLng();
  return (p) => p.la >= s && p.la <= n && p.lo >= w && p.lo <= e;
}
function refreshMapList() {
  const all = KMAP.pts;
  let rows = all;
  if (KMAP.ready && MF.inView) {
    const f = inBoundsFn();
    rows = all.filter((p) => p.la && f(p));
  }
  rows = rows.slice().sort((a, b) => a.sort - b.sort);
  const noXY = KMAP.ready && MF.inView ? all.filter((p) => !p.la).sort((a, b) => a.sort - b.sort) : []; // 주소가 없어 지도에 못 찍는 공고(LH 등)
  let extra = 0;
  if (srvMapOn() && KMAP.srv && (MF.src === "전체" || MF.src === "court")) {
    const have = rows.filter((p) => p.srv).length;
    extra = Math.max(0, (MF.inView && KMAP.ready ? KMAP.srv.cnt : KMAP.srv.total) - have);
  }
  const box = $("#mlist");
  if (box) {
    box.innerHTML = mapListHtml(rows, all.length, noXY, extra);
    box.scrollTop = 0;
  }
}
function viewMap() {
  const pts = mapPoints();
  KMAP.pts = pts;
  const noXY = pts.filter((p) => !p.la).length,
    hasKey = !!(CFG.kakaoJsKey || "").trim();
  const counts = { court: 0, auc: 0, house: 0, agent: 0 };
  {
    const s = MF.src;
    MF.src = "전체";
    mapPoints().forEach((p) => counts[p.t]++);
    MF.src = s;
  }
  if (srvMapOn()) counts.court = KMAP.srv?.total ?? 0;
  AFTER.push(initMap);
  if (srvMapOn() && !KMAP.srv) AFTER.push(srvMapFetch); // 지도가 늦게 떠도 목록·건수는 먼저
  return `<section class="block" style="margin-top:28px">
    <div class="sec-head"><div><div class="eyebrow">매물 검색</div><h2>지도로 보는 경매·공매·분양·매물</h2></div></div>
    <form class="mbar" id="mfForm">
      <div class="tabs" style="margin:0">${MSRC.map(([k, l]) => `<button type="button" aria-pressed="${k === MF.src}" data-msrc="${k}">${k !== "전체" ? `<span class="mdot ${k}"></span>` : ""}${l}${k !== "전체" ? ` <span class="num" style="opacity:.6">${counts[k].toLocaleString()}</span>` : ""}</button>`).join("")}</div>
      <div class="msearch"><input id="mfQ" value="${esc(MF.q)}" placeholder="지역·단지명 검색 (예: 수성구, 범어동)" autocomplete="off" aria-label="지역·단지명 검색">
        <select id="mfSido" aria-label="시도"><option value="전체">전국</option>${SIDOS.map((s) => `<option ${s === MF.sido ? "selected" : ""}>${s}</option>`).join("")}</select>
        <button class="btn primary" type="submit">검색</button></div>
    </form>
    <div class="tabs mcats">${MCATS.map(([k]) => `<button type="button" aria-pressed="${k === MF.cat}" data-mcat="${k}">${k}</button>`).join("")}
      <button type="button" aria-pressed="${MF.cheap}" data-mcheap style="margin-left:auto">시세보다 30%↓ 경공매</button><button type="button" aria-pressed="${MF.loss}" data-mloss>직전 거래가보다 싼 매물</button>${AUTH.session && sb ? `<button type="button" aria-pressed="${!!MF.fav}" data-mfav>♥ 북마크만</button>` : ""}</div>
    <div class="mwrap">
      <div class="mmap" id="kmap">${KMAP.map ? "" : hasKey ? '<div class="note" style="padding:20px">지도를 불러오는 중…</div>' : `<div class="mnokey"><b>지도 키가 아직 없어요</b><span class="note">config.js에 카카오 지도 키(kakaoJsKey)를 넣으면 여기에 지도가 보여요. 오른쪽 목록은 지금도 쓸 수 있어요.</span></div>`}</div>
      <div class="mlist" id="mlist">${mapListHtml(
        pts.slice().sort((a, b) => a.sort - b.sort),
        pts.length,
      )}</div>
    </div>
    <p class="note"><span class="mdot court"></span>경매(법원) <span class="mdot auc" style="margin-left:8px"></span>공매(온비드) <span class="mdot house" style="margin-left:8px"></span>분양·임대(청약홈·LH) <span class="mdot agent" style="margin-left:8px"></span>중개사 매물 · 위치는 주소로 찾은 대략적인 지점이에요${noXY ? ` · 위치를 못 찾은 ${noXY.toLocaleString()}건은 목록에만 있어요` : ""}. 중개사 매물은 등록 심사를 거친 개업공인중개사가 올립니다.</p>
  </section>`;
}
/* 지도 그리기: 수천 개 점을 한꺼번에 올리면 느려지므로
   - 멀리서 볼 때(레벨 10↑): 시·도별 숫자 동그라미
   - 중간(레벨 7~9):        시·군·구별 숫자 동그라미
   - 가까이(레벨 6↓):       화면 안의 물건만 점으로 (600개까지, 넘으면 시·군·구 묶음)
   지도를 움직이는 동안은 다시 그리지 않고, 멈춘 뒤에 한 번만 그린다. */
const SIDO_CENTER = {
  서울: [37.5665, 126.978],
  부산: [35.1796, 129.0756],
  대구: [35.8714, 128.6014],
  인천: [37.4563, 126.7052],
  광주: [35.1595, 126.8526],
  대전: [36.3504, 127.3845],
  울산: [35.5384, 129.3114],
  세종: [36.48, 127.289],
  경기: [37.4138, 127.5183],
  강원: [37.8228, 128.1555],
  충북: [36.6357, 127.4917],
  충남: [36.5184, 126.8],
  전북: [35.7175, 127.153],
  전남: [34.8679, 126.991],
  경북: [36.4919, 128.8889],
  경남: [35.4606, 128.2132],
  제주: [33.4996, 126.5312],
  전남광주: [34.95, 126.95],
};
function clearLayer() {
  (KMAP.layer || []).forEach((o) => o.setMap(null));
  KMAP.layer = [];
}
function bubble(lat, lng, label, count, big) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "mbub" + (big ? " big" : "");
  el.innerHTML = `<b>${esc(label)}</b><span class="num">${count.toLocaleString()}</span>`;
  el.onclick = () => {
    const lv = KMAP.map.getLevel();
    KMAP.map.setLevel(Math.max(4, lv - (big ? 3 : 3)), { anchor: new kakao.maps.LatLng(lat, lng), animate: { duration: 250 } });
  };
  const o = new kakao.maps.CustomOverlay({
    position: new kakao.maps.LatLng(lat, lng),
    content: el,
    yAnchor: 0.5,
    xAnchor: 0.5,
    zIndex: 2,
    clickable: true,
  });
  o.setMap(KMAP.map);
  KMAP.layer.push(o);
}
function groupBubbles(pts, keyFn, labelFn, big, extra) {
  const g = new Map();
  for (const p of pts) {
    if (!p.la) continue;
    const k = keyFn(p);
    if (!k) continue;
    const x = g.get(k) || { n: 0, la: 0, lo: 0, p };
    x.n++;
    x.la += p.la;
    x.lo += p.lo;
    g.set(k, x);
  }
  for (const q of extra || []) {
    if (!q.k || !q.la) continue;
    const x = g.get(q.k) || { n: 0, la: 0, lo: 0 };
    x.n += q.n;
    x.la += q.la * q.n;
    x.lo += q.lo * q.n;
    g.set(q.k, x);
  } // 서버가 센 법원경매 묶음
  for (const [k, x] of g) {
    const c = big && SIDO_CENTER[k];
    bubble(c ? c[0] : x.la / x.n, c ? c[1] : x.lo / x.n, labelFn(k, x), x.n, big);
  }
}
function drawLayer() {
  if (!KMAP.ready) return;
  try {
    drawLayerInner();
  } catch (e) {
    console.error("[리얼픽 지도]", e);
    const el = $("#kmap");
    if (el && !el.querySelector(".merr")) {
      const d = document.createElement("div");
      d.className = "merr";
      d.textContent = "지도 표시 오류: " + (e?.message || e);
      el.appendChild(d);
    }
  }
}
function drawLayerInner() {
  clearLayer();
  const lv = KMAP.map.getLevel(),
    inB = inBoundsFn();
  const vis = KMAP.pts.filter((p) => p.la && inB(p));
  const SV = srvMapOn() && KMAP.srv && (MF.src === "전체" || MF.src === "court"),
    nc = (p) => !SV || !p.srv;
  if (lv >= 10) {
    groupBubbles(
      KMAP.pts.filter(nc),
      (p) => p.sido,
      (k) => k,
      true,
      SV ? KMAP.srv.sido : null,
    );
    return;
  }
  if (lv >= 7 || vis.length > 600 || (SV && KMAP.srv.sgg)) {
    groupBubbles(
      vis.filter(nc),
      (p) => p.g2.trim() || p.sido,
      (k) => k.split(" ").slice(1).join(" ") || k,
      false,
      SV ? KMAP.srv.sgg : null,
    );
    return;
  }
  for (const p of vis) {
    const m = new kakao.maps.Marker({ position: new kakao.maps.LatLng(p.la, p.lo), image: KMAP.imgs[p.t], title: p.title, zIndex: 3 });
    kakao.maps.event.addListener(m, "click", () => selectPoint(p.key, true));
    m.setMap(KMAP.map);
    KMAP.layer.push(m);
  }
}
/* 앱 화면을 PC 마우스로 볼 때: 가로 목록을 끌어서 넘기기 */
(function () {
  const SEL = ".hc-row,.ah-scroll,.tabs,.subnav,.mbar .tabs";
  let d = null;
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !document.documentElement.classList.contains("app-ui")) return;
    const el = e.target.closest(SEL);
    if (!el || el.scrollWidth <= el.clientWidth) return;
    d = { el, x: e.clientX, sl: el.scrollLeft, moved: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 5) {
      d.moved = true;
      d.el.style.scrollSnapType = "none";
      d.el.style.cursor = "grabbing";
    }
    if (d.moved) {
      d.el.scrollLeft = d.sl - dx;
      e.preventDefault();
    }
  });
  document.addEventListener("pointerup", () => {
    if (!d) return;
    const el = d.el,
      moved = d.moved;
    el.style.scrollSnapType = "";
    el.style.cursor = "";
    d = null;
    if (moved) {
      const stop = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      document.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", stop, true), 50);
    }
  });
  document.addEventListener("dragstart", (e) => {
    if (e.target.closest && e.target.closest(SEL) && document.documentElement.classList.contains("app-ui")) e.preventDefault();
  });
})();
function sizeAppMap() {
  if (!document.documentElement.classList.contains("app-ui")) return;
  const w = document.querySelector(".mwrap");
  if (!w) return;
  const tab = document.querySelector(".apptab"),
    tb = tab ? tab.getBoundingClientRect().height : 70;
  const top = w.getBoundingClientRect().top + window.scrollY;
  w.style.height = Math.max(320, window.innerHeight - top - tb) + "px";
}
window.addEventListener("resize", () => {
  sizeAppMap();
  try {
    KMAP.map && KMAP.map.relayout();
  } catch (e) {}
});
document.addEventListener("click", (e) => {
  const h = e.target.closest(".mlist-h");
  if (!h || !document.documentElement.classList.contains("app-ui")) return;
  if (e.target.closest("a,button")) return;
  h.closest(".mlist")?.classList.toggle("full");
});
async function initMap() {
  sizeAppMap();
  const gen = (KMAP.gen = (KMAP.gen || 0) + 1);
  if (!$("#kmap")) return;
  if (!KMAP.map && !(await ensureKakao())) {
    if ((CFG.kakaoJsKey || "").trim() && $("#kmap"))
      $("#kmap").innerHTML =
        '<div class="mnokey"><b>지도를 불러오지 못했어요</b><span class="note">잠시 후 새로고침해 주세요. 아래 목록에서는 물건을 계속 볼 수 있어요.</span></div>';
    console.warn("카카오 지도 실패: 카카오 개발자 콘솔에 이 도메인이 등록됐는지, 카카오맵 사용 설정이 켜졌는지 확인");
    return;
  }
  if (gen !== KMAP.gen) return; // 기다리는 동안 화면이 다시 그려졌으면 마지막 호출만 지도를 만든다
  const el = $("#kmap");
  if (!el) return;
  // 같은 페이지를 다시 그릴 때는 이미 만든 지도를 그대로 옮겨 붙인다 (지도를 새로 만들면 깜빡인다)
  if (KMAP.map && KMAP.el && KMAP.el !== el && window.kakao?.maps) {
    el.replaceWith(KMAP.el);
    KMAP.map.relayout();
    KMAP.ready = true;
    if (MF.fit) {
      MF.fit = false;
      if (srvMapOn()) KMAP.fitSrv = true;
      fitPoints();
    }
    drawLayer();
    refreshMapList();
    if (MF.sel) selectPoint(MF.sel, false);
    srvMapFetch();
    return;
  }
  KMAP.ready = false;
  el.innerHTML = "";
  const center = MF.center || new kakao.maps.LatLng(36.35, 127.85);
  const map = new kakao.maps.Map(el, { center, level: MF.level || (innerWidth < 860 ? 13 : 12), maxLevel: 13 });
  map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
  KMAP.map = map;
  KMAP.el = el;
  KMAP.layer = [];
  KMAP.overlay = null;
  KMAP.imgs = KMAP.imgs || { court: pinImage("court"), auc: pinImage("auc"), house: pinImage("house"), agent: pinImage("agent") };
  KMAP.ready = true;
  if (MF.fit || (!MF.center && (MF.sido !== "전체" || MF.q))) {
    MF.fit = false;
    if (srvMapOn()) KMAP.fitSrv = true;
    fitPoints();
  }
  let t = null;
  kakao.maps.event.addListener(map, "idle", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      MF.center = map.getCenter();
      MF.level = map.getLevel();
      drawLayer();
      refreshMapList();
      srvMapFetch();
    }, 120);
  });
  drawLayer();
  refreshMapList();
  srvMapFetch();
  if (MF.sel) selectPoint(MF.sel, false);
}
function fitPoints() {
  if (!KMAP.ready) return;
  const b = new kakao.maps.LatLngBounds();
  let n = 0;
  KMAP.pts.forEach((p) => {
    if (p.la && !p.srv) {
      b.extend(new kakao.maps.LatLng(p.la, p.lo));
      n++;
    }
  });
  const bb = srvMapOn() && (MF.src === "전체" || MF.src === "court") ? KMAP.srv?.bb : null;
  if (bb && bb[0] != null) {
    b.extend(new kakao.maps.LatLng(bb[0], bb[1]));
    b.extend(new kakao.maps.LatLng(bb[2], bb[3]));
    n += 2;
  }
  if (n === 1) {
    const p = KMAP.pts.find((p) => p.la && !p.srv);
    KMAP.map.setLevel(5);
    KMAP.map.setCenter(new kakao.maps.LatLng(p.la, p.lo));
  } else if (n) KMAP.map.setBounds(b, 40, 40, 40, 40);
}
function selectPoint(key, fromMap) {
  MF.sel = key;
  const p = KMAP.pts.find((x) => x.key === key);
  if (!p || !KMAP.ready) return;
  if (KMAP.overlay) KMAP.overlay.setMap(null);
  if (p.la) {
    const pos = new kakao.maps.LatLng(p.la, p.lo);
    const box = document.createElement("div");
    box.className = "mpop";
    box.innerHTML = `<button type="button" class="icon mpop-x" aria-label="닫기">✕</button><span class="note">${p.line}</span><b>${esc(p.title.length > 34 ? p.title.slice(0, 34) + "…" : p.title)}</b><span><b class="num">${esc(p.price || "")}</b>${p.badge ? ` <span class="mbadge ${p.t}">${esc(p.badge)}</span>` : ""}</span><a class="btn sm primary" href="${p.href}">자세히 보기</a>`;
    box.querySelector(".mpop-x").onclick = () => {
      KMAP.overlay?.setMap(null);
    };
    KMAP.overlay = new kakao.maps.CustomOverlay({ position: pos, content: box, yAnchor: 1.15, zIndex: 5, clickable: true });
    KMAP.overlay.setMap(KMAP.map);
    if (!fromMap) {
      if (KMAP.map.getLevel() > 5) KMAP.map.setLevel(5);
      KMAP.map.panTo(pos);
    }
  }
  document.querySelectorAll(".mitem.sel").forEach((x) => x.classList.remove("sel"));
  const li = document.querySelector(`.mitem[data-mkey="${CSS.escape(key)}"]`);
  if (li) {
    li.classList.add("sel");
    if (fromMap) li.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}
function mapRefilter() {
  MF.sel = null;
  MF.fit = true; // 조건을 바꾸면 해당 물건들이 다 보이도록 지도를 맞춘다
  render();
}
document.addEventListener("click", (e) => {
  const t = e.target;
  const s = t.closest("[data-msrc]");
  if (s) {
    MF.src = s.dataset.msrc;
    mapRefilter(false);
    return;
  }
  const c = t.closest("[data-mcat]");
  if (c) {
    MF.cat = c.dataset.mcat;
    mapRefilter(false);
    return;
  }
  if (t.closest("[data-mcheap]")) {
    MF.cheap = !MF.cheap;
    if (MF.cheap && MF.src === "agent") MF.src = "전체";
    mapRefilter(false);
    return;
  }
  if (t.closest("[data-mfav]")) {
    MF.fav = !MF.fav;
    mapRefilter();
    return;
  }
  if (t.closest("[data-mloss]")) {
    MF.loss = !MF.loss;
    if (MF.loss && MF.src !== "agent") MF.src = "agent";
    mapRefilter(false);
    return;
  }
  if (t.closest("[data-noxy]")) {
    MF.noxy = !MF.noxy;
    refreshMapList();
    return;
  }
  const it = t.closest(".mitem");
  if (it && KMAP.ready && innerWidth > 860 && !e.metaKey && !e.ctrlKey) {
    const p = KMAP.pts.find((x) => x.key === it.dataset.mkey);
    if (p?.la && MF.sel !== p.key) {
      e.preventDefault();
      selectPoint(p.key, false);
      return;
    }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "mfSido") {
    MF.sido = e.target.value;
    mapRefilter(true);
  }
});
document.addEventListener(
  "submit",
  (e) => {
    if (e.target.id === "mfForm") {
      e.preventDefault();
      e.stopImmediatePropagation();
      MF.q = $("#mfQ").value.trim();
      mapRefilter(true);
    }
  },
  true,
);

/* 분양·임대 공고 상세 */
function viewHouse(id) {
  const back = '<a class="back" href="#listings">← 매물 검색</a>';
  const h = HOUSING.items.find((x) => x.id === id);
  if (!h) return back + `<div class="empty">${HOUSING.loaded ? "접수가 끝났거나 없는 공고예요." : "불러오는 중입니다."}</div>`;
  const dd = hDday(h);
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  return `${back}<div class="dgrid"><div style="min-width:0">
    <div class="dhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="dday ${dd[1]}">${esc(dd[0])}</span><span class="chip-s trust">${esc(h.src)}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(h.kind || h.group || "")}</span></div><h1>${esc(h.name)}</h1></div>
    ${h.priceMin || h.households ? `<div class="ticket">${h.priceMin ? `<div><div class="k">분양가(최고가 기준)</div><div class="v num">${manwon(h.priceMin)}${h.priceMax && h.priceMax !== h.priceMin ? " ~ " + manwon(h.priceMax) : ""}</div></div>` : ""}${h.households ? `<div><div class="k">공급 규모</div><div class="v num">${h.households.toLocaleString()}세대</div></div>` : ""}${h.arMin ? `<div><div class="k">공급 면적</div><div class="v num">${h.arMin}${h.arMax && h.arMax !== h.arMin ? "~" + h.arMax : ""}㎡</div></div>` : ""}</div>` : ""}
    <div class="dsec"><h2>공고 정보</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px">
      ${row("위치", esc(h.addr || h.region || ""))}${row("공고일", esc(h.notice || ""))}${row("청약 접수", h.start || h.end ? esc((h.start || "") + " ~ " + (h.end || "")) : "")}${row("당첨자 발표", esc(h.winner || ""))}${row("입주 예정", esc(h.moveIn || ""))}${row("공고 상태", esc(h.status || ""))}${row("사업주체", esc(h.org || ""))}${row("문의", esc(h.tel || ""))}</dl>
      <p class="note" style="margin-top:12px">자격 조건·공급 금액·일정은 반드시 원문 모집공고에서 확인하세요. 분양가는 주택형별 최고가 기준이에요.</p></div>
  </div><aside class="side"><div class="panel"><div style="font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">청약·신청은 원문에서 ${memberHeart("house", h.id, h.name)}</div><a class="btn primary" style="width:100%;justify-content:center" href="${esc(safeUrl(h.url) || "https://www.applyhome.co.kr")}" target="_blank" rel="noopener">${h.src === "LH" ? "LH 청약플러스" : "청약홈"} 공고 보기</a></div>
    <div class="panel note" style="font-size:13px">자료: ${h.src === "LH" ? "한국토지주택공사(LH)" : "한국부동산원 청약홈"} (공공데이터포털)${HOUSING.updatedAt && fmtTime(HOUSING.updatedAt) ? "<br>" + fmtTime(HOUSING.updatedAt) + " 갱신" : ""}</div></aside></div>`;
}

/* ---------- 내 북마크 (오른쪽 떠 있는 영역 위쪽 / 휴대폰은 AI 창 위쪽) ---------- */
const BMK = { open: true };
try {
  BMK.open = localStorage.getItem("rp-bmk-open") !== "0";
} catch (e) {}
function bmkItems() {
  return (FAV.rows || [])
    .filter((r) => r.kind !== "notice")
    .map((r) => {
      if (r.kind === "auction") {
        const it = AUC.items.find((x) => x.id === r.ref_id);
        const dd = it ? aucDday(it) : ["마감", "closed"];
        return {
          r,
          t: "auc",
          href: "#auc-" + r.ref_id,
          title: it?.title || r.title || r.ref_id,
          meta: it ? `최저가 ${wonKRW(it.minp)}` : "목록에서 내려간 물건",
          dd,
          gone: !it || dd[1] === "closed",
        };
      }
      if (r.kind === "house") {
        const h = HOUSING.items.find((x) => x.id === r.ref_id);
        const dd = h ? hDday(h) : ["마감", "closed"];
        return {
          r,
          t: "house",
          href: "#h-" + r.ref_id,
          title: h?.name || r.title || "분양 공고",
          meta: h ? (h.priceMin ? `분양가 ${manwon(h.priceMin)}~` : h.src + " " + (h.kind || "")) : "접수가 끝난 공고",
          dd,
          gone: !h || dd[1] === "closed",
        };
      }
      const l = MARKET.items.find((x) => x.id === r.ref_id);
      return {
        r,
        t: "agent",
        href: "#l-" + r.ref_id,
        title: l?.title || r.title || "매물",
        meta: l ? priceText(l) : "내려간 매물",
        dd: null,
        gone: !l,
      };
    });
}
function bmkListHtml(max) {
  const its = bmkItems();
  if (!its.length)
    return `<p class="note bmk-empty">관심 있는 매물의 ♡를 누르면 여기에 모여요.<br>공매·분양·중개사 매물 모두 담을 수 있어요.</p>`;
  return (
    its
      .slice(0, max)
      .map(
        (x) => `<div class="bmk-item ${x.gone ? "gone" : ""}"><span class="mdot ${x.t}"></span>
      <a href="${x.href}" class="bmk-main"><span class="bmk-t">${esc(x.title)}</span><span class="bmk-m">${x.dd ? `<span class="dday ${x.dd[1]}">${esc(x.dd[0])}</span>` : ""}${esc(x.meta)}</span></a>
      <button type="button" class="icon bmk-x" data-heart="${esc(x.r.kind + "|" + x.r.ref_id)}" aria-pressed="true" aria-label="북마크에서 빼기">✕</button></div>`,
      )
      .join("") + (its.length > max ? `<a class="bmk-more" href="#my">${(its.length - max).toLocaleString()}건 더 보기 →</a>` : "")
  );
}
function renderBookmarks() {
  const member = !!(sb && AUTH.session),
    n = member ? bmkItems().length : 0;
  document.body.classList.toggle("has-bmk", member);
  const head = `<div class="bmk-h"><button type="button" class="bmk-toggle" data-bmktoggle aria-expanded="${BMK.open}"><span class="bmk-star">♥</span>내 북마크 <b class="num">${n}</b></button>${member ? '<a href="#listings" class="note" data-bmkmap>지도에서 보기</a>' : ""}</div>`;
  const body = member
    ? bmkListHtml(30)
    : `<p class="note bmk-empty"><a href="#login">로그인</a>하면 관심 있는 공매·분양·매물을 ♡로 담아 여기서 모아 볼 수 있어요.</p>`;
  const dock = $("#bmkdock");
  if (dock) {
    dock.innerHTML = head + `<div class="bmk-list">${body}</div>`;
    dock.classList.toggle("closed", member && !BMK.open);
  }
  const mini = $("#bmkmini");
  if (mini) {
    mini.innerHTML = member ? head + (BMK.open ? `<div class="bmk-list">${bmkListHtml(10)}</div>` : "") : "";
    mini.hidden = !member;
  }
}
document.addEventListener(
  "click",
  (e) => {
    if (e.target.closest("[data-bmktoggle]")) {
      BMK.open = !BMK.open;
      try {
        localStorage.setItem("rp-bmk-open", BMK.open ? "1" : "0");
      } catch (_) {}
      renderBookmarks();
      return;
    }
    if (e.target.closest("[data-bmkmap]")) {
      MF.fav = true;
      MF.fit = true;
    }
  },
  true,
);
