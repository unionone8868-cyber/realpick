/* 리얼픽 등급 순위
 * 들어 있는 부분: 등급 순위 페이지(#rank): 진행 중 법원경매 물건을 등급으로 줄 세우기
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ───── 리얼픽 등급 순위: 시세보다 싸게 시작하는 진행 중 법원경매 물건(할인율 상위 600건)을 등급으로 다시 줄 세운다 ───── */
const RANK = { tab: "all", cat: "전체", rows: null, loading: false, key: "", shown: 30 };
const RANK_TABS = [
  ["all", "전체 순위"],
  ...(S_GRADE_ON ? [["S", "S등급"]] : []),
  ["A", "A등급"],
  ["B", "B등급"],
  ["known", "권리 확인됨"],
  ["clean", "권리 깨끗"],
  ["special", "특수물건"],
];
const GORD = (g) => "SABCDE".indexOf(g) + 1 || 9;
async function rankLoad() {
  const key = RANK.cat;
  if ((RANK.loading && RANK.key === key) || (RANK.key === key && RANK.rows)) return;
  RANK.loading = true;
  RANK.key = key;
  RANK.rows = null;
  const cats = AUC_CATS.find((c) => c[0] === RANK.cat)?.[1];
  let all = [];
  try {
    if (srvOnAny()) {
      // 감정가 10% 이상만 서버에서 고르고, 할인율 큰 순 1,000건을 한 번에(5번 나눠 동시에) 받아 -85% 밑 극단값은 아래에서 뺀다
      const js = await Promise.all(
        [0, 200, 400, 600, 800].map((off) =>
          srvRpc("court_search", {
            p: { cheap: true, rMin: 10, sort: "disc", group: false, offset: off, limit: 200, ...(cats ? { cats } : {}) },
          }).catch(() => null),
        ),
      );
      js.forEach((j) => {
        all = all.concat((j?.items || []).map((g) => courtX({ ...g.d, _d: false })));
      });
      const have = new Set(AUC.items.map((i) => i.id));
      all.forEach((i) => {
        if (!have.has(i.id)) {
          AUC.items.push(i);
          have.add(i.id);
        }
      });
    } else {
      if (!COURT.loaded) await loadCourt();
      all = AUC.items
        .filter(
          (i) =>
            i.src === "court" &&
            aucDday(i)[1] !== "closed" &&
            cheapOK(i) &&
            i.compare.minVsEst < 0 &&
            i.compare.minVsEst > -85 &&
            !(+i.ratio && +i.ratio < 10) &&
            (!cats || cats.includes(i.cat)),
        )
        .sort((a, b) => a.compare.minVsEst - b.compare.minVsEst)
        .slice(0, 600);
    }
  } catch (e) {}
  if (RANK.key !== key) return;
  // 감정가의 10% 밑으로 떨어진 극단 물건·시세 차이가 너무 큰(-85% 밑) 물건은 추정이 불안해 순위에서 뺀다. 같은 등급이면 권리 확인된 물건 → 점수 → 비교 거래가 많은(믿을 만한) 물건 순
  RANK.rows = all
    .filter((it) => it.compare && it.compare.minVsEst > -85 && !(+it.ratio && +it.ratio < 10))
    .slice(0, 600)
    .map((it) => ({ it, ...aucGrade(it), tags: specialTags(it) }))
    .filter((r) => r.grade !== "-")
    // 같은 등급 안에서는 명세서로 권리를 확인한 물건을 먼저 (확인 전 물건은 등급이 바뀔 수 있어서)
    .sort(
      (a, b) =>
        GORD(a.grade) - GORD(b.grade) || (a.level === "unknown") - (b.level === "unknown") || b.score - a.score || cheapRank(a.it, b.it),
    );
  RANK.loading = false;
  softRender();
}
function viewRank() {
  if ((!RANK.rows && !RANK.loading) || RANK.key !== RANK.cat) AFTER.push(rankLoad);
  const rows = (RANK.rows || []).filter(
    (r) =>
      RANK.tab === "all" ||
      (RANK.tab === "S" && r.grade === "S") ||
      (RANK.tab === "A" && r.grade === "A") ||
      (RANK.tab === "B" && r.grade === "B") ||
      (RANK.tab === "known" && r.level !== "unknown") ||
      (RANK.tab === "clean" && (r.level === "low" || r.level === "none") && !r.tags.length) ||
      (RANK.tab === "special" && r.tags.length),
  );
  const cnt = (k) =>
    (RANK.rows || []).filter(
      (r) =>
        k === "all" ||
        (k === "S" && r.grade === "S") ||
        (k === "A" && r.grade === "A") ||
        (k === "B" && r.grade === "B") ||
        (k === "known" && r.level !== "unknown") ||
        (k === "clean" && (r.level === "low" || r.level === "none") && !r.tags.length) ||
        (k === "special" && r.tags.length),
    ).length;
  return `<section class="block">${secHead("가격·시세·유찰·명세서 권리로 매긴 리얼픽 등급 순", "등급 순위")}
    <nav class="subnav" aria-label="경공매 메뉴"><a href="#auctions">물건 목록</a><a href="#rank" aria-current="page">🏆 등급 순위</a><a href="#track">📋 예측 성적표</a><a href="#market">📊 시장 리포트</a><a href="#analyze">🔎 경매 분석기</a></nav>
    <div class="tabs" role="tablist">${RANK_TABS.map(([k, l]) => `<button type="button" aria-pressed="${RANK.tab === k}" data-ranktab="${k}">${l}${RANK.rows ? ` <span class="num">${cnt(k).toLocaleString()}</span>` : ""}</button>`).join("")}</div>
    <div class="rank-cats">${AUC_CATS.filter(
      ([k]) => ["전체", "아파트", "오피스텔", "빌라", "단독·다가구"].includes(k) || /상가|토지|공장/.test(k),
    )
      .map(([k]) => `<button type="button" class="tchip" aria-pressed="${RANK.cat === k}" data-rankcat="${esc(k)}">${esc(k)}</button>`)
      .join("")}</div>
    <div class="note" style="margin:8px 0 14px">시세보다 싸게 시작하는 법원경매 600건을 등급 점수로 줄 세운 참고용 순위예요. <details class="rk-more"><summary>자세히</summary>감정가의 10% 밑이거나 시세보다 많이 싼 극단 물건은 추정이 불안해 뺐어요. <b>특수물건</b>(지분·유치권·법정지상권 등)은 빼지 않고 꼬리표로 표시해요. 권리는 매각물건명세서가 나온 물건만 반영되고, 점선 테두리에 <b>?</b>가 붙은 등급은 명세서 반영 전이라 바뀔 수 있어요.</details></div>
    ${
      RANK.loading || !RANK.rows
        ? '<div class="empty">물건을 불러와 등급을 매기는 중이에요…</div>'
        : !rows.length
          ? '<div class="empty">이 조건에 맞는 물건이 없어요.</div>'
          : `<div class="rail rank-rail">${rows
              .slice(0, RANK.shown)
              .map((r, i) => `<div class="rank-it"><span class="rank-no num">${i + 1}</span>${aucCard(r.it)}</div>`)
              .join(
                "",
              )}</div>${rows.length > RANK.shown ? `<div style="text-align:center;margin-top:14px"><button type="button" class="btn" data-rankmore>더 보기 (${(rows.length - RANK.shown).toLocaleString()}건 남음)</button></div>` : ""}`
    }
  </section>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-ranktab]");
  if (t) {
    RANK.tab = t.dataset.ranktab;
    RANK.shown = 30;
    render();
    return;
  }
  const c = e.target.closest("[data-rankcat]");
  if (c) {
    RANK.cat = c.dataset.rankcat;
    RANK.shown = 30;
    render();
    return;
  }
  if (e.target.closest("[data-rankmore]")) {
    RANK.shown += 30;
    softRender();
  }
});
