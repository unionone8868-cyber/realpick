/* 리얼픽 매물: 중개사 회원 등록
 * 들어 있는 부분: 매물: 중개사 회원 등록 (Supabase) · 매물 카드·목록 · 매물 상세 · 로그인·가입 · 중개사 센터 · 매물 등록·수정 폼 · 관리자 · 이벤트
 * 주요 함수: startOAuth, viewConsent, priceText, lossInfo, errMsg, loadMarket, loadMe, initAuth, renderHeader, realCard, filteredMarket, loadMkt, mktSel, mkLine 외 25개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 매물: 중개사 회원 등록 (Supabase) ================= */
const CFG = window.REALPICK_CONFIG || {};
// 비밀번호 재설정 메일의 링크로 들어왔는지 (Supabase가 주소 뒤에 type=recovery 를 붙여 보낸다)
const PW_RECOVERY = /type=recovery/.test(location.hash + location.search);
const sb =
  CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase?.createClient
    ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey)
    : null;
window.RP_SB = sb; // 스토어핏(space/) 화면이 같은 로그인 연결을 쓰도록 공유
const AUTH = { session: null, agent: null, ready: !sb };
// 간편 로그인: config.js 의 social 로 켜고 끌 수 있다 (기본: 카카오·네이버·구글)
// 스토어 앱(웹뷰) 안에서는 구글이 보안 정책상 로그인을 막아서, 앱에서는 구글 버튼을 잠시 숨겨요 (시스템 브라우저 로그인 연결 후 다시 표시)
const SOCIAL = (Array.isArray(CFG.social) ? CFG.social : ["kakao", "naver", "google"]).filter((k) => !(window.Capacitor && k === "google"));
const SOCIAL_NAME = { kakao: "카카오", naver: "네이버", google: "구글" };
const SOCIAL_ICON = {
  kakao:
    '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1.9.1 1.4.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>',
  naver: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M15.6 12.8 8.1 2H2v20h6.4V11.2L15.9 22H22V2h-6.4z"/></svg>',
  google:
    '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z"/></svg>',
};
const socialButtons = (signup) =>
  SOCIAL.length
    ? `<div class="social">${SOCIAL.map((k) => `<button type="button" class="${k}" data-oauth="${k}">${SOCIAL_ICON[k] || ""}${SOCIAL_NAME[k]}로 ${signup ? "시작하기" : "로그인"}</button>`).join("")}</div><div class="orline">또는 이메일로 ${signup ? "가입" : "로그인"}</div>`
    : "";
