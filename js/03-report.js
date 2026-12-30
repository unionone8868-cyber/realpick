/* 리얼픽 분석·등급 (규칙 기반, 비용 없음)
 * 들어 있는 부분: 공매·법원경매 물건 분석(aucAnalyze) · 명세서 권리 위험(specRights) · 등급(aucGrade)·특수물건 꼬리표·썸네일 뱃지 · '싼 물건' 순서
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ================= 리얼픽 분석 리포트 · 수익률 계산기 ================= */
/* ---- 공매 물건 분석 (규칙 기반, 비용 없음) ---- */
// 시세 비교 신뢰도: 감정가가 시세 추정보다 40% 넘게 낮으면 비교 대상이 다른 물건일 가능성이 커요
// (지하층·상가·일부 면적 등). 이런 물건은 "시세보다 싸다"로 보여주지 않아요.
// 2026-12-28: 최저가가 추정 시세보다 70% 넘게 낮게 나와도 같은 취급 (실제로는 지분·일부 면적·공실 상가·맹지 등 이유가 있는 경우가 대부분 → 등급 최고 C, '싼 물건' 목록 제외)
const tooCheap = (i) => !!(i && i.compare && !i.compare.skip && i.compare.minVsEst != null && i.compare.minVsEst <= -70);
const cmpOdd = (i) => !!(i && i.compare && !i.compare.skip && ((i.compare.apslVsEst != null && i.compare.apslVsEst <= -40) || tooCheap(i)));
const overApsl = (i) => !!(i && +i.apsl && +i.minp > +i.apsl * 1.05);
const cheapOK = (i) => !!(i && i.compare && !i.compare.skip && !i.compare.bundle && !i.compare.src && !cmpOdd(i) && !overApsl(i)); // 공시지가 추정(src)은 '싼 물건' 목록에서 뺌
/* '시세보다 싸게 나온 물건' 순서: 할인율 큰 순으로만 줄 세우면 상한(60%) 바로 아래 물건만 모여 전부 "60% 낮아요"로 보인다.
   비교 거래가 많아 추정이 믿을 만한 물건(아파트·오피스텔 우선)을 앞에 두고, 같은 수준이면 매각기일 가까운 순 */
const cheapRel = (i) => {
  const c = i.compare || {};
  return Math.min(c.count || 0, 60) - (c.mix ? 20 : 0) - (c.low ? 20 : 0) + (/^(apt|offi)$/.test(i.cat || "") ? 15 : 0);
};
const cheapRank = (a, b) => cheapRel(b) - cheapRel(a) || String(a.bidEnd || "").localeCompare(String(b.bidEnd || "")); // 같은 수준이면 매각기일 가까운 순
const apslSane = (i) => i.compare.apslVsEst == null || i.compare.apslVsEst > -25; // 감정가가 추정 시세보다 25% 넘게 낮으면 추정이 빗나간 경우가 많다
/* 공매 상세에서 이용자가 명세서를 보고 직접 체크한 권리 항목 (이 기기에만 저장) */
const RCK_OPEN = new Set();
/* 법원경매: 매각물건명세서 요약(d.rt = [기호들, 인수 가능 보증금(만 원), 최선순위 설정일, 명세서 작성일])으로 권리 위험을 정한다
   명세서는 보통 매각기일 7일 전에 공개 → 그 전에는 'unknown'(권리 확인 전). 기호 뜻은 scripts/court_blur.py rights()와 같다 */
