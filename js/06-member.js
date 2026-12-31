/* 리얼픽 회원: 가입·마이페이지·관심 목록·알림함·약관
 * 들어 있는 부분: 회원: 가입·마이페이지·관심 목록·약관 · 가입·로그인 · 마이페이지 · 약관·개인정보처리방침
 * 주요 함수: isFav, notiLoad, notiSave, notiCheck, paintBell, notiPanel, fmtAgo, loadFavs, toggleFav, viewAuth, resendConfirm, submitSignup, favLink, favStatus 외 2개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 회원: 가입·마이페이지·관심 목록·약관 ================= */
const COMPANY = Object.assign(
  {
    name: "주식회사 유니온원",
    ceo: "김정훈",
    bizNo: "210-88-03747",
    mailOrderNo: "",
    address: "대구광역시 동구 동화천로77길 46, 3층 (지묘동)",
    email: "unionone8818@gmail.com",
    phone: "",
    privacyOfficer: "김정훈 (대표이사)",
  },
  Object.fromEntries(Object.entries((window.REALPICK_CONFIG || {}).company || {}).filter(([, v]) => v)),
);
const LEGAL_DATE = "2026년 11월 12일";
const OPERATOR = () => COMPANY.name || "리얼픽 운영자";
const FAV = { set: new Set(), loaded: false };
const favKey = (k, id) => k + ":" + id;
function isFav(kind, id) {
  return AUTH.session && sb ? FAV.set.has(favKey(kind, id)) : kind === "notice" && favs.has(id);
}
/* 관심 물건 알림함: 찜한 경매·공매 물건의 지금 상태를 서버(fav-alerts)에서 받아, 이 기기에 저장해 둔 지난 상태와 비교해 알림을 만든다 */
const NOTI = { list: [], snap: {}, at: 0, busy: false };
const notiKey = () => "rp_noti_" + (AUTH.session?.user?.id || "");
function notiLoad() {
  try {
    const d = JSON.parse(localStorage.getItem(notiKey()) || "{}");
    NOTI.snap = d.snap || {};
    NOTI.list = d.list || [];
  } catch (e) {
    NOTI.snap = {};
    NOTI.list = [];
  }
}
function notiSave() {
  try {
    localStorage.setItem(notiKey(), JSON.stringify({ snap: NOTI.snap, list: NOTI.list.slice(0, 60) }));
  } catch (e) {}
}
const notiMd = (d) => {
  const m = String(d || "").match(/\d{4}-(\d{2})-(\d{2})/);
  return m ? `${+m[1]}월 ${+m[2]}일` : "";
};
async function notiCheck(force) {
  if (!sb || !AUTH.session || NOTI.busy) return;
  if (!force && Date.now() - NOTI.at < 20 * 60e3) {
    paintBell();
    return;
  }
  NOTI.busy = true;
  NOTI.at = Date.now();
  notiLoad();
  try {
    const r = await fetch(`${CFG.supabaseUrl}/functions/v1/fav-alerts`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + AUTH.session.access_token },
      body: "{}",
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (!r) return;
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const add = (x, key, text, href) => {
      if (NOTI.list.some((n) => n.key === key)) return;
      NOTI.list.unshift({ id: x.id, key, text, href: href || "#auc-" + x.id, t: Date.now(), read: false });
    };
    for (const x of r.items || []) {
      const p = NOTI.snap[x.id],
        nm = String(x.title || "관심 물건")
          .replace(/\s+/g, " ")
          .slice(0, 34),
        ct = /^C/.test(x.id);
      if (x.state === "live") {
        if (p && p.state === "live" && x.minp && p.minp) {
          if (x.minp < p.minp)
            add(
              x,
              `m:${x.id}:${x.minp}`,
              `<b>${esc(nm)}</b> — ${ct ? "유찰돼 " : ""}최저가가 ${wonKRW(p.minp)} → <b>${wonKRW(x.minp)}</b>으로 내려갔어요${x.bidEnd ? ` (다음 ${ct ? "매각기일" : "입찰 마감"} ${notiMd(x.bidEnd)})` : ""}`,
            );
          else if (x.bidEnd && p.bidEnd && x.bidEnd.slice(0, 10) !== p.bidEnd.slice(0, 10))
            add(
              x,
              `b:${x.id}:${x.bidEnd.slice(0, 10)}`,
              `<b>${esc(nm)}</b> — ${ct ? "매각기일" : "입찰 마감일"}이 ${notiMd(x.bidEnd)}로 바뀌었어요`,
            );
        }
        // 2026-12-28: 명세서 공개·선순위 임차인 (서버가 법원경매만 보내 줌)
        if (p && p.state === "live" && x.spec && p.spec === false)
          add(x, `sp:${x.id}`, `<b>${esc(nm)}</b> — 매각물건명세서가 공개돼 <b>권리 분석이 반영</b>됐어요`);
        if (p && p.state === "live" && x.senior === 1 && p.senior != null && p.senior !== 1)
          add(
            x,
            `sn:${x.id}`,
            `<b>${esc(nm)}</b> — 현황조사서상 <b>최선순위 설정일보다 먼저 전입한 임차인</b>이 있어요. 보증금 인수 여부를 꼭 확인하세요`,
          );
        const dd = x.bidEnd ? Math.round((Date.parse(x.bidEnd.slice(0, 10)) - Date.parse(today)) / 864e5) : null;
        if (dd != null && dd >= 0 && dd <= 3)
          add(
            x,
            `d:${x.id}:${x.bidEnd.slice(0, 10)}`,
            `<b>${esc(nm)}</b> — ${ct ? "매각기일" : "입찰 마감"}이 <b>${dd === 0 ? "오늘이에요" : dd + "일 뒤예요"}</b> (${notiMd(x.bidEnd)})`,
          );
      } else if (x.state === "sold" && (!p || p.state !== "sold"))
        add(
          x,
          `s:${x.id}`,
          `<b>${esc(nm)}</b> — ${notiMd(x.date)} <b>${wonKRW(x.amt)}</b>에 낙찰됐어요${x.pred ? ` (리얼픽 예상 ${wonKRW(x.pred)})` : ""}`,
          "#market",
        );
      else if (x.state === "gone" && p && p.state === "live")
        add(x, `g:${x.id}`, `<b>${esc(nm)}</b> — 목록에서 빠졌어요 (매각·취하·기일 변경 등, 법원경매정보에서 확인)`, "#auctions");
      NOTI.snap[x.id] = { state: x.state, minp: x.minp || null, bidEnd: x.bidEnd || null, spec: x.spec ?? null, senior: x.senior ?? null };
    }
    const ids = new Set((r.items || []).map((x) => x.id));
    for (const k in NOTI.snap) if (!ids.has(k)) delete NOTI.snap[k];
    notiSave();
    paintBell();
  } finally {
    NOTI.busy = false;
  }
}
function paintBell() {
  const b = $("#bellBtn");
  if (!b) return;
  const n = NOTI.list.filter((x) => !x.read).length,
    c = b.querySelector(".bell-n");
  c.hidden = !n;
  c.textContent = n > 9 ? "9+" : n;
  b.setAttribute("aria-label", n ? `알림 ${n}개` : "알림");
}
function notiPanel(open) {
  let pop = $("#notiPop");
  if (!open) {
    pop?.remove();
    $("#bellBtn")?.setAttribute("aria-expanded", "false");
    return;
  }
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "notiPop";
    pop.className = "noti-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "알림");
    document.body.appendChild(pop);
  }
  const L = NOTI.list.slice(0, 30);
  pop.innerHTML = `<div class="noti-h"><b>알림</b><button type="button" class="btn sm" data-notiread ${L.some((x) => !x.read) ? "" : "disabled"}>모두 읽음</button></div>${L.length ? `<ul>${L.map((x) => `<li class="${x.read ? "" : "new"}"><a href="${esc(x.href)}" data-notigo="${esc(x.key)}">${x.text}<small>${fmtAgo(x.t)}</small></a></li>`).join("")}</ul>` : `<p class="note">찜한 경매·공매 물건이 유찰되거나 최저가가 내려가거나, 매각기일이 3일 안으로 다가오거나, 낙찰되면 여기서 알려드려요.<br>물건 상세에서 ♡를 눌러 찜해 보세요.</p>`}`;
  const r = $("#bellBtn").getBoundingClientRect();
  pop.style.top = r.bottom + 8 + scrollY + "px";
  pop.style.right = Math.max(8, Math.min(innerWidth - r.right - 8, innerWidth - pop.offsetWidth - 8)) + "px";
  $("#bellBtn").setAttribute("aria-expanded", "true");
}
function fmtAgo(t) {
  const m = Math.round((Date.now() - t) / 6e4);
  return m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.round(m / 60) + "시간 전" : Math.round(m / 1440) + "일 전";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("#bellBtn");
  if (b) {
    const open = !$("#notiPop");
    notiPanel(open);
    if (open) notiCheck();
    return;
  }
  if (e.target.closest("[data-notiread]")) {
    NOTI.list.forEach((x) => (x.read = true));
    notiSave();
    paintBell();
    notiPanel(true);
    return;
  }
  const g = e.target.closest("[data-notigo]");
  if (g) {
    const n = NOTI.list.find((x) => x.key === g.dataset.notigo);
    if (n) {
      n.read = true;
      notiSave();
      paintBell();
    }
    notiPanel(false);
    return;
  }
  if ($("#notiPop") && !e.target.closest("#notiPop")) notiPanel(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("#notiPop")) {
    notiPanel(false);
    $("#bellBtn")?.focus();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") notiCheck();
});
async function loadFavs() {
  Object.assign(ALERTP, { loaded: false, on: false, na: false });
  FAV.set = new Set();
  FAV.loaded = false;
  FAV.rows = [];
  if (!sb || !AUTH.session) return;
  const { data } = await sb.from("favorites").select("kind,ref_id,title,created_at").order("created_at", { ascending: false });
  FAV.rows = data || [];
  FAV.rows.forEach((r) => FAV.set.add(favKey(r.kind, r.ref_id)));
  FAV.loaded = true;
  // 로그인 전에 이 기기에 담아둔 관심 공고를 계정으로 옮긴다
  const local = [...favs].filter((id) => !FAV.set.has(favKey("notice", id)));
  if (local.length) {
    const rows = local
      .slice(0, 200)
      .map((id) => ({ kind: "notice", ref_id: id, title: (FEED.items.find((n) => n.pblancId === id) || {}).pblancNm || null }));
    const { error } = await sb.from("favorites").insert(rows);
    if (!error) {
      rows.forEach((r) => FAV.set.add(favKey("notice", r.ref_id)));
      favs = new Set();
      saveFavs();
    }
  }
  renderBookmarks();
  notiLoad();
  paintBell();
  setTimeout(() => notiCheck(), 1500);
}
async function toggleFav(kind, id, title, btn) {
  if (!(sb && AUTH.session)) {
    if (kind === "notice") {
      favs.has(id) ? favs.delete(id) : favs.add(id);
      saveFavs();
      btn?.setAttribute("aria-pressed", favs.has(id));
      toast(favs.has(id) ? "관심 공고에 담았어요 (로그인하면 다른 기기에서도 보여요)" : "관심 공고에서 뺐어요");
      return;
    }
    toast("로그인하면 관심 물건을 저장할 수 있어요");
    return;
  }
  const k = favKey(kind, id),
    on = !FAV.set.has(k);
  const res = on
    ? await sb.from("favorites").insert({ kind, ref_id: id, title: (title || "").slice(0, 200) || null })
    : await sb.from("favorites").delete().eq("kind", kind).eq("ref_id", id);
  if (res.error && !/duplicate/.test(res.error.message)) {
    toast(errMsg(res.error));
    return;
  }
  on ? FAV.set.add(k) : FAV.set.delete(k);
  if (on) FAV.rows?.unshift({ kind, ref_id: id, title, created_at: new Date().toISOString() });
  else FAV.rows = (FAV.rows || []).filter((r) => favKey(r.kind, r.ref_id) !== k);
  document.querySelectorAll(`[data-heart="${CSS.escape(kind + "|" + id)}"]`).forEach((b) => b.setAttribute("aria-pressed", on));
  toast(on ? "북마크에 담았어요" : "북마크에서 뺐어요");
  renderBookmarks();
  if (MF.fav && route() === "listings" && !on) render();
}
const memberHeart = (kind, id, title) => (AUTH.session && sb ? heartBtn(kind, id, title) : "");
const heartBtn = (kind, id, title) =>
  `<button class="icon heart" type="button" data-heart="${esc(kind + "|" + id)}" data-title="${esc(title || "")}" aria-pressed="${isFav(kind, id)}" aria-label="관심 목록에 담기">${svg("heart")}</button>`;