// 네이버 로그인 서버 함수가 돌려보낸 결과 (?naver=...)
const NAVER_RESULT = new URLSearchParams(location.search).get("naver");
if (NAVER_RESULT) {
  history.replaceState(null, "", location.pathname + location.hash);
}
/* 이용자가 방금 로그인·가입 버튼을 눌렀는지 (10분 안). take=true면 확인 후 지운다 */
function loginIntent(take) {
  try {
    if (take === undefined) return sessionStorage.setItem("rp_login_intent", String(Date.now()));
    const v = +sessionStorage.getItem("rp_login_intent") || 0;
    if (take) sessionStorage.removeItem("rp_login_intent");
    return Date.now() - v < 10 * 60e3;
  } catch (e) {
    return false;
  }
}
async function startOAuth(provider, btn) {
  loginIntent();
  const back = location.origin + location.pathname;
  try {
    sessionStorage.setItem("rp_oauth", ["login", "signup", "join"].includes(route()) ? "#home" : location.hash || "#home");
  } catch (e) {}
  if (provider === "naver") {
    location.href = `${CFG.supabaseUrl}/functions/v1/naver-auth?redirect=${encodeURIComponent(back)}`;
    return;
  }
  btn.disabled = true;
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: back } });
  if (error) {
    btn.disabled = false;
    const m = $("#authMsg");
    if (m) {
      m.classList.remove("ok");
      m.textContent = `${SOCIAL_NAME[provider]} 로그인을 시작하지 못했어요: ` + errMsg(error);
    }
  }
}
// 간편 로그인으로 처음 들어온 회원은 약관 동의·닉네임을 받기 전까지 다른 화면을 막는다
const JOIN_ROUTES = ["join", "my", "agent", "listing-new", "write", "admin"];
// 가입을 마치지 않은 간편 로그인 회원이 회원 기능을 누르면 가입 마무리 화면으로
const goJoin = (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  toast("가입을 먼저 마무리해 주세요");
  location.hash = "#join";
};
document.addEventListener(
  "click",
  (e) => {
    if (needsConsent() && e.target.closest("[data-heart],[data-fav],[data-mfav],[data-plike],[data-crep],[data-ask],[data-open-chat],#fab"))
      goJoin(e);
  },
  true,
);
document.addEventListener(
  "submit",
  (e) => {
    if (needsConsent() && e.target.id !== "consentForm") goJoin(e);
  },
  true,
);
const needsConsent = () => !!(AUTH.session && AUTH.profile && !AUTH.profile.agreed_terms_at);
function viewConsent() {
  const via = AUTH.session.user.app_metadata?.provider;
  const name = SOCIAL_NAME[via] || (AUTH.session.user.app_metadata?.naver_id ? "네이버" : "");
  return `<div class="formcard">
    <h1>가입을 마무리해 주세요</h1>
    <p class="note">${name ? `${name} 계정` : "계정"}(${esc(AUTH.session.user.email || "")})으로 처음 오셨어요. 닉네임과 약관 동의만 받으면 바로 시작할 수 있어요.</p>
    <form id="consentForm" data-keep class="fgrid" style="grid-template-columns:1fr">
      <div class="fld"><span>회원 유형</span><div class="seg">
        <label><input type="radio" name="stype" value="general" checked><span><b>일반 회원</b><small>매물·경공매 찾기, 관심 목록</small></span></label>
        <label><input type="radio" name="stype" value="agent"><span><b>중개사 회원</b><small>가입 후 사무소 등록 → 매물 등록</small></span></label></div></div>
      <label class="fld"><span>닉네임 (2~20자, 커뮤니티에 보여요)</span><input id="auNick" name="nickname" required minlength="2" maxlength="20" autocomplete="nickname"><small id="nickMsg" class="note"></small></label>
      <div class="consent">
        <label class="chk all"><input type="checkbox" id="agreeAll"> <b>전체 동의</b></label>
        <label class="chk"><input type="checkbox" name="age" required data-agree> [필수] 만 14세 이상입니다</label>
        <label class="chk"><input type="checkbox" name="terms" required data-agree> [필수] 이용약관 동의 <a href="#terms" target="_blank" class="see">보기</a></label>
        <label class="chk"><input type="checkbox" name="privacy" required data-agree> [필수] 개인정보 수집·이용 동의 <a href="#privacy" target="_blank" class="see">보기</a></label>
        <label class="chk"><input type="checkbox" name="marketing" data-agree> [선택] 새 경공매·급매 소식 등 마케팅 정보 수신</label>
      </div>
      <p class="formmsg" id="authMsg" role="status"></p>
      <button class="btn primary" type="submit">가입 완료</button>
    </form>
    <p class="note"><button type="button" class="linkbtn" id="consentCancel" style="color:var(--muted)">가입하지 않을래요</button> (방금 만들어진 계정을 지우고 나갑니다)</p></div>`;
}
const MARKET = { loaded: !sb, items: [], error: null };
const KINDS = ["아파트", "오피스텔", "상가", "사무실", "꼬마빌딩", "다가구", "단독주택", "토지", "공장·창고", "기타"];
const SIDOS = REGIONS.filter((r) => r !== "전국");
const USES = [
  "단독주택",
  "공동주택",
  "제1종근린생활시설",
  "제2종근린생활시설",
  "업무시설",
  "숙박시설",
  "판매시설",
  "공장",
  "창고시설",
  "대지",
  "전",
  "답",
  "임야",
];
const uid = () => AUTH.session?.user?.id || null;
const isAdmin = () => !!AUTH.agent?.is_admin;
const isApproved = () => AUTH.agent?.status === "approved";
const fresh = (l) => Date.parse(l.refreshed_at) > Date.now() - 30 * 864e5;
const safeUrl = (u) => (/^https:\/\//.test(u || "") ? u : "");
const pyeong = (m) => (m / 3.3058).toFixed(1);
function priceText(l) {
  if (l.deal_type === "월세") return `월세 ${won(+l.price)}/${(+l.monthly_rent).toLocaleString()}만`;
  return `${l.deal_type} ${won(+l.price)}`;
}
function lossInfo(l) {
  if (l.deal_type !== "매매" || !l.recent_deal || !(+l.price < +l.recent_deal)) return null;
  return { pct: Math.round((1 - l.price / l.recent_deal) * 100), ym: l.recent_deal_ym };
}
const kst = (d) => {
  const x = new Date(Date.parse(d) + 9 * 3600e3).toISOString();
  return `${x.slice(0, 10)} ${x.slice(11, 16)}`;
};
const ago = (d) => {
  const days = Math.floor((Date.now() - Date.parse(d)) / 864e5);
  return days <= 0 ? "오늘" : days + "일 전";
};
function errMsg(e) {
  const m = String(e?.message || e || "");
  if (/Invalid login credentials/i.test(m)) return "이메일 또는 비밀번호가 맞지 않아요.";
  if (/Email not confirmed/i.test(m)) return "메일함에서 가입 인증 링크를 먼저 눌러주세요.";
  if (/already registered/i.test(m)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
  if (/rate limit|security purposes/i.test(m)) return "요청이 너무 잦아요. 잠시 뒤에 다시 시도해 주세요.";
  if (/Password should be/i.test(m)) return "비밀번호는 8자 이상으로 정해주세요.";
  if (/row-level security|permission denied/i.test(m)) return "권한이 없어요. 중개사 승인 상태를 확인해 주세요.";
  if (/reports_one_per_user/.test(m)) return "이미 신고한 매물이에요.";
  if (/check constraint|violates/i.test(m)) return "입력값을 다시 확인해 주세요. 필수 항목이 비었거나 범위를 벗어났어요.";
  return "처리하지 못했어요: " + m;
}

async function loadMarket() {
  if (!sb) return;
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data, error } = await sb
    .from("listings")
    .select("*, agent:agents(office_name,reg_no,ceo_name,address,phone)")
    .eq("status", "active")
    .gt("refreshed_at", since)
    .order("refreshed_at", { ascending: false })
    .limit(500);
  MARKET.loaded = true;
  MARKET.error = error ? errMsg(error) : null;
  MARKET.items = (data || []).filter((l) => l.agent);
  softRender();
}
async function loadMe() {
  if (!sb || !AUTH.session) {
    AUTH.agent = null;
    AUTH.profile = null;
    FAV.set = new Set();
    FAV.rows = [];
    return;
  }
  const [ag, pr] = await Promise.all([sb.rpc("my_agent"), sb.from("profiles").select("*").eq("id", AUTH.session.user.id).maybeSingle()]);
  AUTH.agent = (ag.data && ag.data[0]) || null;
  AUTH.profile = pr.data || null;
  await loadFavs();
}
async function initAuth() {
  if (!sb) {
    renderHeader();
    return;
  }
  const {
    data: { session },
  } = await sb.auth.getSession();
  AUTH.session = session;
  await loadMe();
  AUTH.ready = true;
  renderHeader();
  render();
  if (NAVER_RESULT === "exists") {
    location.hash = "#login";
    setTimeout(() => {
      const m = $("#authMsg");
      if (m) m.textContent = "이 이메일은 이미 다른 방법(이메일·카카오·구글)으로 가입되어 있어요. 원래 쓰던 방법으로 로그인해 주세요.";
    }, 300);
  } else if (NAVER_RESULT && NAVER_RESULT !== "ok") {
    location.hash = "#login";
    setTimeout(() => {
      const m = $("#authMsg");
      if (m)
        m.textContent =
          NAVER_RESULT === "noemail"
            ? "네이버에서 이메일 제공에 동의해야 가입할 수 있어요."
            : NAVER_RESULT === "cancel"
              ? "네이버 로그인을 취소했어요."
              : "네이버 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요.";
    }, 300);
  }
  // 간편로그인에서 막 돌아온 경우: 처음 가입이면 바로 가입 마무리 화면, 아니면 원래 보던 화면으로
  let oauthBack = null;
  try {
    oauthBack = sessionStorage.getItem("rp_oauth");
    sessionStorage.removeItem("rp_oauth");
  } catch (e) {}
  if (oauthBack && session) {
    if (needsConsent()) location.hash = "#join";
    else if (oauthBack !== location.hash) location.hash = oauthBack;
  }
  if (PW_RECOVERY && session) {
    location.hash = "#my";
    setTimeout(() => {
      const f = $("#pwForm");
      if (f) {
        f.scrollIntoView({ block: "center" });
        f.pw.focus();
      }
      toast("새 비밀번호를 정해 주세요");
    }, 400);
  }
  sb.auth.onAuthStateChange((ev, s) => {
    setTimeout(async () => {
      AUTH.session = s;
      await loadMe();
      renderHeader();
      refreshQuota();
      if (ev === "SIGNED_OUT") {
        chatHistory = [];
        CREDIT.bal = CREDIT.hist = CREDIT.err = null; // 다른 사람이 같은 기기로 로그인해도 이전 잔액이 안 보이게
      }
      if (ev === "PASSWORD_RECOVERY") {
        location.hash = "#my";
        setTimeout(() => {
          const f = $("#pwForm");
          if (f) {
            f.scrollIntoView({ block: "center" });
            f.pw.focus();
          }
          toast("새 비밀번호를 정해 주세요");
        }, 400);
        return;
      }
      // 직접 로그인·가입했을 때만 화면을 옮긴다 (탭을 다시 열 때 오는 로그인 신호로 홈에서 '내 정보'로 튀지 않게)
      const intent = ev === "SIGNED_IN" && loginIntent(true);
      if (intent && needsConsent() && ["home", "login", "signup"].includes(route())) location.hash = "#join";
      else if (intent && ["home", "login", "signup"].includes(route()))
        location.hash = s?.user?.user_metadata?.signup_type === "agent" && !AUTH.agent ? "#agent" : "#my";
      else softRender();
      if (ev === "SIGNED_OUT") loadMarket();
    }, 0);
  });
}
function renderHeader() {
  const box = $(".top-actions");
  if (!box) return;
  if (!sb || !AUTH.session) {
    box.innerHTML = `<a class="btn" href="#login">로그인</a><a class="btn primary" href="#signup">회원가입</a>`;
    return;
  }
  box.innerHTML = `${isAdmin() ? '<a class="btn" href="#admin">관리자</a>' : ""}${AUTH.agent ? '<a class="btn" href="#agent">중개사 센터</a>' : ""}<button class="icon bell-btn" type="button" id="bellBtn" aria-label="알림" aria-haspopup="dialog" aria-expanded="false">${svg("bell")}<span class="bell-n" hidden></span></button><a class="btn primary" href="#my">${esc(AUTH.profile?.nickname || "마이페이지")}</a><button class="btn" type="button" id="logoutBtn">로그아웃</button>`;
  paintBell();
}

/* ---------- 매물 카드·목록 ---------- */
function realCard(l) {
  const loss = lossInfo(l),
    ph = safeUrl(l.photos?.[0]);
  return `<a class="lcard" href="#l-${l.id}">
    <div class="lthumb">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block">` : `<canvas data-art="${(parseInt(l.id.slice(0, 6), 16) % 97) + 1}"></canvas>`}${loss ? `<span class="tag">직전 거래가 -${loss.pct}%</span>` : ""}</div>
    <div class="lbody">
      <div class="kind" style="display:flex;align-items:center;gap:6px">${esc(l.kind)} · ${esc(l.sido)} ${esc(l.sigungu)}<span style="margin-left:auto">${memberHeart("listing", l.id, l.title)}</span></div>
      <div class="ttl">${esc(l.title)}</div>
      <div class="price"><b class="num">${esc(priceText(l))}</b></div>
      <dl class="kv"><dt>면적</dt><dd class="num">${(+l.area_m2).toLocaleString()}㎡ (${pyeong(l.area_m2)}평)</dd><dt>입주</dt><dd>${esc(l.move_in)}</dd><dt>중개</dt><dd>${esc(l.agent?.office_name || "")}</dd></dl>
    </div></a>`;
}
const LF = { kind: "전체", deal: "전체", sido: "전체", loss: false, q: "" };
function filteredMarket() {
  const { sidos, words } = splitRegionQuery(LF.q);
  return MARKET.items.filter(
    (l) =>
      (LF.kind === "전체" || l.kind === LF.kind) &&
      (LF.deal === "전체" || l.deal_type === LF.deal) &&
      (LF.sido === "전체" || l.sido === LF.sido) &&
      (!sidos || sidos.includes(l.sido)) &&
      (!LF.loss || lossInfo(l)) &&
      (!words.length || textHit(l.title + " " + l.address + " " + l.sigungu + " " + (l.agent?.office_name || ""), words)),
  );
}
let MKT = { loaded: false, data: null };
async function loadMkt() {
  if (MKT.loading || MKT.loaded) return;
  MKT.loading = true;
  try {
    const r = await fetch("market.json", { cache: "no-cache" });
    if (r.ok) MKT.data = await r.json();
  } catch (e) {}
  MKT.loaded = true;
  if (location.hash === "#market" || (document.documentElement.classList.contains("app-ui") && route() === "home")) render();
}
function mktSel() {
  const d0 = MKT.data;
  if (!d0 || !d0.months) return null;
  // 법원경매는 monthsC·recentC, 온비드는 months·recent (모양이 같다)
  const d = mkC() ? { ...d0, months: d0.monthsC || {}, recent: d0.recentC || [] } : d0;
  const cats = AUC_CATS.find((c) => c[0] === MK.cat)?.[1];
  const ms = Object.keys(d.months).sort();
  const z = () => ({ a: 0, f: 0, r: 0, rn: 0, m: 0, b: 0, bn: 0, fr: d.fb.map(() => [0, 0]), h: d.rb.map(() => 0) });
  const add = (t, b) => {
    ["a", "f", "r", "rn", "m", "b", "bn"].forEach((k) => (t[k] += b[k] || 0));
    b.fr.forEach((x, i) => {
      t.fr[i][0] += x[0];
      t.fr[i][1] += x[1];
    });
    b.h.forEach((x, i) => (t.h[i] += x));
  };
  const per = ms.map((m) => {
    const t = z();
    for (const [k, b] of Object.entries(d.months[m])) {
      const [s, c] = k.split("|");
      if (MK.sido !== "전체" && s !== MK.sido) continue;
      if (cats && !cats.includes(c)) continue;
      add(t, b);
    }
    return [m, t];
  });
  const tot = z();
  per.forEach(([, t]) => add(tot, t));
  const last3 = z();
  per.slice(-3).forEach(([, t]) => add(last3, t));
  const recent = (d.recent || []).filter((r) => (MK.sido === "전체" || r.sido === MK.sido) && (!cats || cats.includes(r.cat)));
  return { per, tot, last3, recent, d };
}
function mkLine(pts, { min = 0, max = 100, fmt = (v) => Math.round(v) + "%", W = 1100 } = {}) {
  const H = 220,
    pl = 48,
    pr = 30,
    pt = 28,
    pb = 34,
    iw = W - pl - pr,
    ih = H - pt - pb,
    n = pts.length;
  const X = (i) => pl + iw * (n < 2 ? 0.5 : i / (n - 1)),
    Y = (v) => pt + ih * (1 - (v - min) / (max - min));
  const ok = pts.map((p, i) => [p, i]).filter(([p]) => p.v != null);
  const path = ok.map(([p, i], k) => `${k ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  return `<div class="mk-scroll"><svg class="mk-svg" viewBox="0 0 ${W} ${H}" style="min-width:${W > 800 ? 640 : 0}px">${[0, 0.5, 1].map((t) => `<line x1="${pl}" x2="${W - pr}" y1="${pt + ih * t}" y2="${pt + ih * t}" class="mk-grid"/><text x="${pl - 8}" y="${pt + ih * t + 4}" class="mk-sub" style="text-anchor:end">${fmt(max - (max - min) * t)}</text>`).join("")}
  <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
  ${ok.map(([p, i]) => `<g><title>${esc(p.l)} · ${fmt(p.v)}${p.n != null ? " · " + p.n + "건" : ""}</title><circle cx="${X(i)}" cy="${Y(p.v)}" r="4" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/><text x="${X(i)}" y="${Y(p.v) - 10}" class="mk-val">${fmt(p.v)}</text></g>`).join("")}
  ${pts.map((p, i) => `<text x="${X(i)}" y="${H - 10}" class="mk-lbl">${esc(p.l)}</text>`).join("")}</svg></div>`;
}
function mkStack(pts, W = 1100) {
  const H = 210,
    pb = 34,
    pt = 16,
    mx = Math.max(...pts.map((p) => p.a + p.f), 1),
    bw = (W - 20) / pts.length;
  return `<div class="mk-scroll"><svg class="mk-svg" viewBox="0 0 ${W} ${H}" style="min-width:${W > 800 ? 640 : 0}px">${pts
    .map((p, k) => {
      const x = 10 + k * bw + bw * 0.2,
        w = bw * 0.6,
        ha = ((H - pb - pt) * p.a) / mx,
        hf = ((H - pb - pt) * p.f) / mx;
      return `<g><title>${esc(p.l)} · 낙찰 ${p.a}건 · 유찰 ${p.f}건</title><rect x="${x}" y="${H - pb - ha - hf}" width="${w}" height="${hf}" class="mk-fail" rx="3"/><rect x="${x}" y="${H - pb - ha}" width="${w}" height="${ha}" class="mk-hl" rx="3"/>
    <text x="${x + w / 2}" y="${H - pb - ha - hf - 5}" class="mk-sub">${p.a + p.f ? Math.round((p.a / (p.a + p.f)) * 100) + "%" : ""}</text><text x="${x + w / 2}" y="${H - 10}" class="mk-lbl">${esc(p.l)}</text></g>`;
    })
    .join("")}</svg></div>`;
}
/* 매각이 끝난 물건: 리얼픽 예상 낙찰가 → 실제 낙찰가 (court-done.json, 최근 30일) */
const DONE = { loaded: false, loading: false, data: null, show: 12 };
async function loadDone() {
  if (DONE.loaded || DONE.loading) return;
  DONE.loading = true;
  try {
    const r = await fetch("court-done.json", { cache: "no-cache" });
    if (r.ok) DONE.data = await r.json();
  } catch (e) {}
  DONE.loaded = true;
  DONE.loading = false;
  if (route() === "market") render();
}
function doneCaseNo(id) {
  const m = String(id).match(/^C\w+-(\d{4})0130(\d{6})-(\d+)$/);
  return m ? `${m[1]}타경${+m[2]}${+m[3] > 1 ? " (" + m[3] + ")" : ""}` : "";
}
function mkDoneHtml() {
  if (!DONE.loaded) {
    loadDone();
    return '<div class="panel mk-card wide"><p class="note">매각 결과를 불러오는 중…</p></div>';
  }
  const D = DONE.data;
  if (!D?.rows?.length) return "";
  const cats = (AUC_CATS.find((c) => c[0] === MK.cat) || [])[1];
  const R = D.rows.filter((r) => (MK.sido === "전체" || r[2] === MK.sido) && (!cats || cats.includes(r[4])));
  const place = MK.sido === "전체" ? "전국" : MK.sido;
  if (R.length < 10)
    return `<div class="panel mk-card wide"><p class="note">${esc(place)} ${esc(MK.cat === "전체" ? "" : MK.cat)} 최근 낙찰 결과가 ${R.length}건뿐이라 비교를 생략했어요.</p></div>`;
  const E = R.map((r) => ((r[9] - r[8]) / r[8]) * 100),
    A = E.map(Math.abs),
    p = (f) => Math.round((A.filter(f).length / A.length) * 100);
  const kpi = (t, v, x) => `<div class="mk-kpi"><span>${t}</span><b>${v}</b><small>${x}</small></div>`;
  const CN = {
    apt: "아파트",
    offi: "오피스텔",
    rh: "빌라",
    sh: "단독·다가구",
    land: "토지",
    nrg: "상가·업무",
    indu: "공장·창고",
    etc: "기타",
  };
  const rows = R.slice(0, DONE.show)
    .map((r, i) => {
      const e = E[i],
        a = Math.abs(e),
        cls = a <= 10 ? "rk-ok" : a <= 20 ? "" : "rk-hot";
      return `<tr><td class="num">${r[1].slice(5).replace("-", ".")}</td><td><b>${esc(doneCaseNo(r[0]))}</b><br><span class="note">${esc([r[2], r[3]].filter(Boolean).join(" "))} · ${CN[r[4]] || ""} · ${r[1].slice(5).replace("-", ".")} 매각 · 유찰 ${r[10]}회</span></td><td class="num">${wonKRW(r[6])}</td><td class="num">${wonKRW(r[9])}</td><td class="num"><b>${wonKRW(r[8])}</b></td><td class="num ${cls}">${a < 1 ? "±0%" : (e > 0 ? "+" : "−") + Math.round(a) + "%"}</td></tr>`;
    })
    .join("");
  return `<div class="mk-kpis">${kpi("최근 30일 낙찰", (MK.sido === "전체" && !cats ? D.sum.n : R.length).toLocaleString() + "건", place + (MK.cat === "전체" ? "" : " · " + MK.cat))}${kpi("실제 낙찰가와 차이", "보통 ±" + Math.round([...A].sort((a, b) => a - b)[Math.floor(A.length / 2)] * 10) / 10 + "%", "예상가와 실제 낙찰가 차이의 가운데 값")}${kpi("20% 안쪽으로 맞힘", p((x) => x <= 20) + "%", "10건 중 약 " + Math.round(p((x) => x <= 20) / 10) + "건")}</div>
  <div class="panel mk-card wide"><h3>최근 낙찰된 물건</h3><p class="note">매각 전에 리얼픽이 보여준 예상 낙찰가와 실제 낙찰가를 그대로 비교했어요. 기록을 시작하기 전(12월 15일 이전) 물건은 그 매각기일 전에 나온 결과만으로 계산한 예상가예요. 차이가 +면 예상이 실제보다 높았고, −면 낮았던 거예요.</p>
  <div class="tbl-wrap"><table class="mk-done"><thead><tr><th>매각일</th><th>물건</th><th>감정가</th><th>리얼픽 예상</th><th>실제 낙찰</th><th>차이</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${R.length > DONE.show ? `<button type="button" class="btn sm" data-donemore style="margin-top:10px">더 보기 (${(R.length - DONE.show).toLocaleString()}건 남음)</button>` : ""}</div>`;
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-donemore]")) {
    DONE.show += 20;
    render();
  }
});
function mkResultHtml() {
  if (!MKT.loaded) {
    loadMkt();
    return `<div class="panel mk-card wide mk-soon"><h3>낙찰 결과 분석</h3><p class="note">불러오는 중이에요…</p></div>`;
  }
  const s = mktSel();
  if (!s || (!s.tot.a && !s.tot.f))
    return `<div class="panel mk-card wide mk-soon"><h3>낙찰가율 · 경쟁률 추이 <span class="dday upcoming">준비 중</span></h3><p class="note">${s && mkC() && !Object.keys(MKT.data?.monthsC || {}).length ? "법원경매 매각결과를 매일 새벽 모으기 시작했어요. 며칠 쌓이면 실제 낙찰가율·낙찰률이 이 자리에 나와요." : s ? "이 조건의 낙찰 결과가 아직 없어요." : "온비드 입찰결과 데이터를 매일 새벽 모으고 있어요. 첫 수집이 끝나면 실제 낙찰가율·낙찰률·경쟁 추이가 이 자리에 나와요."}</p></div>`;
  const { per, tot, last3, recent, d } = s,
    avg = (t) => (t.rn ? t.r / t.rn : null);
  const ml = (m) => `${+m.slice(4)}월`;
  const rates = per.map(([m, t]) => ({ l: ml(m), v: t.rn >= 3 ? t.r / t.rn : null, n: t.rn }));
  const vs = rates.filter((p) => p.v != null).map((p) => p.v),
    lo = vs.length ? Math.max(0, Math.floor((Math.min(...vs) - 10) / 10) * 10) : 0,
    hi = vs.length ? Math.ceil((Math.max(...vs) + 10) / 10) * 10 : 100;
  const FBL = ["유찰 없음", "1회", "2회", "3회", "4회", "5회", "6~9회", "10회+"];
  const RBL = d.rb.map((v, i) => (i === 0 ? "30% 미만" : i === d.rb.length - 1 ? v + "% 이상" : v + "~" + d.rb[i + 1] + "%"));
  const hTot = tot.h.reduce((a, b) => a + b, 0) || 1;
  const kpi = (t, v, s2) => `<div class="mk-kpi"><span>${t}</span><b>${v}</b><small>${s2}</small></div>`;
  const comp = last3.bn ? last3.b / last3.bn : null,
    last3n = last3.a + last3.f;
  return `<div class="panel mk-card wide mk-result"><h3>실제 낙찰 결과 <span class="note" style="font-weight:600">최근 ${per.length}개월 · ${mkC() ? "법원경매 매각결과" : "온비드 입찰결과"}</span></h3>
    <div class="mk-kpis" style="margin:10px 0 0">${kpi("평균 낙찰가율", avg(last3) == null ? "-" : avg(last3).toFixed(1) + "%", "최근 3개월 · 감정가 대비")}${kpi("낙찰률", last3n ? ((last3.a / last3n) * 100).toFixed(1) + "%" : "-", `입찰 ${last3n.toLocaleString()}건 중 ${last3.a.toLocaleString()}건 낙찰`)}${mkC() ? kpi("낙찰 건수", last3.a.toLocaleString() + "건", "법원경매는 입찰자 수를 공개하지 않아요") : kpi("평균 경쟁", comp == null ? "-" : comp.toFixed(1) + "명", "낙찰 물건의 유효 입찰자 수")}${kpi("최저가 대비 낙찰가", last3.rn ? (last3.m / last3.rn).toFixed(1) + "%" : "-", "최저가보다 얼마나 더 써냈나")}</div></div>
  ${
    per.length < 3
      ? `<p class="note" style="margin:0 0 4px">월별 추이 그래프는 낙찰 결과가 3개월 이상 쌓이면 보여 드려요 (지금 ${per.length}개월).</p>`
      : `<div class="panel mk-card wide"><h3>월별 평균 낙찰가율</h3><p class="note">감정가 대비 낙찰가의 월 평균이에요. 낙찰이 3건 미만인 달은 비워 뒀어요.</p>${mkLine(rates, { min: lo, max: hi })}</div>
  <div class="panel mk-card wide"><h3>월별 낙찰 · 유찰</h3><p class="note"><span class="mk-key hl"></span>낙찰 <span class="mk-key fail"></span>유찰 · 막대 위 숫자는 낙찰률이에요.</p>${mkStack(per.map(([m, t]) => ({ l: ml(m), a: t.a, f: t.f })))}</div>`
  }
  <div class="panel mk-card"><h3>몇 번 유찰된 뒤 얼마에 팔렸나</h3><p class="note">유찰 횟수별 평균 낙찰가율 (감정가 대비)</p>${mkBars(
    tot.fr.map(([n, sum], i) => ({ l: FBL[i], v: n >= 3 ? sum / n : null, n })),
    { max: Math.max(110, ...tot.fr.map(([n, s2]) => (n >= 3 ? s2 / n : 0))) + 5, hl: (x, k) => k >= 3 },
  )}</div>
  <div class="panel mk-card"><h3>낙찰가율 분포</h3><p class="note">낙찰 물건이 감정가의 몇 %에 팔렸는지 구간별 비율</p>${mkBars(
    tot.h.map((n, i) => ({ l: RBL[i], v: (n / hTot) * 100, n })),
    { fmt: (v) => Math.round(v) + "%", W: 760, hl: (x, k) => x.v === Math.max(...tot.h.map((n) => (n / hTot) * 100)) },
  )}</div>
  ${
    recent.length
      ? `<div class="panel mk-card wide"><h3>최근 낙찰 사례</h3><p class="note">최근 날짜 순 · 지분 매각처럼 감정가의 30%도 안 되게 팔린 특수한 경우는 뺐어요.</p><div class="mk-tbl mk-rec"><div class="mk-tr mk-th"><span>개찰일</span><span>물건</span><span>감정가</span><span>낙찰가</span><span>낙찰가율</span></div>${recent
          .filter((r) => r.rate == null || r.rate >= 30)
          .sort((a, b) => String(b.d).localeCompare(String(a.d)) || (b.win || 0) - (a.win || 0))
          .slice(0, 10)
          .map(
            (r) =>
              `<div class="mk-tr"><span class="note">${esc(r.d.slice(5))}</span><span><b>${esc(r.t || [r.sgg, AUC_CATS.find((c) => c[1] && c[1].includes(r.cat))?.[0]].filter(Boolean).join(" "))}</b> <em class="note">${esc(r.sido)} · 유찰 ${r.fails || 0}회${r.n != null ? " · " + r.n + "명 입찰" : ""}</em></span><span class="num">${wonKRW(r.apsl)}</span><span class="num"><b>${wonKRW(r.win)}</b></span><span class="num">${r.rate == null ? "-" : r.rate.toFixed(1) + "%"}</span></div>`,
          )
          .join("")}</div></div>`
      : ""
  }`;
}
function viewMarket() {
  const rows = filteredMarket();
  return `<section class="block">${secHead("매물 검색", "중개사가 직접 올린 매물")}
    <form class="search" id="mkForm">
      <div class="sbox"><input id="mkQ" value="${esc(LF.q)}" placeholder="지역, 단지명, 중개사무소로 검색" autocomplete="off"><button class="btn primary" type="submit">검색</button></div>
      <select id="mkSido" aria-label="지역"><option value="전체">지역 전체</option>${SIDOS.map((s) => `<option ${s === LF.sido ? "selected" : ""}>${s}</option>`).join("")}</select>
      <select id="mkDeal" aria-label="거래 형태">${["전체", "매매", "전세", "월세"].map((s) => `<option value="${s}" ${s === LF.deal ? "selected" : ""}>${s === "전체" ? "거래 전체" : s}</option>`).join("")}</select>
    </form>
    <div class="tabs" id="mkKinds">${["전체", ...KINDS].map((k) => `<button type="button" aria-pressed="${k === LF.kind}" data-mkkind="${k}">${k}</button>`).join("")}<button type="button" aria-pressed="${LF.loss}" data-mkloss style="margin-left:auto">직전 거래가보다 싼 매물</button></div>
    ${MARKET.error ? `<div class="empty">${esc(MARKET.error)}</div>` : !MARKET.loaded ? '<div class="empty">매물을 불러오는 중입니다.</div>' : rows.length ? `<div class="rail">${rows.map(realCard).join("")}</div>` : `<div class="empty">조건에 맞는 매물이 없어요.${MARKET.items.length ? "" : " 아직 등록된 매물이 없습니다."}</div>`}
    <p class="note">모든 매물은 등록 심사를 통과한 개업공인중개사가 올립니다. 30일 동안 갱신되지 않은 매물은 자동으로 내려갑니다. "직전 거래가"는 중개사가 입력한 같은 부동산의 최근 실거래가 기준입니다.</p></section>`;
}