const SPEC_HIGH = {
  keep: "인수되는 권리(소멸되지 않는 등기·가처분)가 적혀 있어요",
  lien: "유치권 관련 내용이 있어요",
  sup: "법정지상권 관련 내용이 있어요",
  supx: "매각으로 설정되는 지상권이 적혀 있어요",
  nolandright: "대지권 미등기·대지권 없음 관련 내용이 있어요",
};
const SPEC_MID = {
  tenant: "임차인 관련 내용이 있어요 — 대항력·보증금 인수 여부 확인",
  share: "지분 매각이에요 — 공유자 우선매수·명도 확인",
  viol: "위반건축물 관련 내용이 있어요",
  farm: "농지취득자격증명이 필요할 수 있어요",
  grave: "분묘 관련 내용이 있어요",
  sepreg: "토지 별도등기 관련 내용이 있어요",
  noroad: "맹지(도로 없는 땅) 관련 내용이 있어요",
  special: "특별매각조건이 있어요 (입찰보증금 할증 등)",
  resale: "재매각 사건이에요 (보증금 할증 여부 확인)",
};
const SPEC_CAU = { extra: "제시외 건물(등기 안 된 건물)이 있어요" };
/* 법원경매 권리: 명세서·현황조사서 요약(specRights, 선순위 임차인·인수 보증금 포함)과 법원 상세 문구 검색(courtRights)을 합친다.
   더 위험한 단계를 쓰고 이유는 둘 다 보여 준다 (2026-12-28: 상세가 도착하면 문구 검색 결과가 앞 판단을 덮어써 경고가 사라지던 문제) */
const RLV = { high: 4, mid: 3, caution: 2, low: 1, none: 1, unknown: 0, loading: 0 };
function mergeRights(s, c) {
  if (!c) return s;
  if (!s || s.level === "unknown") return c;
  const top = (RLV[c.level] || 0) > (RLV[s.level] || 0) ? c : s,
    other = top === s ? c : s;
  const why = [...(top.why || [])];
  for (const w of other.why || [])
    if (!why.includes(w) && !(top.level !== "none" && /특이사항 없음|인수되는 권리·특이사항이 없어요/.test(w))) why.push(w);
  return { ...s, level: top.level === "none" ? s.level : top.level, why, tags: c.tags || [], court: c.court };
}
function specRights(it) {
  const r = it.rt;
  if (!r || !r[3]) return { level: "unknown", why: [], spec: false };
  const f = String(r[0] || "")
      .split(" ")
      .filter(Boolean),
    why = [];
  const d = String(r[3]),
    when = d.length === 8 ? `${+d.slice(4, 6)}. ${+d.slice(6)}.` : "";
  if (r[1]) why.push(`매각물건명세서상 인수될 수 있는 임차인 보증금 약 ${(+r[1]).toLocaleString()}만 원`);
  f.forEach((k) => {
    if (SPEC_HIGH[k]) why.push(SPEC_HIGH[k]);
  });
  const high = !!r[1] || f.some((k) => SPEC_HIGH[k]);
  f.forEach((k) => {
    if (SPEC_MID[k]) why.push(SPEC_MID[k]);
  });
  const mid = f.some((k) => SPEC_MID[k]);
  f.forEach((k) => {
    if (SPEC_CAU[k]) why.push(SPEC_CAU[k]);
  });
  if (f.includes("bulk")) why.push("일괄매각 물건이에요 (여러 물건을 한 번에 매각)");
  // 현황조사서 임차인 요약 rt[4] = [임차인 수, 선순위(1/0/null), 가장 이른 전입일, 보증금 합계(만 원), 확정일자 있음, 소유자 점유]
  const t = r[4],
    ymdTxt = (v) => (v && String(v).length === 8 ? `${String(v).slice(0, 4)}. ${+String(v).slice(4, 6)}. ${+String(v).slice(6)}.` : "");
  let tHigh = false,
    tMid = false,
    tCau = false;
  if (Array.isArray(t)) {
    const [n, senior, first, dep, conf, own] = t;
    if (senior === 1) {
      const msg = `현황조사서상 최선순위 설정일(${ymdTxt(r[2])})보다 먼저 전입한 임차인이 있어요 (전입 ${ymdTxt(first)}${dep ? ` · 보증금 합계 약 ${(+dep).toLocaleString()}만 원` : ""}). 대항력이 있으면 배당받지 못한 보증금을 낙찰자가 떠안을 수 있어요`;
      why.push(msg);
      // 명세서에도 임차인·인수 보증금이 적혀 있으면 높음, 아니면(배당요구·확정일자로 배당받을 수도 있음) 중간
      if (r[1] || f.includes("tenant")) tHigh = true;
      else tMid = true;
    } else if (senior === 0 && n > 0)
      why.push(`현황조사서상 임차인 ${n}명은 모두 최선순위 설정일 뒤에 전입해서 대항력이 없을 가능성이 커요`);
    else if (n === 0 && own) why.push("현황조사서상 소유자(채무자)가 살고 있어요 (조사된 임차인 없음)");
    else if (n === 0) why.push("현황조사서상 조사된 임차인이 없어요");
    else if (senior == null && n > 0) {
      why.push(`현황조사서상 임차인 ${n}명이 있는데 전입일을 최선순위 설정일과 비교하지 못했어요 · 원본 확인 필요`);
      tCau = true;
    }
    if (n > 0 && conf) why.push("확정일자를 받은 임차인이 있어요 (배당 순위에 영향)");
  }
  const level = high || tHigh ? "high" : mid || tMid ? "mid" : f.some((k) => SPEC_CAU[k]) || tCau ? "caution" : "low";
  if (level === "low") why.unshift("매각물건명세서상 인수되는 권리·특이사항이 없어요");
  return { level, why, spec: true, specDay: when, ten: Array.isArray(t) };
}
/* 썸네일·목록용 등급 기억 (같은 물건·같은 가격·같은 명세서면 다시 계산하지 않음) */
/* S등급 (준비됨 · 아직 꺼 둠): 매각물건명세서 읽기가 충분히 쌓이면 후보 수를 보고 켠다 (대표님 지시 2026-12-24)
 * 조건: A등급이면서 ① 점수 90 이상(현재 점수 구조상 최고점이 90 근처라 92는 도달 불가 → 12-26 조정) ② 명세서를 읽었고 인수 권리 없음 ③ 특수물건 꼬리표 없음
 *       ④ 실거래 비교(공시지가·감정가 추정 아님)이고 거래 사례 10건 이상, 감정가 섞음·표본 부족 표시 없음 ⑤ 참고 입찰가에 낙찰받아 팔면 내 돈 대비 20% 이상 */
