/* 리얼픽 라우터·앱 화면
 * 들어 있는 부분: 라우터 · 앱 전용 화면 · 불러오는 중 표시 · 이용 통계 · 스크롤 위치 기억 · 이벤트 위임 · 썸네일·지도 그리기
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ---------- 라우터 ---------- */
/* ================= 앱 전용 화면 (홈 화면에 설치해서 열었을 때) ================= */
const APP_UI = document.documentElement.classList.contains("app-ui");
const APP_TITLES = [
  ["auctions", "경공매"],
  ["rank", "등급 순위"],
  ["track", "예측 성적표"],
  ["listings", "지도"],
  ["market", "시장 리포트"],
  ["calc", "수익률 계산기"],
  ["analyze", "경매 분석기"],
  ["space", "스토어핏"],
  ["community", "커뮤니티"],
  ["insight", "인사이트"],
  ["support", "정부지원금"],
  ["rates", "금리"],
  ["my", "마이"],
  ["login", "로그인"],
  ["signup", "회원가입"],
  ["join", "가입 마무리"],
  ["terms", "이용약관"],
  ["privacy", "개인정보처리방침"],
  ["agent", "중개사 센터"],
  ["admin", "관리자"],
  ["listing-new", "매물 등록"],
  ["write", "글쓰기"],
  ["auc-", "공매 상세"],
  ["l-", "매물 상세"],
  ["h-", "분양·임대"],
  ["post-", "게시글"],
  ["ins-", "인사이트"],
  ["notice-", "지원사업 공고"],
  ["edit-", "매물 수정"],
];
function appTitle(r) {
  const t = APP_TITLES.find(([k]) => (k.endsWith("-") ? r.startsWith(k) : r === k || r.startsWith(k + "?")));
  return t ? t[1] : "";
}
function paintAppTop(r) {
  const el = document.getElementById("apptop");
  if (!el) return;
  const home = !r || r === "home";
  document.documentElement.dataset.rt = (r || "home").split(/[-?]/)[0];
  el.innerHTML = home
    ? `<a class="at-logo" href="#home" aria-label="리얼픽 홈">${document.querySelector(".top .logo")?.innerHTML || "리얼픽"}</a><span class="at-sp"></span>
      <a class="at-ic" href="#auctions" aria-label="공매 검색">${svg("search")}</a><a class="at-ic" href="#my" aria-label="마이">${svg("heart")}</a>`
    : `<button type="button" class="at-ic at-back" id="appBack" aria-label="뒤로">${svg("back")}</button><b class="at-title">${esc(appTitle(r))}</b><span class="at-sp"></span>
      <a class="at-ic" href="#home" aria-label="홈">${svg("home")}</a>`;
  document.getElementById("appBack")?.addEventListener("click", () => {
    history.length > 1 ? history.back() : (location.hash = "#home");
  });
  document.querySelectorAll(".apptab [data-tab]").forEach((a) => {
    const t = a.dataset.tab;
    const on =
      t === "home"
        ? home
        : t === "auctions"
          ? /^(auctions|auc-|market|calc|analyze|rank)/.test(r)
          : t === "listings"
            ? /^(listings|l-|h-)/.test(r)
            : t === "my"
              ? /^(my|login|signup|join|agent|admin)/.test(r)
              : false;
    on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  });
}
/* 불러오는 중 표시 규칙(실장님 기준): 0.15초 안에 오면 아무것도 안 띄움 → 넘으면 스켈레톤, 한 번 띄우면 최소 0.3초 유지 → 5초 넘게 안 오면 '다시 시도' */
const LDS = {};
function ldPhase(key, ready) {
  const now = performance.now();
  let s = LDS[key];
  if (!s) {
    if (ready) return "ready";
    s = LDS[key] = { t0: now, skelAt: 0, done: false };
    setTimeout(softRender, 160);
    setTimeout(softRender, 5020);
  }
  if (s.done) return "ready";
  if (ready) {
    if (!s.skelAt) {
      s.done = true;
      return "ready";
    }
    const left = 300 - (now - s.skelAt);
    if (left <= 0) {
      s.done = true;
      return "ready";
    }
    if (!s.hold) {
      s.hold = 1;
      setTimeout(softRender, left + 10);
    }
    return "skel";
  }
  const el = now - s.t0;
  if (el >= 5000) return "retry";
  if (el >= 150) {
    if (!s.skelAt) s.skelAt = now;
    return "skel";
  }
  return "blank";
}
const LD_RETRY = {
  home: () => {
    if (AUC.failed) {
      AUC.failed = false;
      AUC.loaded = false;
      loadAuctions();
    }
    if (COURTHM.failed) {
      COURTHM = {};
      loadCourtHome();
    }
  },
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ldretry]");
  if (!b) return;
  const k = b.dataset.ldretry;
  delete LDS[k];
  LD_RETRY[k]?.();
  render();
});
function viewAppHome() {
  const live = AUC.items.filter((i) => aucDday(i)[1] !== "closed");
  const bkey = (i) =>
    String(i.title || "")
      .replace(/\s*(제?\s*[\dA-Z]+층|제?\s*[\dA-Z-]+호|외\s*\d+[건필]).*$/, "")
      .trim();
  const uniq = (arr, n) => {
    const seen = new Set(),
      out = [];
    for (const i of arr) {
      const k = bkey(i);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(i);
      if (out.length >= n) break;
    }
    return out;
  };
  // 진행 중 건수: 법원경매 전체 목록을 아직 안 받았으면 홈 후보 파일의 집계를 쓴다
  const liveN = COURT.loaded ? live.length : live.filter((i) => i.src !== "court").length + (COURTHM.open || 0);
  const cheapAll = live
    .filter((i) => cheapOK(i) && i.compare.count >= 5 && i.compare.minVsEst <= -30 && i.compare.minVsEst > -60 && apslSane(i))
    .sort(cheapRank);
  const cheapC = cheapAll.filter((i) => i.src === "court");
  const cheap = uniq(cheapC.length ? cheapC : cheapAll, 10);
  const now = Date.now();
  const soon = live
    .filter((i) => {
      const t = Date.parse((i.bidEnd || "").replace(" ", "T") + ":00+09:00");
      return t > now && t - now < 3 * 864e5;
    })
    .sort((a, b) => (a.bidEnd || "").localeCompare(b.bidEnd || ""));
  const today = live.filter((i) => (i.bidStart || "").slice(0, 10) === new Date(now + 9 * 3600e3).toISOString().slice(0, 10)).length;
  const mk = (() => {
    try {
      if (!MKT.data) return null;
      let s = mktSel();
      if (!(s && s.last3.rn)) {
        const o = MK.src;
        MK.src = "onbid";
        s = mktSel();
        MK.src = o;
      }
      return s && s.last3.rn ? s.last3.r / s.last3.rn : null;
    } catch (e) {
      return null;
    }
  })();
  // 공매 목록(auc-lite)과 법원경매 집계(court-home)가 다 와야 숫자가 맞다 → 그 전에는 숫자 대신 자리만 잡아 둔다
  const ph = AUC.failed || COURTHM.failed ? "retry" : ldPhase("home", AUC.loaded && COURTHM.open != null);
  const V = (v, w) =>
    ph === "ready"
      ? v
      : ph === "retry"
        ? "-"
        : `<span class="${ph === "blank" ? "ld-blank" : "skel ld-skel"}" style="width:${w}" aria-hidden="true">&nbsp;</span>`;
  if (!MKT.loaded) loadMkt();
  const rate = RATES?.series?.[0]?.points?.slice(-1)[0]?.v ?? RATES?.series?.[0]?.last ?? null;
  const ins = (INS.items || []).slice(0, 3);
  const q = (h, ic, t, c) =>
    `<a class="hq" href="${h}" ${h === "#ai" ? "data-open-chat" : ""} style="--qc:${c}"><span>${svg(ic)}</span>${t}</a>`;
  const nick = AUTH.profile?.nickname;
  const ccard = (i) => {
    const c = i.compare;
    return `<a class="hc" data-k="${aucKind(i)}" href="#auc-${esc(i.id)}">
      <span class="hc-k">${esc(i.sgg || i.sido || "")} ${esc((i.usage || "").split(" > ").pop())}</span>
      <b class="hc-t">${esc(bkey(i) || i.title)}</b>
      <span class="hc-p num">${wonKRW(i.minp)}</span>
      ${priceRuler(i)}
      <span class="hc-d">시세보다 ${Math.abs(c.minVsEst).toFixed(0)}% 낮아요</span></a>`;
  };
  return `<section class="hm">
    <div class="hs hs-top hs-blue">
      <p class="hm-hi">${nick ? esc(nick) + "님, " : ""}오늘 진행 중인 경매·공매</p>
      <h1 class="hm-n num">${V(liveN.toLocaleString(), "5.2em")}<small>건</small></h1>
      ${ph === "retry" ? `<p class="hm-new">물건 수를 불러오지 못했어요. <button type="button" class="hm-retry" data-ldretry="home">다시 시도</button></p>` : ph !== "ready" ? `<p class="hm-new">${V("", "11em")}</p>` : today ? `<p class="hm-new">오늘 새로 올라온 물건 ${today.toLocaleString()}건</p>` : ""}
      <form class="hm-search" id="appSearch">${svg("search")}<input name="q" placeholder="지역, 가격, 종류로 찾아보세요" autocomplete="off" enterkeyhint="search" aria-label="경공매 찾기"></form>
      <dl class="hm-stat"><div><dt>평균 낙찰가율</dt><dd class="num">${V(mk != null ? mk.toFixed(1) + "%" : "-", "3.5em")}</dd></div><div><dt>3일 안에 마감</dt><dd class="num">${V(soon.length.toLocaleString() + "건", "3.5em")}</dd></div><a href="#rates"><dt>기준금리</dt><dd class="num">${rate != null ? rate + "%" : "-"}</dd></a></dl>
    </div>
    <div class="hs"><nav class="hq-grid" aria-label="바로가기">${q("#listings", "map", "지도", "#2f6bff")}${q("#auctions", "gavel", "경공매", "#f2622e")}${q("#market", "trend", "시장 리포트", "#12a150")}${q("#calc", "coin", "수익 계산", "#e5a000")}${q("#ai", "ai", "AI 상담", "#7a5cff")}${q("#community", "chat", "커뮤니티", "#0aa5c2")}${q("#support", "book", "지원사업", "#e0457b")}${q("#space", "cube", "스토어핏", "#4b5cf0")}</nav></div>
    ${
      cheap.length
        ? `<div class="hs"><div class="hh"><h2>시세보다 싸게 나온 ${cheapC.length ? "경매" : "물건"}</h2><a href="#auctions"${cheapC.length ? ' data-gomode="court"' : ""}>전체보기</a></div>
      <div class="hc-row">${cheap.map(ccard).join("")}</div></div>`
        : ""
    }
    ${
      soon.length
        ? `<div class="hs"><div class="hh"><h2>곧 마감돼요</h2><a href="#auctions">전체보기</a></div><div class="hl">${uniq(soon, 5)
            .map((i) => {
              const [d, t] = aucDue(i);
              return `<a href="#auc-${esc(i.id)}"><span class="hl-when"><b>${d}</b>${t}</span><span class="hl-tt"><b>${esc(i.title)}</b><small>${esc(i.sgg || i.sido || "")} · 최저 ${wonKRW(i.minp)}${i.ratio ? ` (감정가의 ${Math.round(i.ratio)}%)` : ""}</small></span></a>`;
            })
            .join("")}</div></div>`
        : ""
    }
    ${ins.length ? `<div class="hs"><div class="hh"><h2>이번 주 부동산 정책</h2><a href="#insight">전체보기</a></div><div class="hl">${ins.map((n) => `<a href="#ins-${esc(n.id)}"><span class="hl-when pol"><b>${esc((n.ministry || "정책").replace("국토교통부", "국토부").slice(0, 4))}</b>${esc((n.date || "").slice(5, 10).replace("-", "."))}</span><span class="hl-tt"><b>${esc(n.title)}</b></span></a>`).join("")}</div></div>` : ""}
  </section>`;
}
function appMenuHtml() {
  const dark = document.documentElement.dataset.theme === "dark";
  return `<section class="amenu"><h2>설정·정보</h2>
    <button type="button" class="am-row" id="appTheme"><span>${svg(dark ? "sun" : "moon")}</span>${dark ? "밝은 화면으로 보기" : "어두운 화면으로 보기"}</button>
    <a class="am-row" href="#terms"><span>${svg("book")}</span>이용약관</a>
    <a class="am-row" href="#privacy"><span>${svg("book")}</span>개인정보처리방침</a>
    <a class="am-row" href="#help"><span>${svg("chat")}</span>고객센터 <small>공지 · 자주 묻는 질문 · 1:1 문의</small></a>
    <div class="am-co"><b>${esc(COMPANY.name)}</b> · 대표 ${esc(COMPANY.ceo)}<br>사업자등록번호 ${esc(COMPANY.bizNo)}<br>${esc(COMPANY.address)}<br><span>공매·실거래·공고 정보는 공공기관 공개 자료이고, 시세 추정과 AI 답변은 참고용입니다.</span></div>
    <p class="am-ver">리얼픽 앱 · 웹 버전 ${esc(LEGAL_DATE)}</p></section>`;
}
document.addEventListener("submit", (e) => {
  if (e.target.id !== "appSearch") return;
  e.preventDefault();
  const v = e.target.q.value.trim();
  if (!v) return;
  if (needsConsent && needsConsent()) {
    location.hash = "#join";
    return;
  }
  openChat(v);
});
document.addEventListener("click", (e) => {
  if (e.target.closest("#appTheme")) {
    document.getElementById("themeBtn")?.click();
    render();
  }
});
/* 이용 통계: # 주소를 화면 종류별 경로로 바꿔 구글 애널리틱스에 보냄 (개인정보·검색어 제외) */
let RP_LASTPV = "";
function rpTrack(r) {
  try {
    if (!window.gtag || /^(localhost|127\.)/.test(location.hostname)) return;
    const base = r.split("?")[0] || "home",
      kind = (base.match(/^([a-z]+)-/) || [])[1],
      path = "/" + (kind ? kind + "/" + base.slice(kind.length + 1) : base);
    if (path === RP_LASTPV) return;
    RP_LASTPV = path;
    gtag("event", "page_view", {
      page_location: location.origin + "/realpick" + path,
      page_path: "/realpick" + path,
      page_title: document.title || "리얼픽",
      app_mode: document.documentElement.classList.contains("app-ui") ? "app" : "web",
    });
  } catch (e) {}
}
function route() {
  return (location.hash || "#home").slice(1) || "home";
}
let PAINTED = null; // 마지막으로 그린 페이지: 같은 페이지를 데이터 때문에 다시 그릴 땐 깜빡임 효과를 넣지 않는다
function render() {
  const r = route();
  const app = $("#app");
  // 스토어핏 화면은 이미 떠 있으면 다시 그리지 않음 (다시 그리면 3D 화면이 처음부터 새로 열림)
  if ((r === "space" || r.startsWith("space?")) && PAINTED === r && app.querySelector(".spaceframe")) {
    if (APP_UI) paintAppTop(r);
    return;
  }
  let html,
    nav = r;
  if (r === "listings") {
    html = viewMap();
  } else if (r.startsWith("h-")) {
    html = viewHouse(r.slice(2));
    nav = "listings";
  } else if (needsConsent() && (JOIN_ROUTES.includes(r) || /^(write|edit)-/.test(r))) {
    html = viewConsent();
    nav = "";
  } else if (r === "login" || r === "signup") {
    html = viewAuth(r);
    nav = "";
  } else if (r === "agent") {
    html = viewAgent();
    nav = "";
  } else if (r === "listing-new") {
    html = viewListingForm(null);
    nav = "";
  } else if (r.startsWith("edit-")) {
    html = viewListingForm(r.slice(5));
    nav = "";
  } else if (r.startsWith("l-")) {
    html = viewListingDetail(r.slice(2));
    nav = "listings";
  } else if (r === "admin") {
    html = viewAdmin();
    nav = "";
  } else if (r === "grade-check") {
    html = viewGradeCheck();
    nav = "";
  } else if (r === "auctions") html = viewAuctions();
  else if (r === "rank") {
    html = viewRank();
    nav = "auctions";
  } else if (r === "track") {
    html = viewTrack();
    nav = "auctions";
  } else if (r === "my") {
    html = viewMy() + (APP_UI ? appMenuHtml() : "");
    nav = "";
  } else if (r === "terms") {
    html = viewTerms();
    nav = "";
  } else if (r === "privacy") {
    html = viewPrivacy();
    nav = "";
  } else if (r.startsWith("auc-")) {
    html = viewAuction(r.slice(4));
    nav = "auctions";
  } else if (r === "community") html = viewCommunity();
  else if (r === "write") {
    html = viewWrite(null);
    nav = "community";
  } else if (r.startsWith("write-")) {
    html = viewWrite(r.slice(6));
    nav = "community";
  } else if (r.startsWith("post-")) {
    if (lastRoute !== r) delete POSTD[r.slice(5)];
    html = viewPost(r.slice(5));
    nav = "community";
  } else if (r === "insight") html = viewInsight();
  else if (r.startsWith("ins-")) {
    html = viewIns(r.slice(4));
    nav = "insight";
  } else if (r === "rates") {
    html = viewRates();
    nav = "insight";
  } else if (r === "calc") {
    html = viewCalc();
    nav = "auctions";
    AFTER.push(calcHints);
  } else if (r === "market") {
    html = viewMarket();
    nav = "auctions";
  } else if (r === "analyze" || r.startsWith("analyze?")) {
    html = viewAnalyze();
    nav = "auctions";
  } else if (r === "space" || r.startsWith("space?")) {
    html = viewSpace();
    nav = "space";
  } else if (r === "help" || r.startsWith("help-")) {
    html = viewHelp(r.slice(5));
    nav = "";
  } else if (r === "support") {
    html = viewSupport();
    nav = "insight";
  } else if (r.startsWith("notice-")) {
    html = viewNotice(r.slice(7));
    nav = "insight";
  } else {
    html = APP_UI ? viewAppHome() : viewHome();
    nav = "home";
  }
  const joinbar =
    needsConsent() && !html.includes('id="consentForm"')
      ? `<a class="joinbar" href="#join"><b>가입을 마무리해 주세요</b><span>닉네임·약관 동의를 마치면 관심 목록·글쓰기·AI 상담을 쓸 수 있어요</span><i>→</i></a>`
      : "";
  app.innerHTML = `${joinbar}<div class="view${r !== PAINTED ? " enter" : ""}">${html}</div>`;
  PAINTED = r;
  renderBookmarks();
  const run = AFTER;
  AFTER = [];
  run.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  });
  document.querySelectorAll("[data-nav]").forEach((a) => {
    a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  });
  if (APP_UI) paintAppTop(r);
  rpTrack(r);
  paintArt();
  if (r === "listings") paintMap();
  if (document.body.classList.contains("dock") && window.__quotaUid !== uid()) {
    window.__quotaUid = uid();
    refreshQuota();
  }
}
// 배경 갱신(매물 새로고침, 로그인 토큰 갱신)이 작성 중인 폼을 지우지 않게
function softRender() {
  if (document.querySelector("#app form[data-keep]") && route() === lastRoute) return;
  render();
}
let lastRoute = route();
/* 목록 스크롤 위치 기억: 물건·글 상세에서 목록으로 돌아오면 보던 자리로 (데이터가 늦게 와도 최대 3초 동안 맞춰 줌, 그 사이 직접 스크롤하면 멈춤) */
try {
  history.scrollRestoration = "manual";
} catch (e) {}
const SCR = {},
  DETAIL_RE = /^(auc-|l-|h-|post-|ins-|notice-)/;