/* ---------- 매물 상세 ---------- */
const DETAIL = {};
function viewListingDetail(id) {
  let l = MARKET.items.find((x) => x.id === id) || DETAIL[id];
  if (!l) {
    if (sb)
      AFTER.push(async () => {
        const { data } = await sb
          .from("listings")
          .select("*, agent:agents(office_name,reg_no,ceo_name,address,phone)")
          .eq("id", id)
          .maybeSingle();
        DETAIL[id] = data || { missing: true };
        render();
      });
    return `<a class="back" href="#listings">← 매물 목록</a><div class="empty">${DETAIL[id]?.missing ? "내려갔거나 없는 매물이에요." : "매물을 불러오는 중입니다."}</div>`;
  }
  if (l.missing) return `<a class="back" href="#listings">← 매물 목록</a><div class="empty">거래가 끝났거나 내려간 매물이에요.</div>`;
  AFTER.push(() => {
    let seen = {};
    try {
      seen = JSON.parse(sessionStorage.getItem("rp-seen") || "{}");
    } catch (e) {}
    if (!seen[id] && sb) {
      sb.rpc("bump_listing_view", { p_id: id });
      seen[id] = 1;
      try {
        sessionStorage.setItem("rp-seen", JSON.stringify(seen));
      } catch (e) {}
    }
  });
  const a = l.agent || {},
    loss = lossInfo(l),
    mine = l.agent_id === uid();
  const row = (k, v) => (v === null || v === undefined || v === "" ? "" : `<dt>${k}</dt><dd>${v}</dd>`);
  const facts = [
    row("소재지", esc(l.address)),
    row(
      "종류",
      esc(l.kind) +
        " · " +
        esc(l.building_use) +
        (l.unregistered ? ' · <b style="color:var(--hot)">미등기 건물</b>' : "") +
        (l.violation ? ' · <b style="color:var(--hot)">위반건축물</b>' : ""),
    ),
    row("거래 형태", esc(l.deal_type)),
    row("가격", `<span class="num">${esc(priceText(l))}</span>`),
    row("면적", `<span class="num">${(+l.area_m2).toLocaleString()}㎡ (${pyeong(l.area_m2)}평)</span>`),
    l.land_m2 ? row("대지면적", `<span class="num">${(+l.land_m2).toLocaleString()}㎡ (${pyeong(l.land_m2)}평)</span>`) : "",
    l.kind !== "토지"
      ? row("총 층수", l.total_floors != null ? `${l.total_floors}층${l.floor_desc ? " (해당 층 " + esc(l.floor_desc) + ")" : ""}` : "")
      : "",
    row("입주 가능일", esc(l.move_in)),
    l.rooms != null || l.baths != null ? row("방·욕실", `방 ${l.rooms ?? "-"} · 욕실 ${l.baths ?? "-"}`) : "",
    row("사용승인일", l.approval_date ? `<span class="num">${esc(l.approval_date)}</span>` : ""),
    row("주차", esc(l.parking || "")),
    row("관리비", esc(l.mgmt_fee || "")),
    row("방향", esc(l.direction || "")),
  ].join("");
  const photos = (l.photos || []).map(safeUrl).filter(Boolean);
  return `<a class="back" href="#listings">← 매물 목록</a>
  <div class="dgrid"><div style="min-width:0">
    ${photos.length ? `<div class="gallery">${photos.map((p, i) => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="매물 사진 ${i + 1}" loading="lazy"></a>`).join("")}</div>` : ""}
    <div class="dhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="reg" style="font-size:12px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 7px">${esc(l.sido)} ${esc(l.sigungu)}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(l.kind)}</span>${loss ? `<span class="dday soon">직전 거래가 대비 -${loss.pct}%</span>` : ""}${l.status !== "active" ? `<span class="dday closed">${l.status === "contracted" ? "거래완료" : "비공개"}</span>` : ""}</div>
      <h1>${esc(l.title)}</h1>
      <div class="price" style="margin-bottom:14px"><b class="num" style="font-size:26px">${esc(priceText(l))}</b>${loss ? `<span class="note">직전 실거래 ${won(+l.recent_deal)}${l.recent_deal_ym ? " (" + esc(l.recent_deal_ym) + ")" : ""}</span>` : ""}</div></div>
    <div class="dsec"><h2>매물 정보</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px">${facts}</dl></div>
    ${l.description ? `<div class="dsec"><h2>상세 설명</h2><p style="white-space:pre-wrap">${esc(l.description)}</p></div>` : ""}
    <div class="dsec" id="reportBox"><h2>허위매물 신고</h2>
      ${
        !sb
          ? '<p class="note" style="font-size:14px">신고 기능은 서버 연결 후 사용할 수 있어요.</p>'
          : !AUTH.session
            ? `<p class="note" style="font-size:14px">신고하려면 <a href="#login" style="color:var(--accent);font-weight:600">로그인</a>해 주세요. 서로 다른 회원의 신고가 3건 쌓이면 확인 전까지 매물이 내려갑니다.</p>`
            : `<form id="reportForm" data-id="${l.id}" class="fgrid" style="grid-template-columns:1fr"><label class="fld"><span>사유</span><select name="reason" required>${["이미 거래됨", "가격이 다름", "매물 정보가 다름", "존재하지 않는 매물", "기타"].map((r) => `<option>${r}</option>`).join("")}</select></label><label class="fld"><span>자세한 내용 (선택)</span><textarea name="detail" maxlength="500" rows="2"></textarea></label><div><button class="btn" type="submit">신고하기</button></div></form>`
      }
    </div>
  </div>
  <aside class="side">
    <div class="panel"><div style="font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">중개사무소 ${heartBtn("listing", l.id, l.title)}</div>
      <dl class="facts" style="background:transparent;padding:0">
        <dt>명칭</dt><dd>${esc(a.office_name)}</dd><dt>대표</dt><dd>${esc(a.ceo_name)}</dd><dt>등록번호</dt><dd class="num">${esc(a.reg_no)}</dd><dt>소재지</dt><dd>${esc(a.address)}</dd><dt>연락처</dt><dd class="num">${esc(a.phone)}</dd></dl>
      <div class="copy" style="margin-top:12px"><code>${esc(a.phone)}</code><button class="btn" type="button" data-copy="${esc(a.phone)}">번호 복사</button></div></div>
    <div class="panel note" style="font-size:13px">최근 확인 <span class="num">${kst(l.refreshed_at)}</span> · 조회 <span class="num">${(l.views || 0).toLocaleString()}</span><br>${mine ? `<a href="#edit-${l.id}" style="color:var(--accent);font-weight:700">내 매물 수정</a>` : "계약 전 등기부등본과 건축물대장을 꼭 확인하세요."}</div>
  </aside></div>`;
}

/* ---------- 로그인·가입 ---------- */
function notConnected() {
  return `<div class="formcard"><h1>서버 연결 준비 중</h1><p class="note">회원가입과 매물 등록은 서버(Supabase)가 연결되면 바로 열립니다. 관리자는 config.js에 연결 정보를 넣어주세요.</p></div>`;
}

/* ---------- 중개사 센터 ---------- */
const ST_AGENT = {
  pending: ["심사 중", "upcoming"],
  approved: ["승인됨", "open"],
  rejected: ["반려됨", "soon"],
  suspended: ["이용 정지", "closed"],
};
function agentFormHtml(a) {
  const v = (k) => esc(a?.[k] || "");
  return `<form id="agentForm" data-keep class="fgrid">
    <label class="fld"><span>중개사무소 명칭 *</span><input name="office_name" value="${v("office_name")}" required maxlength="60" placeholder="등록증에 적힌 이름 그대로"></label>
    <label class="fld"><span>중개사무소 등록번호 *</span><input name="reg_no" value="${v("reg_no")}" required maxlength="40" placeholder="예: 27260-2019-00012"></label>
    <label class="fld"><span>개업공인중개사 성명 *</span><input name="ceo_name" value="${v("ceo_name")}" required maxlength="30" placeholder="법인은 대표자, 분사무소는 책임자"></label>
    <label class="fld"><span>사무소 연락처 *</span><input name="phone" value="${v("phone")}" required maxlength="20" placeholder="등록관청에 신고한 번호"></label>
    <label class="fld wide"><span>사무소 소재지 *</span><input name="address" value="${v("address")}" required maxlength="200" placeholder="등록증에 적힌 주소"></label>
    <label class="fld wide"><span>중개사무소 등록증 사본 ${a?.license_path ? "(새로 올릴 때만 선택)" : "*"}</span><input name="license" type="file" accept="image/*,application/pdf" ${a?.license_path ? "" : "required"}><small>사진 또는 PDF, 5MB 이하. 관리자만 볼 수 있어요.</small></label>
    <label class="chk wide"><input type="checkbox" required> 입력한 정보가 등록증과 같고, 의뢰받은 매물만 사실대로 올리겠습니다.</label>
    <p class="formmsg wide" id="agentMsg" role="status"></p>
    <div class="wide"><button class="btn primary" type="submit">${a ? "수정해서 다시 제출" : "승인 신청하기"}</button>${a ? '<small class="note" style="margin-left:8px">정보를 바꾸면 다시 심사를 받아요.</small>' : ""}</div>
  </form>`;
}
function viewAgent() {
  if (!sb) return notConnected();
  if (!AUTH.ready) return '<div class="empty">불러오는 중입니다.</div>';
  if (!AUTH.session)
    return `<div class="formcard"><h1>중개사 센터</h1><p class="note">매물을 올리려면 로그인해 주세요.</p><a class="btn primary" href="#login">로그인</a> <a class="btn" href="#signup">회원가입</a></div>`;
  const a = AUTH.agent;
  if (!a)
    return `<div class="formcard wide"><h1>중개사무소 정보 제출</h1><p class="note">관리자가 등록증을 확인한 뒤 승인하면 매물을 올릴 수 있어요. 보통 1~2일 걸립니다.</p>${agentFormHtml(null)}</div>`;
  const [label, cls] = ST_AGENT[a.status] || ["-", "closed"];
  if (a.status !== "approved")
    return `<div class="formcard wide"><h1>중개사 센터</h1>
    <div class="statusbar"><span class="dday ${cls}">${label}</span><b>${esc(a.office_name)}</b><span class="note">${a.status === "pending" ? "등록증을 확인하고 있어요. 승인되면 매물 등록이 열립니다." : a.status === "rejected" ? "아래 사유를 확인하고 정보를 고쳐 다시 제출해 주세요." : "관리자에게 문의해 주세요."}</span></div>
    ${a.admin_note ? `<div class="dsec" style="margin-top:12px"><h2>관리자 메모</h2><p>${esc(a.admin_note)}</p></div>` : ""}
    ${a.status !== "suspended" ? `<h2 style="font-size:16px;margin:20px 0 10px">제출한 정보</h2>${agentFormHtml(a)}` : ""}</div>`;
  AFTER.push(loadMyListings);
  return `<section class="block"><div class="sec-head"><div><div class="eyebrow">중개사 센터 · <span class="dday open" style="padding:1px 6px">승인됨</span></div><h2>${esc(a.office_name)}</h2></div><a class="btn primary" href="#listing-new">+ 매물 등록</a></div>
    <div class="panel" id="myListings"><div class="note">내 매물을 불러오는 중입니다.</div></div>
    <p class="note">공개 매물은 30일마다 "거래 가능 확인"을 눌러야 계속 보입니다. 계약이 끝난 매물은 바로 "거래완료"로 바꿔주세요. 거래된 매물을 계속 광고하면 공인중개사법상 부당 광고가 될 수 있어요.</p>
    <details class="panel" style="margin-top:12px"><summary style="font-weight:700;cursor:pointer">중개사무소 정보 수정</summary><div style="margin-top:12px">${agentFormHtml(a)}</div></details></section>`;
}
async function loadMyListings() {
  const box = $("#myListings");
  if (!box) return;
  const { data, error } = await sb.from("listings").select("*").eq("agent_id", uid()).order("created_at", { ascending: false });
  if (error) {
    box.innerHTML = `<div class="empty">${esc(errMsg(error))}</div>`;
    return;
  }
  if (!data.length) {
    box.innerHTML = '<div class="empty">아직 올린 매물이 없어요. 오른쪽 위 "매물 등록"으로 첫 매물을 올려보세요.</div>';
    return;
  }
  box.innerHTML = `<div class="tablewrap"><table class="mtable"><thead><tr><th>매물</th><th>가격</th><th>상태</th><th>최근 확인</th><th class="r">조회</th><th>관리</th></tr></thead><tbody>${data
    .map((l) => {
      const st =
        l.status === "contracted"
          ? ["거래완료", "closed"]
          : l.status === "hidden"
            ? ["비공개", "soon"]
            : fresh(l)
              ? ["공개 중", "open"]
              : ["기간 만료", "upcoming"];
      return `<tr><td><a href="#l-${l.id}" style="font-weight:600">${esc(l.title)}</a><div class="note">${esc(l.kind)} · ${esc(l.sigungu)}${l.status === "hidden" && l.hidden_reason ? " · " + esc(l.hidden_reason) : ""}</div></td>
      <td class="num">${esc(priceText(l))}</td><td><span class="dday ${st[1]}">${st[0]}</span></td><td class="num">${ago(l.refreshed_at)}</td><td class="num r">${l.views}</td>
      <td><div class="acts">${l.status === "active" ? `<button class="btn sm" type="button" data-lact="refresh" data-id="${l.id}">거래 가능 확인</button><button class="btn sm" type="button" data-lact="contract" data-id="${l.id}">거래완료</button>` : ""}${l.status === "contracted" ? `<button class="btn sm" type="button" data-lact="reopen" data-id="${l.id}">다시 공개</button>` : ""}<a class="btn sm" href="#edit-${l.id}">수정</a><button class="btn sm" type="button" data-lact="delete" data-id="${l.id}">삭제</button></div></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}

/* ---------- 매물 등록·수정 폼 ---------- */
let FORM_PHOTOS = [];
function viewListingForm(id) {
  if (!sb) return notConnected();
  if (!AUTH.ready) return '<div class="empty">불러오는 중입니다.</div>';
  if (!AUTH.session || !isApproved())
    return `<div class="formcard"><h1>매물 등록</h1><p class="note">승인된 중개사만 매물을 올릴 수 있어요.</p><a class="btn primary" href="#agent">중개사 센터로</a></div>`;
  if (id && !DETAIL["edit-" + id]) {
    AFTER.push(async () => {
      const { data } = await sb.from("listings").select("*").eq("id", id).eq("agent_id", uid()).maybeSingle();
      DETAIL["edit-" + id] = data || { missing: true };
      FORM_PHOTOS = [...(data?.photos || [])];
      render();
    });
    return '<div class="empty">매물을 불러오는 중입니다.</div>';
  }
  const l = id ? DETAIL["edit-" + id] : null;
  if (l?.missing) return '<div class="empty">수정할 수 없는 매물이에요.</div>';
  if (!id) FORM_PHOTOS = [];
  const v = (k) => esc(l?.[k] ?? ""),
    sel = (k, val) => (l?.[k] === val ? "selected" : "");
  const land = l?.kind === "토지";
  AFTER.push(syncFormKind);
  return `<a class="back" href="#agent">← 중개사 센터</a><div class="formcard wide"><h1>${id ? "매물 수정" : "매물 등록"}</h1>
  <p class="note">* 표시는 공인중개사법상 인터넷 광고에 꼭 적어야 하는 항목이에요. 중개사무소 정보(명칭·소재지·연락처·등록번호·성명)는 자동으로 붙습니다.</p>
  <form id="listingForm" data-keep data-id="${id || ""}" class="fgrid" novalidate>
    <label class="fld wide"><span>매물 제목 *</span><input name="title" value="${v("title")}" required minlength="4" maxlength="80" placeholder="예: 범어역 도보 5분 1층 코너 상가"></label>
    <label class="fld"><span>종류 *</span><select name="kind" id="fKind" required>${KINDS.map((k) => `<option ${sel("kind", k)}>${k}</option>`).join("")}</select></label>
    <label class="fld"><span>건축법상 용도 * <small>(토지는 지목)</small></span><input name="building_use" value="${v("building_use")}" required maxlength="40" list="usesList" placeholder="예: 제1종근린생활시설"><datalist id="usesList">${USES.map((u) => `<option value="${u}">`).join("")}</datalist></label>
    <label class="fld"><span>거래 형태 *</span><select name="deal_type" id="fDeal" required>${["매매", "전세", "월세"].map((k) => `<option ${sel("deal_type", k)}>${k}</option>`).join("")}</select></label>
    <label class="fld"><span id="fPriceLbl">매매가 (만원) *</span><input name="price" type="number" min="0" step="1" value="${v("price")}" required inputmode="numeric" placeholder="예: 52000 (5억 2천)"></label>
    <label class="fld" id="fRentWrap"><span>월세 (만원) *</span><input name="monthly_rent" type="number" min="0" step="1" value="${v("monthly_rent")}" inputmode="numeric"></label>
    <label class="fld"><span>시·도 *</span><select name="sido" required>${SIDOS.map((s) => `<option ${l ? sel("sido", s) : s === "대구" ? "selected" : ""}>${s}</option>`).join("")}</select></label>
    <label class="fld"><span>시·군·구 *</span><input name="sigungu" value="${v("sigungu")}" required maxlength="20" placeholder="예: 수성구"></label>
    <label class="fld wide"><span>소재지 *</span><input name="address" value="${v("address")}" required minlength="4" maxlength="200" placeholder="예: 대구 수성구 범어동 123-4 (공동주택은 동·층 대신 저·중·고층 표기 가능)"></label>
    <label class="fld"><span>면적 ㎡ * <small>(전용 또는 연면적)</small></span><input name="area_m2" type="number" min="0.01" step="0.01" value="${v("area_m2")}" required></label>
    <label class="fld"><span>대지면적 ㎡</span><input name="land_m2" type="number" min="0.01" step="0.01" value="${v("land_m2")}"></label>
    <label class="fld"><span>입주 가능일 *</span><input name="move_in" value="${v("move_in") || "즉시입주"}" required maxlength="20" placeholder="즉시입주 또는 2026-12-01"></label>
    <fieldset class="wide fgrid sub" id="fBuilding"><legend>건축물 정보 <small>(토지는 비워두세요)</small></legend>
      <label class="fld"><span>총 층수 *</span><input name="total_floors" type="number" min="0" max="200" value="${v("total_floors")}" data-bld></label>
      <label class="fld"><span>해당 층</span><input name="floor_desc" value="${v("floor_desc")}" maxlength="20" placeholder="예: 1층, 중층"></label>
      <label class="fld"><span>사용승인일 * <small>(건축물대장)</small></span><input name="approval_date" type="date" value="${v("approval_date")}" data-bld></label>
      <label class="fld"><span>방향 *</span><input name="direction" value="${v("direction")}" maxlength="30" placeholder="주거용: 거실 기준 / 그 외: 주출입구 기준" data-bld></label>
      <label class="fld"><span>주차 *</span><input name="parking" value="${v("parking")}" maxlength="30" placeholder="예: 총 4대, 세대당 1대" data-bld></label>
      <label class="fld"><span>관리비</span><input name="mgmt_fee" value="${v("mgmt_fee")}" maxlength="120" placeholder="예: 월 12만원 (공용관리비 8, 수도 4)"></label>
      <label class="fld"><span>방 수</span><input name="rooms" type="number" min="0" max="99" value="${v("rooms")}"></label>
      <label class="fld"><span>욕실 수</span><input name="baths" type="number" min="0" max="99" value="${v("baths")}"></label>
      <label class="chk"><input type="checkbox" name="unregistered" ${l?.unregistered ? "checked" : ""}> 미등기 건물</label>
      <label class="chk"><input type="checkbox" name="violation" ${l?.violation ? "checked" : ""}> 위반건축물</label>
    </fieldset>
    <fieldset class="wide fgrid sub"><legend>직전 실거래가 <small>(선택 · 같은 부동산의 최근 매매가. 입력하면 "직전 거래가 대비" 표시)</small></legend>
      <label class="fld"><span>직전 매매가 (만원)</span><input name="recent_deal" type="number" min="0" value="${v("recent_deal")}"></label>
      <label class="fld"><span>거래 연월</span><input name="recent_deal_ym" type="month" value="${v("recent_deal_ym")}"></label>
    </fieldset>
    <label class="fld wide"><span>상세 설명</span><textarea name="description" rows="6" maxlength="3000" placeholder="임차 현황, 수익률, 주변 환경 등">${v("description")}</textarea></label>
    <div class="fld wide"><span>사진 (최대 10장, 첫 장이 대표)</span>
      <div class="thumbs" id="fThumbs">${FORM_PHOTOS.map((p, i) => `<div class="th"><img src="${esc(safeUrl(p))}" alt=""><button type="button" class="icon" data-rmphoto="${i}" aria-label="사진 빼기">✕</button></div>`).join("")}</div>
      <input name="photos" id="fPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></div>
    <p class="formmsg wide" id="listingMsg" role="status"></p>
    <div class="wide" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="submit">${id ? "저장하기" : "매물 올리기"}</button><a class="btn" href="#agent">취소</a></div>
  </form></div>`;
}
function syncFormKind() {
  const f = $("#listingForm");
  if (!f) return;
  const land = f.kind.value === "토지",
    rent = f.deal_type.value === "월세";
  $("#fBuilding").hidden = land;
  f.querySelectorAll("[data-bld]").forEach((i) => (i.required = !land));
  $("#fRentWrap").hidden = !rent;
  f.monthly_rent.required = rent;
  $("#fPriceLbl").textContent = (f.deal_type.value === "매매" ? "매매가" : "보증금") + " (만원) *";
}
async function shrinkImage(file) {
  if (file.size < 1.5e6) return file;
  try {
    const bmp = await createImageBitmap(file),
      s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((b) => r(b || file), "image/jpeg", 0.85));
  } catch (e) {
    return file;
  }
}
/* 매물 입력값 검사: 서버(DB) 규칙과 같은 기준으로 먼저 확인해서 틀린 칸을 빨갛게 표시한다 */
function clearFieldErrors(f) {
  f.querySelectorAll(".fld.err").forEach((x) => x.classList.remove("err"));
  f.querySelectorAll("fieldset.sub.err").forEach((x) => x.classList.remove("err"));
  f.querySelectorAll(".ferr").forEach((x) => x.remove());
}
function markField(f, name, text) {
  const el = f.elements[name];
  if (!el) return null;
  const box = el.closest(".fld");
  if (!box) return el;
  if (!box.classList.contains("err")) {
    box.classList.add("err");
    const s = document.createElement("small");
    s.className = "ferr";
    s.textContent = text;
    box.appendChild(s);
  }
  el.closest("fieldset.sub")?.classList.add("err");
  return el;
}
function showFieldErrors(f, errs) {
  clearFieldErrors(f);
  const els = errs.map(([n, t]) => markField(f, n, t)).filter(Boolean);
  const msg = f.querySelector(".formmsg");
  if (msg) msg.textContent = errs.length ? `빨간색으로 표시된 ${errs.length}개 항목을 확인해 주세요.` : "";
  const first = els[0];
  if (first) {
    const fs = first.closest("fieldset.sub");
    if (fs && fs.hidden) fs.hidden = false;
    first.closest(".fld").scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      try {
        first.focus({ preventScroll: true });
      } catch (_) {}
    }, 350);
  }
}
function validateListing(f) {
  const E = [],
    val = (n) => (f.elements[n]?.value ?? "").trim(),
    len = (n) => [...val(n)].length;
  const bad = (n) => f.elements[n]?.validity?.badInput;
  const numChk = (n, { req, min, max, int, label }) => {
    if (bad(n)) return E.push([n, "숫자만 입력해 주세요."]);
    const s = val(n);
    if (s === "") {
      if (req)
        E.push([
          n,
          `필수 항목이에요. ${label}을 입력해 주세요.`.replace(
            /([가-힣])을 /,
            (m, c) => c + ((c.charCodeAt(0) - 0xac00) % 28 ? "을 " : "를 "),
          ),
        ]);
      return;
    }
    const x = Number(s);
    if (!isFinite(x)) return E.push([n, "숫자만 입력해 주세요."]);
    if (int && !Number.isInteger(x)) return E.push([n, "소수점 없이 정수로 입력해 주세요."]);
    if (min != null && x < min) return E.push([n, min === 0.01 ? "0보다 큰 값을 입력해 주세요." : `${min} 이상으로 입력해 주세요.`]);
    if (max != null && x > max) return E.push([n, `${max} 이하로 입력해 주세요.`]);
  };
  const txtChk = (n, { req, min = 0, max, label }) => {
    const k = len(n);
    if (!k) {
      if (req)
        E.push([
          n,
          `필수 항목이에요. ${label}을 입력해 주세요.`.replace(
            /([가-힣])을 /,
            (m, c) => c + ((c.charCodeAt(0) - 0xac00) % 28 ? "을 " : "를 "),
          ),
        ]);
      return;
    }
    if (k < min) E.push([n, `${min}자 이상 입력해 주세요. (지금 ${k}자)`]);
    else if (max && k > max) E.push([n, `${max}자 이하로 줄여 주세요. (지금 ${k}자)`]);
  };
  const land = f.kind.value === "토지",
    rent = f.deal_type.value === "월세";
  txtChk("title", { req: 1, min: 4, max: 80, label: "매물 제목" });
  txtChk("building_use", { req: 1, min: 2, max: 40, label: land ? "지목" : "건축법상 용도" });
  numChk("price", { req: 1, min: 0, int: 1, label: f.deal_type.value === "매매" ? "매매가" : "보증금" });
  if (rent) numChk("monthly_rent", { req: 1, min: 0, int: 1, label: "월세" });
  txtChk("sigungu", { req: 1, min: 1, max: 20, label: "시·군·구" });
  txtChk("address", { req: 1, min: 4, max: 200, label: "소재지" });
  numChk("area_m2", { req: 1, min: 0.01, max: 99999999, label: "면적" });
  numChk("land_m2", { min: 0.01, max: 99999999, label: "대지면적" });
  txtChk("move_in", { req: 1, min: 2, max: 20, label: "입주 가능일" });
  if (!land) {
    numChk("total_floors", { req: 1, min: 0, max: 200, int: 1, label: "총 층수" });
    txtChk("floor_desc", { max: 20, label: "해당 층" });
    if (bad("approval_date") || !/^\d{4}-\d{2}-\d{2}$/.test(val("approval_date")))
      E.push(["approval_date", val("approval_date") ? "날짜 형식이 맞지 않아요." : "사용승인일을 선택해 주세요."]);
    txtChk("direction", { req: 1, min: 1, max: 30, label: "방향" });
    txtChk("parking", { req: 1, min: 1, max: 30, label: "주차" });
    txtChk("mgmt_fee", { max: 120, label: "관리비" });
    numChk("rooms", { min: 0, max: 99, int: 1, label: "방 수" });
    numChk("baths", { min: 0, max: 99, int: 1, label: "욕실 수" });
  }
  numChk("recent_deal", { min: 0, int: 1, label: "직전 매매가" });
  const ym = val("recent_deal_ym");
  if (ym && !/^\d{4}-\d{2}$/.test(ym)) E.push(["recent_deal_ym", "2026-03 처럼 연-월로 입력해 주세요."]);
  if (val("recent_deal") && !ym) E.push(["recent_deal_ym", "직전 매매가를 넣었다면 거래 연월도 골라 주세요."]);
  txtChk("description", { max: 3000, label: "상세 설명" });
  return E;
}
/* 서버가 거절한 경우에도 어느 칸인지 찾아 표시 */
function dbErrorFields(e, f) {
  const m = String(e?.message || "") + " " + String(e?.details || "");
  if (/price_required/.test(m))
    return f.deal_type.value === "월세"
      ? [
          ["price", "보증금을 확인해 주세요."],
          ["monthly_rent", "월세를 확인해 주세요."],
        ]
      : [["price", "가격을 확인해 주세요."]];
  if (/building_fields/.test(m))
    return [
      ["total_floors", "총 층수를 확인해 주세요."],
      ["approval_date", "사용승인일을 확인해 주세요."],
      ["direction", "방향을 확인해 주세요."],
      ["parking", "주차를 확인해 주세요."],
    ].filter(([n]) => !(f.elements[n]?.value || "").trim());
  const c = m.match(/listings_([a-z_0-9]+?)_check/);
  if (c && f.elements[c[1]]) return [[c[1], "입력 범위를 벗어났어요. 값을 확인해 주세요."]];
  const nn = m.match(/null value in column "([a-z_0-9]+)"/);
  if (nn && f.elements[nn[1]]) return [[nn[1], "필수 항목이에요. 입력해 주세요."]];
  return [];
}
document.addEventListener("input", (e) => {
  const box = e.target.closest?.("form .fld.err");
  if (box) {
    box.classList.remove("err");
    box.querySelector(".ferr")?.remove();
    const fs = box.closest("fieldset.sub");
    if (fs && !fs.querySelector(".fld.err")) fs.classList.remove("err");
  }
});
document.addEventListener("change", (e) => {
  if (e.target.closest?.("#listingForm") && e.target.type === "date") {
    const box = e.target.closest(".fld.err");
    if (box) {
      box.classList.remove("err");
      box.querySelector(".ferr")?.remove();
    }
  }
});

async function geocodeAddr(full, alt) {
  if (!(await ensureKakao()) || !kakao.maps.services) return null;
  const g = new kakao.maps.services.Geocoder();
  const one = (q) =>
    new Promise((res) => {
      try {
        g.addressSearch(q, (r, st) =>
          res(st === kakao.maps.services.Status.OK && r[0] ? [+(+r[0].y).toFixed(6), +(+r[0].x).toFixed(6)] : null),
        );
      } catch (e) {
        res(null);
      }
    });
  return (await one(full)) || (alt && alt !== full ? await one(alt) : null);
}
async function submitListing(f) {
  const errs = validateListing(f);
  if (errs.length) {
    showFieldErrors(f, errs);
    return;
  }
  clearFieldErrors(f);
  const msg = $("#listingMsg"),
    btn = f.querySelector("[type=submit]");
  btn.disabled = true;
  msg.textContent = "저장하는 중…";
  try {
    const fd = new FormData(f),
      num = (k) => (fd.get(k) === "" || fd.get(k) === null ? null : Number(fd.get(k))),
      txt = (k) => (fd.get(k) || "").toString().trim() || null;
    const land = fd.get("kind") === "토지";
    const files = [...f.photos.files].slice(0, Math.max(0, 10 - FORM_PHOTOS.length));
    const urls = [];
    for (const [i, file] of files.entries()) {
      msg.textContent = `사진 올리는 중… (${i + 1}/${files.length})`;
      const blob = await shrinkImage(file),
        ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${uid()}/${Date.now()}-${i}.${ext}`;
      const up = await sb.storage.from("listing-photos").upload(path, blob, { contentType: blob.type || "image/jpeg" });
      if (up.error) throw up.error;
      urls.push(sb.storage.from("listing-photos").getPublicUrl(path).data.publicUrl);
    }
    const row = {
      title: txt("title"),
      kind: fd.get("kind"),
      building_use: txt("building_use"),
      deal_type: fd.get("deal_type"),
      price: num("price"),
      monthly_rent: fd.get("deal_type") === "월세" ? num("monthly_rent") : null,
      sido: fd.get("sido"),
      sigungu: txt("sigungu"),
      address: txt("address"),
      area_m2: num("area_m2"),
      land_m2: num("land_m2"),
      move_in: txt("move_in"),
      total_floors: land ? null : num("total_floors"),
      floor_desc: land ? null : txt("floor_desc"),
      approval_date: land ? null : txt("approval_date"),
      direction: land ? null : txt("direction"),
      parking: land ? null : txt("parking"),
      mgmt_fee: land ? null : txt("mgmt_fee"),
      rooms: land ? null : num("rooms"),
      baths: land ? null : num("baths"),
      unregistered: !land && fd.get("unregistered") === "on",
      violation: !land && fd.get("violation") === "on",
      recent_deal: num("recent_deal"),
      recent_deal_ym: txt("recent_deal_ym"),
      description: txt("description"),
      photos: [...FORM_PHOTOS, ...urls].filter(safeUrl).slice(0, 10),
    };
    // 지도 표시용 좌표 (카카오 지도 키가 있을 때만)
    msg.textContent = "위치를 찾는 중…";
    const xy = await geocodeAddr(`${row.sido} ${row.sigungu || ""} ${row.address || ""}`.replace(/\s+/g, " "), row.address);
    if (xy) {
      row.lat = xy[0];
      row.lng = xy[1];
    }
    const id = f.dataset.id;
    const save = (r) => (id ? sb.from("listings").update(r).eq("id", id) : sb.from("listings").insert(r));
    let res = await save(row);
    if (res.error && xy && /lat|lng/.test(res.error.message || "")) {
      delete row.lat;
      delete row.lng;
      res = await save(row);
    } // 좌표 칸을 아직 안 만든 경우
    if (res.error) throw res.error;
    delete DETAIL["edit-" + id];
    if (id) delete DETAIL[id];
    FORM_PHOTOS = [];
    toast(id ? "저장했어요" : "매물을 올렸어요");
    loadMarket();
    location.hash = "#agent";
  } catch (e) {
    btn.disabled = false;
    const fe = dbErrorFields(e, f);
    if (fe.length) {
      showFieldErrors(f, fe);
      return;
    }
    // 칸을 특정할 수 없는 오류는 원인 문장을 그대로 함께 보여준다 (문의할 때 그대로 전달하면 됨)
    const raw = String(e?.message || e || "");
    msg.innerHTML =
      esc(errMsg(e)) + (raw && !errMsg(e).includes(raw) ? `<br><small style="color:var(--muted)">오류 내용: ${esc(raw)}</small>` : "");
  }
}

/* ---------- 관리자 ---------- */
/* 관리자: 수집 상태 — GitHub 자동 작업(Actions)의 최근 실행, 자료 파일이 마지막으로 바뀐 때, 열려 있는 자동 알림(이슈)을 모아 본다.
   공개 저장소라 로그인 없이 GitHub API로 읽는다(한 번 열 때 약 10번 호출, 시간당 60번 한도). 저장소를 비공개로 돌리면 서버 함수로 옮겨야 함. */
const OPS_REPO = "unionone8868-cyber/realpick";
const OPS_JOBS = [
  ["court-update.yml", "법원경매 물건 수집", "매일 05:07 · 실패하면 14:07에 한 번 더"],
  ["court-results.yml", "낙찰 결과 수집", "매일 20:17"],
  ["update-data.yml", "공고·공매·금리 갱신", "매일 06:47"],
  ["court-blur.yml", "사진 가림 처리", "하루 6번"],
  ["health.yml", "상태 점검", "매일 11:23 · 21:53"],
];
const OPS_FILES = [
  ["court-auctions.json", "법원경매 물건", 30],
  ["court-results.json", "낙찰 결과", 30],
  ["auctions.json", "공매 물건", 30],
];
async function loadAdminOps(box) {
  const gh = (u) =>
    fetch("https://api.github.com/repos/" + OPS_REPO + u, { headers: { Accept: "application/vnd.github+json" } }).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error("GitHub " + r.status)),
    );
  const ago = (t) => {
    const h = (Date.now() - Date.parse(t)) / 36e5;
    return h < 1 ? Math.max(1, Math.round(h * 60)) + "분 전" : h < 48 ? Math.round(h) + "시간 전" : Math.round(h / 24) + "일 전";
  };
  const when = (t) => (t ? `${fmtTime(t)} <span class="note">(${ago(t)})</span>` : '<span class="note">기록 없음</span>');
  const tag = (ok, txt) => `<span class="dday ${ok ? "open" : "soon"}">${txt}</span>`;
  try {
    const [jobs, files, issues] = await Promise.all([
      Promise.all(OPS_JOBS.map(([f]) => gh(`/actions/workflows/${f}/runs?per_page=10`).catch(() => null))),
      Promise.all(OPS_FILES.map(([f]) => gh(`/commits?path=${f}&per_page=1`).catch(() => null))),
      gh("/issues?labels=" + encodeURIComponent("자동알림") + "&state=open&per_page=20").catch(() => []),
    ]);
    const fileRows = OPS_FILES.map(([f, name, lim], i) => {
      const t = files[i]?.[0]?.commit?.committer?.date;
      const ok = t && (Date.now() - Date.parse(t)) / 36e5 <= lim;
      return `<tr><td><b>${name}</b><div class="note">${f}</div></td><td>${when(t)}</td><td>${t ? tag(ok, ok ? "정상" : "늦음") : tag(false, "확인 불가")}</td></tr>`;
    }).join("");
    const jobRows = OPS_JOBS.map(([f, name, sch], i) => {
      const runs = jobs[i]?.workflow_runs || [];
      const cur = runs.find((r) => r.status !== "completed");
      const last = runs.find((r) => r.status === "completed");
      const okRun = runs.find((r) => r.conclusion === "success");
      const st = cur
        ? tag(true, "도는 중")
        : !last
          ? tag(false, "확인 불가")
          : last.conclusion === "success"
            ? tag(true, "성공")
            : tag(false, last.conclusion === "failure" ? "실패" : esc(last.conclusion || "?"));
      return `<tr><td><b>${name}</b><div class="note">${sch}</div></td><td>${st} ${cur || last ? `<a class="note" href="${esc((cur || last).html_url)}" target="_blank" rel="noopener">${cur ? fmtTime(cur.run_started_at || cur.created_at) + " 시작" : fmtTime(last.updated_at)}</a>` : ""}</td><td>${okRun ? when(okRun.updated_at) : '<span class="note">최근 10번 중 없음</span>'}</td></tr>`;
    }).join("");
    const iss = (issues || [])
      .map((x) => {
        const body = String(x.body || "");
        const bad = (body.match(/^✗.*$/gm) || [])
          .slice(0, 4)
          .map((l) => `<div>${esc(l)}</div>`)
          .join("");
        return `<div class="panel" style="margin:8px 0;padding:12px 14px;border-color:#F0C9B8"><b>${esc(x.title.replace(/^⚠\s*/, ""))}</b> <span class="note">${fmtTime(x.created_at)}부터 · 댓글 ${x.comments}</span>
        ${bad ? `<div class="note" style="margin-top:6px">처음 알림 내용:${bad}</div>` : ""}<a class="note" href="${esc(x.html_url)}" target="_blank" rel="noopener">자세히 보기</a></div>`;
      })
      .join("");
    box.innerHTML = `<h2 style="margin-top:0">자료가 마지막으로 바뀐 때</h2>
      <div class="tablewrap"><table class="mtable"><thead><tr><th>자료</th><th>마지막 갱신</th><th>상태</th></tr></thead><tbody>${fileRows}</tbody></table></div>
      <h2>열려 있는 알림 ${issues?.length ? `<span class="dday soon">${issues.length}</span>` : ""}</h2>
      ${iss || '<p class="note">열려 있는 알림이 없어요. 문제가 생기면 여기와 GitHub 이슈에 함께 올라와요.</p>'}
      <h2>자동 작업</h2>
      <div class="tablewrap"><table class="mtable"><thead><tr><th>작업</th><th>최근 실행</th><th>마지막 성공</th></tr></thead><tbody>${jobRows}</tbody></table></div>
      <p class="note">법원 사이트가 차단 신호를 보내면 수집은 스스로 멈추고, 받은 자료가 지난번의 85%보다 적으면 저장하지 않아요. 그동안 사이트는 마지막 자료를 그대로 보여 줘요.
      · 14:07 재시도 자리는 할 일이 없으면 건너뛰어도 '성공'으로 남아요. 수집이 제대로 됐는지는 위 '자료가 마지막으로 바뀐 때'로 보세요.</p>`;
  } catch (e) {
    box.innerHTML = `<p class="note">GitHub에서 상태를 못 읽었어요 (${esc(e.message)}). 잠시 뒤 다시 열어 주세요.</p>`;
  }
}
let ADMIN_TAB = "agents";
function viewAdmin() {
  if (!sb) return notConnected();
  if (!AUTH.ready) return '<div class="empty">불러오는 중입니다.</div>';
  if (!isAdmin()) return '<div class="empty">관리자만 볼 수 있어요.</div>';
  AFTER.push(loadAdmin);
  return `<h1 style="font-size:26px;font-weight:800;margin-bottom:14px">관리자</h1>
  <nav class="subnav">${[
    ["agents", "중개사 심사"],
    ["members", "회원"],
    ["reports", "허위매물 신고"],
    ["hidden", "비공개 매물"],
    ["community", "커뮤니티 신고"],
    ["tickets", "1:1 문의"],
    ["ops", "수집 상태"],
  ]
    .map(([k, t]) => `<a href="#admin" data-atab="${k}" ${ADMIN_TAB === k ? 'aria-current="page"' : ""}>${t}</a>`)
    .join("")}</nav>
  <div class="panel" id="adminBox"><div class="note">불러오는 중입니다.</div></div>`;
}
async function loadAdmin() {
  const box = $("#adminBox");
  if (!box) return;
  if (ADMIN_TAB === "members") {
    await loadAdminMembers(box);
    return;
  }
  if (ADMIN_TAB === "community") {
    await loadAdminCommunity(box);
    return;
  }
  if (ADMIN_TAB === "tickets") {
    await loadAdminTickets(box);
    return;
  }
  if (ADMIN_TAB === "ops") {
    await loadAdminOps(box);
    return;
  }
  if (ADMIN_TAB === "agents") {
    const { data, error } = await sb.rpc("admin_agents");
    if (error) {
      box.innerHTML = esc(errMsg(error));
      return;
    }
    const order = { pending: 0, rejected: 1, approved: 2, suspended: 3 };
    data.sort((a, b) => order[a.status] - order[b.status]);
    box.innerHTML = data.length
      ? `<div class="tablewrap"><table class="mtable"><thead><tr><th>중개사무소</th><th>등록번호 · 연락처</th><th>상태</th><th>처리</th></tr></thead><tbody>${data
          .map((a) => {
            const [lb, cl] = ST_AGENT[a.status];
            return `<tr>
      <td><b>${esc(a.office_name)}</b><div class="note">${esc(a.ceo_name)} · ${esc(a.address)}</div><div class="note">신청 ${kst(a.created_at)}</div></td>
      <td class="num">${esc(a.reg_no)}<div class="note">${esc(a.phone)}</div></td>
      <td><span class="dday ${cl}">${lb}</span>${a.admin_note ? `<div class="note">${esc(a.admin_note)}</div>` : ""}</td>
      <td><div class="acts">${a.license_path ? `<button class="btn sm" type="button" data-lic="${esc(a.license_path)}">등록증 보기</button>` : ""}
        ${a.status !== "approved" ? `<button class="btn sm primary" type="button" data-aact="approved" data-id="${a.id}">승인</button>` : ""}
        ${a.status !== "rejected" && a.status !== "approved" ? `<button class="btn sm" type="button" data-aact="rejected" data-id="${a.id}">반려</button>` : ""}
        ${a.status === "approved" && !a.is_admin ? `<button class="btn sm" type="button" data-aact="suspended" data-id="${a.id}">이용 정지</button>` : ""}</div>
        <input class="note-in" id="note-${a.id}" placeholder="반려·정지 사유 (중개사에게 보여요)" maxlength="200"></td></tr>`;
          })
          .join("")}</tbody></table></div>
      <p class="note">승인 전에 국가공간정보포털이나 시·군·구청에서 등록번호와 대표자 이름이 맞는지 확인하세요.</p>`
      : '<div class="empty">가입 신청이 없어요.</div>';
  } else if (ADMIN_TAB === "reports") {
    const { data, error } = await sb
      .from("reports")
      .select("*, listing:listings(id,title,status,hidden_reason)")
      .eq("status", "open")
      .order("created_at", { ascending: false });
    if (error) {
      box.innerHTML = esc(errMsg(error));
      return;
    }
    const by = {};
    data.forEach((r) => {
      (by[r.listing_id] = by[r.listing_id] || { l: r.listing, rs: [] }).rs.push(r);
    });
    const groups = Object.entries(by);
    box.innerHTML = groups.length
      ? groups
          .map(
            ([
              lid,
              g,
            ]) => `<div class="post"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a href="#l-${lid}" class="t">${esc(g.l?.title || "(삭제된 매물)")}</a><span class="dday ${g.l?.status === "hidden" ? "soon" : "open"}">${g.l?.status === "hidden" ? "자동 비공개" : "공개 중"}</span><span class="note">신고 ${g.rs.length}건</span></div>
      ${g.rs.map((r) => `<div class="note">· ${esc(r.reason)}${r.detail ? " — " + esc(r.detail) : ""} <span class="num">(${kst(r.created_at)})</span></div>`).join("")}
      <div class="acts" style="margin-top:6px"><button class="btn sm primary" type="button" data-ract="accept" data-id="${lid}">허위 확인 · 매물 내림</button><button class="btn sm" type="button" data-ract="dismiss" data-id="${lid}">문제 없음${g.l?.status === "hidden" ? " · 다시 공개" : ""}</button></div></div>`,
          )
          .join("")
      : '<div class="empty">처리할 신고가 없어요.</div>';
  } else {
    const { data, error } = await sb
      .from("listings")
      .select("id,title,hidden_reason,refreshed_at, agent:agents(office_name)")
      .eq("status", "hidden")
      .order("refreshed_at", { ascending: false });
    if (error) {
      box.innerHTML = esc(errMsg(error));
      return;
    }
    box.innerHTML = data.length
      ? data
          .map(
            (l) =>
              `<div class="post"><a class="t" href="#l-${l.id}">${esc(l.title)}</a><div class="note">${esc(l.agent?.office_name || "")} · ${esc(l.hidden_reason || "")}</div><div class="acts"><button class="btn sm" type="button" data-hact="${l.id}">다시 공개</button></div></div>`,
          )
          .join("")
      : '<div class="empty">비공개 매물이 없어요.</div>';
  }
}

