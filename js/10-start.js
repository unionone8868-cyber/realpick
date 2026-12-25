/* 리얼픽 시작
 * 들어 있는 부분: 첫 화면 그리기·자료 받기 시작 (반드시 맨 마지막 쪽에서 실행)
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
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