let scrJob = 0;
function restoreScroll(y) {
  const job = ++scrJob,
    t0 = Date.now();
  const stop = () => {
      scrJob++;
      off();
    },
    off = () => {
      removeEventListener("wheel", stop);
      removeEventListener("touchstart", stop);
      removeEventListener("keydown", stop);
    };
  addEventListener("wheel", stop, { passive: true, once: true });
  addEventListener("touchstart", stop, { passive: true, once: true });
  addEventListener("keydown", stop, { once: true });
  const tick = () => {
    if (job !== scrJob) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo(0, Math.min(y, Math.max(0, max)));
    if (max >= y - 2 || Date.now() - t0 > 3000) {
      off();
      return;
    }
    setTimeout(tick, 100);
  };
  requestAnimationFrame(tick);
}
addEventListener("hashchange", () => {
  const r = route();
  SCR[lastRoute] = scrollY;
  const from = lastRoute;
  render();
  if (r !== from) {
    if (DETAIL_RE.test(from) && !DETAIL_RE.test(r) && SCR[r] > 0) restoreScroll(SCR[r]);
    else {
      scrJob++;
      scrollTo({ top: 0 });
    }
  }
  lastRoute = r;
});

/* 이벤트 위임 */
document.addEventListener("click", async (e) => {
  const t = e.target;
  const ask = t.closest("[data-ask]");
  if (ask) {
    openChat(ask.dataset.ask);
    return;
  }
  if (t.closest("[data-open-chat]")) {
    e.preventDefault();
    openChat();
    return;
  }
  const hg = t.closest("[data-hhg]");
  if (hg) {
    HHG = hg.dataset.hhg;
    const el = $("#homeHouse");
    if (el) el.outerHTML = homeHousing();
    return;
  }
  const ag = t.closest("[data-aucgroup]");
  if (ag) {
    e.preventDefault();
    AF.grp = ag.dataset.aucgroup;
    AF.grpName = ag.dataset.aucgname;
    AF.shown = 24;
    if (route() !== "auctions") location.hash = "#auctions";
    else {
      render();
      $(".reshead")?.scrollIntoView({ block: "start" });
      scrollBy(0, -80);
    }
    return;
  }
  if (t.closest("[data-aucclearg]")) {
    AF.grp = "";
    AF.shown = 24;
    render();
    return;
  }
  if (t.closest("#homeHouse .more")) {
    MF.src = "house";
  }
  const gh = t.closest("[data-gohouse]");
  if (gh) {
    MF.src = "house";
    MF.hgroup = gh.dataset.gohouse || "";
  }
  if (t.closest("[data-goloss]")) {
    LF.loss = true;
    MF.src = "agent";
    MF.loss = true;
  }
  const ht = t.closest("#homeTabs [data-cat]");
  if (ht) {
    const c = ht.dataset.cat;
    document.querySelectorAll("#homeTabs button").forEach((b) => b.setAttribute("aria-pressed", b === ht));
    if (sb) {
      loadHomePosts(c);
      return;
    }
    $("#homePosts").innerHTML = POSTS.filter((p) => c === "전체" || p.cat === c)
      .slice(0, 4)
      .map(postItem)
      .join("");
    return;
  }
  const ct = t.closest("#commTabs [data-cat]");
  if (ct) {
    commCat = ct.dataset.cat;
    render();
    return;
  }
  const kt = t.closest("#kindTabs [data-kind]");
  if (kt) {
    listingKind = kt.dataset.kind;
    render();
    return;
  }
  const pk = t.closest("[data-pick]");
  if (pk) {
    selListing = +pk.dataset.pick;
    render();
    return;
  }
  const st = t.closest("[data-st]");
  if (st) {
    S.status = st.dataset.st;
    S.page = 1;
    render();
    return;
  }
  const pg = t.closest("[data-pg]");
  if (pg) {
    S.page = +pg.dataset.pg;
    render();
    scrollTo({ top: 0 });
    return;
  }
  if (t.closest("#aiTog")) {
    S.ai = !S.ai;
    render();
    return;
  }
  const fv = t.closest("[data-fav]");
  if (fv) {
    const id = fv.dataset.fav;
    toggleFav("notice", id, (FEED.items.find((n) => n.pblancId === id) || {}).pblancNm, fv);
    return;
  }
  const sh = t.closest("[data-share]");
  if (sh) {
    copyText(location.href.split("#")[0] + "#notice-" + sh.dataset.share, "링크를 복사했어요");
    return;
  }
  const cp = t.closest("[data-copy]");
  if (cp) {
    copyText(cp.dataset.copy, "복사했어요");
    return;
  }
});
async function copyText(s, msg) {
  try {
    await navigator.clipboard.writeText(s);
    toast(msg);
  } catch (err) {
    toast(s);
  }
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "sForm") {
    S.q = $("#sIn").value;
    S.page = 1;
    render();
  }
  if (e.target.id === "heroForm") {
    const v = $("#heroIn").value.trim();
    if (v) openChat(v);
  }
});
document.addEventListener("change", (e) => {
  const id = e.target.id;
  if (id === "selRealm") {
    S.realm = e.target.value;
  } else if (id === "selRegion") {
    S.region = e.target.value;
  } else if (id === "selSort") {
    S.sort = e.target.value;
  } else if (id === "selScope") {
    S.scope = e.target.value;
  } else return;
  S.page = 1;
  render();
});