/* ---------- 가입·로그인 ---------- */
function viewAuth(mode) {
  if (!sb) return notConnected();
  if (AUTH.session)
    return `<div class="formcard"><h1>이미 로그인했어요</h1><p class="note">${esc(AUTH.session.user.email)}</p><a class="btn primary" href="#my">마이페이지로</a></div>`;
  const signup = mode === "signup";
  return `<div class="formcard">
    <div class="tabs"><a class="btn ${signup ? "" : "primary"}" href="#login">로그인</a><a class="btn ${signup ? "primary" : ""}" href="#signup">회원가입</a></div>
    <h1>${signup ? "리얼픽 회원가입" : "로그인"}</h1>
    ${socialButtons(signup)}
    ${signup ? `<p class="note">관심 물건 저장과 마이페이지를 쓸 수 있어요. 중개사는 가입 후 중개사무소를 등록하면 매물을 올릴 수 있어요.</p>` : ""}
    <form id="${signup ? "signupForm" : "loginForm"}" data-keep class="fgrid" style="grid-template-columns:1fr">
      ${
        signup
          ? `<div class="fld"><span>회원 유형</span><div class="seg">
        <label><input type="radio" name="stype" value="general" checked><span><b>일반 회원</b><small>매물·경공매 찾기, 관심 목록</small></span></label>
        <label><input type="radio" name="stype" value="agent"><span><b>중개사 회원</b><small>가입 후 사무소 등록 → 매물 등록</small></span></label></div></div>`
          : ""
      }
      <label class="fld"><span>이메일</span><input id="auEmail" name="email" type="email" required autocomplete="email"></label>
      <label class="fld"><span>비밀번호${signup ? " (8자 이상)" : ""}</span><input id="auPw" name="password" type="password" minlength="${signup ? 8 : 1}" required autocomplete="${signup ? "new-password" : "current-password"}"></label>
      ${
        signup
          ? `<label class="fld"><span>비밀번호 확인</span><input id="auPw2" name="password2" type="password" minlength="8" required autocomplete="new-password"></label>
      <label class="fld"><span>닉네임 (2~20자, 커뮤니티에 보여요)</span><input id="auNick" name="nickname" required minlength="2" maxlength="20" autocomplete="nickname"><small id="nickMsg" class="note"></small></label>
      <div class="consent">
        <label class="chk all"><input type="checkbox" id="agreeAll"> <b>전체 동의</b></label>
        <label class="chk"><input type="checkbox" name="age" required data-agree> [필수] 만 14세 이상입니다</label>
        <label class="chk"><input type="checkbox" name="terms" required data-agree> [필수] 이용약관 동의 <a href="#terms" target="_blank" class="see">보기</a></label>
        <label class="chk"><input type="checkbox" name="privacy" required data-agree> [필수] 개인정보 수집·이용 동의 <a href="#privacy" target="_blank" class="see">보기</a></label>
        <label class="chk"><input type="checkbox" name="marketing" data-agree> [선택] 새 경공매·급매 소식 등 마케팅 정보 수신</label>
      </div>`
          : ""
      }
      <p class="formmsg" id="authMsg" role="status"></p>
      <button class="btn primary" type="submit">${signup ? "가입하기" : "로그인"}</button>
    </form>${signup ? "" : `<p class="note"><button type="button" class="linkbtn" id="resetPw">비밀번호를 잊었어요</button> · <button type="button" class="linkbtn" data-resend>인증 메일 다시 보내기</button> · 계정이 없으면 <a href="#signup" style="color:var(--accent);font-weight:600">회원가입</a></p>`}</div>`;
}
let RESEND_AT = 0;
async function resendConfirm(btn) {
  const em = $("#auEmail")?.value.trim(),
    m = $("#authMsg");
  if (!em) {
    m.classList.remove("ok");
    m.textContent = "위에 가입한 이메일을 먼저 적어주세요.";
    $("#auEmail")?.focus();
    return;
  }
  const wait = Math.ceil((RESEND_AT + 60e3 - Date.now()) / 1e3);
  if (wait > 0) {
    m.textContent = `${wait}초 뒤에 다시 보낼 수 있어요.`;
    return;
  }
  btn.disabled = true;
  const { error } = await sb.auth.resend({ type: "signup", email: em, options: { emailRedirectTo: location.origin + location.pathname } });
  btn.disabled = false;
  if (error) {
    m.classList.remove("ok");
    m.textContent = /rate limit|security purposes|after \d+ seconds/i.test(error.message || "")
      ? "메일을 너무 자주 요청했어요. 잠시 뒤에 다시 눌러주세요."
      : errMsg(error);
    return;
  }
  RESEND_AT = Date.now();
  m.classList.add("ok");
  m.textContent = `${em}로 인증 메일을 다시 보냈어요. 스팸함도 확인해 주세요. 이미 인증을 마친 계정이면 메일이 가지 않아요.`;
}
async function submitSignup(f) {
  const m = $("#authMsg"),
    btn = f.querySelector("[type=submit]");
  if (f.password.value !== f.password2.value) {
    m.textContent = "비밀번호가 서로 달라요.";
    f.password2.focus();
    return;
  }
  const nick = f.nickname.value.replace(/\s+/g, "");
  btn.disabled = true;
  m.textContent = "처리 중…";
  const ok = await sb.rpc("nickname_available", { p_nick: nick });
  if (ok.data === false) {
    m.textContent = "이미 쓰는 닉네임이에요. 다른 닉네임을 정해주세요.";
    btn.disabled = false;
    f.nickname.focus();
    return;
  }
  const email = f.email.value.trim();
  loginIntent();
  const res = await sb.auth.signUp({
    email,
    password: f.password.value,
    options: {
      emailRedirectTo: location.origin + location.pathname,
      data: { nickname: nick, signup_type: f.stype.value, marketing: f.marketing.checked, agree_terms: "true", agree_privacy: "true" },
    },
  });
  btn.disabled = false;
  if (res.error) {
    m.textContent = errMsg(res.error);
    return;
  }
  if (!res.data.session) {
    m.innerHTML =
      `${esc(email)}로 인증 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝납니다.<br><small>메일이 안 보이면 스팸함을 확인하거나 ` +
      `<button type="button" class="linkbtn" data-resend>인증 메일 다시 보내기</button>` +
      `</small>`;
    m.classList.add("ok");
  }
}

