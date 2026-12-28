/* 리얼픽 공통 도구·홈·공고 피드·금리·실거래
 * 들어 있는 부분: 예시 데이터 (매물·커뮤니티·칼럼) · 정부지원금: 기업마당 API 구조 데이터 · 공통 조각 · 뷰 · 메인: 지금 청약할 수 있는 분양·임대 · 메인: 이번 주 실거래
 * 주요 함수: toast, statusOf, ddayLabel, loadFeed, listingCard, postItem, noticeMini, rateCard, homeHousing, homeDeals, viewHome, columnCard, viewListings, insightNav 외 13개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* 오래된 브라우저(iOS 15.3 이하 등)용: Array/String .at() 보충 */
for (const P of [Array.prototype, String.prototype])
  if (!P.at)
    Object.defineProperty(P, "at", {
      value: function (i) {
        i = Math.trunc(i) || 0;
        if (i < 0) i += this.length;
        return i < 0 || i >= this.length ? undefined : this[i];
      },
      writable: true,
      configurable: true,
    });
// S등급 표시 켜기 (조건은 js/03-report.js sQualifies) — 명세서 읽기가 쌓인 뒤 후보 수를 보고 켠다. 꺼져 있어도 후보 여부(sOk)는 계산됨
const S_GRADE_ON = false;
// 정밀 리포트 본문을 회원 전용으로 (결제 준비 후 켜기) — 꺼져 있으면 누구나 봄. AI 해설은 지금도 로그인·하루 횟수 필요
const REPORT_LOCK = false;
// 예상 낙찰가·입찰가 범위·내 자금 계산은 입찰 리포트를 받은 물건에서만 보여 줌 (2026-12-27 결정: 무료는 경매 사이트 수준 + 등급 + 시세 대비 %)
// 지금은 화면에서만 가림 (계산 자료가 공개 파일에 있어 완전한 잠금은 아님) → 정식 유료화 전에 서버 쪽으로 옮길 것
const PAYWALL = true;
const TODAY = new Date(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) + "T00:00:00+09:00");
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const won = (n) =>
  n >= 10000 ? Math.floor(n / 10000) + "억" + (n % 10000 ? " " + (n % 10000).toLocaleString() + "만" : "") : n.toLocaleString() + "만";
function toast(t) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = t;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1800);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-toast]");
  if (b) toast(b.dataset.toast);
});

/* ---------- 예시 데이터 (매물·커뮤니티·칼럼) ---------- */
const LISTINGS = [
  {
    id: 1,
    kind: "꼬마빌딩",
    area: "대구 수성구 범어동",
    title: "범어역 도보 6분 5층 근생 꼬마빌딩",
    ask: 385000,
    real: 412000,
    avm: 401000,
    size: "대지 182㎡ · 연 498㎡",
    x: 0.62,
    y: 0.38,
    hot: true,
  },
  {
    id: 2,
    kind: "상가",
    area: "대구 중구 동성로",
    title: "동성로 1층 코너 상가 (임차 중)",
    ask: 62000,
    real: 71000,
    avm: 68500,
    size: "전용 66㎡",
    x: 0.42,
    y: 0.47,
    hot: true,
  },
  {
    id: 3,
    kind: "아파트",
    area: "대구 달서구 상인동",
    title: "상인역 역세권 84㎡ 남향 로열층",
    ask: 41500,
    real: 44800,
    avm: 43200,
    size: "전용 84㎡ · 12/25층",
    x: 0.28,
    y: 0.66,
    hot: true,
  },
  {
    id: 4,
    kind: "토지",
    area: "대구 동구 신서동",
    title: "혁신도시 인접 계획관리 토지",
    ask: 95000,
    real: 99000,
    avm: 97800,
    size: "1,240㎡",
    x: 0.82,
    y: 0.3,
    hot: false,
  },
  {
    id: 5,
    kind: "다가구",
    area: "대구 북구 침산동",
    title: "침산동 다가구 11세대 월 640만",
    ask: 118000,
    real: 126000,
    avm: 123500,
    size: "대지 231㎡",
    x: 0.4,
    y: 0.25,
    hot: true,
  },
  {
    id: 6,
    kind: "상가",
    area: "대구 수성구 지산동",
    title: "지산동 학원가 2층 통상가",
    ask: 48000,
    real: 49500,
    avm: 49200,
    size: "전용 132㎡",
    x: 0.66,
    y: 0.7,
    hot: false,
  },
];
const POSTS = [
  {
    cat: "투자후기",
    t: "금리 3% 시대, 월세 800만 원 건물의 적정가를 다시 계산해 봤습니다",
    ex: "수익률 역산으로 보면 금리 0.5%p 변화가 건물값을 얼마나 흔드는지 숫자로 정리했습니다. 대출 비중별 시나리오도 함께 올립니다.",
    v: 8421,
    c: 57,
    l: 212,
  },
  {
    cat: "시장분석",
    t: "대구 미분양 감소 구간, 어디부터 바닥 신호가 나오나",
    ex: "최근 6개월 미분양 추이와 입주 물량을 구별로 나눠 보면 수성·달서의 흐름이 확연히 다릅니다.",
    v: 6130,
    c: 41,
    l: 150,
  },
  {
    cat: "Q&A",
    t: "경매 낙찰 후 명도, 점유자가 연락을 안 받으면 어떻게 하나요?",
    ex: "다가구를 처음 낙찰받았는데 점유자 한 분이 연락이 닿지 않습니다. 인도명령 신청 시점이 궁금합니다.",
    v: 3302,
    c: 28,
    l: 44,
  },
  {
    cat: "투자후기",
    t: "옥상 통신 중계기 임대로 월 45만 원 추가 수익 만든 과정",
    ex: "통신사 담당자 연락부터 계약서 체크 포인트, 방수 공사 책임 범위까지 정리했습니다.",
    v: 5520,
    c: 36,
    l: 131,
  },
  {
    cat: "시장분석",
    t: "NPL 입문: 채권 매입과 배당 구조를 한 장으로",
    ex: "처음 접하는 분을 위해 근저당 채권 매입부터 배당까지 흐름을 도식으로 설명합니다.",
    v: 4710,
    c: 22,
    l: 98,
  },
];
const COLUMNS = [
  {
    who: "박정우",
    role: "상업용 부동산 컨설턴트",
    t: "캡레이트로 읽는 2026년 4분기 꼬마빌딩 시장",
    ex: "기준금리 3.00% 구간에서 수익률 4%대 매물이 왜 거래가 막히는지, 매도·매수 호가 차이를 데이터로 봅니다.",
    d: "2026.10.30",
  },
  {
    who: "오세린",
    role: "변호사",
    t: "상가 권리금 회수기회 보호, 계약 갱신 전에 확인할 것",
    ex: "임대차 종료 6개월 전부터 임대인과 임차인이 각각 챙겨야 할 절차를 판례 중심으로 정리합니다.",
    d: "2026.10.27",
  },
  {
    who: "한도윤",
    role: "세무사",
    t: "법인으로 건물 살 때와 개인으로 살 때, 세후 수익 비교",
    ex: "취득세·보유세·양도 시점까지 같은 건물을 두 구조로 놓고 10년 현금흐름을 비교했습니다.",
    d: "2026.10.22",
  },
];
/* 금리: rates.json(한국은행 ECOS 자동 수집)을 우선 사용, 없으면 아래 임시 참고값 */
const TMP_MONTHS = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09"];
let RATES = {
  source: null,
  updatedAt: null,
  series: [
    ["한국은행 기준금리", [2.5, 2.5, 2.5, 2.75, 3.0]],
    ["일반신용대출 금리", [5.49, 5.72, 5.97, 6.33, 6.49]],
    ["주택담보대출 금리", [4.32, 4.36, 4.48, 4.66, 4.88]],
    ["전세자금대출 금리", [3.97, 4.07, 4.19, 4.35, 4.57]],
  ].map(([label, v]) => ({ label, basis: "", points: v.map((x, i) => ({ t: TMP_MONTHS[i], v: x })) })),
};
const ym = (t) => `${t.slice(0, 4)}.${t.slice(5, 7)}`;
const lastMonth = () => RATES.series[0]?.points.at(-1)?.t || "";
const rateSourceLine = () =>
  RATES.source
    ? `출처: ${RATES.source} · ${fmtTime(RATES.updatedAt)} 갱신`
    : "임시 참고값입니다. 한국은행 ECOS 자동 수집이 연결되면 공식 수치로 바뀝니다.";