// 켜고 끄는 값 S_GRADE_ON은 js/00-core.js에 있음 (등급 순위 화면이 먼저 읽기 때문)
function sQualifies(a) {
  const c = a.c || {};
  return !!(
    a.grade === "A" &&
    a.score >= 90 &&
    a.rights?.level === "low" &&
    !(a.tags || []).length &&
    a.basis === "mkt" &&
    !c.src &&
    (c.count || 0) >= 10 &&
    !c.mix &&
    !c.low &&
    a.sim &&
    a.sim.roi >= 20
  );
}
const GRC = new Map();
function aucGrade(it) {
  const k =
    it.id +
    "|" +
    it.minp +
    "|" +
    (it.rt ? it.rt[3] + it.rt[0] + (it.rt[4] ? it.rt[4].join(",") : "") : "") +
    "|" +
    (typeof MKT !== "undefined" && MKT.loaded ? 1 : 0);
  let g = GRC.get(k);
  if (!g) {
    try {
      const a = aucAnalyze(it);
      g = { grade: a.grade, score: a.score, level: a.rights.level, sOk: a.sOk };
    } catch (e) {
      g = { grade: "-", score: 0, level: "unknown" };
    }
    GRC.set(k, g);
    if (GRC.size > 5000) GRC.clear();
  }
  return g;
}
/* 특수물건 꼬리표: 명세서 요약 기호(d.rt) + 제목의 '지분' · 제외하지 않고 표시만 한다 */
const SPEC_TAG = {
  lien: "유치권",
  sup: "법정지상권",
  supx: "법정지상권",
  nolandright: "대지권",
  share: "지분",
  keep: "인수권리",
  takeamt: "인수보증금",
  viol: "위반건축",
  noroad: "맹지",
  grave: "분묘",
  farm: "농취증",
  resale: "재매각",
  special: "특별조건",
  sepreg: "별도등기",
};
function specialTags(it) {
  const f = String(it.rt?.[0] || "")
      .split(" ")
      .filter(Boolean),
    out = [];
  if (it.rt?.[1] && !f.includes("takeamt")) f.push("takeamt");
  if (/지분/.test(it.title || "") || it.share) f.push("share");
  f.forEach((k) => {
    const t = SPEC_TAG[k];
    if (t && !out.includes(t)) out.push(t);
  });
  return out;
}
/* 썸네일 뱃지: 등급(A~E) + 특수물건(빨강) 또는 권리 깨끗(초록, 명세서상 문제없음일 때만) */
function thumbBadges(it) {
  if (it.src !== "court") return "";
  const g = aucGrade(it),
    tags = specialTags(it);
  const gb =
    g.grade && g.grade !== "-"
      ? g.level === "unknown"
        ? `<span class="agrade g-${g.grade} unk" title="리얼픽 등급 ${g.grade} · 권리 확인 전 (명세서를 읽으면 바뀔 수 있어요)">${g.grade}<em>?</em></span>`
        : `<span class="agrade g-${g.grade}" title="리얼픽 등급 ${g.grade} · 명세서 권리 반영">${g.grade}</span>`
      : "";
  const sb = tags.length
    ? `<span class="aspec" title="특수물건: ${esc(tags.join(", "))}">특수 · ${esc(tags.slice(0, 2).join("·"))}${tags.length > 2 ? " 외" : ""}</span>`
    : g.level === "low" || g.level === "none"
      ? '<span class="aclean" title="매각물건명세서상 인수 권리·특이사항 없음">권리 깨끗</span>'
      : "";
  return gb + sb;
}
const RCK = {
  get(id) {
    try {
      return JSON.parse(localStorage.getItem("rp_rck") || "{}")[id] || null;
    } catch (e) {
      return null;
    }
  },
  set(id, v) {
    try {
      const m = JSON.parse(localStorage.getItem("rp_rck") || "{}");
      if (v) m[id] = { ...v, t: Date.now() };
      else delete m[id];
      const ks = Object.keys(m);
      if (ks.length > 300)
        ks.sort((a, b) => m[a].t - m[b].t)
          .slice(0, ks.length - 300)
          .forEach((k) => delete m[k]);
      localStorage.setItem("rp_rck", JSON.stringify(m));
    } catch (e) {}
  },
};
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-rck]");
  if (!t) return;
  const id = t.dataset.rck,
    k = t.dataset.k;
  const cur = RCK.get(id) || { checked: false, rights: {} };
  if (k === "__checked") cur.checked = t.checked;
  else {
    cur.rights = { ...(cur.rights || {}), [k]: t.checked };
    cur.checked = true;
  }
  RCK_OPEN.add(id);
  RCK.set(id, cur);
  const y = scrollY;
  render();
  scrollTo(0, y);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-rck-reset]");
  if (!b) return;
  RCK.set(b.dataset.rckReset, null);
  const y = scrollY;
  render();
  scrollTo(0, y);
});
/* 글에 낱말이 '있다'는 뜻으로 나왔는지: 낱말 바로 뒤에 부정이 붙은 경우만 뺀다 ('유치권 신고 없음', '유치권: 해당사항 없음', '위반건축물 아님').
   사이에 다른 말이 끼면('대항력 있는 임차인 배당요구 없음', '유치권 신고 있으나 점유 없음') 위험으로 둔다. '알 수 없음'은 위험 문구라 부정 아님 */
