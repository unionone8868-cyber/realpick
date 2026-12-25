/* 리얼픽 앱(PWA)·스토어 앱 연결
 * 들어 있는 부분: 앱(PWA) · 스토어 앱(Capacitor) 연결
 * 주요 함수: installSnoozed, showInstallBar
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 앱(PWA) ================= */
const IS_APP = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || !!window.Capacitor;
if (IS_APP) document.documentElement.classList.add("is-app");
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !window.Capacitor) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
// 바로가기(AI 상담)로 열리면 AI 창 열기
if (/[?&]ai=1/.test(location.search)) setTimeout(() => document.getElementById("fab")?.click(), 600);
// 설치 안내: 휴대폰 웹에서만, 닫으면 14일 동안 다시 안 띄움
let DEFER_INSTALL = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  DEFER_INSTALL = e;
  showInstallBar();
});
function installSnoozed() {
  try {
    return Date.now() < +(localStorage.getItem("rp_install_snooze") || 0);
  } catch (e) {
    return false;
  }
}
function showInstallBar() {
  if (IS_APP || installSnoozed() || document.documentElement.classList.contains("embed") || document.getElementById("installBar")) return;
  const ua = navigator.userAgent;
  const inApp = /NAVER|KAKAOTALK|Instagram|FBAN|FBAV|Line\/|DaumApps|whale.*mobile/i.test(ua) && !/SamsungBrowser/i.test(ua);
  const ios = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua) && !inApp;
  const android = /android/i.test(ua);
  if (!DEFER_INSTALL && !ios && !inApp && !(android && /SamsungBrowser/i.test(ua))) return;
  if (innerWidth > 900) return;
  const b = document.createElement("div");
  b.id = "installBar";
  b.className = "install-bar";
  // 네이버·카카오톡 등 앱 안 브라우저: 설치가 안 되므로 크롬(안드로이드)·Safari(아이폰)로 열도록 안내
  const here = location.href.replace(/^https?:\/\//, "");
  const chromeIntent = `intent://${here.split("#")[0]}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.href)};end`;
  const msg = DEFER_INSTALL
    ? "홈 화면에 설치하면 앱처럼 바로 열려요"
    : inApp
      ? android
        ? "이 화면에서는 설치가 안 돼요. <b>크롬</b>에서 열어 설치해 주세요"
        : "오른쪽 아래·위 <b>⋯</b> 메뉴 → <b>Safari로 열기</b> 후 설치해 주세요"
      : ios
        ? "Safari 아래 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>"
        : "메뉴(≡) → <b>현재 페이지 추가</b> → <b>홈 화면</b>";
  const btn = DEFER_INSTALL
    ? '<button type="button" class="btn primary sm" id="installGo">설치</button>'
    : inApp && android
      ? `<a class="btn primary sm" href="${chromeIntent}">크롬으로 열기</a>`
      : "";
  b.innerHTML = `<img src="icons/icon-96.png" alt=""><div><b>리얼픽 앱으로 보기</b><span>${msg}</span></div>${btn}<button type="button" class="install-x" id="installX" aria-label="닫기">×</button>`;
  document.body.appendChild(b);
  document.getElementById("installGo")?.addEventListener("click", async () => {
    b.remove();
    DEFER_INSTALL.prompt();
    try {
      await DEFER_INSTALL.userChoice;
    } catch (e) {}
    DEFER_INSTALL = null;
  });
  document.getElementById("installX").addEventListener("click", () => {
    b.remove();
    try {
      localStorage.setItem("rp_install_snooze", String(Date.now() + 14 * 864e5));
    } catch (e) {}
  });
}
setTimeout(showInstallBar, 4000);

/* ================= 스토어 앱(Capacitor) 연결 ================= */
if (window.Capacitor) {
  const P = window.Capacitor.Plugins || {};
  try {
    P.StatusBar?.setStyle?.({ style: "DARK" });
    P.StatusBar?.setBackgroundColor?.({ color: "#0F1B3D" });
  } catch (e) {}
  setTimeout(() => {
    try {
      P.SplashScreen?.hide?.();
    } catch (e) {}
  }, 300);
  // 안드로이드 뒤로가기: 이전 화면 → 메인에서는 두 번 누르면 종료
  let lastBack = 0;
  P.App?.addListener?.("backButton", () => {
    const r = route();
    const dr = document.getElementById("drawer");
    if (dr && !dr.hidden && !document.body.classList.contains("dock")) {
      document.getElementById("closeChat")?.click();
      return;
    }
    if (r && r !== "home") {
      history.length > 1 ? history.back() : (location.hash = "#home");
      return;
    }
    if (Date.now() - lastBack < 1800) {
      P.App.exitApp();
      return;
    }
    lastBack = Date.now();
    toast("한 번 더 누르면 종료돼요");
  });
  // 외부 사이트(온비드 원문, 법원경매 등)는 앱 안이 아니라 브라우저 창으로 열기
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target.closest('a[href^="http"]');
      if (!a) return;
      const u = new URL(a.href);
      if (u.origin === location.origin) return;
      e.preventDefault();
      try {
        P.Browser?.open?.({ url: a.href });
      } catch (_) {
        location.href = a.href;
      }
    },
    true,
  );
}
