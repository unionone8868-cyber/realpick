/* 리얼픽 경매·공매 목록 (법원경매 + 온비드)
 * 들어 있는 부분: 목록 자료 받기(court-lite·서버 검색·기억) · 필터·정렬 · 카드·가격 막대 · 상세 화면 열기
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ================= 경매·공매 (온비드 + 실거래 비교) ================= */
let AUC = { updatedAt: null, items: [], note: "", loaded: false };
/* 법원경매 물건(court-list.json): 파일이 커서 '법원경매' 탭이나 법원경매 물건을 열 때만 받는다 */
let COURT = { loaded: false, loading: false, count: null, updatedAt: null, failed: false };
const courtX = (it) => ({
  ...(it.plan ? { _noAI: 1 } : {}),
  prpt: "법원경매",
  method: "매각",
  status: it.plan ? "공고 전" : "입찰준비중",
  bidStart: it.bidEnd,
  org: [it.court, it.dept].filter(Boolean).join(" "),
  landArea: it.landArea ?? (it.land || it.cat === "land" ? it.area : null),
  bldArea: it.bldArea ?? (it.land || it.cat === "land" ? null : it.area),
  ...it,
  src: "court",
});
/* 홈 화면용 법원경매 추천 후보(court-home.json, 수십 건): 전체 목록을 받기 전에도 홈 카드와 상세가 바로 뜨게 */
let COURTH = [],
  COURTHM = {};
function mergeCourtH() {
  if (COURT.loaded || !COURTH.length) return;
  const have = new Set(AUC.items.map((i) => i.id));
  AUC.items = AUC.items.concat(COURTH.filter((i) => !have.has(i.id)));
}
async function loadCourtHome() {
  try {
    const r = await fetch("court-home.json", { cache: "no-cache" });
    if (r.ok) {
      const j = await r.json();
      COURTH = (j.items || []).map(courtX);
      COURTHM = { open: j.open || 0, cheap: j.cheap || 0, listAt: j.listAt || null };
      mergeCourtH();
      softRender();
      return;
    }
  } catch (e) {}
  COURTHM = { failed: true };
  softRender();
}
/* 법원경매 목록이 오래됐을 때(법원에서 마지막으로 모은 지 36시간 넘음) 안내 — 수집이 멈춰도 이용자가 낡은 일정을 믿지 않게 */
function courtStaleHtml() {
  const t = COURTHM.listAt ? Date.parse(COURTHM.listAt) : 0;
  if (!t || Date.now() - t < 36 * 3600e3) return "";
  return `<div class="stale-note" role="status">⚠️ 법원경매 목록 갱신이 늦어지고 있어요 (마지막 수집 ${esc(fmtTime(COURTHM.listAt))}). 그 사이 매각·취하·변경된 물건이 있을 수 있으니 입찰 전에 법원경매정보에서 꼭 확인하세요.</div>`;
}
/* 화면용 가벼운 목록(court-lite.json·auc-lite.json): 항목 이름은 fields에 한 번만, 각 줄은 [시세비교, 값…] */
function liteRows(j) {
  const F = j.fields || [],
    C = j.cfields || [];
  return (j.rows || []).map((r) => {
    const o = {};
    for (let i = 1; i < r.length; i++) if (r[i] !== null) o[F[i - 1]] = r[i];
    const c = r[0];
    if (Array.isArray(c)) {
      const co = {};
      for (let i = 0; i < c.length; i++) if (c[i] !== null) co[C[i]] = c[i];
      o.compare = co;
    }
    return o;
  });
}
/* 법원경매 상세에서만 쓰는 값(담당계·전화·매각장소·구조·비교 기준)은 court-detail/00~47.json에서 물건을 열 때 받는다 */
const CDET = {},
  CDET_N = 48;