/* ---------- 썸네일·지도 그리기 ---------- */
function cssVar(n) {
  return getComputedStyle(document.documentElement).getPropertyValue(n).trim();
}
function paintArt() {
  document.querySelectorAll("canvas[data-art]").forEach((c) => {
    const w = c.clientWidth || 300,
      h = c.clientHeight || 180,
      dpr = devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const seed = +c.dataset.art;
    let s = seed * 9301;
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    g.fillStyle = cssVar("--sunk");
    g.fillRect(0, 0, w, h);
    g.fillStyle = cssVar("--accent-soft");
    g.fillRect(0, h * 0.72, w, h);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const bw = (w / (n + 1)) * (0.7 + rnd() * 0.5),
        bx = (w * (i + 0.6)) / (n + 1) - bw / 2 + rnd() * 8,
        bh = h * (0.3 + rnd() * 0.45);
      g.fillStyle = i === Math.floor(n / 2) ? cssVar("--accent") : cssVar("--line");
      g.fillRect(bx, h * 0.72 - bh, bw, bh);
      g.fillStyle = cssVar("--surface");
      for (let y = h * 0.72 - bh + 8; y < h * 0.72 - 10; y += 13) for (let x = bx + 6; x < bx + bw - 8; x += 12) g.fillRect(x, y, 6, 7);
    }
  });
}
function paintMap() {
  const c = $("#mapCanvas");
  if (!c) return;
  const w = c.clientWidth,
    h = c.clientHeight,
    dpr = devicePixelRatio || 1;
  c.width = w * dpr;
  c.height = h * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.fillStyle = cssVar("--sunk");
  g.fillRect(0, 0, w, h);
  g.strokeStyle = cssVar("--line");
  g.lineWidth = 1;
  for (let x = 0; x < w; x += 40) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
  }
  for (let y = 0; y < h; y += 40) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  g.strokeStyle = cssVar("--accent-soft");
  g.lineWidth = 14;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, h * 0.55);
  g.bezierCurveTo(w * 0.3, h * 0.45, w * 0.55, h * 0.62, w, h * 0.5);
  g.stroke();
  g.strokeStyle = cssVar("--surface");
  g.lineWidth = 6;
  [
    [0, h * 0.2, w, h * 0.35],
    [w * 0.5, 0, w * 0.45, h],
    [w * 0.15, h, w * 0.35, 0],
  ].forEach(([a, b, c2, d]) => {
    g.beginPath();
    g.moveTo(a, b);
    g.lineTo(c2, d);
    g.stroke();
  });
  g.fillStyle = cssVar("--faint");
  g.font = "600 12px " + cssVar("--body");
  [
    ["범어동", 0.6, 0.44],
    ["동성로", 0.4, 0.53],
    ["상인동", 0.24, 0.72],
    ["침산동", 0.36, 0.19],
    ["신서동", 0.8, 0.24],
    ["지산동", 0.66, 0.77],
  ].forEach(([t, x, y]) => g.fillText(t, w * x, h * y));
}
addEventListener("resize", () => {
  paintArt();
  paintMap();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  paintArt();
  paintMap();
});
new MutationObserver(() => {
  paintArt();
  paintMap();
}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