/* ---------- 마이페이지 ---------- */
const KIND_NAME = { auction: "공매", listing: "매물", notice: "지원사업" };
function favLink(r) {
  return r.kind === "auction"
    ? "#auc-" + r.ref_id
    : r.kind === "listing"
      ? "#l-" + r.ref_id
      : "#notice-" + r.ref_id.toLowerCase().replace(/_/g, "-");
}
function favStatus(r) {
  if (r.kind === "auction") {
    const it = AUC.items.find((i) => i.id === r.ref_id);
    if (!it) return ["마감·내려감", "closed"];
    return aucDday(it);
  }
  if (r.kind === "notice") {
    const n = FEED.items.find((x) => x.pblancId === r.ref_id);
    if (!n) return ["내려감", "closed"];
    return [ddayLabel(n), statusOf(n)];
  }
  const l = MARKET.items.find((x) => x.id === r.ref_id);
  return l ? ["공개 중", "open"] : ["거래완료·내려감", "closed"];
}
let MY_TAB = "favs";
/* 크레딧 1단계 (2026-12): 잔액·사용 내역·시험 충전. 실제 결제창은 PG 계약 후에 붙인다.
   credit_settings.enforce가 켜져 있을 때만 AI 의견에서 차감된다 (서버 auction-ai가 차감·되돌림). 꺼져 있으면 지금처럼 하루 횟수 한도만 */
