/* 리얼픽 경공매 시장 리포트·매각 결과
 * 들어 있는 부분: 공매 시장 리포트 (현재 진행 물건 기준) · 등급 검증: 그날 매긴 등급 vs 실제 낙찰 결과 (주소: #gradecheck)
 * 주요 함수: mkStat, mkRows, mkBars, mkTable, viewMarket, mkSrcNav, viewCalc, calcOutHtml, calcHints, loadGradeCheck, viewGradeCheck, viewAuction, readAdv
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 공매 시장 리포트 (현재 진행 물건 기준) ================= */
let MK = { sido: "전체", cat: "전체", src: "court" };
const mkC = () => MK.src !== "onbid";
const MK_FB = [
  ["유찰 없음", 0, 0],
  ["1회", 1, 1],
  ["2회", 2, 2],
  ["3회", 3, 3],
  ["4회", 4, 4],
  ["5회", 5, 5],
  ["6~9회", 6, 9],
  ["10회+", 10, 999],
];
const MK_PB = [
  ["1억 미만", 0, 1e8],
  ["1~3억", 1e8, 3e8],
  ["3~5억", 3e8, 5e8],
  ["5~10억", 5e8, 1e9],
  ["10~30억", 1e9, 3e9],
  ["30억 이상", 3e9, Infinity],
];
const mkAvg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function mkStat(rows) {
  const r = rows.map((i) => i.ratio).filter((v) => v > 0 && v <= 150),
    f = rows.map((i) => i.fails || 0);
  const cmp = rows.filter((i) => i.compare && i.compare.minVsEst != null);
  return {
    n: rows.length,
    ratio: mkAvg(r),
    fails: mkAvg(f),
    cmpN: cmp.length,
    cheap: cmp.length ? (cmp.filter((i) => i.compare.minVsEst < 0).length / cmp.length) * 100 : null,
  };
}
function mkRows() {
  const cats = AUC_CATS.find((c) => c[0] === MK.cat)?.[1];
  return AUC.items.filter(
    (i) =>
      aucDday(i)[1] !== "closed" &&
      (mkC() ? i.src === "court" : i.src !== "court") &&
      (MK.sido === "전체" || i.sido === MK.sido) &&
      (!cats || cats.includes(i.cat)),
  );
}
const mkPct = (v) => (v == null ? "-" : v.toFixed(1) + "%");
function mkBars(data, { unit = "%", max, hl, fmt, W = 560 } = {}) {
  const H = 210,
    pb = 44,
    pt = 26,
    bw = (W - 20) / data.length,
    mx = max || Math.max(...data.map((d) => d.v || 0), 1);
  return `<div class="mk-scroll"><svg class="mk-svg" viewBox="0 0 ${W} ${H}" role="img" style="min-width:${W > 800 ? 640 : 0}px">${[0, 0.5, 1].map((t) => `<line x1="10" x2="${W - 10}" y1="${pt + (H - pb - pt) * (1 - t)}" y2="${pt + (H - pb - pt) * (1 - t)}" class="mk-grid"/>`).join("")}
  ${data
    .map((d, k) => {
      const h = d.v == null ? 0 : ((H - pb - pt) * d.v) / mx,
        x = 10 + k * bw + bw * 0.18,
        w = bw * 0.64,
        y = H - pb - h;
      return `<g><title>${esc(d.l)} · ${d.v == null ? "-" : fmt ? fmt(d.v) : d.v.toFixed(1) + unit} · ${d.n ?? ""}건</title><rect x="${x}" y="${y}" width="${w}" height="${Math.max(h, 0)}" rx="4" class="${hl && hl(d, k) ? "mk-hl" : "mk-bar"}"/>
    <text x="${x + w / 2}" y="${y - 7}" class="mk-val">${d.v == null ? "" : fmt ? fmt(d.v) : Math.round(d.v) + unit}</text>
    <text x="${x + w / 2}" y="${H - pb + 17}" class="mk-lbl">${esc(d.l)}</text>${d.n != null ? `<text x="${x + w / 2}" y="${H - pb + 33}" class="mk-sub">${d.n.toLocaleString()}건</text>` : ""}</g>`;
    })
    .join("")}</svg></div>`;
}
function mkTable(groups, label) {
  const mx = Math.max(...groups.map((g) => g.s.n), 1);
  return `<div class="mk-tbl"><div class="mk-tr mk-th"><span>${label}</span><span>물건 수</span><span>평균 최저가율</span><span>평균 유찰</span><span>시세보다 싼 비율</span></div>
  ${groups.map((g) => `<div class="mk-tr"><span>${g.link ? `<a href="#market" data-mksido="${esc(g.k)}">${esc(g.k)}</a>` : esc(g.k)}</span><span class="mk-nbar"><i style="width:${((g.s.n / mx) * 100).toFixed(1)}%"></i><b>${g.s.n.toLocaleString()}</b></span><span class="num">${mkPct(g.s.ratio)}</span><span class="num">${g.s.fails == null ? "-" : g.s.fails.toFixed(1) + "회"}</span><span class="num">${g.s.cheap == null ? '<em class="note">비교 없음</em>' : mkPct(g.s.cheap) + ` <em class="note">/${g.s.cmpN}</em>`}</span></div>`).join("")}</div>`;
}
function viewMarket() {
  if (mkC() && !COURT.loaded) {
    AFTER.push(loadCourt);
    return `<section class="block">${secHead("법원경매 · 매각 결과와 진행 물건", "경공매 시장 리포트")}${mkSrcNav()}<div class="empty">법원경매 물건을 불러오는 중이에요…</div></section>`;
  }
  if (!AUC.loaded)
    return `<section class="block">${secHead("경매·공매", "경공매 시장 리포트")}<div class="empty">데이터를 불러오는 중이에요…</div></section>`;
  const all = AUC.items.filter((i) => aucDday(i)[1] !== "closed" && (mkC() ? i.src === "court" : i.src !== "court"));
  const SD17 = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|전남광주)$/;
  const sidos = Object.entries(
    all.reduce((m, i) => {
      if (i.sido && SD17.test(i.sido)) m[i.sido] = (m[i.sido] || 0) + 1;
      return m;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const rows = mkRows(),
    S = mkStat(rows);
  const now = Date.now(),
    wk = rows.filter((i) => {
      const t = Date.parse((i.bidEnd || "").replace(" ", "T") + ":00+09:00");
      return t > now && t - now < 7 * 864e5;
    }).length;
  const deep = rows.filter((i) => (i.fails || 0) >= 3),
    deepS = mkStat(deep),
    freshS = mkStat(rows.filter((i) => !(i.fails > 0) && !i.relist));
  const fb = MK_FB.map(([l, a, b]) => {
    const g = rows.filter((i) => (i.fails || 0) >= a && (i.fails || 0) <= b);
    return { l, v: mkStat(g).ratio, n: g.length };
  });
  const pb = MK_PB.map(([l, a, b]) => ({ l, v: rows.filter((i) => i.minp >= a && i.minp < b).length, n: null }));
  const weeks = [...Array(6)].map((_, k) => {
    const s = +TODAY + k * 7 * 864e5,
      e = s + 7 * 864e5,
      d = new Date(s);
    const n = rows.filter((i) => {
      const t = Date.parse((i.bidEnd || "").slice(0, 10) + "T00:00:00+09:00");
      return t >= s && t < e;
    }).length;
    return { l: k === 0 ? "이번 주" : `${d.getMonth() + 1}/${d.getDate()}~`, v: n, n: null };
  });
  const groups =
    MK.sido === "전체"
      ? sidos
          .map(([k]) => ({ k, link: true, s: mkStat(rows.filter((i) => i.sido === k)) }))
          .filter((g) => g.s.n)
          .slice(0, 17)
      : Object.entries(
          rows.reduce((m, i) => {
            const k = i.sgg || "기타";
            (m[k] = m[k] || []).push(i);
            return m;
          }, {}),
        )
          .map(([k, a]) => ({ k, s: mkStat(a) }))
          .sort((a, b) => b.s.n - a.s.n)
          .slice(0, 15);
  const catG = AUC_CATS.slice(1)
    .map(([k, c]) => ({ k, s: mkStat(rows.filter((i) => c.includes(i.cat))) }))
    .filter((g) => g.s.n);
  const picks = rows
    .filter(
      (i) =>
        cheapOK(i) &&
        i.compare.minVsEst != null &&
        i.compare.count >= 5 &&
        i.compare.minVsEst < -10 &&
        i.compare.minVsEst > -60 &&
        !/지분/.test(i.title + (i.usage || "")),
    )
    .sort(cheapRank)
    .slice(0, 6);
  const place = MK.sido === "전체" ? "전국" : MK.sido,
    kind = MK.cat === "전체" ? (mkC() ? "경매 물건" : "공매 물건") : MK.cat;
  const lines = [];
  if (deepS.n && freshS.ratio != null && deepS.ratio != null)
    lines.push(
      `${place} ${kind} 중 <b>3회 이상 유찰</b>된 물건은 ${deepS.n.toLocaleString()}건으로, 최저가가 감정가의 평균 <b>${Math.round(deepS.ratio)}%</b>까지 내려와 있어요. 유찰 없는 물건은 ${Math.round(freshS.ratio)}%예요.`,
    );
  if (S.cheap != null && S.cmpN >= 10)
    lines.push(
      `주변 실거래가와 비교할 수 있는 ${S.cmpN.toLocaleString()}건 가운데 <b>${Math.round(S.cheap)}%</b>는 최저가가 시세 추정치보다 낮아요.`,
    );
  if (wk) lines.push(`앞으로 7일 안에 입찰이 마감되는 물건이 <b>${wk.toLocaleString()}건</b> 있어요.`);
  if (rows.length && rows.length < 30) lines.push(`물건 수가 ${rows.length}건으로 적어서 통계는 참고만 해 주세요.`);
  const kpi = (t, v, s) => `<div class="mk-kpi"><span>${t}</span><b>${v}</b><small>${s}</small></div>`;
  return `<section class="block mk">${secHead(mkC() ? "법원경매 · 매각 결과와 진행 물건" : "온비드 공매 · 낙찰 결과와 진행 물건", "경공매 시장 리포트")}
  <nav class="subnav" aria-label="경공매 메뉴"><a href="#auctions">물건 목록</a><a href="#rank">🏆 등급 순위</a><a href="#market" aria-current="page">📊 시장 리포트</a><a href="#analyze">🔎 경매 물건 분석기</a><a href="#calc">🧮 수익률 계산기</a></nav>
  ${mkSrcNav()}
  <div class="mk-filter"><select id="mkSido" aria-label="지역"><option value="전체">전국 (${all.length.toLocaleString()})</option>${sidos.map(([s, n]) => `<option value="${esc(s)}" ${s === MK.sido ? "selected" : ""}>${esc(s)} (${n.toLocaleString()})</option>`).join("")}</select>
    <div class="tabs">${AUC_CATS.map(([k]) => `<button type="button" data-mkcat="${k}" aria-pressed="${k === MK.cat}">${k}</button>`).join("")}</div></div>
  ${
    !rows.length
      ? '<div class="empty">조건에 맞는 진행 중 물건이 없어요.</div>'
      : `
  <div class="mk-kpis">${kpi("진행 중인 물건", S.n.toLocaleString() + "건", place + " · " + kind)}${kpi("평균 최저가율", mkPct(S.ratio), "감정가 대비 최저입찰가")}${kpi("평균 유찰 횟수", S.fails == null ? "-" : S.fails.toFixed(1) + "회", `3회 이상 ${deep.length.toLocaleString()}건`)}${kpi("7일 내 마감", wk.toLocaleString() + "건", "입찰 마감 기준")}</div>
  ${lines.length ? `<div class="mk-brief"><b>한눈에 보기</b><ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul></div>` : ""}
  <h2 class="mk-h">낙찰 결과로 보는 시장</h2>
  <div class="mk-grid" style="margin-bottom:22px">${mkResultHtml()}</div>
  ${mkC() ? `<h2 class="mk-h">리얼픽 예상 낙찰가는 얼마나 맞았나 <a class="note" href="#track" style="font-size:13px;font-weight:600">전체 성적표 →</a></h2><div style="margin-bottom:22px">${mkDoneHtml()}</div>` : ""}
  <h2 class="mk-h">지금 진행 중인 물건</h2>
  <div class="mk-grid">
    <div class="panel mk-card wide"><h3>유찰될수록 최저가는 얼마나 내려가나</h3><p class="note">유찰 횟수별로 최저입찰가가 감정가의 몇 %인지 평균을 냈어요.</p>${mkBars(fb, { max: 110, hl: (d, k) => k >= 3, W: 1100 })}</div>
    <div class="panel mk-card wide"><h3>${MK.sido === "전체" ? "지역별 현황" : esc(MK.sido) + " 시·군·구별 현황"}</h3><p class="note">${MK.sido === "전체" ? "지역 이름을 누르면 시·군·구별로 볼 수 있어요." : '<a href="#market" data-mksido="전체">← 전국으로 돌아가기</a> '} 시세보다 싼 비율은 주변 실거래가와 비교된 물건만 계산해요.</p>${mkTable(groups, MK.sido === "전체" ? "시·도" : "시·군·구")}</div>
    ${MK.cat === "전체" ? `<div class="panel mk-card wide"><h3>종류별 비교</h3>${mkTable(catG, "종류")}</div>` : ""}
    <div class="panel mk-card"><h3>최저가 가격대</h3><p class="note">최저입찰가 기준 물건 수</p>${mkBars(pb, { fmt: (v) => v.toLocaleString() + "건" })}</div>
    <div class="panel mk-card"><h3>입찰 마감 일정</h3><p class="note">주별로 마감되는 물건 수</p>${mkBars(weeks, { fmt: (v) => v.toLocaleString() + "건", hl: (d, k) => k === 0 })}</div>
    <div class="panel mk-card wide"><h3>시세 대비 할인 폭이 큰 물건</h3><p class="note">최저가가 주변 실거래 추정가보다 많이 낮은 순서예요. 비교 거래 5건 이상이고, 지분 물건과 차이가 지나치게 큰(60% 초과) 물건은 뺐어요. 지분·토지 별도 여부는 꼭 상세에서 확인하세요.</p>
      ${picks.length ? `<div class="mk-picks">${picks.map((i) => `<a class="mk-pick" href="#auc-${esc(i.id)}"><span class="note">${esc(i.sgg || i.sido || "")} · ${esc((i.usage || "").split(" > ").pop())} · 유찰 ${i.fails || 0}회</span><b>${esc(i.title)}</b><span>최저가 ${wonKRW(i.minp)} <em class="mk-off">시세보다 ${Math.abs(i.compare.minVsEst).toFixed(0)}% ↓</em></span></a>`).join("")}</div>` : '<div class="note">이 조건에서는 비교 가능한 물건이 없어요.</div>'}</div>

  </div>
  <p class="note" style="margin-top:14px">기준: ${mkC() ? `대법원 법원경매정보 매각결과(낙찰 결과 영역)${MKT.data?.updatedAtC ? " · " + fmtTime(MKT.data.updatedAtC) + " 갱신" : ""}, 법원경매정보에 올라온 매각 예정 물건${COURT.updatedAt ? " · " + fmtTime(COURT.updatedAt) + " 동기화" : ""}` : `온비드 입찰결과(낙찰 결과 영역)${MKT.data?.updatedAt ? " · " + fmtTime(MKT.data.updatedAt) + " 갱신" : ""}, 온비드에 올라온 진행 중·예정 공매 물건${AUC.updatedAt ? " · " + fmtTime(AUC.updatedAt) + " 동기화" : ""}`}. 통계는 참고용이며 투자 권유가 아니에요.</p>`
  }
  </section>`;
}
function mkSrcNav() {
  return `<div class="tabs" role="group" aria-label="자료 구분" style="margin:0 0 12px">${[
    ["court", "법원경매"],
    ["onbid", "온비드 공매"],
  ]
    .map(([k, t]) => `<button type="button" data-mksrc="${k}" aria-pressed="${MK.src === k}">${t}</button>`)
    .join("")}</div>`;
}
document.addEventListener("click", (e) => {
  const sr = e.target.closest("[data-mksrc]");
  if (sr) {
    MK.src = sr.dataset.mksrc;
    MK.sido = "전체";
    render();
    return;
  }
  const c = e.target.closest("[data-mkcat]");
  if (c) {
    MK.cat = c.dataset.mkcat;
    render();
    return;
  }
  const s = e.target.closest("[data-mksido]");
  if (s) {
    e.preventDefault();
    MK.sido = s.dataset.mksido;
    render();
    scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "mkSido") {
    MK.sido = e.target.value;
    render();
  }
});
function viewCalc() {
  const c = CALC;
  return `<section class="block calc">${secHead("경매·공매 수익률 계산", "수익률 계산기")}
  <p class="note" style="margin:-6px 0 16px">낙찰받고 팔거나 세를 놓을 때 <b>내 돈이 얼마 들고, 얼마가 남는지</b> 계산해요. 금액은 만원 단위로 넣어 주세요.${c.src ? ` <span class="srcchip">불러온 물건: <a href="#auc-${esc(c.src.id)}">${esc(c.src.title)}</a></span>` : ""}</p>
  <div class="calc-grid"><form id="calcForm" class="calc-form" autocomplete="off" onsubmit="return false">
    <fieldset><legend>1. 물건</legend>
      <label class="cf full"><span>물건 이름 (선택)</span><div class="cin"><input name="name" value="${esc(c.name)}" placeholder="예: 대구지방법원 2024타경0000"></div></label>
      <label class="cf"><span>종류</span><div class="cin"><select name="type">${[
        ["house", "아파트·주택"],
        ["biz", "오피스텔·상가·업무"],
        ["land", "토지"],
      ]
        .map(([v, t]) => `<option value="${v}" ${c.type === v ? "selected" : ""}>${t}</option>`)
        .join("")}</select></div></label>
      ${cin("area", "전용면적", "㎡")}${cin("appr", "감정가")}${cin("minp", "최저가")}
    </fieldset>
    <fieldset><legend>2. 명의와 보유 현황 <span class="note" style="font-weight:500">세금이 크게 달라져요</span></legend>
      <div class="seg3" style="grid-column:1/-1">${Object.entries(OWNER_TXT)
        .map(([k, t]) => `<button type="button" data-calcowner="${k}" aria-pressed="${(c.owner || "person") === k}">${t}</button>`)
        .join("")}</div>
      ${c.type === "house" ? `<label class="cf"><span>${c.owner === "corp" ? "법인이 가진 주택 수" : "세대가 가진 주택 수"} <small class="note">(이 물건 포함)</small></span><div class="cin"><select name="houses">${[1, 2, 3, 4].map((v) => `<option value="${v}" ${+c.houses === v ? "selected" : ""}>${v === 4 ? "4채 이상" : v + "채"}</option>`).join("")}</select></div></label>` : ""}
      ${cin("gongsi", c.type === "land" ? "공시지가 합계 (선택)" : "공시가격 (선택)")}
      ${c.type === "house" && +c.houses >= 2 ? cin("otherG", "다른 주택 공시가격 합계") : ""}
      <label class="mini" style="grid-column:1/-1"><input type="checkbox" name="adj" ${c.adj ? "checked" : ""}> 조정대상지역 (서울 전역·경기 과천·광명·의왕·하남·성남 분당·수정·중원·수원 장안·팔달·영통·용인 수지·안양 동안)</label>
      ${c.type === "land" ? `<label class="mini" style="grid-column:1/-1"><input type="checkbox" name="nonbiz" ${c.nonbiz ? "checked" : ""}> 비사업용 토지 (나대지, 직접 농사짓지 않는 농지 등)</label>` : ""}
      ${c.owner === "corp" ? `<label class="mini" style="grid-column:1/-1"><input type="checkbox" name="corpSmall" ${c.corpSmall ? "checked" : ""}> 부동산 임대업 위주 소규모 법인 (성실신고 대상: 과세표준 2억 이하도 20%)</label>` : ""}
    </fieldset>
    <fieldset><legend>3. 입찰과 대출</legend>
      ${cin("bid", "입찰가 (낙찰 예상가)")}${cin("ltv", "대출 비율", "%")}${cin("rate", "대출 금리 (연)", "%")}${cin("months", "보유 기간", "개월")}
    </fieldset>
    <fieldset><legend>4. 낙찰 후 비용</legend>
      <label class="cf"><span>취득세 <label class="mini"><input type="checkbox" name="acqAuto" ${c.acqAuto ? "checked" : ""}> 자동 계산</label></span><div class="cin"><input name="acq" value="${esc(String(c.acq))}" inputmode="decimal" ${c.acqAuto ? "disabled" : ""}><i>만원</i></div><small data-h="acq"></small></label>
      ${cin("legal", "법무사·등기 비용")}${cin("evict", "명도비 (이사비 등)")}${cin("fix", "수리·인테리어")}${cin("assume", "인수하는 보증금")}${cin("mgmt", "밀린 관리비")}
    </fieldset>
    <fieldset><legend>5. 낙찰 후 계획</legend>
      <div class="seg3">${[
        ["sell", "팔기"],
        ["jeonse", "전세 놓기"],
        ["monthly", "월세 놓기"],
      ]
        .map(([k, t]) => `<button type="button" data-calcexit="${k}" aria-pressed="${c.exit === k}">${t}</button>`)
        .join("")}</div>
      ${
        c.exit === "sell"
          ? `${cin("sell", "매도 예상가")}${(c.owner || "person") === "person" && c.type === "house" && +c.houses === 1 ? `<label class="mini" style="grid-column:1/-1"><input type="checkbox" name="exempt" ${c.exempt ? "checked" : ""}> 1세대 1주택 비과세 대상 (2년 이상 보유, 조정대상지역에서 산 집은 2년 거주 등 요건 충족 시 · 12억 초과분은 과세)</label>` : ""}`
          : c.exit === "jeonse"
            ? cin("jdep", "전세 보증금")
            : `${cin("mdep", "월세 보증금")}${cin("rent", "월세", "만원/월")}`
      }
    </fieldset>
  </form>
  <div class="calc-out" id="calcOut">${calcOutHtml()}</div></div>
  <p class="note" style="margin-top:14px">세금은 2026년 12월 기준 법령과 2026년 12월 국회를 통과한 개정(2027·2028년 시행분)으로 계산했어요. 명의별 취득세 중과, 보유 중 재산세·종부세, 다주택·비사업용 토지 중과, 장기보유특별공제, 법인 추가 과세를 반영했어요.
  <br>아직 확정 전이라 보수적으로 둔 것: 2027년 이후 1주택 재산세 특례(연장안 국회 미확정 → 표준세율), 2028년 종부세 공정시장가액비율(3주택 이상·조정 다주택 80% 정부 발표 기준), 법인 비사업용 토지 2028년 20%(미반영).
  <br>반영하지 않은 것: 각종 감면·특례, 세부담 상한, 1주택 종부세 세액공제, 부가세(상가·사업자·법인의 건물분), 다른 소득·손익과의 합산(사업자·법인은 이 거래만 있다고 가정), 건강보험료. 공시가격을 비워 두면 시세로 추정해요(주택 69%, 토지 65%, 건물 60%).
  <br>정확한 세금은 홈택스·위택스 모의계산이나 세무사에게 꼭 확인하세요.</p>
  </section>`;
}
function calcOutHtml() {
  const c = CALC,
    r = calcRun(c);
  if (!r.bid)
    return `<div class="co-empty"><b>입찰가를 넣으면 결과가 바로 나와요</b><span class="note">공매 물건 상세 화면의 '수익률 직접 계산해 보기'를 누르면 물건 정보가 자동으로 채워져요.</span></div>`;
  const bars = [
    ["취득세", r.acq],
    ["법무사·등기", r.legal],
    ["명도비", r.evict],
    ["수리·인테리어", r.fix],
    ["인수 보증금", r.assume],
    ["밀린 관리비", r.mgmt],
    ["대출 이자", r.interest],
    ["보유세 (재산세·종부세)", r.holdTax],
    ...(c.exit === "sell"
      ? [
          [r.taxName || "양도세", r.cgt],
          ["중개수수료", r.fee],
        ]
      : []),
  ].filter(([, v]) => v > 0);
  const mx = Math.max(1, ...bars.map(([, v]) => v));
  const warn = [];
  if (c.exit === "sell" && r.sell && r.bid >= r.sell) warn.push("입찰가가 매도 예상가보다 높거나 같아요.");
  if (c.exit === "sell" && r.owner === "person" && r.months < 24 && !c.exempt && r.cgt > 0)
    warn.push(
      `개인이 2년 안에 팔면 양도세율이 ${r.type === "house" ? "60~70%" : "40~50%"}로 높아요. 보유 기간을 늘리거나 아래 명의별 비교를 보세요.`,
    );
  if (r.owner === "corp" && r.type === "house")
    warn.push("법인이 주택을 사면 취득세 12%, 종부세 공제 없음(2.7~5%), 팔 때 추가 과세 20%가 붙어요.");
  if (r.type === "house" && r.n >= 2 && !+String(c.otherG || "").replace(/,/g, ""))
    warn.push("다른 주택 공시가격 합계를 넣지 않으면 종부세가 실제보다 적게 나올 수 있어요.");
  if (r.gEst && r.holdTax > 0) warn.push(`공시가격을 몰라서 ${M(r.g)}로 추정해 보유세를 계산했어요. 실제 공시가격을 넣으면 더 정확해요.`);
  if (r.assume > 0) warn.push("인수 보증금은 낙찰가와 별도로 임차인에게 돌려줘야 하는 돈이에요.");
  if (c.exit === "jeonse" && r.dep > r.bid) warn.push("전세 보증금이 낙찰가보다 커요. 역전세 위험을 확인하세요.");
  let hero = "";
  if (c.exit === "sell")
    hero = `<div class="co-hero ${r.profit < 0 ? "neg" : ""}"><span>예상 순수익</span><b class="num">${M(r.profit)}</b><div class="co-sub"><span>내 돈 대비 <b>${pctTxt(r.roi)}</b></span><span>연 환산 <b>${pctTxt(r.annual)}</b></span></div></div>`;
  else if (c.exit === "jeonse")
    hero = `<div class="co-hero"><span>전세 놓은 뒤 묶이는 내 돈</span><b class="num">${M(Math.max(0, r.gap))}</b><div class="co-sub"><span>전세가율 <b>${Math.round(r.jr)}%</b></span><span>${r.gap < 0 ? "보증금이 더 많아 <b>" + M(-r.gap) + "</b> 남아요" : "대출은 전세금으로 갚는다고 가정"}</span></div></div>`;
  else
    hero = `<div class="co-hero ${r.yearNet < 0 ? "neg" : ""}"><span>연 순수익 (월세 − 대출 이자 − 보유세)</span><b class="num">${M(r.yearNet)}</b><div class="co-sub"><span>실투자금 대비 <b>${pctTxt(r.yield)}</b></span><span>실투자금 <b>${M(r.inv)}</b></span></div></div>`;
  const cmp =
    c.exit === "sell"
      ? [6, 12, 24, 36]
          .map((m) => {
            const x = calcRun(c, { months: m });
            return `<tr${m === r.months ? ' class="on"' : ""}><td>${m}개월</td><td class="num">${M(x.cgt)}</td><td class="num">${M(x.interest + x.holdTax)}</td><td class="num"><b>${M(x.profit)}</b></td></tr>`;
          })
          .join("")
      : "";
  const own =
    c.exit === "sell"
      ? Object.keys(OWNER_TXT).map((o) => {
          const x = calcRun(c, { owner: o, exempt: o === "person" && c.exempt });
          return [o, x];
        })
      : [];
  const best = own.length ? own.reduce((a, b) => (b[1].profit > a[1].profit ? b : a))[0] : "";
  const ownBox = own.length
    ? `<div class="co-box"><h3>명의별 비교 <span class="note" style="font-weight:500">같은 조건으로 계산</span></h3><table class="co-cmp"><thead><tr><th>명의</th><th>취득세</th><th>보유세</th><th>팔 때 세금</th><th>순수익</th></tr></thead><tbody>${own.map(([o, x]) => `<tr${o === (c.owner || "person") ? ' class="on"' : ""}><td>${OWNER_TXT[o]}${o === best ? ' <span class="co-best">유리</span>' : ""}</td><td class="num">${M(x.acq)}</td><td class="num">${M(x.holdTax)}</td><td class="num">${M(x.cgt)}</td><td class="num"><b>${M(x.profit)}</b></td></tr>`).join("")}</tbody></table><p class="note" style="margin-top:6px">매매사업자·법인은 이 거래만 있다고 가정했어요. 사업자 등록·기장·법인 운영 비용과 부가세는 빠져 있어요.</p></div>`
    : "";
  const taxBox =
    c.exit === "sell" && (r.why?.length || r.hold.length)
      ? `<div class="co-box"><h3>세금 계산 근거</h3><ul class="co-why">${[`취득세 ${r.acqRate}% (${OWNER_TXT[r.owner]}${r.type === "house" ? ` · ${r.n}주택${r.adj ? " · 조정대상지역" : ""}` : ""})`, ...r.hold.map((h) => `${h.y}년 6월 1일 보유: 재산세 ${M(h.prop)}${h.cpt ? ` + 종부세 ${M(h.cpt)}` : ""}`), ...(r.hold.length ? [] : ["보유 기간에 6월 1일이 없어 재산세·종부세가 없어요"]), `${r.taxName}: ${(r.why || []).join(" · ")} → ${M(r.cgt)} (지방소득세 포함)`].map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`
      : "";
  return `${hero}
  <div class="co-tiles"><div><span>내 돈 (초기 투자)</span><b class="num">${M(r.upfront)}</b></div><div><span>대출금</span><b class="num">${M(r.loan)}</b></div>
    <div><span>총 투자금</span><b class="num">${M(r.total)}</b></div><div><span>${c.exit === "sell" ? "총 비용" : "연 대출 이자"}</span><b class="num">${M(c.exit === "sell" ? r.costs : Math.round((r.loan * r.rate) / 100))}</b></div></div>
  <div class="co-box"><h3>돈이 나가는 순서</h3><ol class="co-steps"><li><span>입찰하는 날</span><b class="num">${r.deposit ? M(r.deposit) : "최저가의 10%"}</b><em>입찰보증금</em></li><li><span>잔금 내는 날</span><b class="num">${M(r.bid - r.loan - r.deposit)}</b><em>입찰가 − 대출 − 보증금</em></li><li><span>낙찰 후</span><b class="num">${M(r.acq + r.legal + r.evict + r.fix + r.assume + r.mgmt)}</b><em>세금·명도·수리 등</em></li></ol></div>
  ${bars.length ? `<div class="co-box"><h3>비용 구성</h3>${bars.map(([k, v]) => `<div class="co-bar"><span>${k}</span><i><s style="width:${Math.max(2, (v / mx) * 100)}%"></s></i><b class="num">${M(v)}</b></div>`).join("")}${c.acqAuto ? `<p class="note" style="margin-top:6px">취득세 ${r.acqRate}% 자동 적용 (지방교육세·농특세 포함)</p>` : ""}</div>` : ""}
  ${taxBox}${ownBox}
  ${cmp ? `<div class="co-box"><h3>언제 팔면 좋을까</h3><table class="co-cmp"><thead><tr><th>보유</th><th>${esc(r.taxName || "양도세")}</th><th>이자·보유세</th><th>순수익</th></tr></thead><tbody>${cmp}</tbody></table></div>` : ""}
  ${warn.length ? `<div class="co-warn">${warn.map((w) => `<p>${esc(w)}</p>`).join("")}</div>` : ""}`;
}
function calcHints() {
  document.querySelectorAll("#calcForm [data-h]").forEach((el) => {
    const k = el.dataset.h;
    let v = +String(CALC[k]).replace(/,/g, "");
    if (k === "acq" && CALC.acqAuto) {
      const r = calcRun(CALC);
      v = Math.round(r.acq / 1e4);
    }
    el.textContent = v ? "= " + M(v * 1e4) : "";
  });
}
document.addEventListener("input", (e) => {
  const f = e.target.closest("#calcForm");
  if (!f) return;
  const t = e.target;
  if (t.type === "checkbox") {
    CALC[t.name] = t.checked;
    if (t.name === "acqAuto") {
      f.acq.disabled = t.checked;
    }
  } else CALC[t.name] = t.value;
  const o = $("#calcOut");
  if (o) o.innerHTML = calcOutHtml();
  calcHints();
});
document.addEventListener("change", (e) => {
  if (e.target.closest("#calcForm") && e.target.tagName === "SELECT") {
    CALC[e.target.name] = e.target.value;
    if (["houses", "type"].includes(e.target.name)) {
      const y = scrollY;
      render();
      scrollTo(0, y);
      return;
    }
    const o = $("#calcOut");
    if (o) o.innerHTML = calcOutHtml();
    calcHints();
  }
});
document.addEventListener("click", (e) => {
  const x = e.target.closest("[data-calcexit]");
  if (x) {
    CALC.exit = x.dataset.calcexit;
    render();
    return;
  }
  const ow = e.target.closest("[data-calcowner]");
  if (ow) {
    CALC.owner = ow.dataset.calcowner;
    const y = scrollY;
    render();
    scrollTo(0, y);
    return;
  }
  const f = e.target.closest("[data-calcfrom]");
  if (f) {
    const it = AUC.items.find((i) => i.id === f.dataset.calcfrom) || (ANA.item?.id === f.dataset.calcfrom ? ANA.item : null);
    if (it) {
      // 유료 정보가 잠긴 물건은 예상 낙찰가 대신 최저가로 채움 (PAYWALL)
      CALC = { ...CALC_DEF(), ...calcPrefill(it, null, aucOpen(it) ? undefined : it.minp) };
    }
    return;
  }
  const ai = e.target.closest("[data-aucai]");
  if (ai) {
    const aid = ai.dataset.aucai;
    loadAucAI(aid, true);
    // 작성이 시작되면 정밀 리포트 맨 위 결론 카드로 이동해 써지는 걸 보여 줌 (로그인 필요 등 오류면 그대로)
    setTimeout(() => {
      const st = AUCAI[aid];
      if (st && (st.loading || st.live || st.data))
        document
          .querySelector(
            `.rpt[data-rpt="${CSS.escape(aid)}"] .rpt-ai-top, .rpt[data-rpt="${CSS.escape(aid)}"] .rpt-pro .rpt-sec:last-child`,
          )
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 700);
    return;
  }
  const fb = e.target.closest("[data-aifb]");
  if (fb) {
    aiFbSave(fb.dataset.aifb, +fb.dataset.v, fb);
    return;
  }
});

/* ---------- 등급 검증: 그날 매긴 등급 vs 실제 낙찰 결과 (주소: #grade-check) ---------- */
const GC = { loading: false, data: null, err: "" };
async function loadGradeCheck() {
  if (GC.loading || GC.data) return;
  GC.loading = true;
  try {
    const [a, b] = await Promise.all(
      ["grade-snap.json", "bid-results.json"].map((f) =>
        fetch(f + "?" + Date.now().toString().slice(0, -5)).then((r) => (r.ok ? r.json() : null)),
      ),
    );
    if (!a || !b) {
      GC.err = "아직 검증 자료가 없어요. 자동 수집이 하루 이상 돌면 생겨요.";
    } else {
      const rows = [];
      for (const r of b.rows || []) {
        const [no, d, won, win, minp, apsl, n] = r;
        const sn = a.items[no];
        if (!sn || sn.d > d) continue;
        const it = {
          id: "gc-" + no,
          title: sn.t,
          usage: sn.u,
          cat: sn.cat,
          org: sn.org,
          apsl: apsl || sn.apsl,
          minp: minp || sn.minp,
          fails: sn.fails,
          share: !!sn.sh,
          ratio: apsl || sn.apsl ? Math.round(((minp || sn.minp) / (apsl || sn.apsl)) * 1000) / 10 : null,
          compare: sn.c ? { ...sn.c, minVsEst: Math.round(((minp || sn.minp) / sn.c.est - 1) * 1000) / 10 } : { skip: "없음" },
        };
        const an = aucAnalyze(it);
        rows.push({ no, d, won, win, minp: it.minp, apsl: it.apsl, n, est: an.est, grade: an.grade, basis: an.basis || "none" });
      }
      GC.data = {
        rows,
        snapN: Object.keys(a.items).length,
        resN: (b.rows || []).length,
        since: Object.values(a.items).reduce((m, v) => (v.d < m ? v.d : m), "9999"),
      };
    }
  } catch (e) {
    GC.err = "자료를 읽지 못했어요: " + e.message;
  }
  GC.loading = false;
  if (route() === "grade-check") render();
}
function viewGradeCheck() {
  if (!GC.data && !GC.err) {
    AFTER.push(loadGradeCheck);
    return `<section class="block"><h2>등급 검증</h2><div class="empty">불러오는 중…</div></section>`;
  }
  if (GC.err) return `<section class="block"><h2>등급 검증</h2><div class="empty">${esc(GC.err)}</div></section>`;
  const med = (a) => {
    a = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y);
    return a.length ? a[Math.floor(a.length / 2)] : null;
  };
  const pc = (v) => (v == null ? "-" : Math.round(v) + "%");
  const G = ["A", "B", "C", "D", "E", "-"];
  const tbl = (basis, title, note) => {
    const R = GC.data.rows.filter((r) => r.basis === basis);
    return `<div class="panel" style="margin-top:14px"><h3 style="margin:0 0 4px">${title} <span class="note">결과 ${R.length}건</span></h3><p class="note" style="margin:0 0 10px">${note}</p>
    <div class="tablewrap"><table class="mtable"><thead><tr><th>등급</th><th class="r">결과 수</th><th class="r">낙찰된 비율</th><th class="r">낙찰가 / 최저가</th><th class="r">낙찰가 / 감정가</th>${basis === "mkt" || basis === "gsj" ? '<th class="r">낙찰가 / 시세</th><th class="r">시세보다 싸게 낙찰</th>' : ""}<th class="r">평균 응찰자</th></tr></thead><tbody>
    ${G.map((g) => {
      const X = R.filter((r) => r.grade === g);
      if (!X.length) return "";
      const W = X.filter((r) => r.won && r.win);
      const nb = W.filter((r) => r.n != null);
      return `<tr><td><b>${g}</b> <span class="note">${GRADE_TXT[g]}</span></td><td class="r num">${X.length}</td><td class="r num">${pc((W.length / X.length) * 100)}</td><td class="r num">${pc(med(W.map((r) => (r.win / r.minp) * 100)))}</td><td class="r num">${pc(med(W.map((r) => (r.apsl ? (r.win / r.apsl) * 100 : null))))}</td>
        ${basis === "mkt" || basis === "gsj" ? `<td class="r num">${pc(med(W.map((r) => (r.est ? (r.win / r.est) * 100 : null))))}</td><td class="r num">${W.length ? pc((W.filter((r) => r.est && r.win < r.est).length / W.length) * 100) : "-"}</td>` : ""}<td class="r num">${nb.length ? (nb.reduce((s, r) => s + r.n, 0) / nb.length).toFixed(1) + "명" : "-"}</td></tr>`;
    }).join("")}
    </tbody></table></div></div>`;
  };
  return `<section class="block"><h2 style="margin-bottom:4px">등급 검증</h2>
    <p class="note">리얼픽이 매긴 등급이 실제 낙찰 결과와 맞는지 보는 내부 확인 화면이에요. 물건별로 마지막에 본 등급과 그 뒤 온비드 개찰 결과를 맞춰 봤어요. 자료 수집 시작 ${esc(GC.data.since)} · 등급 기록 ${GC.data.snapN.toLocaleString()}건 · 개찰 결과 ${GC.data.resN.toLocaleString()}건 · 맞춰진 결과 ${GC.data.rows.length.toLocaleString()}건</p>
    ${tbl("mkt", "시세 기준 등급", '좋은 등급일수록 "시세보다 싸게 낙찰" 비율이 높아야 해요. 그렇지 않으면 기준 숫자를 고쳐야 해요.')}
    ${tbl("gsj", "공시지가 추정 등급 (토지)", "공시지가로 추정한 시세가 실제 낙찰가와 얼마나 맞는지 봐요.")}
    ${tbl("apsl", "감정가 기준 등급", "좋은 등급일수록 낙찰가 / 감정가가 낮게 나와야 해요.")}
    <p class="note" style="margin-top:12px">결과가 등급마다 30건은 넘어야 믿을 만해요. 자료는 매일 아침 자동으로 쌓여요.</p></section>`;
}
function viewAuction(id) {
  const it = AUC.items.find((x) => x.id === id);
  if (!it && /^C/.test(id) && SRV && !SRV_FAIL && SRVG[id] !== "none") AFTER.push(() => srvGet(id));
  else if (!it && /^C/.test(id) && !COURT.loaded) AFTER.push(loadCourt);
  else if (!it && /^C/.test(id) && !PLAN.loaded) AFTER.push(loadPlan); // 공고 전 예정 물건 링크
  if (it) loadSamples(it);
  if (it && it.src === "court") return viewCourtAuction(it);
  if (!it)
    return `<a class="back" href="#auctions">← 경매·공매 목록</a><div class="empty">${AUC.loaded ? "마감됐거나 없는 물건이에요." : "불러오는 중입니다."}</div>`;
  const [dl, dc] = aucDday(it),
    c = it.compare;
  const per = (a) => (a ? Math.round(a / 10000).toLocaleString() + "만/㎡" : "-");
  if (AUCX[id]?.failed && !AUCX[id].loading) delete AUCX[id];
  if (!AUCX[id]) AFTER.push(() => loadAucExtra(it));
  AFTER.push(() => loadAucAI(id));
  return `<a class="back" href="#auctions">← 경매·공매 목록</a>
  <div class="dgrid"><div style="min-width:0">
    <div class="dhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="dday ${dc}">${dl}</span><span class="reg" style="font-size:12px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 7px">${esc(it.sido)} ${esc(it.sgg)}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(it.usage)}</span>${it.share ? '<span class="dday soon">지분</span>' : ""}</div>
      <h1>${esc(it.title)}</h1></div>
    <div id="aucPhotos">${aucPhotosHtml(it.id)}</div>
    ${
      document.documentElement.classList.contains("app-ui")
        ? (() => {
            const [dd, dt] = aucDue(it),
              cheap = c && cheapOK(it) && c.minVsEst < 0 && c.minVsEst > -85 ? Math.abs(c.minVsEst).toFixed(0) : null;
            return `<div class="dh-app">
      <p class="dh-k"><span class="due ${dc}">${dc === "closed" ? esc(dl) : `${dd} ${dt} 마감`}</span>${esc(it.sido)} ${esc(it.sgg)} · ${esc((it.usage || "").split(" > ").pop())}</p>
      <h1>${esc(it.title)}</h1>
      <p class="dh-l">최저입찰가</p><p class="dh-p num">${wonKRW(it.minp)}</p>
      ${priceRuler(it)}
      ${cheap ? `<p class="dh-c">주변 시세보다 ${cheap}% 낮아요</p>` : ""}
      ${it.apslAdj ? `<p class="note" style="margin:8px 0 0">감정가 ${wonKRW(it.apsl)} → 지금 가격으로 ${wonKRW(it.apslAdj)} (${esc(it.apslAdjNote || "")})</p>` : ""}
      <dl class="dh-g"><div><dt>유찰</dt><dd class="num">${it.fails || 0}회${it.relist ? ' <span class="note">· 재공고</span>' : ""}</dd></div><div><dt>입찰 마감</dt><dd class="num">${dd} ${dt}</dd></div><div><dt>${it.bldArea ? "건물 면적" : "토지 면적"}</dt><dd class="num">${it.bldArea || it.landArea ? pyeong(it.bldArea || it.landArea) + "평" : "-"}</dd></div></dl></div>`;
          })()
        : ""
    }
    <div class="ticket"><div><div class="k">최저입찰가</div><div class="v num">${wonKRW(it.minp)}</div></div><div><div class="k">감정가${it.apslDate ? ` <span class="note">${esc(it.apslDate.slice(0, 7))} 감정</span>` : ""}</div><div class="v num">${it.apsl ? wonKRW(it.apsl) : "-"}</div>${it.apslAdj ? `<div class="note" title="${esc(it.apslAdjNote || "")}">지금 가격으로 ${wonKRW(it.apslAdj)}</div>` : ""}</div><div><div class="k">감정가 대비</div><div class="v num">${it.ratio ? it.ratio + "%" : "-"}</div></div><div><div class="k">유찰</div><div class="v num">${it.fails || 0}회</div>${it.relist ? '<div class="note" title="이번 공고 첫 회차부터 감정가보다 낮게 시작했어요">재공고 (이전 공고 유찰)</div>' : ""}</div></div>
    <div id="aucReport">${aucReportHtml(it)}</div>
    <div class="dsec aisum"><h2>주변 실거래 비교</h2>
      ${
        !c
          ? '<p class="note" style="font-size:14px">이 종류의 물건은 실거래가 비교 대상이 아니에요.</p>'
          : c.skip
            ? `<p class="note" style="font-size:14px">${esc(c.skip)}</p>`
            : `
      ${compareBadge(c, true)}
      <dl class="facts" style="margin-top:12px"><dt>비교 기준</dt><dd>${esc(c.basis)}</dd><dt>㎡당 중앙값</dt><dd class="num">${per(c.perM2)}</dd><dt>물건 면적</dt><dd class="num">${(+c.area).toLocaleString()}㎡ (${pyeong(c.area)}평)</dd><dt>주변 시세 추정</dt><dd class="num">${wonKRW(c.est)}${c.mix ? ` <span class="note">(실거래 ${wonKRW(c.compEst)}에 감정가 ${c.mix}% 반영)</span>` : ""}</dd>${c.apslVsEst != null ? `<dt>감정가와 비교</dt><dd class="num">감정가가 추정 시세보다 ${Math.abs(c.apslVsEst).toFixed(1)}% ${c.apslVsEst < 0 ? "낮음" : "높음"}</dd>` : ""}</dl>
      ${c.samples?.length ? `<div class="tablewrap" style="margin-top:12px"><table class="mtable" style="min-width:480px"><thead><tr><th>거래일</th><th>동</th><th class="r">면적</th><th class="r">거래가</th><th class="r">㎡당</th></tr></thead><tbody>${c.samples.map((s) => `<tr><td class="num">${esc(s.date)}</td><td>${esc(s.dong)}${s.tag ? ` <span class="note">${esc(s.tag)}</span>` : ""}</td><td class="num r">${(+s.area).toLocaleString()}㎡</td><td class="num r">${wonKRW(s.amount)}</td><td class="num r">${per(s.amount / s.area)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="note" style="margin-top:10px">국토부 실거래가는 지번 일부가 가려져 있어 이 물건 자체의 직전 거래가는 알 수 없어요. 위 비교는 같은 동네·같은 종류 거래의 ㎡당 중앙값으로 계산한 참고치이고, 땅 모양·도로 조건·건물 상태는 반영하지 못합니다.</p>`
      }
    </div>
    <div class="dsec"><h2>입찰 정보</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px"><dt>소재지</dt><dd>${esc(it.addr)}</dd>${it.landArea ? `<dt>토지 면적</dt><dd class="num">${(+it.landArea).toLocaleString()}㎡ (${pyeong(it.landArea)}평)</dd>` : ""}${it.bldArea ? `<dt>건물 면적</dt><dd class="num">${(+it.bldArea).toLocaleString()}㎡ (${pyeong(it.bldArea)}평)</dd>` : ""}${!it.landArea && !it.bldArea && it.area ? `<dt>면적</dt><dd class="num">${(+it.area).toLocaleString()}㎡ (${pyeong(it.area)}평)</dd>` : ""}${hpcRow(it)}${gsjRow(it)}<dt>입찰 기간</dt><dd class="num">${esc(it.bidStart || "-")} ~ ${esc(it.bidEnd || "-")}</dd><dt>진행 상태</dt><dd>${esc(it.status || "-")}</dd><dt>처분 방식</dt><dd>${esc(it.method || "-")}</dd><dt>재산 유형</dt><dd>${esc(it.prpt || "-")}</dd><dt>공고 기관</dt><dd>${esc(it.org || "-")}${trustOf(it.org) ? ' <span class="chip-s trust">신탁공매</span>' : ""}</dd><dt>물건관리번호</dt><dd class="num">${esc(it.id)}</dd></dl></div>
    <div id="aucExtra">${aucExtraHtml(it)}</div>
  </div>
  <aside class="side"><div class="panel"><div style="font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">입찰은 온비드에서 ${heartBtn("auction", it.id, it.title)}</div><p class="note" style="font-size:13px;margin:0 0 12px">감정평가서, 공매재산명세서, 입찰 참가는 온비드 원문에서 확인하세요.</p><a class="btn primary" style="width:100%;justify-content:center" href="${esc(onbidUrl(it))}" target="_blank" rel="noopener">온비드 원문 보기</a></div>
    ${storefitBox(it)}
    <div class="panel note" style="font-size:13px">자료: 한국자산관리공사 온비드, 국토교통부 실거래가${AUC.updatedAt && fmtTime(AUC.updatedAt) ? "<br>" + fmtTime(AUC.updatedAt) + " 갱신" : ""}</div></aside></div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target;
  const gm = t.closest("[data-gomode]");
  if (gm) {
    AF.mode = gm.dataset.gomode;
    AF.grp = "";
    AF.trust = "전체";
    AF.sido = "전체";
    AF.sgg = "전체";
    AF.shown = 24;
  }
  const md = t.closest("[data-aucmode]");
  if (md) {
    e.preventDefault();
    AF.mode = md.dataset.aucmode;
    AF.grp = "";
    AF.trust = "전체";
    AF.sido = "전체";
    AF.sgg = "전체";
    AF.shown = 24;
    render();
    return;
  }
  const tr = t.closest("[data-auctrust]");
  if (tr) {
    AF.trust = tr.dataset.auctrust;
    AF.shown = 24;
    render();
    return;
  }
  const ac = t.closest("[data-auccat]");
  if (ac) {
    AF.cat = ac.dataset.auccat;
    AF.grp = "";
    AF.usage = "";
    AF.shown = 24;
    render();
    return;
  }
  if (t.closest("[data-auccheap]")) {
    AF.cheap = !AF.cheap;
    AF.shown = 24;
    render();
    return;
  }
  if (t.closest("[data-aucplan]")) {
    AF.plan = !AF.plan;
    AF.shown = 24;
    if (AF.plan) loadPlan();
    render();
    return;
  }
  if (t.closest("[data-aucmore]")) {
    AF.shown += 24;
    render();
    return;
  }
  const vw = t.closest("[data-aucview]");
  if (vw) {
    AF.view = vw.dataset.aucview;
    try {
      localStorage.setItem("rp-aucview", AF.view);
    } catch (e) {}
    render();
    return;
  }
  if (t.closest("[data-aucreset]")) {
    const keep = { mode: AF.mode, trust: AF.trust, view: AF.view };
    AF = Object.assign(AF_DEFAULT(), keep, { adv: true });
    render();
    return;
  }
  if (t.closest("[data-aucunit]")) {
    readAdv();
    AF.unit = AF.unit === "py" ? "m2" : "py";
    AF.adv = true;
    render();
    return;
  }
  const dd = t.closest("[data-aucdays]");
  if (dd) {
    const f = $("#aucAdv");
    if (!f) return;
    const v = dd.dataset.aucdays;
    if (v === "x") {
      f.dFrom.value = "";
      f.dTo.value = "";
    } else {
      const now = new Date();
      f.dFrom.value = ymdKST(now);
      f.dTo.value = ymdKST(new Date(now.getTime() + +v * 864e5));
    }
    return;
  }
});
document.addEventListener(
  "toggle",
  (e) => {
    if (e.target.id === "aucAdvBox") AF.adv = e.target.open;
  },
  true,
);
function readAdv() {
  const f = $("#aucAdv");
  if (!f) return;
  const fd = new FormData(f);
  for (const k of [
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
  ])
    AF[k] = (fd.get(k) || "").toString().trim();
  AF.prpt = fd.getAll("prpt");
  AF.share = fd.get("share") || "all";
}
document.addEventListener("change", (e) => {
  if (e.target.id === "aucSido") {
    AF.sido = e.target.value;
    AF.grp = "";
    AF.sgg = "전체";
    AF.shown = 24;
    render();
  } else if (e.target.id === "aucSgg") {
    AF.sgg = e.target.value;
    AF.grp = "";
    AF.shown = 24;
    render();
  } else if (e.target.id === "aucSort") {
    AF.sort = e.target.value;
    render();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "aucForm") {
    e.preventDefault();
    AF.q = $("#aucQ").value;
    AF.grp = "";
    AF.shown = 24;
    render();
  } else if (e.target.id === "aucAdv") {
    e.preventDefault();
    readAdv();
    AF.adv = true;
    AF.shown = 24;
    render();
    $(".reshead")?.scrollIntoView({ block: "start" });
  }
});