const cdetShard = (id) => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % CDET_N;
};
function ensureDetail(it) {
  if (!it || it.src !== "court" || it._d !== false) return Promise.resolve(it);
  const n = cdetShard(it.id);
  const p =
    CDET[n] ||
    (CDET[n] = fetch(`court-detail/${String(n).padStart(2, "0")}.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => {
        delete CDET[n];
        return null;
      }));
  return p.then((sh) => {
    if (!sh) return it;
    const d = sh[it.id] || {};
    for (const [k, v] of Object.entries(d)) {
      if (k.startsWith("c_")) {
        if (it.compare) it.compare[k.slice(2)] = v;
      } else it[k] = v;
    }
    it.org = [it.court, it.dept].filter(Boolean).join(" ");
    it._d = true;
    return it;
  });
}
let COURT_P = null;
function loadCourt() {
  if (COURT.loaded) return Promise.resolve();
  return (
    COURT_P ||
    (COURT_P = loadCourt0().finally(() => {
      COURT_P = null;
    }))
  );
}
async function loadCourt0() {
  if (COURT.loaded) return;
  COURT.loading = true;
  // 첫 화면용 120건(court-first.json, 수십 KB)을 먼저 받아 바로 보여주고, 전체 목록은 이어서 받는다
  fetch("court-first.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || (COURT.loaded && !COURT.loading)) return;
      const have = new Set(AUC.items.map((i) => i.id));
      const its = liteRows(j)
        .map((x) => courtX({ ...x, _d: false }))
        .filter((i) => !have.has(i.id));
      AUC.items = AUC.items.concat(its);
      COURT.preview = { total: j.total || 0 };
      softRender();
    })
    .catch(() => {});
  try {
    let r = await fetch("court-lite.json", { cache: "no-cache" }).catch(() => null),
      lite = !!r?.ok;
    if (!lite) r = await fetch("court-list.json", { cache: "no-cache" });
    if (r.ok) {
      const j = await r.json();
      const its = (lite && j.lite ? liteRows(j).map((x) => ({ ...x, _d: false })) : j.items || []).map(courtX);
      AUC.items = AUC.items.filter((i) => i.src !== "court").concat(its);
      COURT = { loaded: true, loading: false, count: its.length, updatedAt: j.updatedAt };
    } else COURT.failed = true;
  } catch (e) {
    COURT.failed = true;
  }
  COURT.loading = false;
  COURT.loaded = true;
  COURT.preview = null;
  softRender();
}
/* 매각예정물건(공고 전, court-plan-lite.json): '공고 전 예정 물건'을 켜거나 검색할 때만 받는다. 기본 목록 속도에는 영향 없음 */
let PLAN = { loaded: false, loading: false, count: 0 },
  PLAN_P = null;
function loadPlan() {
  if (PLAN.loaded) return Promise.resolve();
  return (
    PLAN_P ||
    (PLAN_P = (async () => {
      PLAN.loading = true;
      await null;
      softRender();
      await loadCourt();
      try {
        const r = await fetch("court-plan-lite.json", { cache: "no-cache" });
        if (r.ok) {
          const j = await r.json();
          const have = new Set(AUC.items.map((i) => i.id));
          const its = liteRows(j)
            .map((x) => courtX({ ...x, plan: 1, _d: false }))
            .filter((i) => !have.has(i.id));
          AUC.items = AUC.items.concat(its);
          PLAN.count = its.length;
          PLAN.updatedAt = j.updatedAt;
        }
      } catch (e) {}
      PLAN.loading = false;
      PLAN.loaded = true;
      PLAN_P = null;
      softRender();
    })())
  );
}
const planWanted = () => AF.mode === "court"; // 법원경매 탭에서는 공고 전 예정 물건도 늘 함께 (2026-12 결정)
const COURT_CASE_URL = "https://www.courtauction.go.kr/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ159M00.xml&pgjId=159M00";
async function loadAuctions() {
  let ok = false;
  try {
    let [r] = await Promise.all([fetch("auc-lite.json", { cache: "no-cache" }).catch(() => null), loadMkt()]);
    if (!r?.ok) r = await fetch("auctions.json", { cache: "no-cache" });
    if (r.ok) {
      const j = await r.json();
      if (j.lite && Array.isArray(j.rows)) j.items = liteRows(j);
      if (Array.isArray(j.items)) {
        const keepC = (AUC.items || []).filter((i) => i.src === "court");
        AUC = { ...j, loaded: true };
        AUC.items = AUC.items.concat(keepC);
        ok = true;
      }
    }
  } catch (e) {}
  AUC.failed = !ok;
  AUC.loaded = true;
  mergeCourtH();
  softRender();
}
function onbidUrl(it) {
  if (it.url) return safeUrl(it.url);
  if (!Array.isArray(it.link))
    return "https://www.onbid.co.kr/op/cltrpbancinf/clbtcltrclg/cltrclbtcltrclg/CltrClbtCltrClgController/mvmnCltrRlstClg.do";
  const [c, p, n, d, div] = it.link,
    q = new URLSearchParams({ cltrScrnGrpCd: "0001", cltrPrptDivCd: div, onbidCltrno: c, onbidPbancNo: p, pbctNo: n, pbctCdtnNo: d });
  return "https://www.onbid.co.kr/op/cltrpbancinf/cltrdtl/CltrDtlController/mvmnCltrDtl.do?" + q;
}
const wonKRW = (n) => (n == null ? "-" : won(Math.round(n / 10000)));
const AUC_CATS = [
  ["전체", null],
  ["아파트", ["apt"]],
  ["오피스텔", ["offi"]],
  ["빌라", ["rh"]],
  ["단독·다가구", ["sh"]],
  ["토지", ["land"]],
  ["상가·업무", ["nrg"]],
  ["공장·창고", ["indu"]],
];
const AF_DEFAULT = () => ({
  mode: "court",
  plan: false,
  trust: "전체",
  sido: "전체",
  sgg: "전체",
  cat: "전체",
  sort: "end",
  cheap: false,
  q: "",
  shown: 24,
  view: "card",
  no: "",
  org: "",
  prpt: [],
  usage: "",
  status: "",
  apMin: "",
  apMax: "",
  mpMin: "",
  mpMax: "",
  rMin: "",
  rMax: "",
  laMin: "",
  laMax: "",
  baMin: "",
  baMax: "",
  unit: "m2",
  dFrom: "",
  dTo: "",
  fails: "",
  share: "all",
  adv: false,
  grp: "",
  grpName: "",
});
let AF = AF_DEFAULT();
try {
  const v = localStorage.getItem("rp-aucview");
  if (v === "list" || v === "card") AF.view = v;
} catch (e) {}
/* 신탁회사 이름 정리: '주식회사 무궁화신탁' → '무궁화신탁', '케이비부동산신탁주식회사' → 'KB부동산신탁' */
function trustOf(org) {
  if (!/신탁/.test(org || "")) return null;
  let n = String(org).replace(/주식회사|\(주\)|㈜|\s/g, "");
  n = n.replace(/^케이비/, "KB");
  return n || null;
}
const isKdic = (it) => /예금보험|케이알앤씨|정리금융|파산재단|파산관재/.test(it.org || "");
const areaOf = (it) => (it.cat === "land" ? (it.landArea ?? it.area) : (it.bldArea ?? it.area ?? it.landArea));
const AMOUNTS = [
  [1e7, "1천만"],
  [3e7, "3천만"],
  [5e7, "5천만"],
  [1e8, "1억"],
  [2e8, "2억"],
  [3e8, "3억"],
  [5e8, "5억"],
  [1e9, "10억"],
  [2e9, "20억"],
  [5e9, "50억"],
  [1e10, "100억"],
];
const amtSel = (id, val, ph) =>
  `<select id="${id}" name="${id}" aria-label="${ph}"><option value="">${ph}</option>${AMOUNTS.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? "selected" : ""}>${t}</option>`).join("")}</select>`;
const ymdKST = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
function aucModeBase() {
  const wantP = planWanted();
  if (wantP && !PLAN.loaded) loadPlan();
  return AUC.items.filter(
    (it) =>
      aucDday(it)[1] !== "closed" &&
      (!it.plan || wantP) &&
      (AF.mode === "court"
        ? it.src === "court"
        : it.src !== "court" && (AF.mode === "all" || (AF.mode === "trust" ? !!trustOf(it.org) : isKdic(it)))),
  );
}
function aucBase() {
  /* 사건번호(2025타경1234)·물건번호도 검색창에서 찾히게: '2025 타경 1234', '2025타경1234(2)'도 같은 번호로 */
  const { sidos, words } = splitRegionQuery(String(AF.q || "").replace(/(\d{2,4})\s*타경\s*(\d+)(?:\s*\(\s*\d+\s*\))?/g, "$1타경$2"));
  const num = (v) => (v === "" || v == null ? null : Number(v)),
    py = AF.unit === "py" ? 3.3058 : 1;
  const apMin = num(AF.apMin),
    apMax = num(AF.apMax),
    mpMin = num(AF.mpMin),
    mpMax = num(AF.mpMax),
    rMin = num(AF.rMin),
    rMax = num(AF.rMax),
    fails = num(AF.fails);
  const laMin = num(AF.laMin),
    laMax = num(AF.laMax),
    baMin = num(AF.baMin),
    baMax = num(AF.baMax);
  const no = AF.no.trim(),
    org = AF.org.trim();
  return aucModeBase().filter((it) => {
    if (AF.mode === "trust" && AF.trust !== "전체" && trustOf(it.org) !== AF.trust) return false;
    if (no)
      return (
        it.id.includes(no) ||
        String(it.caseNo || "")
          .replace(/\s/g, "")
          .includes(no.replace(/\s/g, ""))
      ); // 물건관리번호를 넣으면 다른 조건은 보지 않음
    if (AF.sido !== "전체" && it.sido !== AF.sido) return false;
    if (AF.sgg !== "전체" && it.sgg !== AF.sgg) return false;
    if (sidos && !sidos.includes(it.sido)) return false;
    if (words.length && !textHit(it.title + " " + it.addr + " " + it.org + " " + (it.caseNo || "") + " " + it.id, words)) return false;
    if (org && !(it.org || "").includes(org)) return false;
    if (AF.prpt.length && !AF.prpt.includes(it.prpt)) return false;
    if (AF.usage && !(it.usage || "").endsWith(AF.usage)) return false;
    if (AF.status && it.status !== AF.status) return false;
    if (apMin != null && !(it.apsl >= apMin)) return false;
    if (apMax != null && !(it.apsl <= apMax)) return false;
    if (mpMin != null && !(it.minp >= mpMin)) return false;
    if (mpMax != null && !(it.minp <= mpMax)) return false;
    if (rMin != null && !(it.ratio >= rMin)) return false;
    if (rMax != null && !(it.ratio <= rMax)) return false;
    const la = it.landArea ?? (it.cat === "land" ? it.area : null),
      ba = it.bldArea ?? (it.cat !== "land" ? it.area : null);
    if (laMin != null && !(la >= laMin * py)) return false;
    if (laMax != null && !(la <= laMax * py)) return false;
    if (baMin != null && !(ba >= baMin * py)) return false;
    if (baMax != null && !(ba <= baMax * py)) return false;
    if (AF.dFrom && !((it.bidEnd || "").slice(0, 10) >= AF.dFrom)) return false;
    if (AF.dTo && !((it.bidEnd || "").slice(0, 10) <= AF.dTo)) return false;
    if (fails != null && !((it.fails || 0) >= fails)) return false;
    const share = !!it.share || /지분/.test(it.title);
    if (AF.share === "ex" && share) return false;
    if (AF.share === "only" && !share) return false;
    if (AF.cheap && !(cheapOK(it) && it.compare.minVsEst < 0)) return false;
    return true;
  });
}
const AUC_SORTS = [
  ["end", "입찰 마감 임박순"],
  ["disc", "주변 시세 대비 싼 순"],
  ["ratio", "감정가 대비 낮은 순"],
  ["fails", "유찰 많은 순"],
  ["mpAsc", "최저가 낮은 순"],
  ["mpDesc", "최저가 높은 순"],
  ["apDesc", "감정가 높은 순"],
  ["no", "물건관리번호순"],
];
function filteredAuc() {
  const cats = AUC_CATS.find((c) => c[0] === AF.cat)?.[1];
  let rows = aucBase().filter((it) => !cats || cats.includes(it.cat));
  if (AF.grp) rows = rows.filter((it) => aucGKey(it) === AF.grp);
  const v = (x) => x ?? Infinity,
    s = AF.sort;
  if (s === "disc") rows.sort((a, b) => v(a.compare?.minVsEst) - v(b.compare?.minVsEst));
  else if (s === "ratio") rows.sort((a, b) => v(a.ratio) - v(b.ratio));
  else if (s === "fails") rows.sort((a, b) => (b.fails || 0) - (a.fails || 0));
  else if (s === "mpAsc") rows.sort((a, b) => v(a.minp) - v(b.minp));
  else if (s === "mpDesc") rows.sort((a, b) => (b.minp || 0) - (a.minp || 0));
  else if (s === "apDesc") rows.sort((a, b) => (b.apsl || 0) - (a.apsl || 0));
  else if (s === "no") rows.sort((a, b) => a.id.localeCompare(b.id));
  else rows.sort((a, b) => (a.bidEnd || "9").localeCompare(b.bidEnd || "9"));
  return rows;
}
function aucRow(it) {
  const [dl, dc] = aucDday(it),
    c = it.compare,
    tr = trustOf(it.org);
  return `<tr>
    <td><div style="display:flex;gap:6px;align-items:flex-start"><a href="#auc-${esc(it.id)}" class="t" style="font-weight:700;flex:1">${esc(it.title)}</a>${heartBtn("auction", it.id, it.title)}</div>
      <div class="note"><span class="num">${esc(it.src === "court" ? it.caseNo || it.id : it.id)}</span> · ${esc(it.usage || "-")}</div>
      <div class="chips-s"><span class="chip-s">${esc(it.prpt || "-")}</span>${tr ? `<span class="chip-s trust">${esc(tr)}</span>` : ""}${it.share || /지분/.test(it.title) ? '<span class="chip-s warn">지분</span>' : ""}</div></td>
    <td class="num r"><div class="note">${wonKRW(it.apsl)}</div><b>${wonKRW(it.minp)}</b><div class="note">${it.ratio ? it.ratio + "%" : "-"}</div></td>
    <td class="r">${c && !c.skip ? `<span class="num" style="font-weight:700;color:${c.minVsEst < 0 ? "var(--ok)" : "var(--muted)"}">${c.minVsEst < 0 ? "▼" : "▲"}${Math.abs(c.minVsEst).toFixed(1)}%</span>` : '<span class="note">-</span>'}</td>
    <td><span class="dday ${dc}">${dl}</span><div class="note">${esc(it.status || "")}</div></td>
    <td class="num"><div>${esc((it.bidStart || "-").slice(5))}</div><div>${esc((it.bidEnd || "-").slice(5))}</div></td>
    <td class="num r">${it.fails || 0}회${!it.fails && it.relist ? '<br><span class="note">재공고</span>' : ""}</td></tr>`;
}
/* ───── 서버 검색 방식(법원경매): 목록·검색·필터를 서버(court_search)가 골라 필요한 만큼만 보낸다 ─────
   기본으로 켜져 있고 ?srv=0 으로 끈다(이 탭 동안 유지, ?srv=1로 다시 켬). 서버가 응답하지 않으면 예전 방식(파일 전체 받기)으로 자동 전환 */
const SRV = (() => {
  try {
    const q = location.search;
    if (/[?&]srv=1/.test(q)) sessionStorage.removeItem("rp_srv");
    if (/[?&]srv=0/.test(q)) sessionStorage.setItem("rp_srv", "0");
    return sessionStorage.getItem("rp_srv") !== "0";
  } catch (e) {
    return true;
  }
})(); // 2026-12-18부터 기본으로 켬
let SRV_FAIL = false,
  SRVI = null,
  SRVI_P = null,
  SRVL = { key: "", items: [], total: 0, groups: 0, cats: {}, all: 0, loading: false, seq: 0 };
const srvOn = () => SRV && !SRV_FAIL && AF.mode === "court";
async function srvRpc(fn, body) {
  const C = window.REALPICK_CONFIG || {};
  const r = await fetch(C.supabaseUrl + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: C.supabaseAnonKey, Authorization: "Bearer " + C.supabaseAnonKey },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) throw new Error(fn + " " + r.status);
  return r.json();
}
function srvFail(e) {
  if (SRV_FAIL) return;
  SRV_FAIL = true;
  try {
    console.warn("서버 검색 실패 → 파일 방식으로", e);
  } catch (_) {}
  loadCourt();
  softRender();
}
/* 검색 결과 기억: 같은 조건은 10분 동안 이 기기에 저장해 두고 바로 보여준 뒤, 1분이 지났으면 뒤에서 새로 받아 바꾼다 */
const SRVC = new Map(),
  SRVC_TTL = 10 * 60e3;
function srvCGet(key) {
  let e = SRVC.get(key);
  if (!e) {
    try {
      e = JSON.parse(localStorage.getItem("rp_cs") || "{}")[key];
      if (e) SRVC.set(key, e);
    } catch (_) {}
  }
  return e && Date.now() - e.t < SRVC_TTL ? e : null;
}
function srvCPut(key, j) {
  const e = { t: Date.now(), j };
  SRVC.set(key, e);
  try {
    const s = JSON.parse(localStorage.getItem("rp_cs") || "{}");
    s[key] = e;
    Object.keys(s)
      .sort((a, b) => s[b].t - s[a].t)
      .forEach((k, i) => {
        if (i >= 12 || Date.now() - s[k].t > SRVC_TTL) delete s[k];
      });
    localStorage.setItem("rp_cs", JSON.stringify(s));
  } catch (_) {}
}
function srvInfoSet(j) {
  SRVI = j;
  COURT.updatedAt = j.info?.updatedAt || j.updatedAt;
}
function srvInfo() {
  if (SRVI_P) return SRVI_P;
  const c = srvCGet("@info");
  if (c) srvInfoSet(c.j);
  return (SRVI_P = srvRpc("court_info")
    .then((j) => {
      if (!j) throw new Error("no data");
      srvInfoSet(j);
      srvCPut("@info", j);
      softRender();
    })
    .catch((e) => {
      if (!c) srvFail(e);
    }));
}
function srvParams() {
  const { sidos, words } = splitRegionQuery(String(AF.q || "").replace(/(\d{2,4})\s*타경\s*(\d+)(?:\s*\(\s*\d+\s*\))?/g, "$1타경$2"));
  const py = AF.unit === "py" ? 3.3058 : 1,
    n = (v) => (v === "" || v == null ? undefined : Number(v)),
    a = (v) => (v === "" || v == null ? undefined : Number(v) * py);
  const cats = AUC_CATS.find((c) => c[0] === AF.cat)?.[1];
  return {
    no: AF.no.trim() || undefined,
    sido: AF.sido !== "전체" ? AF.sido : undefined,
    sgg: AF.sgg !== "전체" ? AF.sgg : undefined,
    sidos: sidos || undefined,
    words,
    org: AF.org.trim() || undefined,
    usage: AF.usage || undefined,
    status: AF.status || undefined,
    apMin: n(AF.apMin),
    apMax: n(AF.apMax),
    mpMin: n(AF.mpMin),
    mpMax: n(AF.mpMax),
    rMin: n(AF.rMin),
    rMax: n(AF.rMax),
    laMin: a(AF.laMin),
    laMax: a(AF.laMax),
    baMin: a(AF.baMin),
    baMax: a(AF.baMax),
    dFrom: AF.dFrom || undefined,
    dTo: AF.dTo || undefined,
    fails: n(AF.fails),
    share: AF.share,
    cheap: AF.cheap || undefined,
    cats: cats || undefined,
    grp: AF.grp || undefined,
    sort: AF.sort,
    group: AF.view === "card" && !AF.q && !AF.grp,
  };
}
function srvEnsure() {
  srvInfo();
  const p = srvParams(),
    key = JSON.stringify(p),
    want = Math.max(AF.shown, 24);
  if (key !== SRVL.key) {
    SRVL = { key, items: [], total: 0, groups: 0, cats: {}, all: 0, loading: true, seq: SRVL.seq + 1, fresh: true };
    const c = srvCGet(key);
    if (c) {
      srvApply(c.j, 0);
      if (Date.now() - c.t > 60e3) srvLoad(p, 0, Math.max(want, c.j.items?.length || 0), SRVL.seq, true);
      return;
    }
    srvLoad(p, 0, want, SRVL.seq);
    return;
  }
  if (!SRVL.loading && SRVL.items.length < want && SRVL.items.length < SRVL.groups) {
    SRVL.loading = true;
    srvLoad(p, SRVL.items.length, want - SRVL.items.length, SRVL.seq);
  }
}
function srvApply(j, offset) {
  const have = new Map(AUC.items.map((x, i) => [x.id, i]));
  const its = (j.items || []).map((g) => {
    const it = courtX({ ...g.d, _d: false });
    if (have.has(it.id)) AUC.items[have.get(it.id)] = it;
    else {
      AUC.items.push(it);
      have.set(it.id, AUC.items.length - 1);
    }
    return { it, n: g.n, lo: g.lo, hi: g.hi, gk: g.gk, gname: g.gname };
  });
  SRVL = {
    ...SRVL,
    items: offset ? SRVL.items.concat(its) : its,
    total: j.total,
    groups: j.groups,
    cats: j.cats || {},
    all: j.all,
    loading: false,
    fresh: false,
  };
}
async function srvLoad(p, offset, limit, seq, quiet) {
  try {
    const j = await srvRpc("court_search", { p: { ...p, offset, limit } });
    if (!j) throw new Error("no data");
    const key = JSON.stringify(p);
    if (!offset) srvCPut(key, j);
    if (seq !== SRVL.seq) return;
    if (quiet && SRVL.items.length > (j.items || []).length) return; // 뒤에서 새로 받는 동안 더 보기로 늘린 목록은 그대로 둔다
    srvApply(j, offset);
    softRender();
    if (!offset && !quiet) srvPrefetch(p);
  } catch (e) {
    if (!quiet && seq === SRVL.seq) srvFail(e);
  }
}
/* 첫 목록이 뜬 뒤 한가할 때 아파트 탭을 미리 받아 둔다(가장 많이 누르는 탭) */
let SRVPF = false;
function srvPrefetch(p) {
  if (SRVPF || p.cats || p.no || p.words?.length) return;
  SRVPF = true;
  const q = { ...p, cats: ["apt"] },
    k = JSON.stringify(q);
  if (srvCGet(k)) return;
  const go = () =>
    srvRpc("court_search", { p: { ...q, offset: 0, limit: 24 } })
      .then((j) => {
        if (j) srvCPut(k, j);
      })
      .catch(() => {});
  (window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(go, { timeout: 3000 });
}
function srvGroupCard(g) {
  if (!(g.n > 1 && g.gk)) return aucCard(g.it);
  const html = aucCard(g.it),
    lo = g.lo || g.it.minp,
    hi = g.hi || lo;
  return html
    .replace(
      /^<a class="lcard acard( arow)?" href="[^"]*"/,
      (_m, row) =>
        `<a class="lcard acard${row || ""} agroup" href="#auctions" data-aucgroup="${esc(g.gk)}" data-aucgname="${esc(g.gname || "")}"`,
    )
    .replace(/<div class="ttl">[\s\S]*?<\/div>/, `<div class="ttl">${esc(g.gname || g.it.title)}</div>`)
    .replace(
      /<div class="price">[\s\S]*?<\/div>/,
      `<div class="price"><b class="num">${lo === hi ? wonKRW(lo) : wonKRW(lo) + " ~ " + wonKRW(hi)}</b></div>`,
    )
    .replace(/(<div class="athumb[^"]*"[^>]*>)/, `$1<span class="gcount">${g.n}개 호실</span>`);
}
/* 상세 화면을 바로 열었을 때: 그 물건만 서버에서 받는다 */
const SRVG = {};
function srvGet(id) {
  if (SRVG[id]) return SRVG[id];
  return (SRVG[id] = srvRpc("court_get", { ids: [id] })
    .then((a) => {
      const have = new Set(AUC.items.map((i) => i.id));
      for (const d of a || []) {
        const it = courtX({ ...d, _d: false });
        if (!have.has(it.id)) AUC.items.push(it);
      }
      if (!(a || []).length) {
        SRVG[id] = "none";
        loadCourt().then(loadPlan);
      }
      softRender();
    })
    .catch((e) => {
      SRVG[id] = null;
      loadCourt().then(loadPlan);
      softRender();
    }));
}
function srvGetMany(ids) {
  if (!srvOnAny()) return;
  const have = new Set(AUC.items.map((i) => i.id));
  ids = [...new Set(ids)].filter((id) => /^C/.test(id) && !have.has(id) && !SRVG[id]).slice(0, 200);
  if (!ids.length) return;
  ids.forEach((id) => (SRVG[id] = 1));
  srvRpc("court_get", { ids })
    .then((a) => {
      const h = new Set(AUC.items.map((i) => i.id));
      for (const d of a || []) {
        const it = courtX({ ...d, _d: false });
        if (!h.has(it.id)) AUC.items.push(it);
      }
      softRender();
    })
    .catch(() => {});
}
const srvOnAny = () => SRV && !SRV_FAIL;
function viewAuctions() {
  const S = srvOn();
  if (S) srvEnsure();
  const SI = SRVI?.info || {};
  const modeItems = S ? [] : aucModeBase(),
    rows = S ? SRVL.items.map((g) => g.it) : filteredAuc(),
    nRows = S ? SRVL.total : rows.length;
  const sidos = S ? Object.keys(SI.sggs || {}).sort() : [...new Set(modeItems.map((i) => i.sido).filter(Boolean))].sort();
  const sggs =
    AF.sido === "전체"
      ? []
      : S
        ? SI.sggs?.[AF.sido] || []
        : [
            ...new Set(
              modeItems
                .filter((i) => i.sido === AF.sido)
                .map((i) => i.sgg)
                .filter(Boolean),
            ),
          ].sort();
  const trusts = (() => {
    const c = {};
    AUC.items.forEach((i) => {
      if (aucDday(i)[1] === "closed") return;
      const t = trustOf(i.org);
      if (t) c[t] = (c[t] || 0) + 1;
    });
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  })();
  const kdicN = AUC.items.filter((i) => isKdic(i) && aucDday(i)[1] !== "closed").length;
  const prpts = [...new Set(AUC.items.map((i) => i.prpt).filter(Boolean))].sort();
  const usages = S
    ? SI.usages || []
    : (() => {
        const cats = AUC_CATS.find((c) => c[0] === AF.cat)?.[1];
        const c = {};
        modeItems
          .filter((i) => !cats || cats.includes(i.cat))
          .forEach((i) => {
            const u = (i.usage || "").split(" > ").pop();
            if (u) c[u] = (c[u] || 0) + 1;
          });
        return Object.entries(c).sort((a, b) => b[1] - a[1]);
      })();
  const statuses = S ? ["입찰준비중", "공고 전"] : [...new Set(AUC.items.map((i) => i.status).filter(Boolean))];
  const advCount =
    [
      "no",
      "org",
      "usage",
      "status",
      "apMin",
      "apMax",
      "mpMin",
      "mpMax",
      "rMin",
      "rMax",
      "laMin",
      "laMax",
      "baMin",
      "baMax",
      "dFrom",
      "dTo",
      "fails",
    ].filter((k) => AF[k] !== "").length +
    (AF.prpt.length ? 1 : 0) +
    (AF.share !== "all" ? 1 : 0);
  const u = AF.unit === "py" ? "평" : "㎡";
  const isC = AF.mode === "court";
  if (isC && !COURT.loaded && !S) AFTER.push(loadCourt);
  return `<section class="block">${secHead(isC ? "대법원 법원경매 · 매일 자동 갱신" : "온비드 공매 · 매일 자동 갱신", "경매·공매 물건")}
    <nav class="subnav" aria-label="경매·공매 구분">${[
      [
        "court",
        "법원경매",
        S
          ? SRVI
            ? SRVI.count
            : null
          : COURT.loaded && !COURT.failed
            ? AUC.items.filter((i) => i.src === "court" && aucDday(i)[1] !== "closed").length
            : null,
      ],
      ["all", "공매 전체", AUC.loaded ? AUC.items.filter((i) => i.src !== "court" && aucDday(i)[1] !== "closed").length : null],
      ["trust", "신탁공매", AUC.loaded ? trusts.reduce((s, [, n]) => s + n, 0) : null],
      ["kdic", "예보공매", AUC.loaded ? kdicN : null],
    ]
      .map(
        ([k, t, n]) =>
          `<a href="#auctions" data-aucmode="${k}" ${AF.mode === k ? 'aria-current="page"' : ""}>${t}${n != null ? ` <span class="num" style="opacity:.55;font-weight:600">${n.toLocaleString()}</span>` : ""}</a>`,
      )
      .join(
        "",
      )}<span class="auc-sp" aria-hidden="true"></span><a class="auc-tool" href="#analyze">🔎 경매 물건 분석기</a><a class="auc-tool" href="#market">📊 시장 리포트</a><a class="auc-tool" href="#calc">🧮 수익률 계산기</a></nav><nav class="auc-tools" aria-label="경매 도구"><a href="#analyze">🔎 물건 분석기</a><a href="#market">📊 시장 리포트</a><a href="#calc">🧮 수익률 계산기</a></nav>
    ${AF.mode === "trust" ? `<div class="trustbar"><span class="note" style="font-weight:700">신탁회사</span>${[["전체", trusts.reduce((s, [, n]) => s + n, 0)], ...trusts].map(([t, n]) => `<button type="button" class="tchip" aria-pressed="${AF.trust === t}" data-auctrust="${esc(t)}">${esc(t)} <span class="num">${n}</span></button>`).join("")}</div>` : ""}
    ${AF.mode === "kdic" && !kdicN ? '<div class="empty" style="margin-bottom:14px">지금 온비드에 올라온 예금보험공사 공매 물건이 없어요. 새로 올라오면 자동으로 여기에 모입니다.</div>' : ""}
    ${S ? (SRVL.loading && !SRVL.items.length ? '<div class="empty" style="margin-bottom:14px">법원경매 물건을 불러오는 중이에요…</div>' : "") : isC && COURT.preview && (!COURT.loaded || COURT.loading) ? `<p class="note" style="margin:0 0 12px">전체 ${COURT.preview.total.toLocaleString()}건 중 매각기일이 가까운 물건부터 보여드려요. 나머지를 불러오는 중이에요… (검색·필터는 잠시 뒤 전체에 적용돼요)</p>` : (isC && !COURT.loaded) || (isC && COURT.loading) ? '<div class="empty" style="margin-bottom:14px">법원경매 물건을 불러오는 중이에요…</div>' : isC && COURT.failed ? '<div class="empty" style="margin-bottom:14px">법원경매 물건을 아직 준비하지 못했어요. 매일 새벽에 자동으로 모으니 잠시 뒤 다시 확인해 주세요.</div>' : ""}
    ${isC ? courtStaleHtml() : ""}${isC ? '<a class="rank-link" href="#rank">🏆 등급 순위로 보기 <span class="note">A등급·권리 깨끗·특수물건을 한눈에</span></a>' : ""}
    <div class="feed"><span class="dot"></span><span>${isC ? "대법원 법원경매정보 · 매각기일 5주 치" : "한국자산관리공사 온비드 공매"}</span><span>·</span><span>${(isC ? COURT.updatedAt : AUC.updatedAt) ? "마지막 동기화 " + fmtTime(isC ? COURT.updatedAt : AUC.updatedAt) : "동기화 대기 중"}</span></div>
    <form class="search" id="aucForm">
      <div class="sbox"><input id="aucQ" value="${esc(AF.q)}" placeholder="주소, 물건명, 사건번호로 검색 (예: 범어동, 2025타경1234)" autocomplete="off"><button class="btn primary" type="submit">검색</button></div>
      <select id="aucSido" aria-label="시·도"><option value="전체">${document.documentElement.classList.contains("app-ui") ? "시·도" : "시·도 전체"}</option>${sidos.map((s) => `<option ${s === AF.sido ? "selected" : ""}>${s}</option>`).join("")}</select>
      <select id="aucSgg" aria-label="시·군·구" ${AF.sido === "전체" ? "disabled" : ""}><option value="전체">${document.documentElement.classList.contains("app-ui") ? "시·군·구" : "시·군·구 전체"}</option>${sggs.map((s) => `<option ${s === AF.sgg ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <select id="aucSort" aria-label="정렬">${AUC_SORTS.map(([k, t]) => `<option value="${k}" ${AF.sort === k ? "selected" : ""}>${t}</option>`).join("")}</select>
    </form>
    <div class="tabs">${(() => {
      const base = S ? [] : aucBase();
      return AUC_CATS.map(([k, c]) => {
        const n = S
          ? c
            ? c.reduce((t, x) => t + (SRVL.cats[x] || 0), 0)
            : SRVL.all
          : c
            ? base.filter((i) => c.includes(i.cat)).length
            : base.length;
        return `<button type="button" aria-pressed="${k === AF.cat}" data-auccat="${k}">${k} <span class="num" style="opacity:.6">${n.toLocaleString()}</span></button>`;
      }).join("");
    })()}<button type="button" aria-pressed="${AF.cheap}" data-auccheap style="margin-left:auto">주변 시세보다 싼 물건만</button></div>
    ${S ? (SI.plan ? `<p class="note plan-note" style="margin:0 0 10px">공고 전 예정 물건 ${SI.plan.toLocaleString()}건 포함 · <b>공고 전</b> 물건은 일정·가격이 바뀔 수 있어요.</p>` : "") : isC && planWanted() ? (PLAN.loading ? '<p class="note" style="margin:0 0 10px">공고 전 예정 물건을 불러오는 중이에요…</p>' : PLAN.count ? `<p class="note plan-note" style="margin:0 0 10px">공고 전 예정 물건 ${PLAN.count.toLocaleString()}건 포함 · <b>공고 전</b> 물건은 일정·가격이 바뀔 수 있어요.</p>` : "") : ""}
    <details class="panel advpanel" id="aucAdvBox" ${AF.adv ? "open" : ""}><summary><b>상세 검색</b>${advCount ? ` <span class="dday open">${advCount}개 조건 적용 중</span>` : ' <span class="note">물건번호 · 자산구분 · 금액 · 면적 · 입찰일 · 유찰 · 지분</span>'}</summary>
      <form id="aucAdv" class="advgrid">
        <label class="fld"><span>물건관리번호</span><input name="no" value="${esc(AF.no)}" placeholder="입력하면 다른 조건은 무시해요" autocomplete="off"></label>
        <label class="fld"><span>공고기관</span><input name="org" value="${esc(AF.org)}" placeholder="예: 대구광역시, 무궁화신탁" autocomplete="off"></label>
        <div class="fld wide"><span>자산구분</span><div class="chkrow">${prpts.map((p) => `<label class="chk"><input type="checkbox" name="prpt" value="${esc(p)}" ${AF.prpt.includes(p) ? "checked" : ""}> ${esc(p)}</label>`).join("")}</div></div>
        <label class="fld"><span>세부 용도</span><select name="usage"><option value="">전체</option>${usages.map(([x, n]) => `<option value="${esc(x)}" ${AF.usage === x ? "selected" : ""}>${esc(x)} (${n})</option>`).join("")}</select></label>
        <label class="fld"><span>진행 상태</span><select name="status"><option value="">전체</option>${statuses.map((x) => `<option ${AF.status === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
        <div class="fld"><span>감정가</span><div class="range">${amtSel("apMin", AF.apMin, "최소")}<i>~</i>${amtSel("apMax", AF.apMax, "최대")}</div></div>
        <div class="fld"><span>최저입찰가</span><div class="range">${amtSel("mpMin", AF.mpMin, "최소")}<i>~</i>${amtSel("mpMax", AF.mpMax, "최대")}</div></div>
        <div class="fld"><span>감정가 대비 최저가 (%)</span><div class="range"><input name="rMin" type="number" min="0" max="200" value="${esc(AF.rMin)}" placeholder="예: 30"><i>~</i><input name="rMax" type="number" min="0" max="200" value="${esc(AF.rMax)}" placeholder="예: 70"></div></div>
        <div class="fld"><span>유찰 횟수</span><select name="fails"><option value="">전체</option>${[1, 2, 3, 5, 10].map((n) => `<option value="${n}" ${String(AF.fails) === String(n) ? "selected" : ""}>${n}회 이상</option>`).join("")}</select></div>
        <div class="fld"><span>토지 면적 (${u})</span><div class="range"><input name="laMin" type="number" min="0" value="${esc(AF.laMin)}"><i>~</i><input name="laMax" type="number" min="0" value="${esc(AF.laMax)}"></div></div>
        <div class="fld"><span>건물 면적 (${u}) <button type="button" class="linkbtn" data-aucunit>${AF.unit === "py" ? "㎡로 보기" : "평으로 보기"}</button></span><div class="range"><input name="baMin" type="number" min="0" value="${esc(AF.baMin)}"><i>~</i><input name="baMax" type="number" min="0" value="${esc(AF.baMax)}"></div></div>
        <div class="fld wide"><span>입찰 마감일</span><div class="range"><input name="dFrom" type="date" value="${esc(AF.dFrom)}"><i>~</i><input name="dTo" type="date" value="${esc(AF.dTo)}"><span class="acts">${[
          [0, "오늘"],
          [7, "+7일"],
          [14, "+14일"],
        ]
          .map(([n, t]) => `<button type="button" class="btn sm" data-aucdays="${n}">${t}</button>`)
          .join("")}<button type="button" class="btn sm" data-aucdays="x">지우기</button></span></div></div>
        <div class="fld wide"><span>지분 물건</span><div class="chkrow">${[
          ["all", "포함"],
          ["ex", "제외"],
          ["only", "지분만"],
        ]
          .map(
            ([k, t]) => `<label class="chk"><input type="radio" name="share" value="${k}" ${AF.share === k ? "checked" : ""}> ${t}</label>`,
          )
          .join("")}</div></div>
        <div class="wide acts" style="justify-content:center;margin-top:4px"><button type="button" class="btn" data-aucreset>다시</button><button type="submit" class="btn primary">검색</button></div>
      </form>
      <p class="note" style="margin:10px 0 0">역세권, 유치권·맹지·법정지상권 같은 특수조건은 온비드 공개 API에 없는 정보라 검색할 수 없어요. 감정평가서와 공매재산명세서에서 확인하세요.</p>
    </details>
    <div class="reshead"><b>검색된 물건 <span class="num" style="color:var(--accent)">${nRows.toLocaleString()}</span>건${AF.view === "card" && !AF.q && !AF.grp ? '<span class="note" style="font-weight:400;margin-left:8px">같은 건물 호실은 묶어서 보여줘요</span>' : ""}${AF.grp ? `<span class="note" style="font-weight:400;margin-left:8px">${esc(AF.grpName || "")}</span><button type="button" class="btn sm" data-aucclearg style="margin-left:8px">← 묶음 보기로</button>` : ""}</b><div class="viewtog" role="group" aria-label="보기 방식"><button type="button" data-aucview="card" aria-pressed="${AF.view === "card"}">카드형</button><button type="button" data-aucview="list" aria-pressed="${AF.view === "list"}">목록형</button></div></div>
    ${
      !S && !AUC.loaded && !(isC && (COURT.loaded || COURT.preview))
        ? '<div class="empty">공매 물건을 불러오는 중입니다.</div>'
        : !S && !AUC.items.length
          ? '<div class="empty">아직 수집된 공매 물건이 없어요. 공공데이터포털 인증키를 등록하면 매일 자동으로 채워집니다.</div>'
          : !rows.length
            ? S && SRVL.loading
              ? ""
              : '<div class="empty">조건에 맞는 물건이 없어요. 상세 검색 조건을 줄여 보세요.</div>'
            : AF.view === "list"
              ? `<div class="panel" style="padding:6px 12px"><div class="tablewrap"><table class="mtable auctable"><thead><tr><th>물건</th><th class="r">감정가 / 최저가</th><th class="r">시세 대비</th><th>상태</th><th>입찰 시작 / 마감</th><th class="r">유찰</th></tr></thead><tbody>${rows.slice(0, AF.shown).map(aucRow).join("")}</tbody></table></div></div>`
              : (() => {
                  if (S) {
                    const left = SRVL.groups - SRVL.items.length;
                    return (
                      `<div class="rail">${SRVL.items.map(srvGroupCard).join("")}</div>` +
                      (left > 0
                        ? `<div style="text-align:center;margin-top:16px"><button class="btn" type="button" data-aucmore ${SRVL.loading ? "disabled" : ""}>${SRVL.loading ? "불러오는 중…" : `더 보기 (${left.toLocaleString()}개 남음)`}</button></div>`
                        : "")
                    );
                  }
                  const gs = AF.q || AF.grp ? rows.map((r) => [r]) : groupAuc(rows);
                  return (
                    `<div class="rail">${gs.slice(0, AF.shown).map(aucGroupCard).join("")}</div>` +
                    (gs.length > AF.shown
                      ? `<div style="text-align:center;margin-top:16px"><button class="btn" type="button" data-aucmore>더 보기 (${(gs.length - AF.shown).toLocaleString()}개 남음)</button></div>`
                      : "")
                  );
                })()
    }
    ${AF.view === "list" && (S ? SRVL.total > rows.length : rows.length > AF.shown) ? `<div style="text-align:center;margin-top:16px"><button class="btn" type="button" data-aucmore>더 보기 (${(S ? SRVL.total - rows.length : rows.length - AF.shown).toLocaleString()}건 남음)</button></div>` : ""}
    <p class="note">${esc(AUC.note || "")} 입찰 전에는 ${isC ? "법원경매정보 원문(매각물건명세서)" : "온비드 원문"}, 감정평가서, 등기부등본을 꼭 확인하세요.</p>
    <div class="panel" style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:220px"><b>법원경매 원문 확인</b><div class="note">리얼픽은 법원경매정보의 매각 예정 물건을 매일 모아 보여줘요. 입찰 전에는 법원경매정보에서 매각물건명세서·현황조사서 원문을 꼭 확인하세요.</div></div><a class="btn" href="https://www.courtauction.go.kr" target="_blank" rel="noopener">법원경매정보 바로가기</a></div>
  </section>`;
}
function aucDday(it) {
  if (!it.bidEnd) return ["일정 확인", "closed"];
  const end = Date.parse(it.bidEnd.replace(" ", "T") + ":00+09:00"),
    start = it.bidStart ? Date.parse(it.bidStart.replace(" ", "T") + ":00+09:00") : 0,
    now = Date.now();
  if (start && start > now && it.src !== "court") return ["입찰 예정", "upcoming"];
  const d = Math.floor((Date.parse(it.bidEnd.slice(0, 10) + "T00:00:00+09:00") - TODAY) / 864e5);
  if (end < now) return ["마감", "closed"];
  if (it.plan) return ["공고 전 · D-" + d, "upcoming"]; // 매각예정물건: 기일은 잡혔지만 법원 공고 전
  return [d <= 0 ? "오늘 마감" : "D-" + d, d <= 2 ? "soon" : "open"];
}
function compareBadge(c, big) {
  if (!c) return "";
  if (c.skip) return `<div class="note">${esc(c.skip)}</div>`;
  if (c.minVsEst <= -70)
    return `<div class="note">주변 시세와 차이가 너무 커서(최저가가 ${Math.round(-c.minVsEst)}% 낮게 나옴) 비교가 맞지 않을 가능성이 커요. 지분·일부 면적·건물 상태·권리 문제를 먼저 확인하세요.</div>`;
  const p = c.minVsEst,
    cheap = p < 0;
  return `<div class="cmp ${cheap ? "cheap" : "dear"}${big ? " big" : ""}"><b class="num">${cheap ? "▼" : "▲"} ${Math.abs(p).toFixed(1)}%</b><span>주변 시세 추정 <b class="num">${wonKRW(c.est)}</b> 대비 최저가</span></div>`;
}
const AUC_ICON = {
  apt: '<path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-4h6v4M8 8h2M14 8h2M8 12h2M14 12h2"/>',
  land: '<path d="M3 19 9 9l4 6 3-4 5 8Z"/><circle cx="16" cy="6" r="2"/>',
  biz: '<path d="M3 21h18M5 21V8l7-4 7 4v13"/><path d="M9 21v-5h6v5M9 11h6"/>',
  fac: '<path d="M3 21V10l6 4V10l6 4V6h6v15Z"/>',
};
function aucKind(it) {
  const u = (it.usage || "") + (it.cat || "");
  return /토지|대지|전|답|임야|land/.test(u) && !/주택|건물/.test(u)
    ? "land"
    : /공장|창고/.test(u)
      ? "fac"
      : /상가|근린|업무|숙박|biz/.test(u)
        ? "biz"
        : "apt";
}
/* 가격 막대: 막대 전체 = 감정가, 채운 부분 = 최저입찰가, 세로 눈금 = 주변 시세 */
function priceRuler(it) {
  const r = +it.ratio || 0;
  if (!r) return "";
  const c = it.compare || {};
  const est = cheapOK(it) && c.minVsEst < 0 && c.minVsEst > -85 ? r / (1 + c.minVsEst / 100) : null;
  const max = Math.max(100, est || 0, r) * 1.04,
    pct = (v) => Math.min(100, (v / max) * 100).toFixed(1);
  return `<div class="pr" aria-hidden="true"><i class="pr-ap" style="width:${pct(100)}%"></i><i class="pr-min" style="width:${pct(r)}%"></i>${est ? `<i class="pr-est" style="left:${pct(est)}%"></i>` : ""}</div>
    <div class="pr-cap"><span class="pr-a${r >= 100 ? " over" : ""}">감정가의 <b>${Math.round(r)}%</b>${r < 100 ? " 가격" : ""}</span>${est ? '<span class="pr-e"><i></i>주변 시세</span>' : ""}<span class="pr-b">${it.apsl ? "감정가 " + wonKRW(it.apsl) : "감정가"}</span></div>`;
}
function aucDue(it) {
  const e = it.bidEnd || "";
  if (!e) return ["일정", "확인"];
  const d = e.slice(0, 10),
    t = e.slice(11, 16);
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const tm = new Date(Date.now() + 9 * 3600e3 + 864e5).toISOString().slice(0, 10);
  return [d === today ? "오늘" : d === tm ? "내일" : d.slice(5).replace("-", "."), t || ""];
}
function aucCardApp(it, ph) {
  const c = it.compare,
    [dl, dc] = aucDday(it),
    [dd, dt] = aucDue(it);
  const cheap = cheapOK(it) && c.minVsEst < 0 && c.minVsEst > -85 ? Math.abs(c.minVsEst).toFixed(0) : null;
  return `<a class="lcard acard arow" href="#auc-${esc(it.id)}">
    <div class="athumb${ph ? "" : " noph"}" data-k="${aucKind(it)}">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('noph');this.remove()">` : ""}<span class="aph-ph">${aucIcon(it)}</span>${thumbBadges(it)}</div>
    <div class="lbody">
      <div class="kind"><span class="due ${dc}">${dc === "closed" ? esc(dl) : `${dd} ${dt} ${it.src === "court" ? "매각" : "마감"}`}</span>${it.src === "court" ? (it.plan ? '<span style="color:#b45309;font-weight:700">공고 전</span>' : "<span>법원경매</span>") : ""}${it.fails ? `<span>유찰 ${it.fails}회</span>` : it.relist ? '<span title="이번 공고 첫 회차부터 감정가보다 낮게 시작했어요 (이전 공고에서 유찰)">재공고</span>' : ""}${trustOf(it.org) ? "<span>신탁</span>" : ""}</div>
      <div class="ttl">${esc(it.title)}</div>
      <div class="price"><b class="num">${wonKRW(it.minp)}</b></div>
      ${priceRuler(it)}
      ${cheap ? `<div class="acheap2">주변 시세보다 ${cheap}% 낮아요</div>` : ""}
    </div>${AUTH.session && sb ? `<span class="aheart">${heartBtn("auction", it.id, it.title)}</span>` : ""}</a>`;
}
function aucIcon(it) {
  const u = (it.usage || "") + (it.cat || "");
  const k =
    /토지|대지|전|답|임야|land/.test(u) && !/주택|건물/.test(u)
      ? "land"
      : /공장|창고/.test(u)
        ? "fac"
        : /상가|근린|업무|숙박|biz/.test(u)
          ? "biz"
          : "apt";
  return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AUC_ICON[k]}</svg>`;
}
/* 같은 건물·같은 입찰일의 호실별 물건은 카드 하나로 묶는다 */
function aucBldg(t) {
  return String(t || "")
    .replace(/\s+(제?\s?[A-Za-z]?\d+(-\d+)?\s?(층|호))(\s*[,및]\s*(제?\s?[A-Za-z]?\d+(-\d+)?\s?(층|호)))*/g, " ")
    .replace(/\s+외\s*\d+\s*(세대|개호|호실|필지)?/g, " ")
    .replace(/\s+(근린생활시설|아파트|오피스텔|다세대주택|업무시설|도시형생활주택|숙박시설|공장|창고|상가)(\s*등)?\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s,]+$/, "")
    .trim();
}
// 묶는 기준: 지번(또는 도로명 번호)까지의 주소 + 입찰 마감일 + 집행기관
function aucGKey(it) {
  const t = String(it.title || "");
  const m = t.match(/^(.+?(?:동|리|가|로|길)\d*\s*(?:산\s*)?\d+(?:-\d+)?)(?=[\s,]|$)/);
  return (m ? m[1] : aucBldg(t)) + "|" + (it.bidEnd || "").slice(0, 10) + "|" + (it.org || "");
}
function groupAuc(rows) {
  const m = new Map(),
    out = [];
  for (const it of rows) {
    if (aucBldg(it.title) === String(it.title || "").trim()) {
      out.push([it]);
      continue;
    } // 호실 정보가 없으면 묶지 않음
    const k = aucGKey(it);
    if (m.has(k)) m.get(k).push(it);
    else {
      const g = [it];
      m.set(k, g);
      out.push(g);
    }
  }
  return out;
}
function aucGroupCard(g) {
  if (g.length < 2) return aucCard(g[0]);
  const it = g.find((i) => i.ph && i.phk === "p") || g[0];
  const base = g.map((i) => aucBldg(i.title)).sort((a, b) => b.length - a.length)[0];
  const ps = g.map((i) => i.minp).filter((v) => v > 0),
    lo = Math.min(...ps),
    hi = Math.max(...ps);
  const html = aucCard(it);
  return html
    .replace(
      /^<a class="lcard acard( arow)?" href="[^"]*"/,
      (_m, row) =>
        `<a class="lcard acard${row || ""} agroup" href="#auctions" data-aucgroup="${esc(aucGKey(it))}" data-aucgname="${esc(base)}"`,
    )
    .replace(/<div class="ttl">[\s\S]*?<\/div>/, `<div class="ttl">${esc(base)}</div>`)
    .replace(
      /<div class="price">[\s\S]*?<\/div>/,
      `<div class="price"><b class="num">${lo === hi ? wonKRW(lo) : wonKRW(lo) + " ~ " + wonKRW(hi)}</b></div>`,
    )
    .replace(/(<div class="athumb[^"]*"[^>]*>)/, `$1<span class="gcount">${g.length}개 호실</span>`);
}
function aucCard(it, o) {
  const [dl, dc] = aucDday(it),
    c = it.compare;
  // 대표 사진: 건물 사진만 (지적도·위치도는 토지 물건일 때만)
  const isLand = it.cat === "land" || /토지|대지|임야|전$|답$/.test(it.usage || "");
  const xk = AUCX[it.id]?.kinds;
  const ph =
    (xk?.[0] === "p" || (xk && isLand) ? AUCX[it.id].photos[0] : null) ||
    (it.ph && (it.phk === "p" || isLand) ? phU(it.ph) : null) ||
    (it.src === "court" ? courtThumb(it) || (o?.thumb && COURTH.some((c) => c.id === it.id) ? CPIX_PUB + it.id + "/t.webp" : null) : null);
  const cheap = cheapOK(it) && c.minVsEst < 0 && c.minVsEst > -85 ? Math.abs(c.minVsEst).toFixed(0) : null;
  const end = (it.bidEnd || "").slice(5).replace("-", ".");
  if (document.documentElement.classList.contains("app-ui")) return aucCardApp(it, ph);
  return `<a class="lcard acard" href="#auc-${esc(it.id)}">
    <div class="athumb${ph ? "" : " noph"}" data-k="${aucKind(it)}">${ph ? `<img src="${esc(ph)}" alt="" ${o?.thumb ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('noph');this.remove()">` : ""}<span class="aph-ph">${aucIcon(it)}<em>${esc((it.usage || "").split(" > ").pop() || "사진 없음")}</em></span>
      <span class="dday ${dc}">${dl}</span>${thumbBadges(it)}${AUTH.session && sb ? `<span class="aheart">${heartBtn("auction", it.id, it.title)}</span>` : ""}
      ${it.fails ? `<span class="afail num">유찰 ${it.fails}회</span>` : it.relist ? '<span class="afail">재공고</span>' : ""}</div>
    <div class="lbody">
      <div class="kind">${esc(it.sido || "-")} ${esc(it.sgg || "")} · ${esc((it.usage || "-").split(" > ").pop())}${trustOf(it.org) ? ` <span class="chip-s trust">신탁</span>` : ""}${it.src === "court" ? ` <span class="chip-s">${esc(it.caseNo || "법원경매")}</span>` : ""}</div>
      <div class="ttl">${esc(it.title)}</div>
      <div class="price"><b class="num">${wonKRW(it.minp)}</b>${it.ratio ? `<span class="drop">감정가 ${it.ratio}%</span>` : ""}</div>
      <div class="ameta num">${cheap ? `<span class="acheap">시세보다 ${cheap}%↓${it.compare?.low ? " 참고" : ""}</span>` : ""}<span>${it.src === "court" ? "매각" : "마감"} ${esc(end || "-")}</span></div>
    </div></a>`;
}