const nid = (n) => n.pblancId.toLowerCase().replace(/_/g, "-");

/* ---------- 정부지원금: 기업마당 API 구조 데이터 ---------- */
let FEED = { updatedAt: null, items: [] };
let INS = { updatedAt: null, items: [], loaded: false };
const REGIONS = [
  "전국",
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주",
];
const REALMS = ["기술", "경영", "수출", "내수", "창업", "인력", "금융", "기타"];
const day = (s) => new Date(s + "T00:00:00+09:00");
function statusOf(n) {
  if (n.budgetBased) return "budget";
  const b = day(n.reqstBegin),
    e = day(n.reqstEnd);
  if (b > TODAY) return "upcoming";
  if (e < TODAY) return "closed";
  return (e - TODAY) / 864e5 <= 7 ? "soon" : "open";
}
function ddayLabel(n) {
  const st = statusOf(n);
  if (st === "budget") return "예산소진시";
  if (st === "upcoming") return "접수예정";
  if (st === "closed") return "마감";
  const d = Math.round((day(n.reqstEnd) - TODAY) / 864e5);
  return d === 0 ? "D-DAY" : "D-" + d;
}
const ST_NAME = { all: "전체", open: "진행중", soon: "마감임박", upcoming: "접수예정", closed: "마감", budget: "예산 소진 시까지" };
// 공고 상세에서만: 전체 notices.json을 한 번 받아 첨부 파일 목록을 채운다
let NFULL = null;
async function loadNoticeFiles() {
  if (NFULL === null) {
    NFULL = fetch("notices.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  const j = await NFULL;
  if (!j || !Array.isArray(j.items)) return;
  const m = new Map(j.items.map((x) => [x.pblancId, x.files || []]));
  let ch = false;
  for (const n of FEED.items) {
    if (!n.files && m.has(n.pblancId)) {
      n.files = m.get(n.pblancId);
      ch = true;
    }
  }
  if (ch && route().startsWith("notice-")) render();
}
/* 지원 지역: 시도 + 시군구(공고가 특정 시군구만 대상일 때) */
function regLabel(n, short) {
  if (!n.area) return n.region;
  const a = short && n.area.includes("·") ? n.area.split("·")[0] + " 등" : n.area;
  return n.region + " " + a;
}
/* 신청 기간: 예산 소진형인데 시작일=마감일=공고일이면 날짜 대신 문구로 */
function perLabel(n, short) {
  const f = (d) => (short ? d.slice(5) : d);
  if (n.budgetBased && n.reqstBegin === n.reqstEnd) return f(n.reqstBegin) + " ~ 예산 소진 시";
  return f(n.reqstBegin) + " ~ " + f(n.reqstEnd);
}
async function loadFeed() {
  // 모든 자료를 동시에 받고, 작은 파일이 오면 먼저 그린 뒤 큰 공고 파일(notices)이 오면 다시 그린다
  const get = (f) =>
    fetch(f, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  // 공고 목록은 첨부 파일 목록을 뺀 가벼운 판(notices-lite)을 받는다. 정부지원금·공고 화면이 아니면 2~2.5초 있다가 받는다 (휴대폰 회선을 첫 화면에 양보)
  const getN = () => get("notices-lite.json").then((j) => j || get("notices.json"));
  const r0 = route(),
    pN = /^(support|notice-)/.test(r0) ? getN() : new Promise((r) => setTimeout(() => r(getN()), r0 === "home" ? 2000 : 2500)),
    pR = get("rates.json"),
    pI = get("insight.json"),
    pH = get("housing.json"),
    pD = get("deals.json");
  const [rj, ij, hj, dj] = await Promise.all([pR, pI, pH, pD]);
  if (rj && rj.series && rj.series.length) RATES = rj;
  if (ij && Array.isArray(ij.items)) INS = { ...ij, items: ij.items.filter((i) => !i.hide), loaded: true };
  if (hj && Array.isArray(hj.items)) HOUSING = { ...hj, loaded: true };
  HOUSING.loaded = true;
  if (dj && Array.isArray(dj.top)) DEALS = dj;
  render();
  const nj = await pN;
  FEED = nj && Array.isArray(nj.items) ? nj : { updatedAt: null, items: [] };
  render();
}

/* ---------- 공통 조각 ---------- */
const ICON = {
  cube: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7M8 11h5"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  gavel: '<path d="M14 4l6 6M11 7l6 6M12.5 5.5l-6 6 3 3 6-6M8 13l-5 5"/><path d="M13 20h8"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
  down: '<path d="M4 6l6 6 4-4 6 6"/><path d="M20 10v4h-4"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M16 4.5a3.5 3.5 0 010 7M21 20c0-3-1.6-5.2-4-5.8"/>',
  trend: '<path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M9 9.5h4.5a2 2 0 010 4H9V9.5zM9 13.5h5a2 2 0 010 4H9M11 7.5v2M11 17.5v2"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
  share:
    '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/>',
  link: '<path d="M10 14l4-4M8 12l-2 2a3 3 0 004 4l2-2M16 12l2-2a3 3 0 00-4-4l-2 2"/>',
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
function listingCard(l) {
  const d = Math.round((1 - l.ask / l.avm) * 100);
  return `<article class="lcard">
    <div class="lthumb"><canvas data-art="${l.id}" data-kind="${esc(l.kind)}"></canvas>${l.hot ? '<span class="tag">급매</span>' : ""}</div>
    <div class="lbody">
      <div class="kind">${esc(l.kind)} · ${esc(l.area)}</div>
      <div class="ttl">${esc(l.title)}</div>
      <div class="price"><b class="num">${won(l.ask)}</b>${d > 0 ? `<span class="drop">AI 추정가 대비 -${d}%</span>` : ""}</div>
      <dl class="kv"><dt>최근 실거래</dt><dd class="num">${won(l.real)}</dd><dt>AI 추정 시세</dt><dd class="num">${won(l.avm)}</dd><dt>규모</dt><dd>${esc(l.size)}</dd></dl>
    </div></article>`;
}
function postItem(p) {
  return `<a class="post" href="#community"><span class="cat">${esc(p.cat)}</span><span class="t">${esc(p.t)}</span><span class="ex">${esc(p.ex)}</span><span class="meta"><span>조회 <span class="num">${p.v.toLocaleString()}</span></span><span>댓글 <span class="num">${p.c}</span></span><span>추천 <span class="num">${p.l}</span></span></span></a>`;
}
function noticeMini(n) {
  const st = statusOf(n);
  return `<a class="nmini" href="#notice-${nid(n)}"><span class="dday ${st}">${ddayLabel(n)}</span><span><span class="t">${esc(n.pblancNm)}</span><br><span class="s">${esc(regLabel(n, true))} · ${esc(n.realm)} · ${esc(n.excInsttNm)}</span></span></a>`;
}
function rateCard(r) {
  const pts6 = r.points.slice(-6),
    v = pts6.map((p) => p.v),
    last = v[v.length - 1],
    diff = +(last - v[v.length - 2]).toFixed(2);
  const lo = Math.min(...v) - 0.1,
    hi = Math.max(...v) + 0.1,
    W = 200,
    H = 56,
    p = 4;
  const pts = v.map((y, i) => [p + (i * (W - 2 * p)) / (v.length - 1), H - p - ((y - lo) / (hi - lo)) * (H - 2 * p)]);
  const line = pts.map((q) => q.join(",")).join(" ");
  const area = `M${pts[0][0]},${H} L` + pts.map((q) => q.join(",")).join(" L") + ` L${pts.at(-1)[0]},${H}Z`;
  return `<div class="rate"><div class="lbl">${esc(r.label)}</div><div class="v"><b>${last.toFixed(2)}%</b><span style="color:${diff > 0 ? "var(--hot)" : diff < 0 ? "var(--accent)" : "var(--faint)"}">${diff > 0 ? "▲" : diff < 0 ? "▼" : "–"} ${Math.abs(diff).toFixed(2)}</span></div>
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${area}" fill="var(--accent-soft)"/><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3.5" fill="var(--accent)"/></svg>
  <div class="axis"><span>${ym(pts6[0].t)}</span><span>${ym(pts6.at(-1).t)}</span></div>${r.basis ? `<div class="note" style="margin-top:4px">${esc(r.basis)}</div>` : ""}</div>`;
}
const secHead = (eb, t, href, label = "더보기") =>
  `<div class="sec-head"><div><div class="eyebrow">${eb}</div><h2>${t}</h2></div>${href ? `<a class="more" href="${href}">${label} →</a>` : ""}</div>`;

/* ---------- 뷰 ---------- */
/* ---------- 메인: 지금 청약할 수 있는 분양·임대 ---------- */
const HGRP = [
  ["", "전체"],
  ["apt", "아파트 분양"],
  ["rem", "무순위·잔여세대"],
  ["lhr", "LH 임대"],
  ["lhl", "LH 토지·상가"],
];
const hgOf = (h) =>
  h.src === "청약홈" ? (/무순위|잔여/.test(h.group || "") ? "rem" : "apt") : /토지|상가/.test(h.group || "") ? "lhl" : "lhr";
let HHG = "";
function homeHousing() {
  const live = HOUSING.items.filter((h) => hDday(h)[1] !== "closed");
  if (!live.length) return "";
  const inG = (h) => !HHG || hgOf(h) === HHG;
  const byDate = (a, b) => (a.start || a.end || "").localeCompare(b.start || b.end || "");
  const cards = live
    .filter((h) => h.src === "청약홈" && inG(h))
    .sort(byDate)
    .slice(0, 4);
  const lines = live
    .filter((h) => h.src !== "청약홈" && inG(h))
    .sort((a, b) => (a.end || "9").localeCompare(b.end || "9"))
    .slice(0, cards.length ? 3 : 6);
  const md = (v) => (v ? v.slice(5).replace("-", ".") : "");
  const price = (h) =>
    h.priceMin
      ? h.priceMax && h.priceMax !== h.priceMin
        ? `${manwon(h.priceMin)} ~ ${manwon(h.priceMax)}`
        : manwon(h.priceMin)
      : "공고문 확인";
  const dd = (h) => {
    const [l, c] = hDday(h);
    if (c === "upcoming" && h.start) {
      const d = Math.round((Date.parse(h.start + "T00:00:00+09:00") - TODAY) / 864e5);
      return [`접수 D-${d}`, "upcoming"];
    }
    return [l === "공고 중" ? "접수 중" : l, c];
  };
  return `<section class="block" id="homeHouse">${secHead("청약홈 · LH 공고", "지금 청약할 수 있는 분양·임대", "#listings", "전체 공고 보기")}
    <div class="tabs hgtabs">${HGRP.map(([k, l]) => `<button type="button" data-hhg="${k}" aria-pressed="${HHG === k}">${l}</button>`).join("")}</div>
    ${
      cards.length
        ? `<div class="rail">${cards
            .map((h) => {
              const [l, c] = dd(h);
              return `<a class="lcard hcard" href="#h-${esc(h.id)}">
      <div class="lbody"><div class="hc-top"><span class="dday ${c === "soon" ? "soon" : "hgo"}">${esc(l)}</span><span class="kind">${esc(h.group === "아파트 분양" ? "아파트 분양 · " + (h.kind || "") : h.group || h.kind || "")}</span></div>
      <div class="ttl">${esc(h.name)}</div><div class="kind">${esc((h.addr || h.region || h.sido || "").replace(/특별시|광역시|특별자치도|특별자치시/, "").replace(/\s*\d.*$/, ""))}</div>
      <dl class="hc-dl"><dt>분양가</dt><dd class="num"><b>${esc(price(h))}</b></dd>${h.households ? `<dt>세대수</dt><dd class="num">${h.households.toLocaleString()}세대</dd>` : ""}<dt>접수</dt><dd class="num">${h.start ? md(h.start) + " ~ " : ""}${md(h.end) || "공고문 확인"}</dd></dl></div></a>`;
            })
            .join("")}</div>`
        : ""
    }
    ${lines.length ? `<div class="hlines">${lines.map((h) => `<a href="#h-${esc(h.id)}"><span class="chip-s lh">${esc((h.src === "LH" ? "LH " : "") + (h.kind || h.group || ""))}</span><span class="hl-n">${esc(h.name)}</span><span class="note">${esc(h.sido || "")}${h.end ? " · 마감 " + md(h.end) : ""}</span></a>`).join("")}</div>` : ""}
    ${!cards.length && !lines.length ? '<p class="note">이 종류는 지금 접수 중인 공고가 없어요.</p>' : ""}
    <p class="note" style="margin-top:8px">자료: 한국부동산원 청약홈, LH 청약플러스 · 매일 갱신</p></section>`;
}
/* ---------- 메인: 이번 주 실거래 ---------- */
function homeDeals() {
  const t = DEALS.top || [],
    r = DEALS.regions || [];
  if (!t.length && !r.length) return "";
  const mx = Math.max(...r.map((x) => x.n), 1);
  return `<section class="block">${secHead("국토부 실거래가", "최근 2주 최고가를 새로 쓴 아파트", "", "")}
    <div class="dealgrid">
      ${
        t.length
          ? `<div class="panel dealtbl"><div class="tablewrap"><table class="mtable"><thead><tr><th>단지 · 면적</th><th class="r">거래가</th><th class="r">직전 최고가 대비</th></tr></thead><tbody>
        ${t
          .slice(0, 6)
          .map(
            (d) =>
              `<tr><td><b>${esc(d.name)}</b><br><span class="note">${esc(d.region)} ${esc(d.umd)} · 전용 ${Math.round(d.area)}㎡ · ${esc(d.day.slice(5).replace("-", "."))} 계약</span></td><td class="r num"><b>${manwon(d.price)}</b></td><td class="r num up">+${manwon(d.up)}</td></tr>`,
          )
          .join("")}
      </tbody></table></div></div>`
          : ""
      }
      ${
        r.length
          ? `<div class="panel"><h3 style="margin:0 0 12px;font-size:16px">최근 2주 거래 많은 지역</h3>${r
              .slice(0, 6)
              .map(
                (x) =>
                  `<div class="rbar"><span>${esc(x.name)}</span><span class="rb"><i style="width:${Math.round((x.n / mx) * 100)}%"></i></span><b class="num">${x.n.toLocaleString()}</b></div>`,
              )
              .join("")}</div>`
          : ""
      }
    </div><p class="note" style="margin-top:8px">${esc(DEALS.basis || "")} · 자료: 국토교통부 실거래가</p></section>`;
}
/* 홈 적중률 배너 (court-acc.json: 매각 전 화면에 보여 준 예상가 vs 실제 낙찰가, 최근 30일) — 내부 테스트 단계 문구 */
let ACC = null,
  ACC_LOADING = false;
async function loadAcc() {
  if (ACC || ACC_LOADING) return;
  ACC_LOADING = true;
  try {
    const r = await fetch("court-acc.json", { cache: "no-cache" });
    if (r.ok) {
      ACC = (await r.json()).acc || false;
      if (route() === "home") render();
    }
  } catch (e) {}
  ACC_LOADING = false;
}
const CATN_KO = {
  apt: "아파트",
  offi: "오피스텔",
  rh: "빌라",
  sh: "단독·다가구",
  land: "토지",
  nrg: "상가·업무",
  indu: "공장·창고",
  etc: "기타",
};
const accD = (x) => (x ? x.slice(5).replace("-", ".") : "");
function accSlide(i, n) {
  // 메인 배너: 예측 성적 (2026-12-28: 사이트 전체를 '실제 낙찰가와 보통 ±○% 차이' 한 가지 표현으로 통일, 자료는 예측 성적표와 같은 court-track.json)
  if (!TRACK.data && !TRACK.loading && !TRACK.failed) AFTER.push(() => loadTrack().then(() => route() === "home" && render()));
  const A = TRACK.data?.all?.n ? TRACK.data.all : null,
    T = TRACK.data;
  return `<div class="slide s4" role="group" aria-label="${i} / ${n}"><div>
          <div class="kick">입찰하기 전에 본 리얼픽 예상가</div><div class="big">${A ? `실제 낙찰가와 보통 ±${A.med}%` : "예상가 성적 공개"}</div>
          <p class="sub">${A ? `<b class="acc-r">10건 중 ${Math.round(A.w20 / 10)}건은 20% 안쪽</b><span class="acc-n">매각 전 화면에 표시한 예상가 ${A.n.toLocaleString()}건 기준${T.from ? ` (${accD(T.from)}~${accD(T.to)} 낙찰)` : ""}</span>` : "매각 전에 보여 드린 예상가와 실제 낙찰가를 매일 비교해요."}</p>
          <a class="cta" href="#track">예측 성적표 보기 →</a></div></div>`;
}
function hitsSlide(i, n) {
  if (ACC === null) AFTER.push(loadAcc);
  // 메인 배너: 지난주 예상가 그대로 낙찰 5건 (예상가·낙찰가 차이 10만 원 이하)
  const A = ACC && ACC.hits && ACC.hits.length ? ACC : null;
  return `<div class="slide s2 s5" role="group" aria-label="${i} / ${n}"><div>
          <div class="kick">${A ? `${accD(A.hitFrom)}~${accD(A.hitTo)} 낙찰된 법원경매` : "지난주 낙찰된 법원경매"}</div><div class="big">${A ? `예상가 그대로 낙찰 ${A.hits.length}건` : "예상가 그대로 낙찰"}</div>
          ${
            A
              ? `          <div class="acc-hl">${A.hits
                  .map((h) => {
                    const gap = Math.abs(h.pred - h.amt);
                    return `<div class="acc-h"><b>${esc(h.sido)} ${esc(String(h.sgg).split(" ")[0])} ${CATN_KO[h.cat] || ""}</b><span>${esc(h.case)}</span><span>예상 ${won(Math.round(h.pred / 1e4))}</span><span>낙찰 ${won(Math.round(h.amt / 1e4))}</span><em>${gap < 1e4 ? "1만 원 미만" : Math.round(gap / 1e4) + "만 원"} 차이</em></div>`;
                  })
                  .join("")}</div>`
              : '<p class="sub">매주 월요일, 지난주 예상가가 거의 맞은 물건을 보여 드려요.</p>'
          }
          <a class="cta" href="#auctions" data-gomode="court">경매 보러가기 →</a></div></div>`;
}
function viewHome() {
  if (sb) AFTER.push(() => loadHomePosts("전체"));
  const latest = [...FEED.items]
    .filter((n) => statusOf(n) !== "closed")
    .sort((a, b) => b.creatPnttm.localeCompare(a.creatPnttm))
    .slice(0, 4);
  // 배너 숫자: 법원경매 전체(홈 후보 파일에 함께 적힌 집계)
  const cOpen = COURTHM.open || 0,
    cheap = COURTHM.cheap || 0;
  AFTER.push(initBanner);
  return `<section class="block">
    <div class="banner" id="banner" aria-roledescription="carousel" aria-label="리얼픽 소개">
      <div class="btrack" id="btrack">
        ${accSlide(1, 4)}
        <div class="slide s1" role="group" aria-label="2 / 4"><div>
          <div class="kick">물어보면 골라주는</div><div class="big">리얼픽 AI 상담</div>
          <p class="sub">“대구 수성구 3억 이하 아파트 경매 있어?” 처럼 말로 물어보면 진행 중인 경매·공매와 매물에서 후보를 골라 드려요.</p>
          <button type="button" class="cta" data-open-chat>AI에게 물어보기 →</button></div></div>
        ${hitsSlide(3, 4)}
        <div class="slide s3" role="group" aria-label="4 / 4"><div>
          <div class="kick">투자 경험을 나누는</div><div class="big">리얼픽 커뮤니티</div>
          <p class="sub">낙찰 후기, 명도 질문, 지역 시장 이야기까지. 중개사와 투자자가 함께 답해요.</p>
          <a class="cta" href="#community">커뮤니티 바로가기 →</a></div></div>
      </div>
      <button type="button" class="barrow prev" data-bslide="-1" aria-label="이전 배너">‹</button>
      <button type="button" class="barrow next" data-bslide="1" aria-label="다음 배너">›</button>
      <div class="bdots">${[0, 1, 2, 3].map((i) => `<button type="button" data-bgo="${i}" aria-label="${i + 1}번 배너" aria-current="${i === 0}"></button>`).join("")}</div>
    </div>
    <form class="aisearch" id="heroForm"><input id="heroIn" placeholder="예: 대구 수성구 10억 이하 수익형 꼬마빌딩" autocomplete="off" aria-label="AI에게 물어보기"><button class="btn primary" type="submit">AI로 찾기</button></form>
    <div class="aichips"><button type="button" data-ask="대구 수성구 3억 이하 아파트 경매 있어?">대구 3억 이하 아파트 경매</button><button type="button" data-ask="감정가보다 많이 떨어진 토지 경매 알려줘">감정가보다 많이 떨어진 토지</button><button type="button" data-ask="지금 신청할 수 있는 소상공인 지원사업 알려줘">소상공인 지원사업</button></div>
    <nav class="qround" aria-label="바로가기">
      <a href="#listings" class="q1"><span class="ic">${svg("map")}</span>지도검색</a>
      <a href="#auctions" class="q2"><span class="ic">${svg("gavel")}</span>경매·공매</a>
      <a href="#" data-open-chat class="q3"><span class="ic">${svg("ai")}</span>AI 상담</a>
      <a href="#listings" class="q4"><span class="ic">${svg("bell")}</span>급매알림</a>
      <a href="#listings" data-goloss class="q5"><span class="ic">${svg("down")}</span>손절매물</a>
      <a href="#community" class="q6"><span class="ic">${svg("users")}</span>커뮤니티</a>
      <a href="#rates" class="q7"><span class="ic">${svg("trend")}</span>금리 동향</a>
      <a href="#support" class="q8"><span class="ic">${svg("coin")}</span>정부지원금</a>
      <a href="#space" class="q9"><span class="ic">${svg("cube")}</span>스토어핏</a>
    </nav></section>

  ${
    MARKET.items.length
      ? `<section class="block">${secHead("중개사 등록 매물", "새로 올라온 매물", "#listings", "전체 매물 보기")}
    <div class="rail">${MARKET.items.slice(0, 4).map(realCard).join("")}</div></section>`
      : ""
  }

  ${(() => {
    // 메인 공매: 건물 사진이 있는 물건 우선
    const hasPh = (i) => i.ph && i.phk === "p";
    const open = AUC.items.filter((i) => aucDday(i)[1] !== "closed");
    // 같은 건물 호실이 여러 장 나오지 않게 건물당 1개만
    const pick = (list, n = 4) => {
      const seen = new Set();
      return [...list.filter(hasPh), ...list.filter((i) => !hasPh(i))]
        .filter((i) => {
          const b = aucBldg(i.title);
          if (seen.has(b)) return false;
          seen.add(b);
          return true;
        })
        .slice(0, n);
    };
    // 기준을 먼저 통과한 물건(시세보다 30% 이상 싸게 시작)만 후보로 두고, 그 안에서 사진 있는 것을 먼저 보여준다
    const cheapF = (i) => cheapOK(i) && i.compare.count >= 5 && i.compare.minVsEst <= -30 && i.compare.minVsEst > -60 && apslSane(i);
    // 법원경매 추천: 시세보다 30% 이상 싸고, 사진은 카드가 보일 때 법원경매정보에서 1장만 받아온다
    const courtL = open.filter((i) => i.src === "court" && cheapF(i)).sort(cheapRank);
    const court = pick(courtL),
      card = (i) => aucCard(i, { thumb: 1 });
    return (
      (court.length
        ? `<section class="block">${secHead("법원경매 · 실거래 비교", "주변 시세보다 30% 이상 싸게 나온 경매", "#auctions", "전체 보기").replace('class="more"', 'class="more" data-gomode="court"')}<div class="rail">${court.map(card).join("")}</div></section>`
        : "") +
      homeHousing() +
      homeDeals()
    );
  })()}

  <section class="block"><div class="duo">
    <div class="panel">${secHead("커뮤니티", "베스트 게시글", "#community")}
      <div class="tabs" id="homeTabs">${(sb ? ["전체", ...CCATS] : ["전체", "투자후기", "Q&A", "시장분석"]).map((t, i) => `<button type="button" aria-pressed="${i === 0}" data-cat="${t}">${t}</button>`).join("")}</div>
      <div id="homePosts">${sb ? HOMEPC["전체"]?.html || '<div class="note" style="padding:14px 0">불러오는 중…</div>' : POSTS.slice(0, 4).map(postItem).join("")}</div>${sb ? `<div style="margin-top:10px"><a class="btn sm" href="#write">글쓰기</a></div>` : ""}</div>
    <div class="panel">${secHead("전문가 인사이트", "정부지원금 최신 공고", "#support")}
      ${latest.length ? latest.map(noticeMini).join("") : '<div class="note">공고 피드를 불러오는 중입니다.</div>'}
      <div class="note" style="margin-top:10px">${FEED.updatedAt ? "기업마당 공고 · " + fmtTime(FEED.updatedAt) + " 동기화" : ""}</div></div>
  </div></section>

  <section class="block">${secHead(ym(lastMonth()) + " 기준", "금리 동향", "#rates", "상세보기")}<div class="rates">${RATES.series.map(rateCard).join("")}</div><p class="note">${esc(rateSourceLine())}</p></section>

  <section class="block">${INS.items.length ? `${secHead("전문가 인사이트 · 정책 해설", "이번 주 부동산 정책", "#insight", "전체 보기")}<div class="cols">${INS.items.slice(0, 3).map(insCard).join("")}</div>` : `${secHead("전문가 인사이트", "이번 주 칼럼", "#insight")}<div class="cols">${COLUMNS.map(columnCard).join("")}</div>`}</section>`;
}
function columnCard(c) {
  return `<article class="column"><div class="by"><i>${esc(c.who[0])}</i>${esc(c.who)} · ${esc(c.role)}</div><h3>${esc(c.t)}</h3><p class="note" style="font-size:14px;color:var(--muted);margin:0">${esc(c.ex)}</p><div class="meta"><span class="num">${c.d}</span></div></article>`;
}

let selListing = 1,
  listingKind = "전체";
function viewListings() {
  const kinds = ["전체", "아파트", "상가", "꼬마빌딩", "다가구", "토지"];
  const rows = LISTINGS.filter((l) => listingKind === "전체" || l.kind === listingKind);
  return `<section class="block">${secHead("매물 검색", "대구 지도검색")}
    <div class="tabs" id="kindTabs">${kinds.map((k) => `<button type="button" aria-pressed="${k === listingKind}" data-kind="${k}">${k}</button>`).join("")}</div>
    <div class="mapwrap">
      <div class="map" id="map"><canvas id="mapCanvas"></canvas>${rows.map((l) => `<button type="button" class="pin ${l.hot ? "hot" : ""} ${l.id === selListing ? "sel" : ""}" style="left:${l.x * 100}%;top:${l.y * 100}%" data-pick="${l.id}"><span class="num">${won(l.ask)}</span></button>`).join("")}</div>
      <div class="listcol">${
        rows
          .map((l) => {
            const d = Math.round((1 - l.ask / l.avm) * 100);
            return `<button type="button" class="lrow ${l.id === selListing ? "sel" : ""}" data-pick="${l.id}"><span class="kind" style="font-size:12px;color:var(--muted);font-weight:600">${esc(l.kind)} · ${esc(l.area)}</span><span style="font-weight:600">${esc(l.title)}</span><span class="price"><b class="num" style="font-size:17px">${won(l.ask)}</b>${d > 0 ? `<span class="drop">AI 추정가 대비 -${d}%</span>` : ""}</span><span class="note">실거래 ${won(l.real)} · AI 추정 ${won(l.avm)} · ${esc(l.size)}</span></button>`;
          })
          .join("") || '<div class="empty">조건에 맞는 매물이 없어요.</div>'
      }</div>
    </div><p class="note">지도와 매물은 화면 구성을 보여주는 예시입니다. AI 추정 시세는 참고 지표이며 실제 거래가와 다를 수 있습니다.</p></section>`;
}
function insightNav(cur) {
  return `<nav class="subnav" aria-label="전문가 인사이트">
  <a href="#insight" ${cur === "insight" ? 'aria-current="page"' : ""}>정책 해설</a>
  <a href="#rates" ${cur === "rates" ? 'aria-current="page"' : ""}>금리 동향</a>
  <a href="#support" ${cur === "support" ? 'aria-current="page"' : ""}>정부지원금</a></nav>`;
}
/* 정책 해설: 정책브리핑 정책뉴스 중 부동산 글 + AI 요약 (매일 자동 수집) */
const IF = { q: "", min: "전체", n: 24 };
const insDate = (d) => (d ? d.slice(0, 10).replace(/-/g, ".") : "");
function insCard(i) {
  const lines = i.ai?.summary?.length ? i.ai.summary : [i.subtitle || i.body.slice(0, 120)];
  return `<a class="column inscard" href="#ins-${esc(i.id)}">
    <div class="by"><span class="chip-s trust">${esc(i.ministry || "정부")}</span><span class="num">${insDate(i.date)}</span>${i.ai ? '<span class="aitag">AI 요약</span>' : ""}</div>
    <h3>${esc(i.title)}</h3>
    <ul class="inslines">${lines
      .slice(0, 3)
      .map((l) => `<li>${esc(l)}</li>`)
      .join("")}</ul>
    ${i.ai?.tags?.length ? `<div class="chips-s">${i.ai.tags.map((t) => `<span class="chip-s">#${esc(t)}</span>`).join("")}</div>` : ""}</a>`;
}
function insFiltered() {
  const q = IF.q.trim();
  return INS.items.filter(
    (i) =>
      (IF.min === "전체" || i.ministry === IF.min) &&
      (!q || (i.title + " " + i.subtitle + " " + i.body + " " + (i.ai?.tags || []).join(" ")).includes(q)),
  );
}
function viewInsight() {
  const head = `<h1 style="font-size:26px;font-weight:800;margin-bottom:14px">전문가 인사이트</h1>${insightNav("insight")}`;
  if (!INS.items.length)
    return (
      head +
      `<p class="note" style="margin-bottom:14px">${INS.loaded ? "아직 모인 부동산 정책 글이 없어요." : "정책 해설은 매일 아침 자동으로 모입니다. 아래는 화면 구성을 보여주는 예시 칼럼이에요."}</p><div class="cols">${COLUMNS.map(columnCard).join("")}</div>`
    );
  const mins = [...new Set(INS.items.map((i) => i.ministry).filter(Boolean))];
  const rows = insFiltered();
  return (
    head +
    `<div class="ctool">
      <div class="tabs" style="margin:0">${["전체", ...mins.slice(0, 6)].map((m) => `<button type="button" aria-pressed="${m === IF.min}" data-insmin="${esc(m)}">${esc(m)}</button>`).join("")}</div>
      <form id="insSearch" class="csearch" role="search"><input id="insQ" value="${esc(IF.q)}" placeholder="예: 청약, 전세사기, 공급" maxlength="30" aria-label="정책 해설 검색"><button class="btn" type="submit">검색</button></form></div>
    <p class="note" style="margin:0 0 14px">정부 정책브리핑의 부동산 관련 정책 뉴스를 매일 모아 AI가 3줄로 요약했어요 · ${INS.updatedAt ? fmtTime(INS.updatedAt) + " 갱신" : ""} · 전체 ${INS.items.length.toLocaleString()}건</p>
    ${rows.length ? `<div class="cols">${rows.slice(0, IF.n).map(insCard).join("")}</div>${rows.length > IF.n ? `<div style="text-align:center;margin-top:18px"><button class="btn" type="button" data-insmore>더 보기 (${(rows.length - IF.n).toLocaleString()}건 더)</button></div>` : ""}` : '<div class="empty">조건에 맞는 글이 없어요.</div>'}`
  );
}
function viewIns(id) {
  const back = '<a class="back" href="#insight">← 정책 해설</a>';
  const i = INS.items.find((x) => x.id === id);
  if (!i)
    return (
      back +
      `<div class="empty">${INS.loaded ? "찾을 수 없는 글이에요. 보관 기간(약 4개월)이 지났을 수 있어요." : "불러오는 중입니다."}</div>`
    );
  const a = i.ai;
  return `${back}<div class="dgrid"><article style="min-width:0">
    <div class="panel cdetail">
      <div class="ctop"><span class="chip-s trust">${esc(i.ministry || "정부")}</span><span class="note num">${esc(insDate(i.date))}</span></div>
      <h1>${esc(i.title)}</h1>${i.subtitle ? `<p class="note" style="font-size:15px;margin:0">${esc(i.subtitle)}</p>` : ""}
      ${
        a
          ? `<div class="aibox"><div class="aibox-h"><span class="aitag">AI 요약·해설</span><span class="note">원문을 바탕으로 AI가 정리한 참고용 내용이에요</span></div>
        <ul class="inslines big">${a.summary.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
        ${a.take ? `<p class="take"><b>투자자 관점</b> ${esc(a.take)}</p>` : ""}</div>`
          : ""
      }
      <h2 style="font-size:16px;font-weight:800;margin:22px 0 8px">원문</h2>
      <div class="cbody" style="margin-top:0">${esc(i.body)}</div>
    </div></article>
    <aside class="side"><div class="panel note" style="font-size:13px;line-height:1.7">
      <b style="color:var(--fg)">출처</b><br>정책브리핑(www.korea.kr)${i.ministry ? " · " + esc(i.ministry) : ""}<br>공공누리 제1유형(출처표시) 자료입니다.<br>
      <a class="btn sm" style="margin-top:10px" href="${esc(safeUrl(i.url) || "https://www.korea.kr")}" target="_blank" rel="noopener">정책브리핑 원문 보기</a><br>
      <a href="https://www.korea.kr/guide/copyRight.do" target="_blank" rel="noopener" style="text-decoration:underline;display:inline-block;margin-top:8px">정책브리핑 저작권 정책</a></div>
      ${(() => {
        const rel = INS.items.filter((x) => x.id !== i.id && (x.ai?.tags || []).some((t) => (a?.tags || []).includes(t))).slice(0, 4);
        return rel.length
          ? `<div class="panel"><b style="font-size:14px">관련 정책</b>${rel.map((x) => `<a class="nmini" style="grid-template-columns:1fr" href="#ins-${esc(x.id)}"><span><span class="t">${esc(x.title)}</span><br><span class="s">${esc(insDate(x.date))}</span></span></a>`).join("")}</div>`
          : "";
      })()}
    </aside></div>`;
}
document.addEventListener("click", (e) => {
  const m = e.target.closest("[data-insmin]");
  if (m) {
    IF.min = m.dataset.insmin;
    IF.n = 24;
    render();
    return;
  }
  if (e.target.closest("[data-insmore]")) {
    IF.n += 24;
    render();
    return;
  }
});
document.addEventListener(
  "submit",
  (e) => {
    if (e.target.id === "insSearch") {
      e.preventDefault();
      e.stopImmediatePropagation();
      IF.q = $("#insQ").value;
      IF.n = 24;
      render();
    }
  },
  true,
);
function viewRates() {
  const months = RATES.series[0].points.slice(-6).map((p) => p.t);
  const cell = "padding:8px 6px;text-align:right";
  return `<h1 style="font-size:26px;font-weight:800;margin-bottom:14px">전문가 인사이트</h1>${insightNav("rates")}<div class="rates">${RATES.series.map(rateCard).join("")}</div>
  <div class="panel" style="margin-top:16px;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px;min-width:560px"><thead><tr style="text-align:left;color:var(--faint)"><th style="padding:8px 6px">구분</th>${months.map((m) => `<th class="num" style="${cell}">${ym(m)}</th>`).join("")}</tr></thead><tbody>${RATES.series
    .map(
      (r) =>
        `<tr style="border-top:1px solid var(--line)"><td style="padding:8px 6px;font-weight:600">${esc(r.label)}${r.basis ? `<div class="note">${esc(r.basis)}</div>` : ""}</td>${months
          .map((m) => {
            const p = r.points.find((x) => x.t === m);
            return `<td class="num" style="${cell}">${p ? p.v.toFixed(2) + "%" : "–"}</td>`;
          })
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>
  <p class="note">${esc(rateSourceLine())}</p>`;
}

/* 정부지원금 목록 */
const S = { q: "", ai: true, status: "all", realm: "", region: "", sort: "new", scope: "all", page: 1 };
let favs = new Set();
try {
  favs = new Set(JSON.parse(localStorage.getItem("rp-favs") || "[]"));
} catch (e) {}
const saveFavs = () => {
  try {
    localStorage.setItem("rp-favs", JSON.stringify([...favs]));
  } catch (e) {}
};
function parseAI(q) {
  const out = { region: "", realm: "", status: "", rest: q };
  REGIONS.forEach((r) => {
    if (q.includes(r)) {
      out.region = r;
      out.rest = out.rest.replace(r, "");
    }
  });
  REALMS.forEach((r) => {
    if (q.includes(r)) {
      out.realm = r;
      out.rest = out.rest.replace(r, "");
    }
  });
  if (/마감\s*임박|급한|곧\s*마감/.test(q)) {
    out.status = "soon";
    out.rest = out.rest.replace(/마감\s*임박|급한|곧\s*마감/, "");
  } else if (/진행|신청\s*가능|지금/.test(q)) {
    out.status = "open";
    out.rest = out.rest.replace(/진행\s*중?|신청\s*가능한?|지금/, "");
  }
  out.rest = out.rest
    .replace(/지원사업|지원금|공고|사업|관련|찾아줘|보여줘|알려줘|있어\??/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}
function filtered() {
  let q = S.q.trim(),
    realm = S.realm,
    region = S.region,
    status = S.status,
    ai = null;
  if (S.ai && q) {
    ai = parseAI(q);
    realm = realm || ai.realm;
    region = region || ai.region;
    if (ai.status && status === "all") status = ai.status;
    q = ai.rest;
  }
  let rows = FEED.items.filter((n) => {
    const st = statusOf(n);
    if (status === "open" && !(st === "open" || st === "soon")) return false;
    if (status !== "all" && status !== "open" && st !== status) return false;
    if (realm && n.realm !== realm) return false;
    if (region && n.region !== region && n.region !== "전국") return false;
    if (q) {
      const words = q.split(" ").filter(Boolean);
      const hay =
        S.scope === "title"
          ? n.pblancNm
          : S.scope === "org"
            ? n.jrsdInsttNm + " " + n.excInsttNm
            : S.scope === "content"
              ? n.bsnsSumryCn || ""
              : n.pblancNm + " " + (n.bsnsSumryCn || "") + " " + n.trgetNm;
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  rows.sort((a, b) =>
    S.sort === "view"
      ? b.inqireCo - a.inqireCo
      : S.sort === "old"
        ? a.creatPnttm.localeCompare(b.creatPnttm)
        : b.creatPnttm.localeCompare(a.creatPnttm),
  );
  return { rows, ai, realm, region, status };
}
function countBy(st) {
  return FEED.items.filter((n) => {
    const s = statusOf(n);
    return st === "all" || (st === "open" ? s === "open" || s === "soon" : s === st);
  }).length;
}
function fmtTime(iso) {
  /* UTC(Z·+00:00)로 온 시각은 한국 시각으로 바꿔 보여준다 */ if (/(Z|[+-]00:?00)$/.test(String(iso || ""))) {
    const d = new Date(iso);
    if (!isNaN(d)) iso = new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 19);
  }
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (m) return `${+m[2]}월 ${+m[3]}일 ${m[4]}:${m[5]}`;
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function noticeCard(n) {
  const st = statusOf(n),
    id = nid(n),
    fav = isFav("notice", n.pblancId);
  return `<article class="ncard">
    <div class="row1"><span class="dday ${st}">${ddayLabel(n)}</span><span class="reg">${esc(regLabel(n, true))}</span><span class="realm">${esc(n.realm)}</span>
      <span class="icons"><button class="icon" type="button" data-fav="${n.pblancId}" aria-pressed="${fav}" aria-label="관심 공고">${svg("heart")}</button><button class="icon" type="button" data-share="${id}" aria-label="공유">${svg("share")}</button></span></div>
    <a class="t" href="#notice-${id}">${esc(n.pblancNm)}</a>
    ${n.bsnsSumryCn ? `<div class="sum"><b>사업 요약</b>${esc(n.bsnsSumryCn)}</div>` : ""}
    <dl class="facts"><dt>신청 기간</dt><dd class="num">${perLabel(n)}</dd><dt>지원 대상</dt><dd>${esc(n.trgetNm)}</dd><dt>수행 기관</dt><dd>${esc(n.excInsttNm)}</dd></dl>
    <div class="meta"><span>공고일 <span class="num">${n.creatPnttm}</span></span><span>조회 <span class="num">${n.inqireCo.toLocaleString()}</span></span></div>
  </article>`;
}
const PER = 10;
function pagerHtml(pages) {
  const cur = S.page,
    from = Math.max(1, Math.min(cur - 2, pages - 4)),
    to = Math.min(pages, from + 4);
  const btn = (n, label, dis) =>
    `<button type="button" data-pg="${n}" ${dis ? "disabled" : ""} aria-current="${n === cur && !label}" ${label ? `aria-label="${label}"` : ""}>${label ? (label === "이전" ? "‹" : "›") : n}</button>`;
  let h = btn(Math.max(1, cur - 1), "이전", cur === 1);
  if (from > 1) h += btn(1) + (from > 2 ? '<span class="note" style="align-self:center">…</span>' : "");
  for (let i = from; i <= to; i++) h += btn(i);
  if (to < pages) h += (to < pages - 1 ? '<span class="note" style="align-self:center">…</span>' : "") + btn(pages);
  h += btn(Math.min(pages, cur + 1), "다음", cur === pages);
  return `<div class="pager">${h}</div><p class="note" style="text-align:center;margin-top:6px">${cur} / ${pages} 페이지</p>`;
}
function viewSupport() {
  const { rows, ai, realm, region, status } = filtered();
  const pages = Math.max(1, Math.ceil(rows.length / PER));
  S.page = Math.min(S.page, pages);
  const slice = rows.slice((S.page - 1) * PER, S.page * PER);
  const understood =
    ai && (ai.region || ai.realm || ai.status)
      ? `<div class="understood">AI가 이해한 조건:${ai.region ? `<span>지역 ${esc(ai.region)}</span>` : ""}${ai.realm ? `<span>분야 ${esc(ai.realm)}</span>` : ""}${ai.status ? `<span>${ST_NAME[ai.status]}</span>` : ""}${ai.rest ? `<span>키워드 “${esc(ai.rest)}”</span>` : ""}</div>`
      : "";
  return `<h1 style="font-size:26px;font-weight:800;margin-bottom:14px">전문가 인사이트</h1>${insightNav("support")}
  <div class="feed"><span class="dot"></span><span>기업마당 지원사업 공고 자동 수집</span><span>·</span><span>${FEED.updatedAt ? "마지막 동기화 " + fmtTime(FEED.updatedAt) : "동기화 대기 중"}</span><span>·</span><span>전체 <b class="num">${FEED.items.length}</b>건</span></div>
  <div class="search">
    <form class="sbox" id="sForm"><button type="button" class="aitog" id="aiTog" aria-pressed="${S.ai}" title="AI 해석 켜기/끄기: 켜면 지역·분야·마감 같은 말을 알아서 조건으로 바꿔요">${svg("ai").replace("<svg", '<svg style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8"')}AI</button>
      <input id="sIn" value="${esc(S.q)}" placeholder="${S.ai ? "공고 제목, 또는 '경남 기술 마감임박'" : "공고 제목, 기관명으로 검색"}" autocomplete="off"><button class="btn primary" type="submit">검색</button></form>
    <select id="selRealm" aria-label="분야"><option value="">분야 전체</option>${REALMS.map((r) => `<option ${r === S.realm ? "selected" : ""}>${r}</option>`).join("")}</select>
    <select id="selRegion" aria-label="지역"><option value="">지역 전체</option>${REGIONS.map((r) => `<option ${r === S.region ? "selected" : ""}>${r}</option>`).join("")}</select>
    <select id="selSort" aria-label="정렬"><option value="new" ${S.sort === "new" ? "selected" : ""}>최신순</option><option value="view" ${S.sort === "view" ? "selected" : ""}>조회순</option><option value="old" ${S.sort === "old" ? "selected" : ""}>오래된순</option></select>
    <select id="selScope" aria-label="검색 범위"><option value="all" ${S.scope === "all" ? "selected" : ""}>제목+내용</option><option value="title" ${S.scope === "title" ? "selected" : ""}>제목</option><option value="content" ${S.scope === "content" ? "selected" : ""}>내용</option><option value="org" ${S.scope === "org" ? "selected" : ""}>기관</option></select>
  </div>
  <div class="status" id="stBar">${Object.keys(ST_NAME)
    .map((k) => `<button type="button" data-st="${k}" aria-pressed="${S.status === k}">${ST_NAME[k]}<b>${countBy(k)}</b></button>`)
    .join("")}</div>
  ${understood}
  ${FEED.items.length === 0 ? '<div class="empty">공고 피드를 불러오는 중입니다. 잠시 후 새로고침해 주세요.</div>' : slice.length ? `<div class="ncards">${slice.map(noticeCard).join("")}</div>` : '<div class="empty">조건에 맞는 공고가 없어요. 상태를 ‘전체’로 바꾸거나 검색어를 줄여 보세요.</div>'}
  ${pages > 1 ? pagerHtml(pages) : ""}
  <div class="faq"><details><summary>지원사업 공고에서 무엇을 확인하나요?</summary><p>공고명, 지원 대상, 신청 기간, 수행 기관과 첨부 문서를 확인할 수 있습니다. 상태·분야·지역으로 좁혀 보세요.</p></details>
  <details><summary>AI 요약만 보고 신청해도 되나요?</summary><p>AI 요약은 공고를 빠르게 이해하기 위한 보조 정보입니다. 신청 전에는 반드시 원문과 첨부 공고문에서 지원 조건, 제출 서류, 최신 신청 기간을 확인하세요.</p></details>
  <details><summary>공고는 어떻게 업데이트되나요?</summary><p>기업마당 지원사업정보 API에서 신규 공고를 정기적으로 수집해 목록에 반영합니다. 마감·접수예정 상태는 신청 기간을 기준으로 매일 자동 계산됩니다.</p></details></div>`;
}
function viewNotice(id) {
  const n = FEED.items.find((x) => nid(x) === id);
  if (!n)
    return `<a class="back" href="#support">← 목록으로</a><div class="empty">${FEED.items.length ? "공고를 찾을 수 없어요." : "공고를 불러오는 중입니다."}</div>`;
  const st = statusOf(n),
    url = n.pblancUrl || "https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=" + n.pblancId,
    fav = isFav("notice", n.pblancId);
  const related = FEED.items
    .filter((x) => x !== n && statusOf(x) !== "closed" && (x.realm === n.realm || x.region === n.region))
    .slice(0, 4);
  return `<a class="back" href="#support">← 정부지원금 목록</a>
  <div class="dgrid"><div style="min-width:0">
    <div class="dhead"><div class="row1" style="display:flex;gap:8px;align-items:center"><span class="dday ${st}">${ddayLabel(n)}</span><span class="reg" style="font-size:12px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 7px">${esc(regLabel(n, true))}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(n.realm)}</span>
      <span style="margin-left:auto;display:flex"><button class="icon" type="button" data-fav="${n.pblancId}" aria-pressed="${fav}" aria-label="관심 공고">${svg("heart")}</button><button class="icon" type="button" data-share="${id}" aria-label="공유">${svg("share")}</button><a class="icon" href="${url}" target="_blank" rel="noopener" aria-label="원문 보기">${svg("link")}</a></span></div>
      <h1>${esc(n.pblancNm)}</h1></div>
    <div class="ticket"><div><div class="k">접수 상태</div><div class="v">${ST_NAME[st === "soon" ? "soon" : st]}</div></div><div><div class="k">공고일</div><div class="v num">${n.creatPnttm}</div></div><div><div class="k">신청 기간</div><div class="v num" style="font-size:13px">${perLabel(n, true)}</div></div><div><div class="k">소관 기관</div><div class="v">${esc(n.jrsdInsttNm)}</div></div></div>
    ${n.bsnsSumryCn ? `<div class="dsec aisum"><h2>사업 요약</h2><p>${esc(n.bsnsSumryCn)}</p></div>` : `<div class="dsec aisum"><h2>사업 요약</h2><p class="note" style="font-size:14px">이 공고는 사업 요약이 없어요. 원문과 첨부 공고문에서 지원 내용을 확인해 주세요.</p></div>`}
    <div class="dsec"><h2>지원 대상</h2><p>${esc(n.trgetNm)} · 지원 가능 지역 ${esc(regLabel(n))}</p>${n.area ? `<p class="note" style="margin-top:6px">※ ${esc(n.area)} 사업장(주소)만 신청할 수 있는 사업으로 보여요. 정확한 조건은 공고문을 확인해 주세요.</p>` : ""}</div>
    <div class="dsec"><h2>신청 방법</h2><p>${esc(n.reqstMthPapersCn || "공고 원문의 신청 방법을 확인하세요.")}</p>${n.applyUrl ? `<p style="margin-top:10px"><a class="btn primary" href="${esc(n.applyUrl)}" target="_blank" rel="noopener">온라인 신청 페이지</a></p>` : ""}</div>
    ${n.refrncNm ? `<div class="dsec"><h2>문의처</h2><p>${esc(n.refrncNm)}</p></div>` : ""}
    <div class="dsec"><h2>공고문 · 첨부 파일</h2>${
      !n.files && n.nf > 0 && (AFTER.push(loadNoticeFiles), 1)
        ? '<p class="note">첨부 파일 목록을 불러오는 중…</p>'
        : n.files && n.files.length
          ? n.files
              .map((f) => {
                const nm = typeof f === "string" ? f : f.name,
                  u = typeof f === "string" ? null : f.url;
                return `<div class="file"><span class="ext">${esc(nm.split(".").pop().toUpperCase())}</span><span>${esc(nm)}</span>${u ? `<a class="btn" style="margin-left:auto;padding:5px 10px" href="${esc(u)}" target="_blank" rel="noopener">내려받기</a>` : ""}</div>`;
              })
              .join("")
          : '<p class="note" style="font-size:14px">첨부 파일은 기업마당 원문에서 내려받을 수 있습니다.</p>'
    }
      <p style="margin-top:12px"><a class="btn" href="${url}" target="_blank" rel="noopener">${svg("link").replace("<svg", '<svg style="width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8"')}기업마당 원문 보기</a></p></div>
  </div>
  <aside class="side">
    <div class="panel"><div style="font-weight:800;margin-bottom:6px">신청 체크</div><dl class="facts" style="background:transparent;padding:0"><dt>마감</dt><dd class="num">${n.reqstEnd}</dd><dt>대상</dt><dd>${esc(n.trgetNm)}</dd><dt>수행</dt><dd>${esc(n.excInsttNm)}</dd><dt>조회</dt><dd class="num">${n.inqireCo.toLocaleString()}</dd></dl>
      ${n.reqstMthPapersCn && /@/.test(n.reqstMthPapersCn) ? `<div class="copy" style="margin-top:12px"><code>${esc(n.reqstMthPapersCn.match(/[\w.+-]+@[\w.-]+/)[0])}</code><button class="btn" type="button" data-copy="${esc(n.reqstMthPapersCn.match(/[\w.+-]+@[\w.-]+/)[0])}">복사</button></div>` : ""}</div>
    ${related.length ? `<div class="panel"><div style="font-weight:800;margin-bottom:4px">함께 볼 만한 공고</div>${related.map(noticeMini).join("")}</div>` : ""}
  </aside></div>`;
}

let AFTER = [];