const NEG_AFTER =
  /^\s*[:：(]?\s*((신고된|신고|주장|관련|사항|권리|등기|등재|사실|기지권)\s*){0,2}(은|는|이|가|도)?\s*(없(음|다|습니다|고|어요|는\s*것)|미신고|해당\s*(사항\s*)?없|아님|아닙|아니|존재하지\s*않|않음)/;
function posHit(txt, re) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  for (const m of String(txt || "").matchAll(g)) if (!NEG_AFTER.test(txt.slice(m.index + m[0].length))) return true;
  return false;
}
function aucAnalyze(it) {
  if (!it._rights && !String(it.id).startsWith("ana-")) {
    const rk = RCK.get(it.id);
    if (rk && rk.checked) it = { ...it, _rights: anaRights(rk), _rck: 1 };
  }
  const x = AUCX[it.id] && !AUCX[it.id].loading ? AUCX[it.id] : null;
  const c = it.compare && !it.compare.skip ? it.compare : null;
  const est = c?.est || null,
    minp = +it.minp || 0,
    apsl = +(it.apslAdj || it.apsl) || 0;
  const disc = est ? (minp / est - 1) * 100 : null;
  // 권리 위험
  const L = x?.detail?.lists || {},
    S = x?.detail?.scalars || {};
  const rights =
    it.src === "court" && !it._rck
      ? mergeRights(specRights(it), it._rights)
      : it._rights || (it.src === "court" ? specRights(it) : { level: x ? (x.detail ? "low" : "unknown") : "loading", why: [] });
  if (!it._rights && x?.detail) {
    const blob = JSON.stringify([L.rgstPrmrInfList, L.leasInfList, L.ocpyRelList, S.cltrEtcCont, S.icdlCdtnCont]);
    const hard = ["가처분", "가등기", "유치권", "법정지상권", "예고등기", "선순위", "대항력", "인수"].filter((k) =>
      posHit(blob, new RegExp(k)),
    );
    if (/지분/.test(it.title + (S.cltrEtcCont || ""))) hard.push("지분 매각");
    if (hard.length) {
      rights.level = "high";
      rights.why.push(`공고에 '${hard.slice(0, 3).join("', '")}' 관련 내용이 있어요`);
    }
    if (L.leasInfList?.length) {
      rights.level = rights.level === "high" ? "high" : "mid";
      rights.why.push(`임대차 정보 ${L.leasInfList.length}건 — 보증금 인수 여부 확인`);
    }
    if (L.ocpyRelList?.length) {
      rights.level = rights.level === "high" ? "high" : "mid";
      rights.why.push("점유자가 있어 명도(내보내기) 필요");
    }
    if (/매수자|매수인/.test(S.evcRsbyTrgtCont || "")) {
      rights.level = rights.level === "high" ? "high" : "mid";
      rights.why.push("명도 책임이 낙찰자에게 있어요");
    }
    if (/신탁/.test(it.org || "") && rights.level === "low") {
      rights.level = "mid";
      rights.why.push("신탁공매 — 신탁사 공고문의 조건을 꼭 확인");
    }
    if (!rights.why.length) rights.why.push("온비드 공고상 눈에 띄는 권리 문제는 없어요");
  }
  // 시세 기반 참고 입찰가
  let fair = null;
  if (est) {
    const lo = Math.max(minp, est * 0.78),
      hi = Math.max(minp, est * 0.88);
    fair = { lo: Math.round(lo / 1e5) * 1e5, hi: Math.round(hi / 1e5) * 1e5 };
    fair.mid = Math.round((fair.lo + fair.hi) / 2 / 1e5) * 1e5;
    fair.tight = minp > est * 0.88;
    if (fair.tight) {
      // 최저가가 시세 기준 적정가보다 높을 때: 이번 회차는 입찰 비추천. 적정가 범위와 유찰 후 다음 최저가를 따로 보여 준다 (2026-12-23)
      //   법원경매는 유찰마다 보통 20%(법원에 따라 30%), 공매는 보통 10%씩 최저가가 내려간다
      const court = it.src === "court" || !!it._court,
        step = court ? 0.8 : 0.9;
      fair.rawLo = Math.round((est * 0.78) / 1e5) * 1e5;
      fair.rawHi = Math.round((est * 0.88) / 1e5) * 1e5;
      fair.next = Math.round((minp * step) / 1e5) * 1e5;
      fair.stepPct = Math.round((1 - step) * 100);
      fair.court = court;
      let n = 0,
        p = minp;
      while (p > est * 0.88 && n < 6) {
        p *= step;
        n++;
      }
      fair.rounds = n;
    }
  }
  // 점수
  let score = 60;
  const pros = [],
    cons = [];
  const odd = cmpOdd(it),
    over = overApsl(it);
  if (disc != null && odd && tooCheap(it)) {
    cons.push(
      `최저가가 주변 시세 추정보다 ${Math.round(-disc)}% 낮게 나와요. 이 정도 차이는 지분·일부 면적·건물 상태·권리 문제처럼 숫자에 안 잡힌 이유가 있는 경우가 대부분이라, 시세 비교를 그대로 믿기 어려워요${+it.fails >= 3 ? ` (${it.fails}회 유찰)` : ""}`,
    );
  } else if (disc != null && odd) {
    cons.push(
      `감정가가 주변 시세 추정보다 ${Math.round(-c.apslVsEst)}% 낮아요. 비교한 거래가 다른 종류의 물건(지하층·상가·일부 면적 등)일 수 있어 시세를 직접 확인해야 해요`,
    );
  } else if (disc != null) {
    if (disc <= -30) {
      score += 25;
      pros.push(`최저가가 주변 시세보다 ${Math.round(-disc)}% 낮아요`);
    } else if (disc <= -15) {
      score += 15;
      pros.push(`최저가가 주변 시세보다 ${Math.round(-disc)}% 낮아요`);
    } else if (disc <= -5) {
      score += 5;
      pros.push(`최저가가 시세보다 조금 낮아요 (${Math.round(-disc)}%)`);
    } else {
      score -= 15;
      cons.push(disc > 0 ? `최저가가 주변 시세보다 ${Math.round(disc)}% 높아요` : "시세와 큰 차이가 없어 수익 여유가 적어요");
    }
    if (c.bundle) cons.push("여러 필지·건물을 묶은 물건이라 전체 면적으로 시세를 잡았어요. 필지·건물마다 값이 달라 오차가 클 수 있어요");
    if (c.src === "gsj") cons.push("주변 실거래가 없어 공시지가로 시세를 추정했어요 (현장·중개사 시세 확인 필요)");
    else if (c.low) {
      score -= 10;
      cons.push(`참고용 시세예요. 주변 거래가 ${c.count}건뿐이라 감정가를 섞어 추정했어요 (현장·중개사 시세 확인 필요)`);
    } else if (c.count < 5) {
      score -= 8;
      cons.push(`비교 거래가 ${c.count}건뿐이라 시세 추정 신뢰도가 낮아요`);
    } else pros.push(`주변 거래 ${c.count}건으로 시세를 추정했어요`);
  } else {
    cons.push("주변 실거래 비교가 어려운 물건이에요 (시세 직접 확인 필요)");
    // 시세가 없을 때: 감정가 대비 최저가로 판단 (정확도가 낮아 최고 B까지만)
    if (apsl && minp) {
      const r = (minp / apsl) * 100;
      score = 55;
      if (r <= 50) {
        score += 20;
        pros.push(`최저가가 감정가의 ${Math.round(r)}%까지 내려왔어요`);
      } else if (r <= 70) {
        score += 10;
        pros.push(`최저가가 감정가의 ${Math.round(r)}%예요`);
      } else if (r <= 90) score += 3;
      else if (r > 100) score -= 8;
    }
  }
  if (+it.fails >= 3) {
    score += 5;
    pros.push(`${it.fails}회 유찰로 가격이 많이 내려왔어요`);
  } else if (it.relist && +it.ratio <= 70) {
    score += 5;
    pros.push(`이전 공고에서 유찰돼 감정가의 ${Math.round(+it.ratio)}%로 다시 나온 물건이에요`);
  }
  if (it.apsl && it.minp > it.apsl * 1.05)
    cons.push(
      `최저가가 감정가보다 ${Math.round((it.minp / it.apsl - 1) * 100)}% 높아요${/신탁/.test(it.org || "") ? " (신탁공매는 채무·분양가 기준으로 최저가를 정하기도 해요)" : ""}`,
    );
  if (rights.level === "high") {
    score -= 30;
    cons.push("권리 관계에 위험 신호가 있어요");
  } else if (rights.level === "mid") {
    if (!rights.court) score -= 10;
    cons.push("권리·명도 확인이 필요해요");
  } else if (rights.level === "caution")
    score -= 5; // 꼬리표(why)는 아래 '확인할 점'에 붙는다
  else if (rights.level === "low")
    pros.push(
      it._rights
        ? it._rck
          ? "내가 체크한 명세서 내용상 권리 문제가 적어요"
          : "입력하신 명세서 내용상 권리 문제가 적어요"
        : rights.spec
          ? "매각물건명세서상 인수되는 권리가 없어요"
          : "공고상 권리 문제가 적어 보여요",
    );
  else if (rights.level === "unknown" && it._rights) score -= 12;
  if (x?.building?.useAprDay) {
    const y = +String(x.building.useAprDay).slice(0, 4);
    if (y && new Date().getFullYear() - y >= 30) {
      score -= 5;
      cons.push(`사용승인 ${y}년 — 30년 넘은 건물`);
    }
  }
  // 등급에 쓰는 수익은 보수적으로: 참고 입찰가(시세의 78~88% 중간)에 낙찰받는다고 가정
  // 화면에는 '비슷한 물건 평균 낙찰가'와 '최저가'에 낙찰될 때도 같이 보여준다
  const sim = fair ? calcRun({ ...CALC_DEF(), ...calcPrefill(it, { fair, est }, fair.mid), exit: "sell" }) : null;
  if (sim) {
    const wr = winRatio(it.sido, it.cat, it.src === "court" || !!it._court, it.fails, it.sgg, it.area),
      avgBid = Math.round((minp * wr.r) / 100 / 1e5) * 1e5;
    const sAvg = calcRun({ ...CALC_DEF(), ...calcPrefill(it, { fair, est }, avgBid), exit: "sell" }),
      sMin = calcRun({ ...CALC_DEF(), ...calcPrefill(it, { fair, est }, minp), exit: "sell" });
    sim.assume_ = {
      bid: fair.mid,
      avgBid,
      ratio: wr.r,
      basis: wr.basis,
      avgProfit: sAvg.profit,
      avgRoi: sAvg.roi,
      minProfit: sMin.profit,
      minRoi: sMin.roi,
    };
  }
  const expBid = fair ? fair.mid : null;
  const lockTxt = {};
  if (sim) {
    const how = fair.tight
      ? `최저가(${M(minp)})에 낙찰받아도 2년 뒤 시세에 팔면`
      : `참고 입찰가(${M(fair.mid)})에 낙찰받아 2년 뒤 시세에 팔면`;
    // 잠긴 화면용 문장(금액·수익률 없이): lockTxt[원래 문장] = 바꿀 문장
    const lk = fair.tight ? "최저가에 낙찰받아도" : "참고 입찰가에 낙찰받아";
    if (sim.profit < 0) {
      score -= 12;
      cons.push(`${how} 세금·명도·수리·이자를 빼고 손해예요`);
      lockTxt[cons[cons.length - 1]] = `${lk} 팔면 세금·명도·수리·이자를 빼고 손해가 날 수 있어요`;
    } else if (sim.roi < 10) {
      score -= 8;
      cons.push(`${how} 내 돈 대비 ${Math.round(sim.roi)}% 남아 수익 여유가 적어요`);
      lockTxt[cons[cons.length - 1]] = `${lk} 팔면 수익 여유가 적은 편이에요`;
    } else if (sim.roi >= 20) {
      score += 5;
      pros.push(`${how} 내 돈 대비 약 ${Math.round(sim.roi)}% 수익이에요`);
      lockTxt[pros[pros.length - 1]] = `${lk} 팔아도 수익 여유가 있는 편이에요`;
    }
  }
  if (over)
    score = Math.min(score, 57); // 감정가보다 비싸게 시작하면 최고 D(주의)
  else if (odd) score = Math.min(score, 64); // 시세 비교가 불확실하면 최고 C
  score = Math.max(0, Math.min(100, score));
  const basis = disc != null ? (c?.src === "gsj" ? "gsj" : "mkt") : apsl && minp ? "apsl" : null;
  if (basis === "apsl" || basis === "gsj" || c?.bundle) score = Math.min(score, 80);
  let grade = !basis ? "-" : score >= 85 ? "A" : score >= 72 ? "B" : score >= 58 ? "C" : score >= 45 ? "D" : "E";
  const sOk = sQualifies({ grade, score, basis, rights, c, sim, tags: it.src === "court" ? specialTags(it) : [] });
  if (S_GRADE_ON && sOk) grade = "S";
  return { est, disc, fair, rights, score, grade, sOk, basis, pros, cons, c, x, sim, expBid, lockTxt };
}
const GRADE_TXT = { S: "매우 좋은 조건", A: "좋은 조건", B: "괜찮은 편", C: "보통", D: "주의", E: "위험", "-": "판단 보류" };
const RISK_TXT = {
  low: ["낮음", "ok"],
  none: ["특이사항 없음", "none"],
  caution: ["주의", "warn"],
  mid: ["확인 필요", "warn"],
  high: ["높음", "hot"],
  unknown: ["정보 없음", "mute"],
  loading: ["불러오는 중", "mute"],
};