const CREDIT = { cfg: null, bal: null, hist: null, err: null };
const CREDIT_KIND = {
  signup_bonus: "가입 축하",
  test_charge: "시험 충전",
  charge: "충전",
  use_ai: "AI 의견",
  undo_ai: "되돌림",
  refund: "환불",
  admin: "조정",
};
async function creditCfg() {
  if (CREDIT.cfg || !sb) return CREDIT.cfg || {};
  try {
    const { data } = await sb.from("credit_settings").select("enforce,ai_cost,test_charge,packs").eq("id", 1).maybeSingle();
    CREDIT.cfg = data || { enforce: false };
  } catch (e) {
    CREDIT.cfg = { enforce: false };
  }
  return CREDIT.cfg;
}
async function loadCredit() {
  if (!sb || !AUTH.session) return;
  const { data, error } = await sb.rpc("credit_me");
  if (error || !data?.ok) {
    CREDIT.err = error ? errMsg(error) : "크레딧을 불러오지 못했어요.";
    CREDIT.hist = CREDIT.hist || [];
  } else {
    CREDIT.bal = data.balance;
    CREDIT.hist = data.history || [];
    CREDIT.cfg = data.settings || CREDIT.cfg;
    CREDIT.err = null;
  }
  if (route() === "my") render();
}
function creditSeen(c) {
  if (c && c.balance != null) {
    CREDIT.bal = c.balance;
    CREDIT.hist = null;
  }
} // AI 의견 응답에 담겨 온 잔액
async function creditTestCharge(i) {
  const m = $("#creditMsg");
  if (m) m.textContent = "충전하는 중…";
  const { data, error } = await sb.rpc("credit_test_charge", { p_pack: i });
  const why = {
    off: "시험 충전이 꺼져 있어요.",
    many: "시험 충전은 하루 10번까지예요.",
    bad: "충전 상품을 찾지 못했어요.",
    login: "로그인이 필요해요.",
  };
  if (error || !data?.ok) {
    if (m) m.textContent = error ? errMsg(error) : why[data?.reason] || "충전하지 못했어요.";
    return;
  }
  toast(`${data.added.toLocaleString()}크레딧을 넣었어요 (시험 충전)`);
  CREDIT.hist = null;
  loadCredit();
}
function creditTab() {
  if (CREDIT.hist == null) {
    AFTER.push(loadCredit);
    return '<div class="panel"><div class="note">불러오는 중…</div></div>';
  }
  const c = CREDIT.cfg || {},
    packs = Array.isArray(c.packs) ? c.packs : [],
    H = CREDIT.hist || [];
  return `<div class="formcard wide" style="margin:0">
    ${CREDIT.err ? `<p class="formmsg" style="color:var(--hot)">${esc(CREDIT.err)}</p>` : ""}
    <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><h2 style="font-size:16px;margin:0">보유 크레딧</h2><b class="num" style="font-size:26px">${(CREDIT.bal || 0).toLocaleString()}</b></div>
    <p class="note">${c.enforce ? `AI 의견 1건에 ${(+c.ai_cost || 0).toLocaleString()}크레딧을 써요. 같은 물건은 가격·매각기일이 바뀌기 전까지 다시 봐도 차감되지 않고, 의견을 만들지 못하면 되돌려 드려요.` : "지금은 테스트 기간이라 AI 의견을 볼 때 크레딧이 차감되지 않아요."}</p>
    <h2 style="font-size:16px;margin-top:14px">충전</h2>
    ${
      c.test_charge
        ? `<p class="note" style="margin:0 0 8px">결제 기능을 준비하고 있어 지금은 <b>시험 충전</b>만 할 수 있어요. 실제로 결제되지 않아요.</p>
      <div class="chkrow">${packs.map(([w, n], i) => `<button type="button" class="btn" data-ctest="${i}">${(+w).toLocaleString()}원 · ${(+n).toLocaleString()}크레딧</button>`).join("")}</div>`
        : '<p class="note">충전 기능은 곧 열려요.</p>'
    }
    <p class="formmsg" id="creditMsg" role="status"></p>
    <h2 style="font-size:16px;margin-top:14px">사용 내역</h2>
    ${
      H.length
        ? `<div class="tablewrap"><table class="mtable"><thead><tr><th>일시</th><th>내용</th><th>크레딧</th><th>잔액</th></tr></thead><tbody>${H.map((h) => `<tr><td class="num" style="white-space:nowrap">${kst(h.at).slice(5, 16)}</td><td>${esc(h.memo || CREDIT_KIND[h.kind] || h.kind)}</td><td class="num" style="color:${h.delta < 0 ? "var(--hot)" : "var(--ok)"}">${h.delta > 0 ? "+" : ""}${(+h.delta).toLocaleString()}</td><td class="num">${(+h.bal).toLocaleString()}</td></tr>`).join("")}</tbody></table></div><p class="note">최근 50건까지 보여요.</p>`
        : '<div class="empty">아직 내역이 없어요.</div>'
    }
  </div>`;
}
/* 관심 물건 이메일 알림 켜기/끄기 (alert_prefs, 본인 행만). 표가 아직 없으면(na) 화면에 안 보임 · 메일은 서버 fav-digest가 하루 한 번 */
const ALERTP = { loaded: false, on: false, na: false, busy: false };
async function alertPrefLoad() {
  if (ALERTP.loaded || !sb || !AUTH.session) return;
  ALERTP.loaded = true;
  const { data, error } = await sb.from("alert_prefs").select("email_on").eq("user_id", AUTH.session.user.id).maybeSingle();
  if (error) ALERTP.na = true;
  else ALERTP.on = !!data?.email_on;
  if (route() === "my") softRender();
}
function alertPrefHtml() {
  if (!ALERTP.loaded) AFTER.push(alertPrefLoad);
  if (ALERTP.na || !ALERTP.loaded) return "";
  return `<label class="panel alertp"><input type="checkbox" data-alertp ${ALERTP.on ? "checked" : ""} ${ALERTP.busy ? "disabled" : ""}><span><b>관심 물건 소식을 이메일로 받기</b><span class="note">유찰로 가격이 내려가거나, 매각기일이 바뀌거나 다가올 때, 명세서가 공개되거나 낙찰됐을 때 알려 드려요. 하루 한 번, 바뀐 게 있을 때만 보내요.</span></span></label>`;
}
document.addEventListener("change", async (e) => {
  const el = e.target.closest("[data-alertp]");
  if (!el || !sb || !AUTH.session) return;
  const on = el.checked;
  ALERTP.busy = true;
  const { error } = await sb
    .from("alert_prefs")
    .upsert({ user_id: AUTH.session.user.id, email_on: on, updated_at: new Date().toISOString() });
  ALERTP.busy = false;
  if (error) {
    el.checked = !on;
    toast(errMsg(error));
    return;
  }
  ALERTP.on = on;
  toast(on ? `${AUTH.session.user.email || "가입한 이메일"}로 관심 물건 소식을 보내 드릴게요` : "이메일 알림을 껐어요");
});
function viewMy() {
  if (!sb) return notConnected();
  if (!AUTH.ready) return '<div class="empty">불러오는 중입니다.</div>';
  if (!AUTH.session)
    return `<div class="formcard"><h1>마이페이지</h1><p class="note">로그인하면 관심 목록과 내 정보를 볼 수 있어요.</p><a class="btn primary" href="#login">로그인</a> <a class="btn" href="#signup">회원가입</a></div>`;
  const p = AUTH.profile || {},
    a = AUTH.agent,
    regions = p.interest_regions || [];
  const rows = FAV.rows || [];
  const regionCount = (r) => AUC.items.filter((i) => i.sido === r && aucDday(i)[1] !== "closed").length;
  if (MY_TAB === "favs" && typeof srvGetMany === "function")
    AFTER.push(() => srvGetMany(rows.filter((r) => r.kind === "auction").map((r) => r.ref_id))); // 서버 방식: 관심 경매 물건 상태를 받아 온다
  return `<section class="block"><div class="sec-head"><div><div class="eyebrow">마이페이지</div><h2>${esc(p.nickname || "회원")}님</h2></div>
    <div class="acts">${a ? `<a class="btn" href="#agent">중개사 센터</a>` : ""}<span class="dday plan-badge ${p.plan && p.plan !== "free" ? "open" : "closed"}">${p.plan && p.plan !== "free" ? esc(p.plan) + " 요금제" : "무료 회원"}</span></div></div>
    <nav class="subnav">${[
      ["favs", `관심 목록 ${rows.length}`],
      ["credit", `크레딧${CREDIT.bal != null ? " " + CREDIT.bal.toLocaleString() : ""}`],
      ["posts", "내가 쓴 글"],
      ["info", "내 정보"],
      ["account", "계정 관리"],
    ]
      .map(([k, t]) => `<a href="#my" data-mytab="${k}" ${MY_TAB === k ? 'aria-current="page"' : ""}>${t}</a>`)
      .join("")}</nav>
    ${
      MY_TAB === "favs"
        ? `
      ${alertPrefHtml()}
      ${regions.length ? `<div class="trustbar"><span class="note" style="font-weight:700">관심 지역 공매</span>${regions.map((r) => `<button type="button" class="tchip" data-goregion="${esc(r)}">${esc(r)} <span class="num">${regionCount(r)}</span></button>`).join("")}</div>` : ""}
      ${
        rows.length
          ? `<div class="panel">${rows
              .map((r) => {
                const [sl, sc] = favStatus(r);
                return `<div class="post" style="grid-template-columns:auto 1fr auto;display:grid;align-items:center;gap:10px">
        <span class="chip-s">${KIND_NAME[r.kind]}</span><a href="${favLink(r)}" class="t">${esc(r.title || r.ref_id)}</a>
        <span class="acts" style="align-items:center"><span class="dday ${sc}">${esc(sl)}</span>${heartBtn(r.kind, r.ref_id, r.title)}</span></div>`;
              })
              .join("")}</div>`
          : `<div class="empty">아직 담은 게 없어요. 공매·매물·지원사업 상세 화면의 하트를 누르면 여기에 모여요.</div>`
      }`
        : ""
    }
    ${MY_TAB === "credit" ? creditTab() : ""}
    ${MY_TAB === "posts" ? (AFTER.push(loadMyPosts), `<div class="panel" id="myPosts"><div class="note">불러오는 중…</div></div>`) : ""}
    ${
      MY_TAB === "info"
        ? `<div class="formcard wide" style="margin:0">
      <form id="profileForm" class="fgrid">
        <label class="fld"><span>이메일</span><input value="${esc(AUTH.session.user.email)}" disabled></label>
        <label class="fld"><span>닉네임</span><input name="nickname" value="${esc(p.nickname || "")}" required minlength="2" maxlength="20"></label>
        <div class="fld wide"><span>관심 지역 (공매·매물을 빠르게 보는 데 써요)</span><div class="chkrow">${SIDOS.concat(["전남광주"])
          .map(
            (r) =>
              `<label class="chk"><input type="checkbox" name="regions" value="${r}" ${regions.includes(r) ? "checked" : ""}> ${r}</label>`,
          )
          .join("")}</div></div>
        <label class="chk wide"><input type="checkbox" name="marketing" ${p.marketing_opt_in ? "checked" : ""}> 새 경공매·급매 소식 등 마케팅 정보 받기${p.marketing_agreed_at ? ` <span class="note">(${kst(p.marketing_agreed_at).slice(0, 10)} 동의)</span>` : ""}</label>
        <p class="formmsg wide" id="profileMsg" role="status"></p>
        <div class="wide"><button class="btn primary" type="submit">저장하기</button></div>
      </form>
      <p class="note">가입일 ${p.created_at ? kst(p.created_at).slice(0, 10) : "-"} · 약관 동의 ${p.agreed_terms_at ? kst(p.agreed_terms_at).slice(0, 10) : "-"}</p>
      ${a ? "" : `<div class="panel" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>중개사이신가요?</b><div class="note">중개사무소를 등록하면 매물을 올릴 수 있어요.</div></div><a class="btn" href="#agent">중개사무소 등록</a></div>`}</div>`
        : ""
    }
    ${
      MY_TAB === "account"
        ? `<div class="formcard wide" style="margin:0">
      <h2 style="font-size:16px">비밀번호 변경</h2>
      <form id="pwForm" class="fgrid"><label class="fld"><span>새 비밀번호 (8자 이상)</span><input name="pw" type="password" minlength="8" required autocomplete="new-password"></label><label class="fld"><span>새 비밀번호 확인</span><input name="pw2" type="password" minlength="8" required autocomplete="new-password"></label><p class="formmsg wide" id="pwMsg" role="status"></p><div class="wide"><button class="btn" type="submit">비밀번호 바꾸기</button></div></form>
      <h2 style="font-size:16px;margin-top:12px">회원 탈퇴</h2>
      <p class="note" style="margin:0">탈퇴하면 관심 목록과 내 정보가 바로 지워지고 되돌릴 수 없어요.${a ? " 중개사 정보와 올린 매물, 사진도 함께 지워집니다." : ""}</p>
      <form id="leaveForm" class="fgrid"><label class="fld wide"><span>확인을 위해 <b>탈퇴합니다</b> 라고 적어주세요</span><input name="confirm" autocomplete="off" required></label><p class="formmsg wide" id="leaveMsg" role="status"></p><div class="wide"><button class="btn" type="submit" style="color:var(--hot);border-color:var(--hot)">회원 탈퇴</button></div></form></div>`
        : ""
    }
  </section>`;
}

/* ---------- 약관·개인정보처리방침 ---------- */
const DRAFT_NOTE = "";
function legalPage(title, body) {
  return `<article class="formcard wide legal"><h1>${title}</h1>${DRAFT_NOTE}${body}<p class="note">시행일: ${LEGAL_DATE} · 운영자: ${esc(OPERATOR())}</p></article>`;
}