/* ---------- 이벤트 ---------- */
const confirmArm = {};
function armed(key, btn, label) {
  if (confirmArm[key] && Date.now() - confirmArm[key] < 4000) {
    delete confirmArm[key];
    return true;
  }
  confirmArm[key] = Date.now();
  const old = btn.textContent;
  btn.textContent = label;
  setTimeout(() => {
    if (btn.isConnected) btn.textContent = old;
  }, 4000);
  return false;
}
document.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.closest("#logoutBtn")) {
    await sb.auth.signOut();
    toast("로그아웃했어요");
    location.hash = "#home";
    return;
  }
  const rs = t.closest("[data-resend]");
  if (rs) {
    resendConfirm(rs);
    return;
  }
  const oa = t.closest("[data-oauth]");
  if (oa) {
    startOAuth(oa.dataset.oauth, oa);
    return;
  }
  const cc = t.closest("#consentCancel");
  if (cc) {
    if (!armed("consentCancel", cc, "한 번 더 누르면 계정을 지워요")) return;
    cc.disabled = true;
    await sb.rpc("delete_my_account");
    await sb.auth.signOut();
    toast("가입을 취소했어요");
    location.hash = "#home";
    return;
  }
  if (t.closest("#resetPw")) {
    const em = $("#auEmail")?.value.trim();
    const m = $("#authMsg");
    if (!em) {
      m.textContent = "위에 이메일을 먼저 적어주세요.";
      return;
    }
    const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
    m.textContent = error ? errMsg(error) : "비밀번호 재설정 메일을 보냈어요.";
    return;
  }
  const mk = t.closest("[data-mkkind]");
  if (mk) {
    LF.kind = mk.dataset.mkkind;
    render();
    return;
  }
  if (t.closest("[data-mkloss]")) {
    LF.loss = !LF.loss;
    render();
    return;
  }
  const rm = t.closest("[data-rmphoto]");
  if (rm) {
    FORM_PHOTOS.splice(+rm.dataset.rmphoto, 1);
    const th = $("#fThumbs");
    if (th)
      th.innerHTML = FORM_PHOTOS.map(
        (p, i) =>
          `<div class="th"><img src="${esc(safeUrl(p))}" alt=""><button type="button" class="icon" data-rmphoto="${i}" aria-label="사진 빼기">✕</button></div>`,
      ).join("");
    return;
  }
  const la = t.closest("[data-lact]");
  if (la) {
    const id = la.dataset.id,
      act = la.dataset.lact;
    let res;
    if (act === "delete") {
      if (!armed("del" + id, la, "한 번 더 누르면 삭제")) return;
      res = await sb.from("listings").delete().eq("id", id);
    } else if (act === "contract") {
      if (!armed("ct" + id, la, "한 번 더 눌러 확정")) return;
      res = await sb.from("listings").update({ status: "contracted" }).eq("id", id);
    } else if (act === "reopen")
      res = await sb.from("listings").update({ status: "active", refreshed_at: new Date().toISOString() }).eq("id", id);
    else res = await sb.from("listings").update({ refreshed_at: new Date().toISOString() }).eq("id", id);
    if (res.error) {
      toast(errMsg(res.error));
      return;
    }
    toast({ delete: "삭제했어요", contract: "거래완료로 바꿨어요", reopen: "다시 공개했어요", refresh: "30일 연장했어요" }[act]);
    delete DETAIL[id];
    loadMyListings();
    loadMarket();
    return;
  }
  const at = t.closest("[data-atab]");
  if (at) {
    e.preventDefault();
    ADMIN_TAB = at.dataset.atab;
    render();
    return;
  }
  const lic = t.closest("[data-lic]");
  if (lic) {
    const { data, error } = await sb.storage.from("agent-licenses").createSignedUrl(lic.dataset.lic, 120);
    if (error) {
      toast(errMsg(error));
      return;
    }
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  const aa = t.closest("[data-aact]");
  if (aa) {
    const id = aa.dataset.id,
      st = aa.dataset.aact,
      note = $("#note-" + id)?.value.trim() || null;
    if (st !== "approved" && !note) {
      toast("사유를 적어주세요");
      $("#note-" + id)?.focus();
      return;
    }
    const { error } = await sb
      .from("agents")
      .update({ status: st, admin_note: st === "approved" ? null : note })
      .eq("id", id);
    if (error) {
      toast(errMsg(error));
      return;
    }
    toast("처리했어요");
    loadAdmin();
    return;
  }
  const ra = t.closest("[data-ract]");
  if (ra) {
    const lid = ra.dataset.id,
      acc = ra.dataset.ract === "accept";
    const r1 = await sb
      .from("reports")
      .update({ status: acc ? "accepted" : "dismissed" })
      .eq("listing_id", lid)
      .eq("status", "open");
    const r2 = await sb
      .from("listings")
      .update(acc ? { status: "hidden", hidden_reason: "허위매물 신고 확인" } : { status: "active", hidden_reason: null })
      .eq("id", lid)
      .in("status", acc ? ["active", "hidden"] : ["hidden"]);
    if (r1.error || r2.error) {
      toast(errMsg(r1.error || r2.error));
      return;
    }
    toast("처리했어요");
    loadAdmin();
    loadMarket();
    return;
  }
  const ha = t.closest("[data-hact]");
  if (ha) {
    const { error } = await sb
      .from("listings")
      .update({ status: "active", hidden_reason: null, refreshed_at: new Date().toISOString() })
      .eq("id", ha.dataset.hact);
    if (error) {
      toast(errMsg(error));
      return;
    }
    toast("다시 공개했어요");
    loadAdmin();
    loadMarket();
    return;
  }
});
document.addEventListener("change", (e) => {
  const id = e.target.id;
  if (id === "mkSido") {
    LF.sido = e.target.value;
    render();
  } else if (id === "mkDeal") {
    LF.deal = e.target.value;
    render();
  } else if (id === "fKind" || id === "fDeal") syncFormKind();
});
document.addEventListener(
  "submit",
  async (e) => {
    const f = e.target;
    e.preventDefault();
    if (f.id === "mkForm") {
      LF.q = $("#mkQ").value;
      render();
      return;
    }
    if (f.id === "loginForm") {
      const m = $("#authMsg"),
        btn = f.querySelector("[type=submit]");
      btn.disabled = true;
      m.textContent = "처리 중…";
      const email = f.email.value.trim(),
        password = f.password.value;
      loginIntent();
      const res = await sb.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      if (res.error) {
        m.classList.remove("ok");
        m.innerHTML =
          esc(errMsg(res.error)) +
          (/Email not confirmed/i.test(res.error.message || "")
            ? " " + `<button type="button" class="linkbtn" data-resend>인증 메일 다시 보내기</button>`
            : "");
        return;
      }
      return;
    }
    if (f.id === "consentForm") {
      const m = $("#authMsg"),
        btn = f.querySelector("[type=submit]");
      btn.disabled = true;
      m.textContent = "처리 중…";
      const { error } = await sb.rpc("agree_social_signup", {
        p_nick: f.nickname.value,
        p_agent: f.stype.value === "agent",
        p_marketing: f.marketing.checked,
      });
      btn.disabled = false;
      if (error) {
        m.classList.remove("ok");
        const em = error.message || "";
        m.textContent = /nickname_taken/.test(em)
          ? "이미 쓰는 닉네임이에요. 다른 닉네임을 정해주세요."
          : /nickname_length/.test(em)
            ? "닉네임은 띄어쓰기 없이 2~20자로 정해주세요."
            : errMsg(error);
        return;
      }
      await loadMe();
      renderHeader();
      toast("가입을 마쳤어요. 환영해요!");
      location.hash = f.stype.value === "agent" && !AUTH.agent ? "#agent" : "#my";
      render();
      return;
    }
    if (f.id === "agentForm") {
      const m = $("#agentMsg"),
        btn = f.querySelector("[type=submit]");
      btn.disabled = true;
      m.textContent = "제출하는 중…";
      try {
        const row = {
          office_name: f.office_name.value.trim(),
          reg_no: f.reg_no.value.trim(),
          ceo_name: f.ceo_name.value.trim(),
          phone: f.phone.value.trim(),
          address: f.address.value.trim(),
        };
        const file = f.license.files[0];
        if (file) {
          if (file.size > 5 * 1024 * 1024) throw new Error("등록증 파일은 5MB 이하로 올려주세요.");
          const ext =
            (file.name.split(".").pop() || "jpg")
              .toLowerCase()
              .replace(/[^a-z0-9]/g, "")
              .slice(0, 5) || "jpg";
          const path = `${uid()}/license-${Date.now()}.${ext}`;
          const up = await sb.storage.from("agent-licenses").upload(path, file, { contentType: file.type || undefined });
          if (up.error) throw up.error;
          row.license_path = path;
        }
        const res = AUTH.agent
          ? await sb.from("agents").update(row).eq("id", uid())
          : await sb.from("agents").insert({ id: uid(), ...row });
        if (res.error) throw res.error;
        await loadMe();
        renderHeader();
        toast("제출했어요. 승인되면 매물을 올릴 수 있어요.");
        render();
      } catch (err) {
        m.textContent = err.message?.startsWith("등록증") ? err.message : errMsg(err);
        btn.disabled = false;
      }
      return;
    }
    if (f.id === "listingForm") {
      submitListing(f);
      return;
    }
    if (f.id === "reportForm") {
      const btn = f.querySelector("[type=submit]");
      btn.disabled = true;
      const { error } = await sb
        .from("reports")
        .insert({ listing_id: f.dataset.id, reason: f.reason.value, detail: f.detail.value.trim() || null });
      if (error) {
        toast(errMsg(error));
        btn.disabled = false;
        return;
      }
      $("#reportBox").innerHTML = "<h2>허위매물 신고</h2><p>신고가 접수됐어요. 관리자가 확인합니다.</p>";
    }
  },
  true,
);

