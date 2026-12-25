/* 리얼픽 라우터·앱 화면·AI 상담·시작
 * 들어 있는 부분: 라우터 · 앱 전용 화면 (홈 화면에 설치해서 열었을 때) · 썸네일·지도 그리기 · AI 채팅 (Supabase 서버 함수 → Claude)
 * 주요 함수: appTitle, paintAppTop, viewAppHome, appMenuHtml, rpTrack, route, render, softRender, copyText, cssVar, paintArt, paintMap, openChat, applyDock 외 6개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ---------- 라우터 ---------- */
/* ================= 앱 전용 화면 (홈 화면에 설치해서 열었을 때) ================= */
const APP_UI = document.documentElement.classList.contains("app-ui");
const APP_TITLES = [
  ["auctions", "경공매"],
  ["rank", "등급 순위"],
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

/* ---------- AI 채팅 (Supabase 서버 함수 → Claude) ---------- */
let chatHistory = [],
  chatBusy = false;
function openChat(prefill) {
  if (DOCK_MQ.matches && !document.body.classList.contains("dock")) {
    lsSet("rp-dock", "1");
    applyDock();
  }
  $("#drawer").hidden = false;
  refreshQuota();
  $("#chatIn").focus();
  if (prefill) {
    $("#chatIn").value = prefill;
    $("#chatForm").requestSubmit();
  }
}
/* 넓은 화면: 오른쪽 여백에 붙어 스크롤해도 따라다니는 상담창 / 좁은 화면: 버튼으로 여닫기 */
const DOCK_MQ = matchMedia("(min-width:1360px)");
const lsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  lsSet = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
function applyDock() {
  const on = !APP_UI && DOCK_MQ.matches && lsGet("rp-dock") !== "0";
  document.body.classList.toggle("dock", on);
  $("#closeChat").setAttribute("aria-label", on ? "상담창 접기" : "닫기");
  if (on) refreshQuota();
}
applyDock();
DOCK_MQ.addEventListener?.("change", applyDock);
$("#fab").onclick = () => {
  if (DOCK_MQ.matches && !APP_UI) {
    lsSet("rp-dock", "1");
    applyDock();
    $("#drawer").hidden = false;
    $("#chatIn").focus();
    return;
  }
  const d = $("#drawer");
  d.hidden = !d.hidden;
  if (!d.hidden) {
    refreshQuota();
    $("#chatIn").focus();
  }
};
$("#closeChat").onclick = () => {
  if (document.body.classList.contains("dock")) {
    lsSet("rp-dock", "0");
    applyDock();
  }
  $("#drawer").hidden = true;
};
function addMsg(cls, html) {
  const m = document.createElement("div");
  m.className = "msg " + cls;
  m.innerHTML = html;
  $("#msgs").appendChild(m);
  $("#msgs").scrollTop = 1e9;
  return m;
}
async function refreshQuota() {
  const el = $("#chatQuota");
  if (!el) return;
  if (!sb) {
    el.textContent = "";
    return;
  }
  if (!AUTH.session) {
    el.innerHTML = '<a href="#login">로그인</a>하면 AI 상담을 쓸 수 있어요';
    return;
  }
  const { data } = await sb.rpc("ai_quota_status");
  if (data?.ok) el.textContent = `오늘 남은 질문 ${Math.max(0, data.limit - data.used)}회`;
}

/* 질문에 맞는 사이트 데이터만 골라 함께 보낸다 */
const AI_CATS = [
  [/아파트/, "apt"],
  [/오피스텔/, "offi"],
  [/빌라|다세대|연립/, "rh"],
  [/단독|다가구|전원주택/, "sh"],
  [/토지|땅|대지|임야|농지|논|밭/, "land"],
  [/상가|사무실|근린|업무|꼬마빌딩|건물|빌딩/, "nrg"],
  [/공장|창고/, "indu"],
];
const AI_STOP =
  /^(이하|미만|이상|정도|근처|주변|추천|추천해줘|알려줘|찾아줘|보여줘|있어|있나요|어때|어떄|투자|공매|경매|법원|법원경매|경공매|매물|물건|싼|싼거|싼것|저렴한|급매|요즘|지금|최근|좀|가능|해줘|뭐|있어\?|어때\?|원|만원)$/;
function aiBudget(q) {
  const m = q.match(/(\d+(?:\.\d+)?)\s*억(?:\s*(\d{1,4})\s*천?만?)?/);
  if (!m) {
    const c = q.match(/(\d{1,4})\s*천\s*만?/);
    return c ? Number(c[1]) * 1e7 : null;
  }
  return Number(m[1]) * 1e8 + (m[2] ? Number(m[2]) * (m[2].length <= 1 ? 1e7 : 1e4) : 0);
}
function buildAiContext(q) {
  const { sidos, words } = splitRegionQuery(q.replace(/[?!.,]/g, " "));
  const cats = AI_CATS.filter(([re]) => re.test(q)).map(([, c]) => c);
  const budget = aiBudget(q);
  const kw = words.filter((w) => w.length >= 2 && !AI_STOP.test(w) && !AI_CATS.some(([re]) => re.test(w)) && !/\d/.test(w));
  const lines = [];
  // 공매
  let au = AUC.items.filter((i) => aucDday(i)[1] !== "closed");
  if (sidos) au = au.filter((i) => sidos.includes(i.sido));
  if (cats.length) au = au.filter((i) => cats.includes(i.cat));
  if (budget) au = au.filter((i) => i.minp && i.minp <= budget * 1.05);
  const auKw = kw.length ? au.filter((i) => kw.some((w) => (i.title + " " + i.addr).includes(w))) : [];
  if (auKw.length) au = auKw;
  const cheapFirst = /싼|저렴|할인|급매|시세보다/.test(q);
  // 싼 순: 비교가 믿을 만한 것(-85% 초과)만 앞으로, 나머지는 뒤로
  const cv = (i) => (cheapOK(i) && i.compare.minVsEst > -85 ? i.compare.minVsEst : 99);
  au.sort((a, b) => (cheapFirst ? cv(a) - cv(b) : (a.bidEnd || "9").localeCompare(b.bidEnd || "9")));
  const aucLine = (i) => {
    const c = i.compare,
      ct = i.src === "court";
    return `[[auc:${i.id}]] ${ct ? `[법원경매 ${i.caseNo || ""}${i.itemNo > 1 ? " 물건" + i.itemNo : ""} · ${i.court || ""}] ` : ""}${i.title} | ${i.addr} | ${(i.usage || "").split(" > ").pop()} | 최저가 ${wonKRW(i.minp)} (감정가 ${wonKRW(i.apsl)}, ${i.ratio ?? "-"}%) | 유찰 ${i.fails || 0}회 | ${ct ? "매각기일" : "입찰마감"} ${i.bidEnd || "-"}${i.landArea ? ` | 토지 ${i.landArea}㎡` : ""}${i.bldArea ? ` | 건물 ${i.bldArea}㎡` : ""}${c && !c.skip ? ` | 주변시세추정 ${wonKRW(c.est)} 대비 최저가 ${c.minVsEst}% (${c.basis})` : ""}${trustOf(i.org) ? " | 신탁공매" : ""}`;
  };
  const wantAuc = /공매|경매|입찰|낙찰|유찰|감정가/.test(q) || !/매물|중개|전세|월세|지원|공고|보조금|정책자금|금리/.test(q);
  // 법원경매와 온비드 공매를 나눠 담는다 ("공매"만 물으면 공매만, "법원"을 말하면 경매만)
  const onlyOb = /공매/.test(q) && !/경매/.test(q),
    onlyCt = /법원/.test(q) && !/공매/.test(q);
  const auC = onlyOb ? [] : au.filter((i) => i.src === "court"),
    auO = onlyCt ? [] : au.filter((i) => i.src !== "court");
  const nC = auO.length ? Math.min(12, auC.length) : Math.min(20, auC.length),
    nO = auC.length ? Math.min(12, auO.length) : Math.min(20, auO.length);
  if (wantAuc && auC.length) {
    lines.push(`# 진행 중인 법원경매 (조건에 맞는 ${auC.length.toLocaleString()}건 중 ${nC}건)`);
    auC.slice(0, nC).forEach((i) => lines.push(aucLine(i)));
  }
  if (wantAuc && auO.length) {
    lines.push(`# 진행 중인 온비드 공매 (조건에 맞는 ${auO.length.toLocaleString()}건 중 ${nO}건)`);
    auO.slice(0, nO).forEach((i) => lines.push(aucLine(i)));
  }
  if (wantAuc && !COURT.loaded && !onlyOb) lines.push("# 법원경매: 전체 목록을 아직 불러오지 못해 일부만 포함됨");
  // 매물
  let ls = MARKET.items.slice();
  if (sidos) ls = ls.filter((l) => sidos.includes(l.sido));
  if (budget) ls = ls.filter((l) => +l.price <= (budget / 1e4) * 1.05);
  if (kw.length) {
    const k = ls.filter((l) => kw.some((w) => (l.title + " " + l.address + " " + l.sigungu).includes(w)));
    if (k.length) ls = k;
  }
  if (ls.length) {
    lines.push(`# 중개사 등록 매물 (${ls.length}건 중 ${Math.min(10, ls.length)}건)`);
    ls.slice(0, 10).forEach((l) => {
      const loss = lossInfo(l);
      lines.push(
        `[[l:${l.id}]] ${l.title} | ${l.sido} ${l.sigungu} | ${l.kind} | ${priceText(l)} | ${l.area_m2}㎡ | 입주 ${l.move_in}${loss ? ` | 직전 실거래가 대비 -${loss.pct}%` : ""} | 중개 ${l.agent?.office_name || ""}`,
      );
    });
  } else lines.push("# 중개사 등록 매물: 조건에 맞는 매물 없음 (아직 등록 매물이 적음)");
  // 지원사업
  if (/지원|공고|보조금|정책자금|창업|소상공인|중소기업|사업자|바우처/.test(q)) {
    let ns = FEED.items.filter((n) => statusOf(n) !== "closed");
    if (sidos) ns = ns.filter((n) => sidos.includes(n.region) || n.region === "전국");
    if (kw.length) {
      const k = ns.filter((n) => kw.some((w) => (n.pblancNm + " " + (n.bsnsSumryCn || "")).includes(w)));
      if (k.length) ns = k;
    }
    lines.push(`# 신청 가능한 정부지원사업 공고 (${ns.length}건 중 ${Math.min(10, ns.length)}건)`);
    ns.slice(0, 10).forEach((n) =>
      lines.push(
        `[[n:${n.pblancId}]] ${n.pblancNm} | ${n.region} | ${n.realm} | ${n.budgetBased ? "예산 소진 시까지" : n.reqstBegin + " ~ " + n.reqstEnd} | 대상 ${n.trgetNm} | ${n.excInsttNm}`,
      ),
    );
  }
  // 금리
  if (RATES.series?.length)
    lines.push(
      `# 금리 (${RATES.source || "참고값"}): ` +
        RATES.series.map((r) => `${r.label} ${r.points.at(-1).v}% (${ym(r.points.at(-1).t)})`).join(", "),
    );
  return lines.join("\n").slice(0, 15000);
}

/* 이용자가 보고 있는(또는 사건번호로 물은) 물건 하나는 자세히 넘긴다: 예상 낙찰가·입찰가 범위·매각 비율·명세서 요약·AI 의견 */
async function aiFocusCtx(q) {
  let it = null;
  const cn = q.match(/(\d{4})\s*타경\s*(\d+)/),
    r = route();
  if (cn) it = AUC.items.find((i) => String(i.caseNo || "").replace(/\s/g, "") === `${cn[1]}타경${cn[2]}`);
  if (!it && r.startsWith("auc-")) it = AUC.items.find((i) => i.id === r.slice(4));
  if (!it) return "";
  await ensureDetail(it);
  const ct = it.src === "court",
    c = it.compare,
    L = [`# 이용자가 지금 보고 있는 물건 [[auc:${it.id}]] (질문이 이 물건에 관한 것일 때 아래 자료를 근거로 답할 것)`];
  L.push(
    `${ct ? `법원경매 ${it.caseNo || ""}${it.itemNo > 1 ? " 물건" + it.itemNo : ""} · ${it.court || ""} ${it.dept || ""}` : "온비드 공매"} | ${it.title} | ${(it.usage || "").split(" > ").pop()} | 감정가 ${wonKRW(it.apsl)} | 최저가 ${wonKRW(it.minp)} (${it.ratio ?? "-"}%) | 유찰 ${it.fails || 0}회 | ${ct ? "매각기일" : "입찰마감"} ${it.bidEnd || "-"}`,
  );
  if (c && !c.skip)
    L.push(`주변 시세 추정 ${wonKRW(c.est)} · 최저가는 시세 대비 ${c.minVsEst}% (${c.basis}${c.low ? " · 거래가 적어 참고용" : ""})`);
  const d0 = MKT.data;
  if (ct && d0?.ratioC) {
    const f = Math.min(+it.fails || 0, 3);
    let v = null,
      lab = "";
    for (const [k, l] of [
      [`${it.sido}|${it.sgg}|${it.cat}|${f}`, `${it.sido} ${it.sgg}`],
      [`${it.sido}|${it.cat}|${f}`, it.sido],
      [`*|${it.cat}|${f}`, "전국"],
      [`*|*|${f}`, "전국 전체"],
    ]) {
      if (d0.ratioC[k]) {
        v = d0.ratioC[k];
        lab = l;
        break;
      }
    }
    if (v) {
      const a = aptAdj(d0, it.sido, it.sgg, it.cat, f, it.area, v[0]) / v[0];
      v = v.map((x, i) => (i === 1 || x == null ? x : Math.round(x * a * 10) / 10));
      const w = (x) => wonKRW(Math.ceil((it.minp * x) / 100 / 1e5) * 1e5);
      L.push(
        `예상 낙찰가 ${w(v[0])} (${lab} 같은 종류·유찰 ${f >= 3 ? "3회 이상" : f + "회"} 낙찰 ${v[1]}건 기준, 최저가의 ${v[0]}%)` +
          (v[2] != null
            ? ` · 입찰가 범위: 보수적 ${w(Math.max(100, v[2]))} / 보통 ${w(Math.max(100, v[0]))} / 적극적 ${w(Math.max(100, v[3]))} (과거 비슷한 물건 약 절반이 이 범위에서 낙찰)`
            : ""),
      );
    }
    const S = d0.sellC || {};
    const sv = S[`${it.sido}|${it.cat}|${f}`] || S[`*|${it.cat}|${f}`] || S[`*|*|${f}`];
    if (sv && sv[1] >= 20)
      L.push(`이 유찰 횟수에서 매각기일에 실제 팔린 비율 ${Math.round((sv[0] / sv[1]) * 100)}% (${sv[1]}건 중 ${sv[0]}건)`);
  }
  if (ct) {
    let info = AUCX[it.id]?.cinfo;
    if (!info) {
      try {
        info =
          (
            await Promise.race([
              fetch(CPH_URL + "?info=1&id=" + encodeURIComponent(it.id)).then((r) => (r.ok ? r.json() : null)),
              new Promise((r) => setTimeout(() => r(null), 6000)),
            ])
          )?.info || null;
        if (info) info = decEnt(info);
      } catch (e) {}
    }
    if (info) {
      const sp = info.spec || {},
        t = (v) => (cEmpty(v) ? "" : String(v).replace(/\s+/g, " ").slice(0, 300));
      L.push(
        `매각물건명세서 요약: 최선순위 설정 ${t(sp.baseRight) || "표시 없음"} · 인수되는 권리 ${t(sp.keepRights) || "표시 없음"} · 법정지상권 ${t(sp.superficies) || "표시 없음"}${t(sp.remark) ? " · 비고 " + t(sp.remark) : ""}${sp.depositRate ? ` · 입찰보증금 최저가의 ${sp.depositRate}%` : ""} (임차인·대항력은 이 요약에 없음, 원문 확인 필요)`,
      );
      const ds = (info.dates || []).filter((x) => x.date && x.kind !== "매각결정기일").slice(-6);
      if (ds.length)
        L.push(
          "기일 내역: " +
            ds
              .map((x) => `${x.date} 최저가 ${x.minp ? wonKRW(x.minp) : "-"} → ${x.amt ? "매각 " + wonKRW(x.amt) : x.result || "-"}`)
              .join(" / "),
        );
      if (!it._rights) courtRights(it, info);
      if (it._rights)
        L.push(`리얼픽 권리 판단(명세서 비고·감정평가 문구 기준): ${RISK_TXT[it._rights.level]?.[0] || ""} — ${it._rights.why[0] || ""}`);
      const ap = (info.appraisal || []).slice(0, 6);
      if (ap.length)
        L.push(
          "감정평가 요점: " +
            ap
              .map(
                (a) =>
                  `${a.k}: ${String(a.t || "")
                    .replace(/\s+/g, " ")
                    .slice(0, 160)}`,
              )
              .join(" / "),
        );
    }
  }
  const ai = AUCAI[it.id]?.data;
  if (ai?.summary) L.push(`리얼픽 AI 의견 요약: ${ai.summary}${ai.bid?.length ? " / 입찰가 참고: " + ai.bid.join(" ") : ""}`);
  return L.join("\n").slice(0, 5000) + "\n";
}
/* 답변 표시: 안전하게 이스케이프한 뒤 굵게·목록·물건 링크만 살린다 */
function renderAnswer(text) {
  let h = esc(text);
  h = h.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  h = h.replace(/^#{1,4}\s*(.+)$/gm, "<b>$1</b>");
  h = h.replace(/^\s*[-*]\s+/gm, "• ");
  h = h.replace(/\[\[(auc|l|n):([A-Za-z0-9_\-]+)\]\]/g, (m, k, id) => {
    if (k === "auc") {
      const it = AUC.items.find((i) => i.id === id);
      return it
        ? `<a class="chatlink" href="#auc-${esc(id)}">${it.src === "court" ? "경매" : "공매"} ${esc(it.title.slice(0, 24))}${it.title.length > 24 ? "…" : ""}</a>`
        : "";
    }
    if (k === "l") {
      const l = MARKET.items.find((x) => x.id === id);
      return l ? `<a class="chatlink" href="#l-${esc(id)}">매물 ${esc(l.title.slice(0, 24))}</a>` : "";
    }
    const n = FEED.items.find((x) => x.pblancId === id);
    return n ? `<a class="chatlink" href="#notice-${nid(n)}">공고 ${esc(n.pblancNm.slice(0, 24))}…</a>` : "";
  });
  return h;
}
$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (chatBusy) return;
  const q = $("#chatIn").value.trim();
  if (!q) return;
  if (!sb) {
    addMsg("ai", "AI 상담은 서버 연결 후 열려요.");
    return;
  }
  if (!AUTH.session) {
    addMsg("me", esc(q));
    addMsg("ai", 'AI 상담은 회원 전용이에요. <a href="#login">로그인</a>하거나 <a href="#signup">회원가입</a>하면 바로 쓸 수 있어요.');
    return;
  }
  $("#chatIn").value = "";
  chatBusy = true;
  $("#chatForm [type=submit]").disabled = true;
  addMsg("me", esc(q));
  const out = addMsg("ai", '<span class="note">자료를 찾고 답을 쓰는 중…</span>');
  chatHistory.push({ role: "user", content: q });
  // 법원경매 전체 목록은 커서 평소엔 안 받는다. 경매·공매 질문이면 이때 받아 함께 찾는다
  if (!COURT.loaded && !(/공매/.test(q) && !/경매/.test(q)) && !/매물|중개|전세|월세|지원|공고|보조금|정책자금|금리/.test(q)) {
    out.innerHTML = '<span class="note">법원경매 물건을 불러오는 중…</span>';
    await Promise.race([loadCourt(), new Promise((r) => setTimeout(r, 8000))]);
    out.innerHTML = '<span class="note">자료를 찾고 답을 쓰는 중…</span>';
  }
  try {
    const res = await fetch(`${CFG.supabaseUrl}/functions/v1/ai-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + AUTH.session.access_token, apikey: CFG.supabaseAnonKey },
      body: JSON.stringify({
        messages: chatHistory.slice(-12),
        context: ((await aiFocusCtx(q).catch(() => "")) + buildAiContext(q)).slice(0, 16000),
      }),
    });
    if (!res.ok) {
      let msg = "답변을 받지 못했어요. 잠시 후 다시 시도해 주세요.";
      try {
        const j = await res.json();
        if (j.message) msg = j.message;
      } catch (_) {}
      if (res.status === 404) msg = "AI 서버 기능(ai-chat)이 아직 배포되지 않았어요.";
      out.textContent = msg;
      chatHistory.pop();
      return;
    }
    const left = res.headers.get("x-ai-remaining");
    if (left !== null && $("#chatQuota")) $("#chatQuota").textContent = `오늘 남은 질문 ${left}회`;
    const reader = res.body.getReader(),
      dec = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
      out.innerHTML = renderAnswer(text);
      $("#msgs").scrollTop = 1e9;
    }
    text += dec.decode();
    out.innerHTML = renderAnswer(text || "(빈 답변이에요. 다시 물어봐 주세요.)");
    chatHistory.push({ role: "assistant", content: text });
  } catch (err) {
    out.textContent = "연결이 끊겼어요. 다시 시도해 주세요.";
    chatHistory.pop();
  } finally {
    chatBusy = false;
    $("#chatForm [type=submit]").disabled = false;
    $("#msgs").scrollTop = 1e9;
  }
});
document.addEventListener("click", (e) => {
  if (e.target.closest('#drawer a[href^="#"]') && innerWidth < 700) $("#drawer").hidden = true;
});

{
  const fw = document.querySelector("footer .wrap");
  if (fw) fw.innerHTML = footerInfo();
}
render();
loadFeed();
/* 공매 목록(auc-lite)은: 홈이면 화면이 뜬 뒤에, 경공매(법원경매 탭 기본)·법원경매 물건이면 법원경매 목록을 먼저 받은 뒤에 받는다 (휴대폰 회선을 나눠 쓰지 않게) */
{
  const r0 = route();
  if (r0 === "home") setTimeout(loadAuctions, document.documentElement.classList.contains("app-ui") ? 500 : 1800);
  else if (SRV && ((r0 === "auctions" && AF.mode === "court") || /^auc-C/.test(r0)))
    setTimeout(loadAuctions, 2500); // 서버 검색 방식: 법원경매 전체 파일은 받지 않음
  else if ((r0 === "auctions" && AF.mode === "court") || /^auc-C/.test(r0)) loadCourt().finally(loadAuctions);
  else loadAuctions();
}
loadCourtHome();
loadCourtPix();
initAuth();
loadMarket();

// 밝은/어두운 화면 전환 (기본: 밝은 화면, 선택은 이 기기에 기억)
document.getElementById("themeBtn")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("rp_theme", next);
  } catch (e) {}
  const b = document.getElementById("themeBtn");
  if (b) b.setAttribute("aria-label", next === "dark" ? "밝은 화면으로 보기" : "어두운 화면으로 보기");
});
