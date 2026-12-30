/* 리얼픽 경매 물건 분석기 (사건번호 입력형)
 * 들어 있는 부분: 경매 물건 분석기 (사건번호 입력형)
 * 주요 함수: anaSave, anaLoadSgg, anaParseAddr, anaApplyAddr, anaRights, anaItem, anaRun, anaFromQuery, anaParseCourt, anaApplyPaste, viewAnalyze, anaOutHtml
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 경매 물건 분석기 (사건번호 입력형) =================
   이용자가 법원경매 사이트에서 본 물건 정보를 직접 넣으면, 국토부 실거래가로 시세를 추정하고
   리얼픽 분석 리포트(등급·참고 입찰가·예상 수익)를 보여준다. 법원 사이트에는 접속하지 않는다. */
const ANA_CATS = [
  ["apt", "아파트"],
  ["offi", "오피스텔"],
  ["rh", "연립·다세대(빌라)"],
  ["sh", "단독·다가구"],
  ["nrg", "상가·업무용"],
  ["land", "토지"],
  ["indu", "공장·창고"],
];
const ANA_RIGHTS = [
  ["senior", "선순위 임차인 (대항력 있음)", "high", "선순위 임차인이 있어 보증금을 낙찰자가 물어줘야 할 수 있어요"],
  ["tenant", "임차인 있음 (대항력 없음)", "mid", "임차인이 있어 배당·명도 확인이 필요해요"],
  ["occ", "소유자·점유자가 살고 있음", "mid", "점유자를 내보내는 명도가 필요해요"],
  ["lien", "유치권 신고", "high", "유치권 신고가 있어요 (성립 여부를 꼭 확인)"],
  ["surface", "법정지상권 성립 여지", "high", "법정지상권이 성립할 수 있어요"],
  ["share", "지분 매각", "high", "지분 매각이라 대출·사용이 어려워요"],
  ["sep", "대지권 미등기·토지 별도", "high", "대지권이 없거나 토지·건물이 따로 매각돼요"],
  ["claim", "인수되는 가처분·가등기", "high", "낙찰 후에도 지워지지 않는 가처분·가등기가 있어요"],
  ["viol", "위반건축물", "mid", "위반건축물이라 이행강제금·대출 제한을 확인해야 해요"],
  ["resale", "재매각 사건", "mid", "재매각 사건이라 전 낙찰자가 잔금을 안 낸 이유를 확인해야 해요"],
];
const ANA_JIMOK = ["", "대", "전", "답", "임야", "잡종지", "과수원", "목장용지", "공장용지", "창고용지", "주차장", "도로"];
const ANA_SIDO = {
  서울특별시: "서울",
  서울시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원특별자치도: "강원",
  강원도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전북특별자치도: "전북",
  전라북도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
  전남광주통합특별시: "전남광주",
};
const ANA_DEF = () => ({
  caseNo: "",
  court: "",
  cat: "apt",
  sgg: "",
  emd: "",
  name: "",
  jimok: "",
  area: "",
  apsl: "",
  minp: "",
  fails: "0",
  bidDay: "",
  checked: false,
  rights: {},
});
let ANA = { f: ANA_DEF(), sggs: null, item: null, res: null, loading: false, err: "" };
try {
  const v = JSON.parse(localStorage.getItem("rp_ana") || "null");
  if (v) ANA.f = { ...ANA_DEF(), ...v, rights: v.rights || {} };
} catch (e) {}
function anaSave() {
  try {
    localStorage.setItem("rp_ana", JSON.stringify(ANA.f));
  } catch (e) {}
}
async function anaLoadSgg() {
  if (ANA.sggs || ANA.sggLoading) return;
  ANA.sggLoading = true;
  try {
    const r = await fetch("scripts/sgg-codes.json");
    ANA.sggs = Object.keys(await r.json());
  } catch (e) {
    ANA.sggs = [];
  }
  if (route().startsWith("analyze")) render();
}
// "대구광역시 수성구 범어동 123-4 ○○아파트" → {sgg:'대구 수성구', emd:'범어동'}
function anaParseAddr(addr) {
  const t = String(addr || "")
    .replace(/[(),]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!t.length || !ANA.sggs) return {};
  const sd = ANA_SIDO[t[0]] || t[0];
  let sgg = "",
    i = 1;
  for (const n of [3, 2, 1]) {
    const k = [sd, ...t.slice(1, n)].join(" ");
    if (ANA.sggs.includes(k)) {
      sgg = k;
      i = n;
      break;
    }
  }
  const emd = t.slice(i).find((w) => /(동|읍|면|가)$/.test(w) && !/^\d/.test(w)) || "";
  return { sgg, emd };
}
function anaApplyAddr(v) {
  const a = anaParseAddr(v);
  if (!a.sgg) {
    toast("주소에서 시·군·구를 찾지 못했어요. 직접 골라 주세요");
    return;
  }
  ANA.f.sgg = a.sgg;
  if (a.emd) ANA.f.emd = a.emd;
  anaSave();
  const sg = $("#anaForm [name=sgg]"),
    em = $("#anaForm [name=emd]");
  if (sg) sg.value = a.sgg;
  if (em && a.emd) em.value = a.emd;
  toast(`${a.sgg}${a.emd ? " " + a.emd : ""}(으)로 골랐어요`);
}
document.addEventListener("paste", (e) => {
  if (e.target.id === "anaAddr") setTimeout(() => anaApplyAddr(e.target.value), 0);
});
function anaRights(f) {
  if (!f.checked) return { level: "unknown", why: ["매각물건명세서를 확인한 뒤 권리 항목을 체크하면 위험도를 계산해요"] };
  const on = ANA_RIGHTS.filter((r) => f.rights[r[0]]);
  if (!on.length) return { level: "low", why: ["체크하신 명세서 내용상 큰 권리 문제는 없어요"] };
  return { level: on.some((r) => r[2] === "high") ? "high" : "mid", why: on.map((r) => r[3]) };
}
const anaNum = (v) => {
  const n = Number(String(v || "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
/* 사건번호가 진행 중인 법원경매 물건과 같으면 그 물건 번호 (유료 정보 잠금을 그 물건과 똑같이) */
function anaSrcId(f) {
  const no = String(f.caseNo || "").replace(/\s+/g, "");
  if (!no) return null;
  if (f.srcId && f.srcCase === no) return f.srcId;
  const hit = (AUC.items || []).find((i) => i.src === "court" && String(i.caseNo || "").replace(/\s+/g, "") === no);
  return hit ? hit.id : null;
}
function anaItem() {
  const f = ANA.f,
    cl = ANA_CATS.find((c) => c[0] === f.cat)?.[1] || "";
  const title = [f.name || [f.sgg, f.emd].filter(Boolean).join(" "), cl].filter(Boolean).join(" · ");
  return {
    id: "ana-" + (f.caseNo || "x").replace(/\W/g, ""),
    title: (f.caseNo ? f.caseNo + " " : "") + title,
    cat: f.cat,
    // 지역·구분: 비슷한 물건 낙찰가율을 지역(시·도, 시·군·구)과 법원경매 기준으로 찾게 (없으면 전국 공매 통계로 계산되던 문제)
    sido: String(f.sgg || "").split(" ")[0] || "",
    sgg: String(f.sgg || "")
      .split(" ")
      .slice(1)
      .join(" "),
    _court: true, // 법원경매 기준 통계·유찰 20% (src는 그대로 둬서 법원 상세 자료를 찾지 않게)
    area: anaNum(f.area),
    bldArea: anaNum(f.area),
    apsl: (anaNum(f.apsl) || 0) * 1e4,
    minp: (anaNum(f.minp) || 0) * 1e4,
    fails: +f.fails || 0,
    compare: ANA.res?.compare || null,
    _rights: anaRights(f),
    _noAI: true,
    _lockAs: anaSrcId(f),
  };
}
async function anaRun() {
  const f = ANA.f;
  const miss = [!f.sgg && "시·군·구", !anaNum(f.area) && "면적", !anaNum(f.apsl) && "감정가", !anaNum(f.minp) && "최저매각가격"].filter(
    Boolean,
  );
  if (miss.length) {
    ANA.err = miss.join(", ") + "을(를) 넣어 주세요";
    render();
    return;
  }
  if (anaNum(f.minp) > anaNum(f.apsl) * 1.2) {
    ANA.err = "최저매각가격이 감정가보다 커요. 금액 단위(만원)를 확인해 주세요";
    render();
    return;
  }
  ANA.err = "";
  ANA.loading = true;
  ANA.res = null;
  anaSave();
  render();
  try {
    if (!CFG.supabaseUrl) throw new Error("서버 설정이 없어요");
    const r = await fetch(`${CFG.supabaseUrl}/functions/v1/rtms-compare`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: CFG.supabaseAnonKey,
        Authorization: "Bearer " + (AUTH.session?.access_token || CFG.supabaseAnonKey),
      },
      body: JSON.stringify({
        cat: f.cat,
        sgg: f.sgg,
        emd: f.emd,
        name: f.name,
        jimok: f.jimok,
        area: anaNum(f.area),
        apsl: anaNum(f.apsl) * 1e4,
        minp: anaNum(f.minp) * 1e4,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error("실거래 비교 서버 기능(rtms-compare)이 아직 배포되지 않았어요");
    if (!r.ok) throw new Error(j.message || "실거래를 불러오지 못했어요");
    ANA.res = j;
  } catch (e) {
    ANA.res = { compare: { skip: e.message } };
  }
  ANA.loading = false;
  ANA.item = anaItem();
  render();
  setTimeout(() => $("#anaOut")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
}
function anaFromQuery() {
  const q = route().split("?")[1];
  if (!q) return false;
  const p = new URLSearchParams(q),
    f = { ...ANA_DEF() };
  const won = (k) => {
    const n = anaNum(p.get(k));
    return n ? String(Math.round(n / 1e4)) : "";
  };
  f.caseNo = p.get("case") || "";
  f.court = p.get("court") || "";
  f.cat = ANA_CATS.some((c) => c[0] === p.get("cat")) ? p.get("cat") : "apt";
  f.name = p.get("name") || "";
  f.area = p.get("area") || "";
  f.apsl = won("apsl");
  f.minp = won("minp");
  f.fails = p.get("fails") || "0";
  f.bidDay = p.get("day") || "";
  f.addr = p.get("addr") || "";
  f.jimok = ANA_JIMOK.includes(p.get("jimok") || "") ? p.get("jimok") : "";
  if (p.get("embed")) {
    ANA.embed = true;
    document.documentElement.classList.add("embed");
  }
  ANA.f = f;
  ANA.res = null;
  ANA.item = null;
  ANA.pendingAddr = f.addr;
  ANA.autoRun = true;
  history.replaceState(null, "", "#analyze");
  return true;
}
// 법원경매 물건 상세 화면을 통째로 복사해 붙여 넣은 글에서 값 읽기 (크롬 확장과 같은 규칙)
function anaParseCourt(full) {
  full = String(full || "").replace(/\u00a0/g, " ");
  const won = (s) => {
    const n = Number(String(s || "").replace(/[^\d]/g, ""));
    return n > 0 ? n : null;
  };
  let t = full;
  const at = t.indexOf("물건기본정보");
  if (at >= 0) t = t.slice(at, at + 6000);
  const lines = t
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const find = (labels, ok, span = 3) => {
    for (const label of labels)
      for (let i = 0; i < lines.length; i++) {
        const k = lines[i].indexOf(label);
        if (k < 0) continue;
        const c = [lines[i].slice(k + label.length).replace(/^[\s:：]+/, "")];
        for (let j = 1; j <= span && lines[i + j]; j++) c.push(lines[i + j]);
        for (const x of c) {
          const v = ok(x);
          if (v) return v;
        }
      }
    return "";
  };
  const money = (c) => {
    const m = String(c).match(/(\d{1,3}(?:,\d{3})+|\d{7,})\s*원/);
    const n = m ? won(m[1]) : null;
    return n && n >= 1e6 ? n : null;
  };
  const o = {};
  const cm = t.match(/(\d{4})\s*타경\s*(\d+)/) || full.match(/(\d{4})\s*타경\s*(\d+)/);
  o.caseNo = cm ? cm[1] + "타경" + cm[2] : "";
  o.court = (t.match(/([가-힣]+지방법원(?:\s*[가-힣]+지원)?)/) || [])[1] || "";
  o.apsl = find(["감정평가액", "감정가"], money) || null;
  o.minp = find(["최저매각가격", "최저입찰가", "최저가"], money, 4) || null;
  const addrOk = (c) => {
    const a =
      String(c)
        .split(/\t/)
        .find((x) => /(시|도|군|구)\s/.test(x)) || "";
    return a.trim() ? a : null;
  };
  const clean = (a) =>
    a
      .replace(/\[.*?\]/g, "")
      .replace(/^\s*\([^)]*\)\s*/, "")
      .replace(/\s*(등기기록|전자지도|씨리얼).*$/, "")
      .trim();
  const addrs = [];
  lines.forEach((l, i) => {
    if (/소\s*재\s*지/.test(l)) {
      const a = addrOk(l.replace(/.*소\s*재\s*지/, "")) || addrOk(lines[i + 1] || "");
      if (a) addrs.push(a);
    }
  });
  const bld = addrs.find((a) => /^\s*\((?!전|답|대지|임야|대\))/.test(a)) || addrs[0] || "";
  o.addr = clean(bld);
  const kind = find(["물건종류", "물건종별", "물건용도", "용도"], (c) => {
    const v = String(c).split(/\t/)[0].trim();
    return v && v.length <= 20 && !/검색|선택/.test(v) ? v : null;
  });
  const CT = [
    ["apt", /아파트/],
    ["offi", /오피스텔/],
    ["rh", /다세대|연립|빌라/],
    ["sh", /단독|다가구/],
    ["land", /^(대지|전|답|임야|잡종지|과수원|목장용지|공장용지|창고용지|도로|토지)$|토지|임야|전답/],
    ["indu", /공장|창고/],
    ["nrg", /근린|상가|점포|사무실|업무|숙박|교육|의료/],
  ];
  o.cat = (CT.find(([, re]) => re.test(kind)) || CT.find(([, re]) => re.test(bld)) || [null])[0];
  const li = full.indexOf("목록내역"),
    list = li >= 0 ? full.slice(li, li + 8000) : "";
  const n2 = (x) => Number(String(x).replace(/,/g, ""));
  let b = 0,
    e = 0,
    l = 0;
  o.jimok = "";
  if (list) {
    const main = list.split(/제시외/)[0];
    const ex = main.match(/전유부분[\s\S]{0,200}?([\d,]+\.?\d*)\s*㎡/);
    if (ex) e = n2(ex[1]);
    for (const m of main.matchAll(/(?:^|\n|\s)(?:지하\s*)?\d+층\s+([\d,]+\.?\d*)\s*㎡/g)) b += n2(m[1]);
    const lm = main.match(/(?:^|\n|\t)\s*(전|답|대|임야|잡종지|과수원|목장용지|공장용지|창고용지|도로|대지)\s+([\d,]+\.?\d*)\s*㎡/);
    if (lm) {
      o.jimok = lm[1] === "대지" ? "대" : lm[1];
      l = n2(lm[2]);
    }
  }
  const r2 = (v) => (v ? String(Math.round(v * 100) / 100) : "");
  o.area = o.cat === "land" ? r2(l) : ["apt", "offi", "rh"].includes(o.cat) ? r2(e || b) : r2(b || e);
  const fl = (full.match(/유찰/g) || []).length;
  o.fails = String(Math.min(fl, 8));
  const dm = find(["매각기일", "입찰기일"], (c) => {
    const m = String(c).match(/(\d{4})[.\-]\s?(\d{1,2})[.\-]\s?(\d{1,2})/);
    return m
      ? m
          .slice(1, 4)
          .map((x) => x.padStart(2, "0"))
          .join("-")
      : null;
  });
  o.bidDay = dm || "";
  o.name =
    (o.addr.match(
      /([가-힣A-Za-z0-9]+(?:아파트|빌라|맨션|타운|오피스텔|자이|힐스테이트|래미안|푸르지오|더샵|e편한세상|아이파크|롯데캐슬|센트럴|파크))/,
    ) || [])[1] || "";
  return o;
}
function anaApplyPaste(text) {
  const o = anaParseCourt(text);
  if (!o.caseNo && !o.apsl) {
    toast("법원경매 물건 상세 화면 내용이 아닌 것 같아요");
    return;
  }
  const f = { ...ANA_DEF(), rights: {} };
  f.caseNo = o.caseNo;
  f.court = o.court;
  f.bidDay = o.bidDay;
  if (o.cat) f.cat = o.cat;
  f.name = o.name;
  f.area = o.area;
  f.jimok = ANA_JIMOK.includes(o.jimok) ? o.jimok : "";
  f.fails = o.fails;
  f.apsl = o.apsl ? String(Math.round(o.apsl / 1e4)) : "";
  f.minp = o.minp ? String(Math.round(o.minp / 1e4)) : "";
  const a = anaParseAddr(o.addr);
  f.sgg = a.sgg || "";
  f.emd = a.emd || "";
  ANA.f = f;
  ANA.res = null;
  ANA.item = null;
  anaSave();
  const miss = [!f.sgg && "시·군·구", !f.area && "면적", !f.apsl && "감정가", !f.minp && "최저가"].filter(Boolean);
  if (miss.length) {
    render();
    toast(miss.join(", ") + "은(는) 직접 넣어 주세요");
  } else anaRun();
}
document.addEventListener("paste", (e) => {
  if (e.target.id !== "anaPaste") return;
  e.preventDefault();
  const t = e.clipboardData?.getData("text") || "";
  e.target.value = "";
  anaApplyPaste(t);
});
function viewAnalyze() {
  anaFromQuery();
  if (!ANA.sggs) {
    anaLoadSgg();
    return `<section class="block">${secHead("법원경매 물건, 사건번호로 분석", "경매 물건 분석기")}<div class="empty">불러오는 중이에요…</div></section>`;
  }
  if (ANA.pendingAddr) {
    const a = anaParseAddr(ANA.pendingAddr);
    ANA.f.sgg = a.sgg || ANA.f.sgg;
    ANA.f.emd = a.emd || ANA.f.emd;
    ANA.pendingAddr = null;
  }
  if (ANA.autoRun) {
    ANA.autoRun = false;
    if (ANA.f.sgg && ANA.f.area && ANA.f.apsl && ANA.f.minp) setTimeout(anaRun, 30);
  }
  const f = ANA.f,
    grp = {};
  ANA.sggs.forEach((k) => {
    const s = k.split(" ")[0];
    (grp[s] = grp[s] || []).push(k);
  });
  const inp = (k, label, ph = "", unit = "", extra = "") =>
    `<label class="cf"><span>${label}</span><div class="cin"><input name="${k}" value="${esc(String(f[k] ?? ""))}" placeholder="${esc(ph)}" autocomplete="off" ${extra}>${unit ? `<i>${unit}</i>` : ""}</div>${unit === "만원" ? `<small data-anah="${k}">${anaNum(f[k]) ? M(anaNum(f[k]) * 1e4) : ""}</small>` : ""}</label>`;
  const isLand = f.cat === "land",
    named = ["apt", "offi", "rh"].includes(f.cat);
  const it = ANA.item;
  return `<section class="block ana">${secHead("법원경매 물건 · 실거래로 바로 분석", "경매 물건 분석기")}
  <nav class="subnav" aria-label="경매 분석 메뉴"><a href="#analyze" aria-current="page">🔎 경매 물건 분석기</a><a href="#rank">🏆 등급 순위</a><a href="#calc">🧮 수익률 계산기</a><a href="#market">📊 경공매 시장 리포트</a></nav>
  <div class="ana-how"><b>이렇게 써요</b><ol><li><a href="https://www.courtauction.go.kr" target="_blank" rel="noopener">대법원 법원경매정보</a>에서 물건 상세 화면을 열어요</li><li>화면을 <b>전체 선택(Ctrl+A) → 복사(Ctrl+C)</b> 해요. 휴대폰은 길게 눌러 전체 선택 → 복사</li><li>아래 칸에 <b>붙여 넣으면(Ctrl+V)</b> 사건번호·주소·면적·감정가·최저가가 채워지고 바로 분석해요</li></ol><p class="note">리얼픽은 법원 사이트에 접속하거나 그 정보를 저장하지 않아요. 입력하신 값과 국토부 실거래가 공개 자료로만 계산해요.</p></div>
  ${ANA.embed && it ? '<div id="anaOut">' + anaOutHtml(it) + "</div>" : ""}
  ${ANA.embed ? `<details class="ana-fold" ${it ? "" : "open"}><summary>${it ? "입력값 고치기 · 권리 체크" : "입력값 확인"}</summary>` : ""}
  ${ANA.embed ? "" : `<div class="panel ana-paste"><b>📋 법원 화면 붙여넣기</b><textarea id="anaPaste" rows="2" placeholder="법원경매 물건 상세 화면을 전체 복사해서 여기에 붙여 넣으세요 (Ctrl+V)"></textarea><p class="note">붙여 넣은 글은 이 기기에서만 읽고 저장하거나 보내지 않아요. 아래 칸은 직접 고칠 수 있어요.</p></div>`}
  <form id="anaForm" class="panel ana-form" autocomplete="off" onsubmit="return false">
    <h3>1. 사건 정보</h3>
    <div class="ana-g3">${inp("caseNo", "사건번호", "예: 2025타경12345")}${inp("court", "법원 (선택)", "예: 대구지방법원")}${inp("bidDay", "매각기일 (선택)", "예: 2026-12-10")}</div>
    <div id="anaSug" aria-live="polite">${anaSugHtml()}</div>
    <h3>2. 물건 정보</h3>
    <div class="ana-g3">
      <label class="cf"><span>물건 종류</span><div class="cin"><select name="cat">${ANA_CATS.map(([k, l]) => `<option value="${k}" ${k === f.cat ? "selected" : ""}>${l}</option>`).join("")}</select></div></label>
      <label class="cf"><span>시·군·구</span><div class="cin"><select name="sgg"><option value="">선택해 주세요</option>${Object.entries(
        grp,
      )
        .map(
          ([s, a]) =>
            `<optgroup label="${esc(s)}">${a.map((k) => `<option value="${esc(k)}" ${k === f.sgg ? "selected" : ""}>${esc(k)}</option>`).join("")}</optgroup>`,
        )
        .join("")}</select></div></label>
      ${inp("emd", "읍·면·동", "예: 범어동")}
    </div>
    <label class="cf ana-addr"><span>주소 붙여넣기 (선택)</span><div class="cin"><input id="anaAddr" value="${esc(f.addr || "")}" placeholder="법원 사이트의 소재지를 붙여 넣으면 시·군·구와 동을 자동으로 골라요"></div></label>
    <div class="ana-g3">
      ${named ? inp("name", "단지·건물 이름", "예: 범어자이") : isLand ? `<label class="cf"><span>지목</span><div class="cin"><select name="jimok">${ANA_JIMOK.map((j) => `<option value="${j}" ${j === f.jimok ? "selected" : ""}>${j || "모름"}</option>`).join("")}</select></div></label>` : inp("name", "건물 이름 (선택)", "")}
      ${inp("area", isLand ? "토지 면적" : ["apt", "offi", "rh"].includes(f.cat) ? "전용 면적" : "건물 면적", "예: 84.9", "㎡", 'inputmode="decimal"')}
      <label class="cf"><span>유찰 횟수</span><div class="cin"><select name="fails">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}" ${+f.fails === n ? "selected" : ""}>${n ? n + "회" : "없음 (신건)"}</option>`).join("")}</select></div></label>
    </div>
    <div class="ana-g3">${inp("apsl", "감정가", "예: 52000", "만원", 'inputmode="numeric"')}${inp("minp", "최저매각가격", "예: 36400", "만원", 'inputmode="numeric"')}<div class="cf ana-ratio"><span>최저가율</span><b>${anaNum(f.apsl) && anaNum(f.minp) ? Math.round((anaNum(f.minp) / anaNum(f.apsl)) * 100) + "%" : "-"}</b></div></div>
    <h3>3. 권리 체크 <span class="note" style="font-weight:500">매각물건명세서·현황조사서를 보고 해당하는 것만</span></h3>
    <label class="ana-ok"><input type="checkbox" name="checked" ${f.checked ? "checked" : ""}> 매각물건명세서를 확인했어요</label>
    <div class="ana-rights ${f.checked ? "" : "off"}">${ANA_RIGHTS.map(([k, l, lv]) => `<label class="lv-${lv}"><input type="checkbox" data-anar="${k}" ${f.rights[k] ? "checked" : ""} ${f.checked ? "" : "disabled"}> ${l}</label>`).join("")}</div>
    ${ANA.err ? `<p class="ana-err">${esc(ANA.err)}</p>` : ""}
    <div class="ana-act"><button type="button" class="btn primary" id="anaGo" ${ANA.loading ? "disabled" : ""}>${ANA.loading ? "실거래 찾는 중…" : "분석하기"}</button><button type="button" class="btn" id="anaReset">새로 입력</button></div>
  </form>
  ${ANA.embed ? "</details>" : `<div id="anaOut">${it ? anaOutHtml(it) : ""}</div>`}
  ${ANA.embed ? `<p class="note" style="margin-top:12px">리얼픽이 입력값과 국토부 실거래가로 계산한 참고 자료예요. <a href="#analyze" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">리얼픽에서 크게 보기 ↗</a></p>` : ""}
  <div class="ana-ext panel"><div><b>🧩 크롬 확장 프로그램 (준비 중)</b><p class="note">법원경매 사이트에서 물건을 볼 때 "리얼픽으로 분석" 버튼이 떠서, 위 칸을 자동으로 채워 줘요.</p></div></div>
  </section>`;
}
function anaOutHtml(it) {
  const c = it.compare && !it.compare.skip ? it.compare : null;
  return `<div class="ana-out"><h2 class="mk-h">분석 결과 <span class="note" style="font-weight:600">${esc(it.title)}</span></h2>
  ${it._lockAs && !aucOpen(it) ? `<p class="note pw-note">🔒 진행 중인 물건이라 예상 낙찰가·입찰가 가이드는 <a href="#auc-${esc(it._lockAs)}">이 물건 상세</a>에서 입찰 리포트를 받으면 볼 수 있어요.</p>` : ""}
  ${aucReportHtml(it)}
  <div class="panel ana-deals"><h3>비교에 쓴 주변 실거래</h3>
  ${
    c
      ? `<p class="note">${esc(c.basis)} · ㎡당 중간값 ${M(c.perM2)} × ${c.area}㎡${c.mix ? ` = ${M(c.compEst)}, 거래끼리 가격 차이가 커서(${c.spread}배) 감정가를 ${c.mix}% 섞어` : ""} = 추정 시세 ${M(c.est)}${c.apslVsEst != null ? ` · 감정가는 시세보다 ${pctTxt(c.apslVsEst)}` : ""}</p>
   <div class="mk-tbl ana-tbl"><div class="mk-tr mk-th"><span>거래일</span><span>위치·이름</span><span>면적</span><span>거래가</span></div>${(c.samples || []).map((d) => `<div class="mk-tr"><span class="note">${esc(d.date)}</span><span>${esc(d.dong)}${d.tag ? " · " + esc(d.tag) : ""}</span><span class="num">${d.area}㎡</span><span class="num"><b>${M(d.amount)}</b></span></div>`).join("")}</div>`
      : `<p class="note">${esc(it.compare?.skip || "실거래 비교 결과가 없어요")}</p>`
  }
  <p class="note" style="margin-top:8px">출처: 국토교통부 실거래가 공개 자료 (지분·해제 거래 제외)</p></div>
  ${storefitBox(it, { external: ANA.embed })}</div>`;
}
/* 사건번호·물건명 자동 연동: 입력하면 리얼픽이 가진 진행 중 법원경매 물건에서 찾아 바로 채운다 */
const ANAS = { q: "", items: [], loading: false, seq: 0, t: 0 };
function anaSugHtml() {
  if (ANAS.loading) return '<p class="note ana-sug-note">진행 중인 법원경매 물건에서 찾는 중…</p>';
  if (!ANAS.q) return "";
  if (!ANAS.items.length)
    return `<p class="note ana-sug-note">진행 중인 물건에서 '${esc(ANAS.q)}'을(를) 찾지 못했어요. 아래 칸을 직접 채워 주세요.</p>`;
  return `<div class="ana-sug"><p class="note">진행 중인 물건에서 찾았어요. 고르면 아래 칸을 자동으로 채우고 바로 분석해요.</p>${ANAS.items.map((it, i) => `<div class="ana-sug-row"><button type="button" class="ana-sug-pick" data-anapick="${i}"><b>${esc(it.caseNo || "")}${it.item > 1 ? ` (${it.item})` : ""}</b> <span>${esc(it.title || "")}</span><small class="note">${esc(it.court || "")} · ${esc((it.bidEnd || it.saleDate || "").slice(0, 10))} · 최저 ${wonKRW(it.minp)}</small></button><a class="note" href="#auc-${esc(it.id)}">상세 보기</a></div>`).join("")}</div>`;
}
function anaSugSet() {
  const el = document.getElementById("anaSug");
  if (el) el.innerHTML = anaSugHtml();
}
function anaLookup(kind, v) {
  clearTimeout(ANAS.t);
  v = String(v || "").trim();
  const no = kind === "caseNo" ? v.replace(/\s+/g, "").replace(/(\d{2,4})타경(\d+).*/, "$1타경$2") : "";
  const ok = kind === "caseNo" ? /\d{2,4}타경\d{2,}/.test(no) : v.length >= 2;
  if (!ok) {
    if (ANAS.q) {
      ANAS.q = "";
      ANAS.items = [];
      anaSugSet();
    }
    return;
  }
  ANAS.t = setTimeout(async () => {
    const seq = ++ANAS.seq;
    ANAS.loading = true;
    ANAS.q = kind === "caseNo" ? no : v;
    anaSugSet();
    let items = [];
    try {
      if (typeof srvOnAny === "function" && srvOnAny()) {
        const j = await srvRpc("court_search", {
          p:
            kind === "caseNo"
              ? { no, sort: "end", group: false, limit: 8 }
              : { words: v.split(/\s+/).filter(Boolean), sort: "end", group: false, limit: 8 },
        });
        items = (j?.items || []).map((g) => courtX({ ...g.d, _d: false }));
      } else {
        const q = kind === "caseNo" ? no : v;
        items = AUC.items
          .filter(
            (i) =>
              i.src === "court" &&
              (kind === "caseNo"
                ? String(i.caseNo || "")
                    .replace(/\s+/g, "")
                    .includes(q)
                : String(i.title || "").includes(q)),
          )
          .slice(0, 8);
      }
    } catch (e) {}
    if (seq !== ANAS.seq) return;
    ANAS.loading = false;
    ANAS.items = items;
    // 사건번호를 끝까지 정확히 넣었고 그 사건 물건이 하나뿐이면 고르지 않아도 바로 채운다 (물건번호가 여럿이면 목록에서 고르게)
    const exact = kind === "caseNo" ? items.filter((i) => String(i.caseNo || "").replace(/\s+/g, "") === no) : [];
    if (exact.length === 1 && items.length === 1) {
      anaFill(exact[0]);
      return;
    }
    anaSugSet();
  }, 450);
}
function anaFill(it) {
  const f = { ...ANA_DEF() },
    sggs = ANA.sggs || [];
  f.caseNo = it.caseNo || "";
  f.srcId = it.id || ""; // 진행 중인 실제 물건에서 불러옴 → 그 물건과 같은 잠금
  f.srcCase = String(it.caseNo || "").replace(/\s+/g, "");
  f.court = it.court || "";
  f.addr = it.title || "";
  f.bidDay = (it.saleDate || it.bidEnd || "").slice(0, 10);
  f.cat = ANA_CATS.some((c) => c[0] === it.cat) ? it.cat : it.cat === "com" ? "nrg" : "apt";
  const sg = [`${it.sido} ${it.sgg}`, `${it.sido} ${String(it.sgg || "").split(" ")[0]}`].find((k) => sggs.includes(k));
  if (sg) f.sgg = sg;
  f.emd = it.emd || "";
  f.area = it.area ? String(Math.round(it.area * 100) / 100) : "";
  f.fails = String(Math.min(+it.fails || 0, 8));
  f.apsl = it.apsl ? String(Math.round(it.apsl / 1e4)) : "";
  f.minp = it.minp ? String(Math.round(it.minp / 1e4)) : "";
  // 주소 끝 괄호 '(쌍암동,첨단에이엠씨티3차)'에서 동 이름과 단지·건물 이름을 꺼낸다
  const pm = String(it.title || "").match(/\(([^()]*)\)\s*$/),
    pp = pm
      ? pm[1]
          .split(/[,，]/)
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
  if (!f.emd) {
    const d = pp.find((x) => /(동|리|가|읍|면)$/.test(x) && x.length <= 6);
    if (d) f.emd = d;
  }
  if (["apt", "offi", "rh"].includes(f.cat)) {
    let nm = pp.filter((x) => !/(동|리|가|읍|면)$/.test(x) || x.length > 6).pop();
    if (!nm) {
      const m = String(it.title || "").match(
        /(?:동|리|가|로|길)\s+(?:산\s*)?\d+(?:-\d+)?\s+(.+?)\s+(?:제?\s*[\dA-Z-]+동|제?\s*[\dA-Z]+층|제?\s*[\dA-Z-]+호)/,
      );
      if (m && !/\d{2,}/.test(m[1])) nm = m[1];
    }
    if (nm) f.name = nm.slice(0, 30);
  }
  ANA.f = f;
  ANA.item = null;
  ANA.res = null;
  ANA.err = "";
  ANAS.q = "";
  ANAS.items = [];
  anaSave();
  render();
  const miss = [!f.sgg && "시·군·구", !f.area && "면적", !f.apsl && "감정가", !f.minp && "최저가"].filter(Boolean);
  if (miss.length) toast(miss.join(", ") + "은(는) 직접 넣어 주세요");
  else anaRun();
}
document.addEventListener("click", (e) => {
  const p = e.target.closest("[data-anapick]");
  if (!p) return;
  const it = ANAS.items[+p.dataset.anapick];
  if (it) anaFill(it);
});
document.addEventListener("input", (e) => {
  const fm = e.target.closest("#anaForm");
  if (!fm) return;
  if (e.target.id === "anaAddr") return;
  const n = e.target.name;
  if (!n || !(n in ANA.f) || e.target.type === "checkbox") return;
  ANA.f[n] = e.target.value;
  anaSave();
  if (n === "caseNo" || n === "name") anaLookup(n, e.target.value);
  const h = document.querySelector(`[data-anah="${n}"]`);
  if (h) h.textContent = anaNum(e.target.value) ? M(anaNum(e.target.value) * 1e4) : "";
  const rt = document.querySelector(".ana-ratio b");
  if (rt)
    rt.textContent = anaNum(ANA.f.apsl) && anaNum(ANA.f.minp) ? Math.round((anaNum(ANA.f.minp) / anaNum(ANA.f.apsl)) * 100) + "%" : "-";
});
document.addEventListener("change", (e) => {
  if (!e.target.closest("#anaForm")) return;
  if (e.target.id === "anaAddr") {
    anaApplyAddr(e.target.value);
    return;
  }
  if (e.target.name === "cat" || e.target.name === "sgg" || e.target.name === "fails" || e.target.name === "jimok") {
    ANA.f[e.target.name] = e.target.value;
    anaSave();
    if (e.target.name === "cat") render();
    return;
  }
  if (e.target.name === "checked") {
    ANA.f.checked = e.target.checked;
    anaSave();
    render();
    return;
  }
  const r = e.target.dataset.anar;
  if (r) {
    ANA.f.rights[r] = e.target.checked;
    anaSave();
  }
});
document.addEventListener("click", (e) => {
  if (e.target.closest("#anaGo")) {
    anaRun();
    return;
  }
  if (e.target.closest("#anaReset")) {
    ANA.f = ANA_DEF();
    ANA.item = null;
    ANA.res = null;
    ANA.err = "";
    anaSave();
    render();
    return;
  }
});