/* 검색어 속 지역 이름은 글자 검색이 아니라 지역 필터로 (해운대구 ⊃ 대구 같은 오인 방지) */
const SIDO_WORDS = {
  서울: ["서울"],
  서울시: ["서울"],
  서울특별시: ["서울"],
  부산: ["부산"],
  부산시: ["부산"],
  부산광역시: ["부산"],
  대구: ["대구"],
  대구시: ["대구"],
  대구광역시: ["대구"],
  인천: ["인천"],
  인천시: ["인천"],
  인천광역시: ["인천"],
  광주: ["광주", "전남광주"],
  광주시: ["광주", "전남광주"],
  광주광역시: ["광주", "전남광주"],
  대전: ["대전"],
  대전시: ["대전"],
  대전광역시: ["대전"],
  울산: ["울산"],
  울산시: ["울산"],
  울산광역시: ["울산"],
  세종: ["세종"],
  세종시: ["세종"],
  세종특별자치시: ["세종"],
  경기: ["경기"],
  경기도: ["경기"],
  강원: ["강원"],
  강원도: ["강원"],
  강원특별자치도: ["강원"],
  충북: ["충북"],
  충청북도: ["충북"],
  충남: ["충남"],
  충청남도: ["충남"],
  전북: ["전북"],
  전라북도: ["전북"],
  전북특별자치도: ["전북"],
  전남: ["전남", "전남광주"],
  전라남도: ["전남", "전남광주"],
  전남광주: ["전남광주", "전남", "광주"],
  전남광주통합특별시: ["전남광주", "전남", "광주"],
  경북: ["경북"],
  경상북도: ["경북"],
  경남: ["경남"],
  경상남도: ["경남"],
  제주: ["제주"],
  제주도: ["제주"],
  제주특별자치도: ["제주"],
};
function splitRegionQuery(q) {
  let sidos = null;
  const rest = [];
  for (const w of String(q || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)) {
    if (SIDO_WORDS[w] && !sidos) sidos = SIDO_WORDS[w];
    else rest.push(w);
  }
  return { sidos, words: rest };
}
const textHit = (hay, words) => words.every((w) => hay.includes(w));
/* ===== 리얼픽 예측 성적표 (#track · court-track.json) =====
 * 매각 전에 화면에 보여 준 예상 낙찰가만으로 실제 낙찰가와 비교 — 좋은 결과만 고르지 않고 전부 공개 (scripts/court-done.mjs가 매일 저녁 만듦) */
const TRACK = { data: null, loading: false, failed: false };
async function loadTrack() {
  if (TRACK.data || TRACK.loading) return;
  TRACK.loading = true;
  try {
    const r = await fetch("court-track.json", { cache: "no-cache" });
    if (r.ok) TRACK.data = await r.json();
    else TRACK.failed = true;
  } catch (e) {
    TRACK.failed = true;
  }
  TRACK.loading = false;
  if (/^(track|auc-)/.test(route())) render();
}
/* 물건 상세용 한 줄: 이 시도·용도(없으면 용도 전체)의 최근 30일 예측 성적 */
function trackBadge(it) {
  if (!TRACK.data) {
    if (!TRACK.loading && !TRACK.failed) AFTER.push(loadTrack);
    return "";
  }
  const T = TRACK.data,
    s = T.sc?.[it.sido + "|" + it.cat],
    c = T.cat?.[it.cat],
    x = s || c;
  if (!x) return "";
  return `<a class="trk-badge" href="#track">📋 ${s ? esc(it.sido) + " " : ""}${esc(CATN_KO[it.cat] || "이 유형")} 최근 30일 예측: 실제 낙찰가와 보통 <b>±${x.med}%</b> 차이 · 10건 중 ${Math.round(x.w20 / 10)}건은 20% 안쪽 (${x.n.toLocaleString()}건) →</a>`;
}
function viewTrack() {
  if (!TRACK.data && !TRACK.loading && !TRACK.failed) AFTER.push(loadTrack);
  const T = TRACK.data,
    head = `<section class="block">${secHead("매각 전에 보여 준 예상 낙찰가가 실제로 얼마나 맞았는지, 전부 공개해요", "리얼픽 예측 성적표")}
    <nav class="subnav" aria-label="경공매 메뉴"><a href="#auctions">물건 목록</a><a href="#rank">🏆 등급 순위</a><a href="#track" aria-current="page">📋 예측 성적표</a><a href="#market">📊 시장 리포트</a></nav>`;
  if (!T)
    return (
      head +
      `<div class="empty">${TRACK.failed ? "성적표를 불러오지 못했어요. 잠시 후 다시 열어 주세요." : "성적표를 불러오는 중이에요…"}</div></section>`
    );
  const A = T.all || {},
    d = (x) => (x ? `${+x.slice(5, 7)}. ${+x.slice(8, 10)}.` : ""),
    biasTxt = (b) => (Math.abs(b) < 1 ? "거의 없음" : b > 0 ? `${b}% 높게` : `${-b}% 낮게`),
    kpi = (t, v, x) => `<div class="mk-kpi"><span>${t}</span><b>${v}</b><small>${x}</small></div>`;
  const BL = ["20% 넘게 낮게", "10~20% 낮게", "5~10% 낮게", "0~5% 낮게", "0~5% 높게", "5~10% 높게", "10~20% 높게", "20% 넘게 높게"],
    bt = (T.bins || []).reduce((a, b) => a + b, 0) || 1,
    bmax = Math.max(...(T.bins || [1]));
  const bars = (T.bins || [])
    .map(
      (v, i) =>
        `<div class="trk-bar ${i >= 2 && i <= 5 ? "ok" : ""}"><span>${BL[i]}</span><i style="width:${Math.round((v / bmax) * 100)}%"></i><b class="num">${Math.round((v / bt) * 100)}%</b></div>`,
    )
    .join("");
  const row = (name, x) =>
    `<tr><td><b>${esc(name)}</b></td><td class="num">${x.n.toLocaleString()}</td><td class="num"><b>±${x.med}%</b></td><td class="num">${x.w20}%</td><td class="num trk-w20">${x.w10}%</td><td class="num">${biasTxt(x.bias)}</td></tr>`;
  const tbl = (title, entries) =>
    `<div class="panel mk-card wide"><h3>${title}</h3><div class="tbl-wrap"><table class="trk-tbl"><thead><tr><th></th><th>건수</th><th>보통 차이</th><th>20% 안쪽</th><th class="trk-w20">10% 안쪽</th><th>치우침</th></tr></thead><tbody>${entries}</tbody></table></div></div>`;
  const cats = Object.entries(T.cat || {})
    .sort((a, b) => b[1].n - a[1].n)
    .map(([k, x]) => row(CATN_KO[k] || k, x))
    .join("");
  const sidos = Object.entries(T.sido || {})
    .sort((a, b) => b[1].n - a[1].n)
    .map(([k, x]) => row(k, x))
    .join("");
  const weeks = (T.weeks || []).map((w) => row(`${d(w.w)} 주`, w)).join("");
  const L = (T.ledger || [])
    .map(
      (l) =>
        `<li><span class="num">${esc(l.at.slice(0, 16).replace("T", " "))}</span> ${esc(l.file)} · ${l.items.toLocaleString()}건 · <code>${esc(l.sha.slice(0, 16))}…</code></li>`,
    )
    .join("");
  return (
    head +
    `<div class="mk-kpis">${kpi("실제 낙찰가와 차이", "보통 ±" + (A.med ?? "-") + "%", "예상가와 실제 낙찰가 차이의 가운데 값")}${kpi("20% 안쪽으로 맞힘", (A.w20 ?? "-") + "%", `10건 중 약 ${Math.round((A.w20 || 0) / 10)}건`)}${kpi("10% 안쪽으로 맞힘", (A.w10 ?? "-") + "%", "더 엄격한 기준")}${kpi("비교한 낙찰", (A.n || 0).toLocaleString() + "건", `${d(T.from)}~${d(T.to)} 매각 · 치우침 ${biasTxt(A.bias || 0)}`)}</div>
    <div class="panel mk-card wide"><h3>예상가는 낙찰가보다 얼마나 높거나 낮았나</h3><div class="trk-bars">${bars}</div><p class="note">초록 막대(±10% 안쪽)가 많을수록 잘 맞힌 거예요. 크게 빗나간 물건도 빼지 않고 모두 셌어요.</p></div>
    ${tbl("물건 종류별", cats)}${tbl("지역별 (20건 이상)", sidos)}${weeks ? tbl("주별 추이", weeks) : ""}
    <div class="panel mk-card wide trk-how"><h3>이렇게 기록하고 계산해요</h3><ul>
      <li><b>매각 전에 화면에 보여 준 예상가만</b> 비교해요. 결과가 나온 뒤에 다시 계산한 값${T.backN ? `(${T.backN.toLocaleString()}건)` : ""}은 성적에 넣지 않아요.</li>
      <li>예상가는 매일 기록으로 남겨, <b>나중에 고칠 수 없게 보관</b>해요.${L ? `<details class="trk-ledger-d"><summary>기록 확인값 보기</summary><ul class="trk-ledger">${L}</ul><p class="note">파일마다 고유한 확인값(SHA-256)이에요. 기록을 고치면 이 값이 달라져요.</p></details>` : ""}</li>
      <li>오차 = (예상가 − 실제 낙찰가) ÷ 실제 낙찰가. 유찰되거나 취하된 물건은 낙찰가가 없어 빠져요.</li>
      <li>예상가는 비슷한 물건(같은 지역·종류·유찰 횟수)의 지난 낙찰 결과로 계산한 <b>참고값</b>이에요. 입찰가는 현장·권리 확인 후 직접 정하세요.</li>
    </ul><p class="note">최근 30일 기준 · ${esc((T.updatedAt || "").slice(0, 16).replace("T", " "))} 갱신 · <a href="#market">물건별 예상가 vs 낙찰가 목록 보기 →</a></p></div>
    </section>`
  );
}
