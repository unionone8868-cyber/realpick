/* 리얼픽 리얼픽 분석 리포트·수익률 계산기·AI 의견
 * 들어 있는 부분: 리얼픽 분석 리포트 · 수익률 계산기 · 공매 물건 분석 (규칙 기반, 비용 없음) · 수익률 계산기 화면
 * 주요 함수: calcRun, aucAnalyze, showRoadview, loadCourtPix, loadImg, maskPhoto, decEnt, loadCourtPhotos, courtRights, courtInfoHtml, viewCourtAuction, aucReportHtml, aucReportHtml0, aiFbLoad 외 7개
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 리얼픽 분석 리포트 · 수익률 계산기 ================= */
/* ================= 세금 계산 (2026.12.24 기준 법령) =================
 * 반영: 현행 세법 + 2026.12.2 국회 통과·12.22 공포 개정(2027·2028 시행분). 세율은 출처 두 곳 이상으로 맞춰 봄.
 * - 양도세(개인): 기본세율 6~45%, 단기(주택 1년 미만 70%·2년 미만 60% / 그 외 50%·40%), 기본공제 250만, 장기보유특별공제 표1(3년 6%~15년 30%)
 *     조정대상지역 다주택 중과: 2026년 양도 +20%p(2주택)·+30%p(3주택 이상), 2027년 +5·+10, 2028년 +10·+15(2년 이상 보유 주택), 2029년~ +20·+30 · 중과 시 장특공 배제
 *     (2027·2028 완화는 2년 이상 보유 주택 — 정부안 기준, 시행령 위임) · 비사업용 토지 +10%p (2028년 양도분부터 +20%p·장특공 배제)
 *     주택 장특공은 2028년부터 거주 중심 (다주택 2028년 보유 연 1%·최대 15% 또는 거주 연 2%, 2029년 거주분만 — 정부안). 오늘 사서 2028년에 팔면 3년 미만이라 영향 없음
 *     둘 이상 해당하면 큰 세액 (소득세법 제104조제7항) · 지방소득세 10%
 * - 매매사업자: 종합소득세 기본세율(비용 넓게 인정, 기본공제·장특공 없음). 중과 대상 주택·비사업용 토지는 양도세 방식과 비교해 큰 금액(소득세법 제64조)
 * - 법인: 법인세 10%(2억 이하)·20%·22%·25% (2026년 개시 사업연도부터) + 토지등 양도소득 추가 과세 주택 20%·비사업용 토지 10% (법인세법 제55조의2,
 *     2028년~ 비사업용 토지 20%는 정부안 — 국회 통과 미확인이라 계산에 넣지 않음) · 지방소득세 10%
 *     성실신고 소규모 법인(부동산 임대업 위주 등)은 2억 이하도 20%
 * - 취득세: 개인 1주택 1~3% / 조정 2주택 8%·3주택 이상 12% / 비조정 3주택 8%·4주택 이상 12% / 법인 12% (지방세법 제13조의2)
 *     지방교육세: 1~3%는 세율의 10%, 중과는 0.4% / 농특세(85㎡ 초과): 0.2%, 8%는 0.6%, 12%는 1.0% · 공시가격 1억 이하 주택은 중과 제외 · 주택 외 4.6%
 * - 재산세(6월 1일 소유자): 주택 공정시장가액비율 60%(1세대 1주택 43·44·45%는 2026년분까지 법정, 2027년 이후 미정 → 60%), 세율 0.1~0.4%
 *     (1주택 공시 9억 이하 특례 0.05~0.35%는 2026년분까지 법정, 2029년까지 연장안은 국회 본회의 미확인 → 2027년 이후 표준세율)
 *     + 지방교육세 20% + 도시지역분 0.14% · 토지(종합합산) 0.2~0.5%, 건축물 0.25%, 공정시장가액비율 70%
 * - 종부세(주택): 2026년 공정시장가액비율 60%, 공제 9억(1세대 1주택 12억), 2주택 이하 0.5~2.7%·3주택 이상 0.5~5.0%
 *     2027년 비율 70%(법정 하한), 공제 1주택 실거주 14억·비거주 12억·다주택 4억+5억×거주주택 비중, 6~12억 1.3%·2주택 이하 최고 3.5%, 2028년~ 주택 수 무관 0.5~5.0%
 *     2028년~ 비율: 3주택 이상·조정대상지역 다주택 80%, 그 외 70% (정부 발표, 시행령 미정)
 *     법인: 공제 없음, 2.7%(2주택 이하)·5%(3주택 이상), 2027년 3.5%·5%, 2028년~ 5% · 재산세 중복분 공제 · 농특세 20%
 *     토지(종합합산 5억 초과) 1·2·3% (2028년~ 45억 초과 4%) · 세부담 상한·1주택 세액공제·감면은 반영하지 않음
 * - 2026.12.24 독립 검수(별도 에이전트) 지적 반영
 * - 부가세(상가·사업자·법인의 건물분), 법인의 다른 손익과의 합산, 1세대 1주택 비과세의 세부 요건은 반영하지 않음 → 화면에 '대략'으로 표시
 */
const TAX = {
  pw(b, t) {
    for (const [l, r, d] of t) if (b <= l) return Math.max(0, b * r - d);
    return 0;
  },
  prog(b, t) {
    let tax = 0,
      lo = 0;
    for (const [hi, r] of t) {
      if (b <= lo) break;
      tax += (Math.min(b, hi) - lo) * r;
      lo = hi;
    }
    return tax;
  },
  // 기본세율 (양도소득·종합소득 공통, 2023년~)
  basic(b) {
    return TAX.pw(b, [
      [14e6, 0.06, 0],
      [5e7, 0.15, 126e4],
      [8.8e7, 0.24, 576e4],
      [1.5e8, 0.35, 1544e4],
      [3e8, 0.38, 1994e4],
      [5e8, 0.4, 2594e4],
      [1e9, 0.42, 3594e4],
      [Infinity, 0.45, 6594e4],
    ]);
  },
  // 법인세 (2026년 1월 1일 이후 개시 사업연도)
  corp(b, small) {
    if (b <= 0) return 0;
    return small
      ? TAX.pw(b, [
          [2e10, 0.2, 0],
          [3e11, 0.22, 4e8],
          [Infinity, 0.25, 9.4e9],
        ])
      : TAX.pw(b, [
          [2e8, 0.1, 0],
          [2e10, 0.2, 2e7],
          [3e11, 0.22, 4.2e8],
          [Infinity, 0.25, 9.42e9],
        ]);
  },
  // 조정대상지역 (2025.10.15 지정, 2026.12.17 유지 결정): 서울 전역 + 경기 12곳
  isAdj(sido, sgg) {
    sido = String(sido || "");
    sgg = String(sgg || "");
    if (/서울/.test(sido)) return true;
    if (!/경기/.test(sido)) return false;
    return (
      /^(과천시|광명시|의왕시|하남시)/.test(sgg) ||
      /^성남시\s*(분당|수정|중원)구/.test(sgg) ||
      /^수원시\s*(장안|팔달|영통)구/.test(sgg) ||
      /^용인시\s*수지구/.test(sgg) ||
      /^안양시\s*동안구/.test(sgg)
    );
  },
  // 취득세 % (지방교육세·농특세 포함)
  acqRate(price, type, area, o = {}) {
    if (type !== "house") return 4.6;
    const big = area > 85,
      n = Math.max(1, +o.houses || 1),
      low = o.gongsi > 0 && o.gongsi <= 1e8;
    const heavy = low ? 0 : o.owner === "corp" ? 12 : o.adj ? (n >= 3 ? 12 : n === 2 ? 8 : 0) : n >= 4 ? 12 : n === 3 ? 8 : 0;
    if (heavy === 12) return big ? 13.4 : 12.4;
    if (heavy === 8) return big ? 9 : 8.4;
    const r = price <= 6e8 ? 1 : price <= 9e8 ? Math.round(((price * 2) / 3e8 - 3) * 1e4) / 1e4 : 3;
    return Math.round((r * 1.1 + (big ? 0.2 : 0)) * 1000) / 1000;
  },
  // 매도 중개수수료 상한 (부가세 별도)
  fee(price, type) {
    if (type !== "house") return Math.round(price * 0.009);
    for (const [lim, r, cap] of [
      [5e7, 0.006, 25e4],
      [2e8, 0.005, 80e4],
      [9e8, 0.004],
      [12e8, 0.005],
      [15e8, 0.006],
      [Infinity, 0.007],
    ])
      if (price < lim) return Math.round(Math.min(price * r, cap || Infinity));
  },
  propStd(b) {
    return TAX.pw(b, [
      [6e7, 0.001, 0],
      [1.5e8, 0.0015, 3e4],
      [3e8, 0.0025, 18e4],
      [Infinity, 0.004, 63e4],
    ]);
  },
  // 재산세 1년치 (지방교육세 20%·도시지역분 0.14% 포함)
  prop(type, g, one, y) {
    if (!(g > 0)) return 0;
    if (type === "house") {
      const fr = one && y <= 2026 ? (g <= 3e8 ? 0.43 : g <= 6e8 ? 0.44 : 0.45) : 0.6,
        b = g * fr;
      const t =
        one && g <= 9e8 && y <= 2026
          ? TAX.pw(b, [
              [6e7, 0.0005, 0],
              [1.5e8, 0.001, 3e4],
              [3e8, 0.002, 18e4],
              [Infinity, 0.0035, 63e4],
            ])
          : TAX.propStd(b);
      return Math.round(t * 1.2 + b * 0.0014);
    }
    const b = g * 0.7,
      t = type === "land" ? (b <= 5e7 ? b * 0.002 : b <= 1e8 ? 1e5 + (b - 5e7) * 0.003 : 2.5e5 + (b - 1e8) * 0.005) : b * 0.0025;
    return Math.round(t * 1.2 + b * 0.0014);
  },
  // 주택분 종부세 (농특세 포함, 재산세 중복분 공제) — total: 주택 공시가격 합계, n: 주택 수
  cptHouse(total, n, y, o = {}) {
    if (!(total > 0)) return 0;
    const corp = o.owner === "corp",
      one = !corp && n <= 1,
      fmv = y <= 2026 ? 0.6 : y === 2027 || corp ? 0.7 : n >= 3 || (o.adj && n >= 2) ? 0.8 : 0.7;
    // 1주택 공제: 2027년부터 실거주 14억·비거주 12억 (res: 실거주 주택 공시가격 — 이 계산기는 기존 주택에 산다고 가정)
    const ded = corp
      ? 0
      : y <= 2026
        ? one
          ? 12e8
          : 9e8
        : one
          ? (o.res || 0) >= total
            ? 14e8
            : 12e8
          : 4e8 + 5e8 * Math.min(1, Math.max(0, (o.res || 0) / total));
    const b = Math.max(0, (total - ded) * fmv);
    if (!b) return 0;
    let t;
    if (corp) t = b * (y <= 2026 ? (n >= 3 ? 0.05 : 0.027) : y === 2027 ? (n >= 3 ? 0.05 : 0.035) : 0.05);
    else {
      const A26 = [
          [3e8, 0.005],
          [6e8, 0.007],
          [12e8, 0.01],
          [25e8, 0.013],
          [50e8, 0.015],
          [94e8, 0.02],
          [Infinity, 0.027],
        ],
        B26 = [
          [3e8, 0.005],
          [6e8, 0.007],
          [12e8, 0.01],
          [25e8, 0.02],
          [50e8, 0.03],
          [94e8, 0.04],
          [Infinity, 0.05],
        ],
        A27 = [
          [3e8, 0.005],
          [6e8, 0.007],
          [12e8, 0.013],
          [25e8, 0.015],
          [50e8, 0.02],
          [94e8, 0.027],
          [Infinity, 0.035],
        ],
        B27 = [
          [3e8, 0.005],
          [6e8, 0.007],
          [12e8, 0.013],
          [25e8, 0.02],
          [50e8, 0.03],
          [94e8, 0.04],
          [Infinity, 0.05],
        ];
      t = TAX.prog(b, y <= 2026 ? (n >= 3 ? B26 : A26) : y === 2027 ? (n >= 3 ? B27 : A27) : B27);
    }
    const cred = TAX.propStd(b * (one && y <= 2026 ? 0.45 : 0.6));
    return Math.round(Math.max(0, t - cred) * 1.2);
  },
  // 종합합산 토지 종부세 (공시지가 5억 초과분, 공정시장가액비율 100%)
  cptLand(g, y) {
    const b = Math.max(0, g - 5e8);
    if (!b) return 0;
    const t = TAX.prog(b, [
      [15e8, 0.01],
      [45e8, 0.02],
      [Infinity, y >= 2028 ? 0.04 : 0.03],
    ]);
    const cred = b * 0.7 <= 5e7 ? b * 0.7 * 0.002 : b * 0.7 <= 1e8 ? 1e5 + (b * 0.7 - 5e7) * 0.003 : 2.5e5 + (b * 0.7 - 1e8) * 0.005;
    return Math.round(Math.max(0, t - cred) * 1.2);
  },
  // 개인 양도소득세 (+지방소득세) — 결과와 적용한 규칙 설명
  cgtPerson(p) {
    const { gain, months, type, n, adj, nonbiz, sell, saleY, noDed } = p,
      exempt = p.exempt && months >= 24; // 비과세는 2년 이상 보유가 전제
    if (!(gain > 0)) return { tax: 0, why: [] };
    let g = gain;
    const why = [];
    if (exempt && type === "house") {
      if (sell <= 12e8) return { tax: 0, why: ["1세대 1주택 비과세"] };
      g = Math.round((gain * (sell - 12e8)) / sell);
      why.push("12억 초과분만 과세 (고가주택)");
    }
    const yrs = Math.floor(months / 12),
      heavyHouse = type === "house" && adj && n >= 2 && !exempt;
    let add = 0,
      lt = true;
    if (heavyHouse) {
      const full = n >= 3 ? 0.3 : 0.2,
        two = months >= 24;
      add = saleY === 2027 && two ? (n >= 3 ? 0.1 : 0.05) : saleY === 2028 && two ? (n >= 3 ? 0.15 : 0.1) : full;
      lt = false;
      why.push(
        `조정대상지역 ${n >= 3 ? "3주택 이상" : "2주택"} 중과 +${Math.round(add * 100)}%p (${saleY}년 양도${(saleY === 2027 || saleY === 2028) && !two ? ", 2년 미만 보유라 완화 제외" : ""})`,
      );
    }
    if (type === "land" && nonbiz) {
      const a = saleY >= 2028 ? 0.2 : 0.1;
      add = Math.max(add, a);
      if (saleY >= 2028) lt = false;
      why.push(`비사업용 토지 +${a * 100}%p`);
    }
    const ltr = lt && yrs >= 3 && !(type === "house" && saleY >= 2028) ? Math.min(0.3, 0.06 + 0.02 * (yrs - 3)) : 0;
    if (ltr) why.push(`장기보유특별공제 ${Math.round(ltr * 100)}%`);
    else if (type === "house" && saleY >= 2028 && yrs >= 3 && lt)
      why.push("2028년부터 주택 장기보유공제는 거주 기간 기준 (비거주 가정 0%)");
    const base = Math.max(0, g * (1 - ltr) - (noDed ? 0 : 250e4)); // 매매사업자 비교과세(제64조)는 기본공제 없음
    const shortR = months < 12 ? (type === "house" ? 0.7 : 0.5) : months < 24 ? (type === "house" ? 0.6 : 0.4) : 0;
    const cand = [[TAX.basic(base), "기본세율 6~45%"]];
    if (shortR) cand.push([base * shortR, `단기 보유 ${Math.round(shortR * 100)}%`]);
    if (add) cand.push([TAX.basic(base) + base * add, "기본세율+가산"]);
    cand.sort((a, b) => b[0] - a[0]);
    if (cand.length > 1) why.push(`${cand[0][1]} 적용 (둘 이상 해당하면 큰 세액)`);
    else why.push("기본세율 6~45%");
    return { tax: Math.round(cand[0][0] * 1.1), base, why, compare: heavyHouse || (type === "land" && nonbiz) };
  },
};
const CALC_DEF = () => ({
  name: "",
  type: "house",
  area: "",
  appr: "",
  minp: "",
  bid: "",
  ltv: 70,
  rate: +RATES?.series?.find((s) => s.key === "mortgage")?.points?.at(-1)?.v || 4.5,
  months: 24,
  acqAuto: true,
  acq: "",
  legal: 150,
  evict: 300,
  fix: 500,
  assume: 0,
  mgmt: 0,
  exit: "sell",
  sell: "",
  exempt: false,
  jdep: "",
  mdep: "",
  rent: "",
  src: null,
  owner: "person",
  houses: 1,
  adj: false,
  gongsi: "",
  otherG: "",
  nonbiz: false,
  corpSmall: false,
});
let CALC = CALC_DEF();
const CAT_TYPE = (c) => (["apt", "rh", "sh"].includes(c) ? "house" : c === "land" ? "land" : "biz");
const OWNER_TXT = { person: "개인", biz: "매매사업자", corp: "법인" };
function calcRun(c, over = {}) {
  c = { ...c, ...over };
  const W = (v) => Math.round((+String(v).replace(/,/g, "") || 0) * 1e4);
  const type = c.type,
    area = +c.area || 0,
    bid = W(c.bid),
    loan = Math.round((bid * (+c.ltv || 0)) / 100);
  const owner = c.owner || "person",
    n = type === "house" ? Math.max(1, +c.houses || 1) : 0,
    adj = !!c.adj;
  // 공시가격: 입력값, 없으면 추정 (주택은 시세의 약 69%, 토지 65%, 건물 60%)
  const mkt = W(c.sell) || W(c.appr) || bid,
    gIn = W(c.gongsi),
    g = gIn || Math.round(mkt * (type === "house" ? 0.69 : type === "land" ? 0.65 : 0.6)),
    gEst = !gIn;
  const acqRate = TAX.acqRate(bid, type, area, { owner, houses: n, adj, gongsi: gIn }), // 공시 1억 이하 중과 제외는 공시가격을 직접 넣었을 때만
    acq = c.acqAuto ? Math.round((bid * acqRate) / 100) : W(c.acq);
  const legal = W(c.legal),
    evict = W(c.evict),
    fix = W(c.fix),
    assume = W(c.assume),
    mgmt = W(c.mgmt);
  const months = Math.max(1, +c.months || 12),
    rate = +c.rate || 0;
  const interest = Math.round((((loan * rate) / 100) * months) / 12);
  // 보유세: 낙찰일(오늘)부터 매도일까지 지나는 6월 1일마다 재산세·종부세 (종부세는 이 물건을 더해 늘어나는 금액)
  const now = new Date(Date.now() + 9 * 3600e3),
    end = new Date(now.getTime() + months * 30.44 * 864e5),
    saleY = end.getUTCFullYear();
  const otherG = type === "house" && n >= 2 ? W(c.otherG) : 0,
    one = owner !== "corp" && type === "house" && n === 1;
  const hold = [];
  for (let y = now.getUTCFullYear(); y <= saleY; y++) {
    const d = Date.UTC(y, 5, 1);
    if (d > now.getTime() && d <= end.getTime()) {
      const pr = TAX.prop(type, g, one, y);
      const cp =
        type === "house"
          ? TAX.cptHouse(otherG + g, n, y, { owner, res: otherG, adj }) - TAX.cptHouse(otherG, n - 1, y, { owner, res: otherG, adj })
          : type === "land"
            ? TAX.cptLand(g, y)
            : 0;
      hold.push({ y, prop: pr, cpt: Math.max(0, cp) });
    }
  }
  const holdTax = hold.reduce((s, h) => s + h.prop + h.cpt, 0);
  const upfront = bid - loan + acq + legal + evict + fix + assume + mgmt;
  const r = {
    type,
    owner,
    n,
    adj,
    bid,
    loan,
    acq,
    acqRate,
    legal,
    evict,
    fix,
    assume,
    mgmt,
    interest,
    upfront,
    months,
    rate,
    deposit: Math.round(W(c.minp) * 0.1),
    total: bid + acq + legal + evict + fix + assume + mgmt,
    g,
    gEst,
    hold,
    holdTax,
    saleY,
    yearHold: Math.round(
      TAX.prop(type, g, one, now.getUTCFullYear() + 1) +
        (type === "house"
          ? Math.max(
              0,
              TAX.cptHouse(otherG + g, n, now.getUTCFullYear() + 1, { owner, res: otherG, adj }) -
                TAX.cptHouse(otherG, n - 1, now.getUTCFullYear() + 1, { owner, res: otherG, adj }),
            )
          : type === "land"
            ? TAX.cptLand(g, now.getUTCFullYear() + 1)
            : 0),
    ),
  };
  if (c.exit === "sell") {
    const sell = W(c.sell),
      fee = TAX.fee(sell, type) || 0;
    const gain = sell - bid - assume - acq - legal - fee; // 양도세 필요경비: 취득가·취득세·등기·중개수수료·인수 보증금 (수리비 중 자본적지출 외, 이자·보유세는 제외)
    const p = { gain, months, type, n, adj, nonbiz: !!c.nonbiz, exempt: owner === "person" && n === 1 && !!c.exempt, sell, saleY };
    const pc = TAX.cgtPerson(p);
    const bizInc = sell - bid - acq - legal - evict - fix - assume - mgmt - interest - fee - holdTax; // 사업소득·법인 소득: 비용 넓게 인정
    let cgt, why, taxName;
    if (owner === "biz") {
      const t = Math.round(TAX.basic(Math.max(0, bizInc)) * 1.1);
      taxName = "종합소득세";
      const pb = pc.compare ? TAX.cgtPerson({ ...p, noDed: true }) : pc;
      if (pc.compare && pb.tax > t) {
        cgt = pb.tax;
        why = ["중과 대상이라 양도세 방식(기본공제 없음)과 비교해 큰 금액 (비교과세)", ...pb.why];
      } else {
        cgt = t;
        why = [
          "종합소득세 기본세율 6~45% (단기 보유 중과 없음, 다른 소득 없다고 가정)",
          ...(pc.compare ? ["중과 대상이지만 종합소득세가 더 커요 (비교과세)"] : []),
        ];
      }
    } else if (owner === "corp") {
      const book = bid + acq + legal + assume + fix,
        lg = Math.max(0, sell - book);
      const add = type === "house" ? lg * 0.2 : type === "land" && c.nonbiz ? lg * 0.1 : 0; // 2028년~ 20%는 정부안(국회 통과 미확인)
      cgt = Math.round((TAX.corp(Math.max(0, bizInc), !!c.corpSmall) + add) * 1.1);
      taxName = "법인세";
      why = [
        `법인세 ${c.corpSmall ? "20% (성실신고 소규모 법인)" : "10%(2억 이하)·20%"} (이 거래 외 다른 손익 없다고 가정)`,
        ...(add ? [type === "house" ? "주택 양도 추가 과세 20% (토지등 양도소득)" : "비사업용 토지 추가 과세 10%"] : []),
      ];
    } else {
      cgt = pc.tax;
      why = pc.why;
      taxName = "양도세";
    }
    const costs = acq + legal + evict + fix + assume + mgmt + interest + cgt + fee + holdTax;
    Object.assign(r, { sell, fee, gain, cgt, taxName, why, costs, profit: sell - bid - costs });
    r.roi = upfront > 0 ? (r.profit / upfront) * 100 : 0;
    r.annual = (r.roi * 12) / months;
  } else if (c.exit === "jeonse") {
    const dep = W(c.jdep);
    Object.assign(r, { dep, gap: r.total - dep, jr: bid ? (dep / bid) * 100 : 0 });
  } else {
    const dep = W(c.mdep),
      rent = W(c.rent),
      yearInt = Math.round((loan * rate) / 100);
    Object.assign(r, { dep, rent, yearInt, yearNet: rent * 12 - yearInt - r.yearHold, inv: upfront - dep });
    r.yield = r.inv > 0 ? (r.yearNet / r.inv) * 100 : 0;
  }
  return r;
}
const M = (n) => {
  const s = n < 0 ? "−" : "";
  n = Math.abs(Math.round(n / 1e4));
  return (
    s +
    (n >= 1e4 ? Math.floor(n / 1e4) + "억" + (n % 1e4 ? " " + (n % 1e4).toLocaleString() + "만" : "") : n.toLocaleString() + "만") +
    "원"
  );
};
const pctTxt = (v) => (v >= 0 ? "+" : "") + (Math.round(v * 10) / 10).toLocaleString() + "%";

/* ---- 공매 물건 분석 (규칙 기반, 비용 없음) ---- */
// 시세 비교 신뢰도: 감정가가 시세 추정보다 40% 넘게 낮으면 비교 대상이 다른 물건일 가능성이 커요
// (지하층·상가·일부 면적 등). 이런 물건은 "시세보다 싸다"로 보여주지 않아요.
const cmpOdd = (i) => !!(i && i.compare && !i.compare.skip && i.compare.apslVsEst != null && i.compare.apslVsEst <= -40);
const overApsl = (i) => !!(i && +i.apsl && +i.minp > +i.apsl * 1.05);
const cheapOK = (i) => !!(i && i.compare && !i.compare.skip && !i.compare.bundle && !cmpOdd(i) && !overApsl(i));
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
  const level = high ? "high" : mid ? "mid" : f.some((k) => SPEC_CAU[k]) ? "caution" : "low";
  if (level === "low") why.unshift("매각물건명세서상 인수되는 권리·특이사항이 없어요");
  return { level, why, spec: true, specDay: when };
}
/* 썸네일·목록용 등급 기억 (같은 물건·같은 가격·같은 명세서면 다시 계산하지 않음) */
const GRC = new Map();
function aucGrade(it) {
  const k = it.id + "|" + it.minp + "|" + (it.rt ? it.rt[3] + it.rt[0] : "") + "|" + (typeof MKT !== "undefined" && MKT.loaded ? 1 : 0);
  let g = GRC.get(k);
  if (!g) {
    try {
      const a = aucAnalyze(it);
      g = { grade: a.grade, score: a.score, level: a.rights.level };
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
      ? `<span class="agrade g-${g.grade}" title="리얼픽 등급 ${g.grade}${g.level === "unknown" ? " · 권리 확인 전" : ""}">${g.grade}</span>`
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
  const rights = it._rights || (it.src === "court" ? specRights(it) : { level: x ? (x.detail ? "low" : "unknown") : "loading", why: [] });
  if (!it._rights && x?.detail) {
    const blob = JSON.stringify([L.rgstPrmrInfList, L.leasInfList, L.ocpyRelList, S.cltrEtcCont, S.icdlCdtnCont]);
    const hard = ["가처분", "가등기", "유치권", "법정지상권", "예고등기", "선순위", "대항력", "인수"].filter((k) => blob.includes(k));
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
      const court = it.src === "court",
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
  if (disc != null && odd) {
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
    const wr = winRatio(it.sido, it.cat, it.src === "court", it.fails, it.sgg, it.area),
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
  if (sim) {
    const how = fair.tight
      ? `최저가(${M(minp)})에 낙찰받아도 2년 뒤 시세에 팔면`
      : `참고 입찰가(${M(fair.mid)})에 낙찰받아 2년 뒤 시세에 팔면`;
    if (sim.profit < 0) {
      score -= 12;
      cons.push(`${how} 세금·명도·수리·이자를 빼고 손해예요`);
    } else if (sim.roi < 10) {
      score -= 8;
      cons.push(`${how} 내 돈 대비 ${Math.round(sim.roi)}% 남아 수익 여유가 적어요`);
    } else if (sim.roi >= 20) {
      score += 5;
      pros.push(`${how} 내 돈 대비 약 ${Math.round(sim.roi)}% 수익이에요`);
    }
  }
  if (over)
    score = Math.min(score, 57); // 감정가보다 비싸게 시작하면 최고 D(주의)
  else if (odd) score = Math.min(score, 64); // 시세 비교가 불확실하면 최고 C
  score = Math.max(0, Math.min(100, score));
  const basis = disc != null ? (c?.src === "gsj" ? "gsj" : "mkt") : apsl && minp ? "apsl" : null;
  if (basis === "apsl" || basis === "gsj" || c?.bundle) score = Math.min(score, 80);
  const grade = !basis ? "-" : score >= 85 ? "A" : score >= 72 ? "B" : score >= 58 ? "C" : score >= 45 ? "D" : "E";
  return { est, disc, fair, rights, score, grade, basis, pros, cons, c, x, sim, expBid };
}
const GRADE_TXT = { A: "좋은 조건", B: "괜찮은 편", C: "보통", D: "주의", E: "위험", "-": "판단 보류" };
const RISK_TXT = {
  low: ["낮음", "ok"],
  none: ["특이사항 없음", "none"],
  caution: ["주의", "warn"],
  mid: ["확인 필요", "warn"],
  high: ["높음", "hot"],
  unknown: ["정보 없음", "mute"],
  loading: ["불러오는 중", "mute"],
};
/* 법원경매 물건 상세: 온비드 전용 정보(사진·회차·AI) 대신 사건번호·법원·매각기일 */
/* 카카오 로드뷰: 물건 좌표에서 가장 가까운 촬영 지점을 물건 쪽으로 돌려 보여준다 (사진이 없는 법원경매 물건용) */
function showRoadview(it) {
  const sec = $("#rvSec"),
    box = $("#rvBox");
  if (!sec || !box || !it.la) return;
  ensureKakao().then((ok) => {
    if (!ok || !window.kakao?.maps?.Roadview) return;
    const pos = new kakao.maps.LatLng(it.la, it.lo);
    new kakao.maps.RoadviewClient().getNearestPanoId(pos, 80, (pid) => {
      if (!pid || !document.body.contains(box)) return;
      sec.hidden = false;
      const rv = new kakao.maps.Roadview(box);
      rv.setPanoId(pid, pos);
      kakao.maps.event.addListener(rv, "init", () => {
        const p = rv.getPosition(),
          y1 = (p.getLat() * Math.PI) / 180,
          y2 = (it.la * Math.PI) / 180,
          dl = ((it.lo - p.getLng()) * Math.PI) / 180;
        const pan =
          ((Math.atan2(Math.sin(dl) * Math.cos(y2), Math.cos(y1) * Math.sin(y2) - Math.sin(y1) * Math.cos(y2) * Math.cos(dl)) * 180) /
            Math.PI +
            360) %
          360;
        rv.setViewpoint({ pan, tilt: 0, zoom: 0 });
        setTimeout(() => {
          try {
            rv.relayout();
          } catch (e) {}
        }, 300);
      });
    });
  });
}
/* 법원경매 사진: 물건을 열 때만 서버(court-photos)가 법원경매정보에서 받아 전달 (저장하지 않음) */
const CPH_URL = "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/court-photos";
/* 법원경매 사진은 얼굴·차량 번호판을 가린 뒤에만 보여준다.
   - 썸네일: 가림 처리된 사진(court-photos 보관함의 t.webp)
   - 상세 사진: 원본을 받아 보관함의 가릴 위치(boxes.json)대로 모자이크한 뒤 화면에 넣는다. 가릴 위치가 아직 없으면 사진을 보여주지 않는다 */
const CPIX_PUB = "https://yyfpkwxqgmwqslsdbilf.supabase.co/storage/v1/object/public/court-photos/";
let CPIX = { ids: null, ver: "" };
async function loadCourtPix() {
  try {
    const r = await fetch(CPIX_PUB + "index.json?t=" + Math.floor(Date.now() / 3e5));
    if (r.ok) {
      const j = await r.json();
      const ids = j.ids || {};
      for (const [c, d] of Object.entries(j.g || {}))
        for (const [p, v] of Object.entries(d)) for (const x of v.split(",")) ids["C" + c + "-" + p + x] = 1;
      CPIX = { ids, ver: (j.updatedAt || "").replace(/\D/g, "") };
      softRender();
    }
  } catch (e) {}
}
const courtThumb = (it) => AUCX[it.id]?.photos?.[0] || (CPIX.ids?.[it.id] === 1 ? CPIX_PUB + it.id + "/t.webp" : null);
function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}
async function maskPhoto(src, boxes) {
  const im = await loadImg(src);
  const W = im.naturalWidth,
    H = im.naturalHeight,
    sc = Math.min(1, 1600 / W);
  const c = document.createElement("canvas");
  c.width = Math.round(W * sc);
  c.height = Math.round(H * sc);
  const g = c.getContext("2d");
  g.drawImage(im, 0, 0, c.width, c.height);
  for (const [x, y, w, h] of boxes || []) {
    const X = Math.round(x * c.width),
      Y = Math.round(y * c.height),
      w2 = Math.max(2, Math.round(w * c.width)),
      h2 = Math.max(2, Math.round(h * c.height));
    const k = Math.max(6, Math.round(Math.min(w2, h2) / 6)),
      t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(w2 / k));
    t.height = Math.max(1, Math.round(h2 / k));
    const tg = t.getContext("2d");
    tg.drawImage(c, X, Y, w2, h2, 0, 0, t.width, t.height);
    g.imageSmoothingEnabled = false;
    g.drawImage(t, 0, 0, t.width, t.height, X, Y, w2, h2);
    g.imageSmoothingEnabled = true;
  }
  return c.toDataURL("image/jpeg", 0.86);
}
/* 물건 카드를 누르거나(휴대폰) 마우스를 올리는(PC) 순간 사진을 미리 받기 시작한다 */
["pointerdown", "mouseover"].forEach((ev) =>
  document.addEventListener(
    ev,
    (e) => {
      const a = e.target.closest?.('a[href^="#auc-C"]');
      if (!a) return;
      const id = decodeURIComponent(a.getAttribute("href").slice(5));
      const it = AUC.items.find((x) => x.id === id);
      if (it) loadCourtPhotos(it);
    },
    { passive: true },
  ),
);
/* 법원 자료 글에 섞여 오는 &apos; &amp;quot; 같은 기호를 원래 글자로 */
const ENT = { apos: "'", quot: '"', lt: "<", gt: ">", amp: "&", nbsp: " ", "#39": "'" };
function decEnt(v) {
  if (typeof v === "string") return v.replace(/&(?:amp;)*(apos|quot|lt|gt|amp|nbsp|#39);/g, (m, k) => ENT[k]);
  if (Array.isArray(v)) return v.map(decEnt);
  if (v && typeof v === "object") {
    const o = {};
    for (const k in v) o[k] = decEnt(v[k]);
    return o;
  }
  return v;
}
async function loadCourtPhotos(it) {
  const id = it.id;
  if (AUCX[id]?.photos?.length || AUCX[id]?.none || AUCX[id]?.cphLoading) return;
  AUCX[id] = { ...(AUCX[id] || {}), cphLoading: true };
  let ph = [],
    info = null,
    pending = false;
  const [pr, bx] = await Promise.all([
    fetch(CPH_URL + "?id=" + encodeURIComponent(id))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch(CPIX_PUB + id + "/boxes.json")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  if (pr) {
    info = pr.info ? decEnt(pr.info) : null;
    const raw = pr.photos || [];
    if (raw.length && !bx) pending = true;
    else if (raw.length) {
      // 가릴 위치와 사진을 순서·크기로 맞춘다. 맞지 않는 사진은 보여주지 않는다
      const P = bx.p || [];
      for (let i = 0; i < raw.length; i++) {
        const b = P[i],
          src = raw[i].src || "";
        const len = src.length - src.indexOf(",") - 1;
        if (!b || !b.b || Math.abs(b.len - len) > 4) continue;
        try {
          ph.push(await maskPhoto(src, b.b));
        } catch (e) {}
      }
      if (!ph.length) pending = true;
    }
  }
  AUCX[id] = ph.length ? { photos: ph, cinfo: info } : { none: true, pending, cinfo: info };
  if (info) courtRights(it, info);
  if (route() !== "auc-" + id) return;
  const el = $("#aucPhotos");
  if (el) el.innerHTML = ph.length ? aucPhotosHtml(id) : courtPendingHtml(id);
  const ci = $("#courtInfo");
  if (ci) ci.innerHTML = courtInfoHtml(id);
  const rp = $("#aucReport");
  if (rp && info) rp.innerHTML = aucReportHtml(it);
  const sl = $("#aucSale");
  if (sl && info) sl.innerHTML = aucSaleHtml(it);
}
/* 매각물건명세서 요약·감정평가 요점으로 권리 위험을 정한다: 높음(인수 권리·임차권등기 등) / 주의(위반건축물·미납관리비 등) / 특이사항 없음 */
const cEmpty = (t) => !t || /^[\s\-–—.·]*(해당\s*사항\s*없음|해당\s*없음|없\s*음|무|-)?[\s\-–—.·]*$/.test(t);
function courtRights(it, info) {
  const sp = info.spec || {};
  for (const k of ["keepRights", "superficies", "remark"]) if (cEmpty(sp[k])) sp[k] = null;
  // 명세서 비고·감정평가 요점에서 판단에 영향을 주는 문구를 찾아 꼬리표로 만든다 (임차인 현황은 자료에 없어 '안전'으로는 표시하지 않음)
  const txt = [sp.remark, ...(info.appraisal || []).map((a) => a.t), ...(info.bld || []).map((b) => b.t)]
    .filter(Boolean)
    .join(" \n ")
    .replace(/\s+/g, " ");
  const H = [],
    C = [],
    add = (arr, re, t) => {
      if (re.test(txt) && !arr.includes(t)) arr.push(t);
    };
  if (sp.keepRights) H.push("인수되는 권리 있음");
  if (sp.superficies) H.push("법정지상권");
  add(H, /유치권/, "유치권 신고");
  add(H, /임차권\s*등기/, "임차권등기 · 대항력 임차인 가능성");
  add(H, /대항력\s*(있|이 있)/, "대항력 있는 임차인");
  add(H, /대지권\s*(이\s*)?(없|미등기|불명)/, "대지권 없음·미등기");
  add(H, /선순위\s*(전세권|가처분|가등기|임차)/, "선순위 권리");
  // 지분 매각: 제목에 '지분'이 있거나 명세서 비고에 공유지분·지분 매각이 적힌 경우만 (아파트 대지권 비율 '○분의 ○'은 지분 매각이 아님)
  if (/지분/.test(it.title || "") || /공유\s*지분|지분\s*(만\s*)?매각|지분\s*\d+\s*분의/.test(sp.remark || "")) H.push("지분 매각");
  add(C, /위반\s*건축물|무단\s*(증축|용도|구조)/, "위반건축물");
  const mg = txt.match(/(미납|체납)\s*관리비\s*([\d,]+)\s*원/);
  if (mg) C.push(`미납관리비 ${wonKRW(+mg[2].replace(/,/g, ""))}`);
  else add(C, /(미납|체납)\s*관리비/, "미납관리비");
  add(C, /일괄\s*매각/, "일괄매각");
  add(C, /제시\s*외/, "제시외 건물");
  add(C, /재매각/, "재매각");
  add(C, /단전|단수/, "단전·단수");
  add(C, /농지취득|농취증/, "농취증 필요");
  add(C, /분묘/, "분묘");
  add(C, /맹지|도로\s*(에\s*)?(접하지|없)/, "맹지");
  add(C, /토지\s*별도\s*등기/, "토지별도등기");
  add(C, /특별\s*매각\s*조건/, "특별매각조건");
  if (+sp.depositRate > 10 && !C.includes("재매각")) C.push(`보증금 ${sp.depositRate}%`);
  it._rights = H.length
    ? { level: "high", tags: H.concat(C), why: [H.concat(C).join(" · ")] }
    : C.length
      ? { level: "caution", court: 1, tags: C, why: [C.join(" · ") + " · 임차인 대항력은 명세서 원문 확인"] }
      : { level: "none", court: 1, tags: [], why: ["명세서상 특이사항 없음 · 임차인 대항력만 원문으로 확인하세요"] };
}
function courtInfoHtml(id) {
  const x = AUCX[id];
  if (!x || x.cphLoading) return '<div class="dsec"><h2>매각물건명세서 요약</h2><p class="note">법원경매정보에서 불러오는 중…</p></div>';
  const i = x.cinfo;
  if (!i)
    return '<div class="dsec"><h2>매각물건명세서 요약</h2><p class="note">명세서 정보를 받지 못했어요. 법원경매정보에서 원문을 확인하세요.</p></div>';
  const sp = i.spec || {},
    cs = i.cs || {},
    M = (v) => (v ? wonKRW(v) : "-"),
    D = (d) => (d ? d.slice(2).replace(/-/g, ".") : "-");
  const row = (k, v, warn) =>
    v ? `<dt>${k}</dt><dd${warn ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${esc(v)}</dd>` : "";
  const spec = `<div class="dsec"><h2>매각물건명세서 요약</h2>
    <dl class="facts" style="background:transparent;padding:0;gap:8px 16px">
      ${row("사건 종류", cs.name)}${cs.claim ? `<dt>청구금액</dt><dd class="num">${M(cs.claim)}</dd>` : ""}${row("경매 개시", cs.started && D(cs.started))}${row("배당요구 종기", sp.demandEnd && D(sp.demandEnd))}
      ${row('최선순위 설정 <small class="note">(말소기준등기)</small>', sp.baseRight)}
      <dt>인수되는 권리</dt><dd${sp.keepRights ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${sp.keepRights ? esc(sp.keepRights) : "명세서에 표시 없음"}</dd>
      <dt>법정지상권</dt><dd${sp.superficies ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${sp.superficies ? esc(sp.superficies) : "명세서에 표시 없음"}</dd>
      ${row("비고", sp.remark)}${sp.depositRate ? `<dt>입찰보증금</dt><dd>최저매각가격의 ${sp.depositRate}%</dd>` : ""}${row("매각결정기일", sp.decision && D(sp.decision))}
    </dl>
    <p class="note" style="margin-top:10px">${sp.writtenAt ? `명세서 작성일 ${D(sp.writtenAt)} · ` : ""}임차인 현황과 대항력 여부는 요약에 없어요. 입찰 전에 법원경매정보에서 <b>매각물건명세서 원문과 현황조사서</b>를 꼭 확인하세요. 개인 이름은 가렸어요.</p></div>`;
  const ds = (i.dates || []).filter((d) => d.date);
  const dates = ds.length
    ? `<div class="dsec"><h2>기일 내역</h2><div class="tablewrap"><table class="mtable" style="min-width:440px"><thead><tr><th>날짜</th><th>구분</th><th class="r">최저매각가격</th><th>결과</th></tr></thead><tbody>
    ${ds.map((d) => `<tr><td class="num">${D(d.date)}${d.time ? " " + esc(d.time) : ""}</td><td>${esc(d.kind || "")}</td><td class="r num">${d.minp ? M(d.minp) : "-"}</td><td>${d.amt ? `<b>매각 ${M(d.amt)}</b>` : esc(d.result || "-")}</td></tr>`).join("")}
    </tbody></table></div><p class="note" style="margin-top:8px">유찰될 때마다 다음 기일의 최저가가 내려가요. 일정은 바뀔 수 있으니 매각기일 전에 법원경매정보에서 다시 확인하세요.</p></div>`
    : "";
  const ap = (i.appraisal || []).length
    ? `<details class="dsec"><summary style="cursor:pointer"><h2 style="display:inline">감정평가 요점</h2> <span class="note">펼쳐 보기</span></summary><dl class="facts" style="background:transparent;padding:0;gap:8px 16px;margin-top:10px">${i.appraisal.map((a) => `<dt>${esc(a.k)}</dt><dd style="white-space:pre-line">${esc(a.t)}</dd>`).join("")}${(i.bld || []).map((b) => `<dt>건물 ${esc(b.k)}</dt><dd style="white-space:pre-line">${esc(b.t)}</dd>`).join("")}${(
        i.land || []
      )
        .filter((l) => l.area)
        .map(
          (l) => `<dt>대지 ${esc(l.k)}</dt><dd>${esc(l.jimok || "")} ${esc(l.area)}${l.share ? " 중 " + esc(l.share) + " 지분" : ""}</dd>`,
        )
        .join("")}</dl></details>`
    : "";
  return spec + dates + ap;
}
/* 같은 건물·단지 지난 경매 이력 (최근 2개월 법원경매 매각결과, court-hist/00~31.json)
   건물 열쇠 = '시군구|동(리) 본번' — scripts/court-results.mjs의 bldKey와 같은 규칙. 참고 정보로만 보여준다
   (2026-12 시험: 같은 건물 이전 낙찰가를 예상 낙찰가에 섞으면 오히려 오차가 커져 계산에는 쓰지 않음) */
const bldKey = (it) => {
  const m = String(it.title || "")
    .replace(/\s+/g, " ")
    .match(/(\S+?(?:동|리|가)\d*)\s+(?:산\s*)?(\d+)(?:-\d+)?/);
  return m ? `${it.sgg || ""}|${m[1]} ${m[2]}` : null;
};
const BLDH = {},
  bldShard = (k) => {
    let h = 0;
    for (const ch of String(k)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 32;
  };
function loadBldHist(it) {
  const k = bldKey(it);
  if (!k || k in BLDH) return;
  BLDH[k] = null;
  fetch(`court-hist/${String(bldShard(k)).padStart(2, "0")}.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      BLDH[k] = (j?.k?.[k] || []).filter((r) => r[0] !== it.id);
      const el = $("#bldHist");
      if (el && route() === "auc-" + it.id) el.innerHTML = bldHistHtml(it);
    })
    .catch(() => {
      delete BLDH[k];
    });
}
function bldHistHtml(it) {
  const k = bldKey(it);
  if (!k) return "";
  const L = BLDH[k];
  if (!L || !L.length) return "";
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
  const sold = L.filter((r) => r[2] && r[3] && r[5]),
    avg = sold.length ? Math.round((sold.reduce((s, r) => s + r[3] / r[5], 0) / sold.length) * 100) : null;
  const rows = L.slice(0, 8)
    .map(
      (r) =>
        `<tr><td class="num">${r[1].slice(2).replace(/-/g, ".")}</td><td>${esc(doneCaseNo(r[0]) || "")}<br><span class="note">${CN[r[8]] || ""} · 유찰 ${r[6]}회</span></td><td class="r num">${r[5] ? wonKRW(r[5]) : "-"}</td><td class="r num">${r[2] ? `<b>${wonKRW(r[3])}</b>${r[5] ? `<br><span class="note">감정가의 ${Math.round((r[3] / r[5]) * 100)}%</span>` : ""}` : '<span class="note">유찰</span>'}</td></tr>`,
    )
    .join("");
  return `<div class="dsec"><h2>같은 건물·단지 최근 경매</h2><p class="note" style="margin:0 0 10px">${esc(k.split("|")[1])} 주소의 최근 2개월 법원경매 매각기일 결과예요${sold.length ? ` · 낙찰 ${sold.length}건 평균 <b>감정가의 ${avg}%</b>` : ""}. 호수·면적·권리관계가 달라 이 물건 가격과 직접 같지는 않아요.</p>
  <div class="tablewrap"><table class="mtable" style="min-width:420px"><thead><tr><th>매각일</th><th>사건</th><th class="r">감정가</th><th class="r">결과</th></tr></thead><tbody>${rows}</tbody></table></div>${L.length > 8 ? `<p class="note" style="margin-top:6px">외 ${L.length - 8}건</p>` : ""}</div>`;
}
function viewCourtAuction(it) {
  if (it._d === false)
    AFTER.push(() =>
      ensureDetail(it).then(() => {
        if (route() === "auc-" + it.id) softRender();
      }),
    );
  if (AUCX[it.id]?.cinfo && !it._rights) courtRights(it, AUCX[it.id].cinfo);
  AFTER.push(() => loadAucAI(it.id));
  AFTER.push(() => showRoadview(it));
  AFTER.push(() => loadCourtPhotos(it));
  AFTER.push(() => loadBldHist(it));
  const [dl, dc] = aucDday(it),
    c = it.compare,
    per = (a) => (a ? Math.round(a / 10000).toLocaleString() + "만/㎡" : "-");
  return `<a class="back" href="#auctions">← 경매·공매 목록</a>
  <div class="dgrid"><div style="min-width:0">
    <div class="dhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="dday ${dc}">${dl}</span><span class="reg" style="font-size:12px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 7px">${esc(it.sido)} ${esc(it.sgg)}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(it.usage)}</span><span class="chip-s">법원경매</span>${it.share ? '<span class="dday soon">지분</span>' : ""}</div>${it.plan ? `<p class="note" style="margin:8px 0 0;padding:8px 10px;border:1px solid var(--line);border-radius:8px"><b>공고 전 예정 물건</b>이에요. 매각기일은 잡혔지만 아직 법원 매각 공고 전이라 일정·최저가가 바뀌거나 취하될 수 있어요. AI 의견은 공고가 나면 받을 수 있어요.</p>` : ""}
      <h1>${esc(it.title)}</h1><p class="note" style="margin:4px 0 0">${esc(it.court || "")} · <b class="num">${esc(it.caseNo || "")}</b>${it.itemNo > 1 ? ` (물건번호 ${it.itemNo})` : ""}</p></div>
    <div id="aucPhotos">${AUCX[it.id]?.photos?.length ? aucPhotosHtml(it.id) : AUCX[it.id]?.none ? courtPendingHtml(it.id) : '<div class="aphotos loading"><div class="aph-main skel"></div></div><p class="note" style="margin:6px 0 0">법원경매정보에서 사진을 불러오는 중…</p>'}</div>
    <div class="dsec" id="rvSec" hidden style="padding:0;overflow:hidden"><div id="rvBox" style="height:300px;background:#eef1f5"></div><p class="note" style="margin:0;padding:8px 14px">카카오 로드뷰 · 물건에서 가장 가까운 촬영 지점이에요. 촬영 시기가 지금과 다를 수 있어요.</p></div>
    <div class="ticket"><div><div class="k">최저매각가격</div><div class="v num">${wonKRW(it.minp)}</div></div><div><div class="k">감정가</div><div class="v num">${it.apsl ? wonKRW(it.apsl) : "-"}</div></div><div><div class="k">감정가 대비</div><div class="v num">${it.ratio ? it.ratio + "%" : "-"}</div></div><div><div class="k">유찰</div><div class="v num">${it.fails || 0}회</div></div></div>
    <div id="aucSale">${aucSaleHtml(it)}</div>
    <div id="aucReport">${aucReportHtml(it)}</div>
    <div class="dsec aisum"><h2>주변 실거래 비교</h2>
      ${
        !c
          ? '<p class="note" style="font-size:14px">이 종류의 물건은 실거래가 비교 대상이 아니에요.</p>'
          : c.skip
            ? `<p class="note" style="font-size:14px">${esc(c.skip)}</p>`
            : `${compareBadge(c, true)}
      <dl class="facts" style="margin-top:12px"><dt>비교 기준</dt><dd>${esc(c.basis)}</dd><dt>㎡당 중앙값</dt><dd class="num">${per(c.perM2)}</dd><dt>물건 면적</dt><dd class="num">${(+c.area).toLocaleString()}㎡ (${pyeong(c.area)}평)</dd><dt>주변 시세 추정</dt><dd class="num">${wonKRW(c.est)}</dd></dl>
      ${c.samples?.length ? `<div class="tablewrap" style="margin-top:12px"><table class="mtable" style="min-width:480px"><thead><tr><th>거래일</th><th>동</th><th class="r">면적</th><th class="r">거래가</th><th class="r">㎡당</th></tr></thead><tbody>${c.samples.map((s) => `<tr><td class="num">${esc(s.date)}</td><td>${esc(s.dong)}${s.tag ? ` <span class="note">${esc(s.tag)}</span>` : ""}</td><td class="num r">${(+s.area).toLocaleString()}㎡</td><td class="num r">${wonKRW(s.amount)}</td><td class="num r">${per(s.amount / s.area)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="note" style="margin-top:10px">같은 동네·같은 종류 거래의 ㎡당 중앙값으로 계산한 참고치예요. 호실 위치·건물 상태·권리관계는 반영하지 못합니다.</p>`
      }</div>
    <div id="courtInfo">${courtInfoHtml(it.id)}</div>
    <div id="bldHist">${bldHistHtml(it)}</div>
  </div>
  <aside class="side"><div class="panel"><div style="font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">입찰은 법원에서 ${heartBtn("auction", it.id, it.title)}</div><p class="note" style="font-size:13px;margin:0 0 12px">법원경매정보 <b>경매사건검색</b>에서 법원을 <b>${esc(it.court || "")}</b>으로 고르고 사건번호를 넣으면 명세서를 볼 수 있어요.</p>
    <button type="button" class="btn" style="width:100%;justify-content:center;margin-bottom:8px" data-copy="${esc(it.caseNo || "")}">사건번호 복사 (${esc(it.caseNo || "")})</button>
    <a class="btn primary" style="width:100%;justify-content:center" href="${esc(COURT_CASE_URL)}" target="_blank" rel="noopener">법원경매정보 열기</a></div>
    ${storefitBox(it)}
    <div class="panel note" style="font-size:13px">자료: 대법원 법원경매정보, 국토교통부 실거래가${COURT.updatedAt && fmtTime(COURT.updatedAt) ? "<br>" + fmtTime(COURT.updatedAt) + " 갱신" : ""}</div></aside></div>`;
}
/* 개별공시지가(국토교통부, 브이월드): it.gsj = [기준연도, ㎡당 원] · 토지는 면적을 곱한 금액과 감정가 배율도 */
function gsjRow(it) {
  const g = it.gsj;
  if (!g || !g[1]) return "";
  const per = g[1] >= 1e4 ? `${(Math.round(g[1] / 1e3) / 10).toLocaleString()}만 원` : `${g[1].toLocaleString()}원`;
  const land = it.cat === "land" && +it.area > 0,
    tot = land ? Math.round(g[1] * it.area) : 0;
  return `<dt>개별공시지가</dt><dd class="num">㎡당 <b>${per}</b> <span class="note">(${g[0]}년 기준${land ? "" : " · 건물이 있는 땅(필지) 전체 기준"})</span>${land ? `<br>× 토지 ${(+it.area).toLocaleString()}㎡ = <b>${wonKRW(tot)}</b>${it.apsl && tot ? ` <span class="note">· 감정가는 공시지가의 ${(it.apsl / tot).toFixed(1)}배</span>` : ""}` : ""}</dd>`;
}
function aucSaleHtml(it) {
  return `<div class="dsec dsale"><h2>매각 정보</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px"><dt>매각기일</dt><dd class="num"><b>${esc(it.bidEnd || "-")}</b>${(() => {
    const [dl] = aucDday(it);
    return dl ? ` <span class="note">(${esc(dl)})</span>` : "";
  })()}</dd><dt>매각장소</dt><dd>${esc(it.place || "-")}</dd><dt>법원·담당</dt><dd>${esc(it.org || it.court || "-")}${it.tel ? ` · <span class="num">${esc(it.tel)}</span>` : ""}</dd><dt>사건번호</dt><dd class="num">${esc(it.caseNo || "-")}${it.itemNo > 1 ? ` · 물건번호 ${it.itemNo}` : ""}</dd>${
    it.minp
      ? `<dt>입찰보증금</dt><dd class="num">${(() => {
          const r = +AUCX[it.id]?.cinfo?.spec?.depositRate || 10;
          return `약 ${wonKRW(Math.round((it.minp * r) / 100))} <span class="note">(최저가의 ${r}%${r > 10 ? " · 특별매각조건" : ""})</span>`;
        })()}</dd>`
      : ""
  }${gsjRow(it)}<dt>소재지</dt><dd>${esc(it.title)}</dd>${it.struct ? `<dt>구조·면적</dt><dd>${esc(it.struct)}</dd>` : ""}${it.area ? `<dt>면적</dt><dd class="num">${(+it.area).toLocaleString()}㎡ (${pyeong(it.area)}평)</dd>` : ""}</dl></div>`;
}
function aucReportHtml(it) {
  const h = aucReportHtml0(it);
  return it.src === "court"
    ? h
        .replace(/공매재산명세서/g, "매각물건명세서")
        .replace(/온비드 물건 상세의/g, "법원경매정보 사건 상세의")
        .replace(/온비드 공고에/g, "법원경매 목록에")
        .replace(/온비드 원문/g, "법원경매정보")
        .replace(
          /위 자료와 온비드 공고를 AI가 읽고 장단점과/g,
          "매각물건명세서 요약·법원경매 낙찰 통계와 위 자료를 AI가 읽고 장단점·입찰가 범위와",
        )
    : h;
}
function aucReportHtml0(it) {
  const a = aucAnalyze(it);
  const [rk, rc] = RISK_TXT[a.rights.level];
  const sim = a.sim;
  const ai = AUCAI[it.id];
  return `<div class="rpt">
    <div class="rpt-head"><div><b>리얼픽 분석</b><span class="note">공고·실거래 데이터로 자동 계산한 참고 자료예요</span></div><span class="rpt-score g-${a.grade === "-" ? "x" : a.grade}"><i>${a.grade}</i><small>${a.rights.level === "unknown" && a.grade === "A" ? "가격 조건 좋음" : a.rights.level === "unknown" && a.grade === "B" ? "가격 조건 괜찮음" : GRADE_TXT[a.grade]}${a.rights.level === "unknown" && a.grade !== "-" ? '<em class="rpt-basis rpt-rk0">권리 확인 전</em>' : ""}${a.basis === "apsl" ? '<em class="rpt-basis">감정가 기준</em>' : a.basis === "gsj" ? '<em class="rpt-basis">공시지가 추정</em>' : ""}</small></span></div>
    ${(() => {
      const noMk = !a.est,
        noRk = a.rights.level === "unknown";
      const t = [];
      if (!noMk)
        t.push(
          `<div><span>${it.compare?.src === "gsj" ? "공시지가 기반 시세 추정" : "주변 시세 추정"}</span><b class="num">${M(a.est)}</b><em>${a.disc != null ? `최저가 ${pctTxt(a.disc)}` : ""}</em></div>`,
        );
      t.push(
        noRk && a.rights.level !== "loading"
          ? ""
          : `<div><span>권리 위험${a.rights.spec ? ` <small>매각물건명세서${a.rights.specDay ? " " + a.rights.specDay + " 작성" : ""} 요약 기준</small>` : ""}</span><b class="rk-${rc}">${rk}</b><em>${esc(a.rights.why[0] || "")}</em></div>`,
      );
      if (a.fair && a.fair.tight)
        t.push(
          `<div class="hl hl-warn"><span>시세 기반 참고 입찰가</span><b class="num">이번 회차는 유찰 후 검토</b><em>시세 기준 적정가는 <b>${M(a.fair.rawLo).replace("원", "")}~${M(a.fair.rawHi)}</b>인데 최저가(${M(it.minp)})가 이보다 높아요</em><em>유찰되면 다음 최저가 약 <b>${M(a.fair.next)}</b> (보통 ${a.fair.stepPct}% 하락${a.fair.court ? ", 법원에 따라 30%" : ""})${a.fair.rounds > 1 ? ` · 적정가 범위까지 유찰 약 ${a.fair.rounds}회` : ""}</em></div>`,
        );
      else if (a.fair)
        t.push(
          `<div class="hl"><span>시세 기반 참고 입찰가</span><b class="num">${a.fair.lo === a.fair.hi ? M(a.fair.lo) : `${M(a.fair.lo).replace("원", "")}~${M(a.fair.hi)}`}</b><em>시세의 78~88% 구간</em></div>`,
        );
      if (sim)
        t.push(
          `<div><span>예상 순수익 <small>2년 보유 후 시세에 매도</small></span><b class="num ${sim.profit < 0 ? "rk-hot" : ""}">${M(sim.profit)}</b><em>내 돈 대비 ${pctTxt(sim.roi)} · ${M(sim.assume_.bid)}에 낙찰 가정</em><em class="sim-alt">비슷한 물건 평균가(${M(sim.assume_.avgBid)})에 낙찰되면 ${M(sim.assume_.avgProfit)} (${pctTxt(sim.assume_.avgRoi)})</em><em class="sim-alt">최저가(${M(it.minp)})에 낙찰되면 ${M(sim.assume_.minProfit)} (${pctTxt(sim.assume_.minRoi)})</em><em class="sim-why">평균가는 ${esc(sim.assume_.basis)} 낙찰 결과로 최저가의 ${Math.round(sim.assume_.ratio)}%예요</em></div>`,
        );
      const tiles = t.filter(Boolean);
      const miss = [];
      if (noMk)
        miss.push(
          `주변에 비교할 실거래가 부족해 <b>시세·참고 입찰가·예상 수익</b>은 계산하지 않았어요.${it.compare?.skip ? " (" + esc(it.compare.skip) + ")" : ""} ${a.basis === "apsl" ? `그래서 등급은 <b>감정가(${it.apslAdj ? `지금 가격 환산 ${M(it.apslAdj)}` : M(it.apsl)}) 대비 최저가</b>와 유찰·권리만으로 매겼어요. 실제 시세와 다를 수 있어 최고 B등급까지만 줘요.` : "감정가와 최저입찰가를 기준으로 판단해 주세요."}`,
        );
      if (noRk)
        miss.push(
          it.src === "court"
            ? "등급은 <b>가격·시세·유찰 기준</b>이에요. 매각물건명세서가 아직 공개 전이라(보통 매각기일 7일 전 공개) <b>권리 관계는 반영 전</b>이에요. 명세서가 나오면 자동으로 반영돼요."
            : "등급은 <b>가격·시세·유찰 기준</b>이에요. 온비드 공고에 권리 관계 정보가 없어 <b>권리 관계는 반영 전</b>이에요. 입찰 전에 등기부등본과 공매재산명세서를 꼭 확인하세요.",
        );
      const rkc =
        String(it.id).startsWith("ana-") || (it._rights && !RCK.get(it.id)) ? null : RCK.get(it.id) || { checked: false, rights: {} };
      const rckUI =
        rkc && (noRk || rkc.checked)
          ? `<details class="rck"${!rkc.checked || RCK_OPEN.has(String(it.id)) ? " open" : ""}><summary>${rkc.checked ? `<b>내가 체크한 권리 결과를 등급에 반영했어요</b> · 고치기` : "<b>공매재산명세서를 보고 직접 체크하기</b> · 체크하면 권리 위험과 등급에 바로 반영돼요"}</summary>
        <p class="note">온비드 물건 상세의 <b>공매재산명세서·감정평가서</b>를 열어 해당하는 항목만 체크하세요. 체크 결과는 이 기기에만 저장돼요.</p>
        <div class="rck-list">${ANA_RIGHTS.map(([k, l, lv]) => `<label class="lv-${lv}"><input type="checkbox" data-rck="${esc(it.id)}" data-k="${k}" ${rkc.rights?.[k] ? "checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="rck-act"><label class="rck-ok"><input type="checkbox" data-rck="${esc(it.id)}" data-k="__checked" ${rkc.checked ? "checked" : ""}> 명세서를 확인했어요 ${Object.values(rkc.rights || {}).some(Boolean) ? "" : "(해당 항목 없음)"}</label>${rkc.checked || Object.values(rkc.rights || {}).some(Boolean) ? `<button type="button" class="btn sm" data-rck-reset="${esc(it.id)}">지우기</button>` : ""}${(it.link || []).length ? "" : ""}</div></details>`
          : "";
      return (
        (tiles.length ? `<div class="rpt-tiles${tiles.length < 4 ? " few" : ""}">${tiles.join("")}</div>` : "") +
        (miss.length ? `<div class="rpt-miss">${miss.map((m) => `<p>${m}</p>`).join("")}</div>` : "") +
        rckUI
      );
    })()}
    <div class="rpt-pc"><div class="pro"><h3>좋은 점</h3>${a.pros.length ? `<ul>${a.pros.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : '<p class="note">눈에 띄는 장점이 없어요</p>'}</div>
      <div class="con"><h3>확인할 점</h3><ul>${
        [
          ...a.cons,
          ...a.rights.why.slice(a.rights.level === "low" ? 1 : 0),
          ...(a.rights.level === "unknown"
            ? [
                it.src === "court"
                  ? "권리 관계(임차인·인수할 권리)는 아직 확인 전이에요 — 매각물건명세서가 나오면 꼭 확인하세요"
                  : "권리 관계(임차인·인수할 권리)는 아직 확인 전이에요 — 등기부등본·공매재산명세서를 꼭 확인하세요",
              ]
            : []),
        ]
          .filter((v, i, s) => s.indexOf(v) === i)
          .map((t) => `<li>${esc(t)}</li>`)
          .join("") ||
        `<li>${a.rights.spec ? "명세서 요약상 특별히 걸리는 점이 없어요 — 점유 상태는 현장에서 확인하세요" : "특별히 걸리는 점이 없어요"}</li>`
      }</ul></div></div>
    ${it._noAI ? "" : `<div class="rpt-ai">${ai?.data ? aiOpinionHtml(ai.data, it.id) : ai?.live ? aiOpinionHtml(ai.live, null, true) : `<div class="rpt-ai-cta"><div><b>AI 의견 보기</b><span class="note">위 자료와 온비드 공고를 AI가 읽고 장단점과 입찰 전 확인할 것을 정리해요 (${CREDIT.cfg?.enforce ? `회원 · ${(+CREDIT.cfg.ai_cost || 0).toLocaleString()}크레딧, 같은 물건은 다시 볼 때 차감 없음` : "회원 · 하루 사용 횟수에서 1회 차감"})</span></div><button type="button" class="btn" data-aucai="${esc(it.id)}" ${ai?.loading ? "disabled" : ""}>${ai?.loading ? "분석 중…" : CREDIT.cfg?.enforce ? `AI 의견 받기 · ${(+CREDIT.cfg.ai_cost || 0).toLocaleString()}크레딧` : "AI 의견 받기"}</button></div>${ai?.stale ? `<p class="note" style="margin-top:8px">최저가가 바뀌어 이전 AI 의견은 숨겼어요. 새 가격으로 다시 받아 보세요.</p>` : ""}${ai?.error ? `<p class="note" style="color:var(--hot);margin-top:8px">${esc(ai.error)}${ai.credit ? ` <a href="#my" data-gocredit>크레딧 충전하기</a>` : ""}</p>` : ""}`}</div>`}
    <div class="rpt-foot"><a class="btn primary" href="#calc" data-calcfrom="${esc(it.id)}">수익률 직접 계산해 보기 →</a><span class="note">등급과 입찰가는 참고용 계산이에요. 투자 권유가 아니며, 입찰 전 공고문·감정평가서·현장을 꼭 확인하세요.</span></div>
  </div>`;
}
/* AI 의견 👍/👎: 로그인 회원 1명당 물건 1개에 1표 (ai_feedback 표, 본인 것만 읽고 씀) */
const AIFB = {};
async function aiFbLoad(id) {
  if (!sb || !AUTH.session || id in AIFB) return;
  try {
    const { data } = await sb.from("ai_feedback").select("vote").eq("id", id).maybeSingle();
    AIFB[id] = data?.vote ?? 0;
    if (AIFB[id]) paintAucReport(id);
  } catch (e) {}
}
async function aiFbSave(id, v, btn) {
  const box = btn.closest(".aifb"),
    msg = box?.querySelector("[data-aifbmsg]");
  if (!sb || !AUTH.session) {
    if (msg) msg.innerHTML = '<a href="#login">로그인</a>하면 평가할 수 있어요.';
    return;
  }
  const ver = AUCAI[id]?.data?.v ?? null;
  const { error } = await sb.from("ai_feedback").upsert({ id, vote: v, ver, user_id: AUTH.session.user.id });
  if (error) {
    if (msg) msg.textContent = "저장하지 못했어요. 잠시 후 다시 눌러 주세요.";
    return;
  }
  AIFB[id] = v;
  box.querySelectorAll("[data-aifb]").forEach((b) => {
    const on = +b.dataset.v === v;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  if (msg) msg.textContent = "고마워요. 의견 개선에 쓸게요.";
}
function aiOpinionHtml(d, id, writing) {
  if (id) aiFbLoad(id);
  const li = (a) => (a || []).map((t) => `<li>${esc(t)}</li>`).join("");
  return `<div class="rpt-aiop${writing ? " writing" : ""}"><h3>AI 의견 <span class="note" style="font-weight:400">${writing ? '<span class="aiop-dot"></span>작성 중이에요… 끝까지 1분 안쪽' : d.at ? fmtTime(d.at) : ""}</span></h3>
    ${id && (d.v || 0) < 5 ? `<div class="aiop-old"><span class="note">예전 방식으로 만든 의견이에요. ${d.src === "court" ? "매각물건명세서·입찰가 범위를 반영한 " : ""}새 의견을 받을 수 있어요.</span><button type="button" class="btn sm" data-aucai="${esc(id)}">AI 의견 받기</button></div>` : ""}
    ${d.summary ? `<p class="sum">${esc(d.summary)}</p>` : ""}
    ${d.nums?.length ? `<div class="aiop-nums">${d.nums.map((n) => `<div><span>${esc(n.k)}</span><b>${esc(n.v)}</b>${n.s ? `<small>${esc(n.s)}</small>` : ""}</div>`).join("")}</div>` : ""}
    ${d.price?.length ? `<div class="aiop-price"><h3>가격 판단</h3><ul>${li(d.price)}</ul></div>` : ""}
    ${d.range || d.bid?.length ? `<div class="aiop-bid"><h3>입찰가 가이드</h3>${d.range ? `<div class="rg"><div><span>보수적 (하위 20%)</span><b class="num">${wonKRW(d.range.lo)}</b></div><div class="mid"><span>보통 (중간값)</span><b class="num">${wonKRW(d.range.mid)}</b></div><div><span>적극적 (상위 20%)</span><b class="num">${wonKRW(d.range.hi)}</b></div></div>` : ""}${d.bid?.length ? `<ul>${li(d.bid)}</ul>` : ""}${d.range ? `<p class="note">${esc(d.range.basis)}${d.range.sell ? ` · ${esc(d.range.sell)}` : ""}. 과거 비슷한 물건의 약 절반이 보수적~적극적 범위 안에서 낙찰됐어요. 참고값이며, 인수되는 권리·수리비·명도 비용은 빠져 있어요.</p>` : ""}</div>` : ""}
    ${!writing || d.pros?.length || d.risks?.length ? `<div class="rpt-pc"><div class="pro"><h3>장점</h3><ul>${li(d.pros)}</ul></div><div class="con"><h3>위험 요소</h3><ul>${li(d.risks)}</ul></div></div>` : ""}
    ${d.checklist?.length ? `<div class="chkl"><h3>입찰 전에 확인할 것</h3><ol>${li(d.checklist)}</ol></div>` : ""}
    ${id ? `<div class="aifb"><span>이 AI 의견이 도움이 됐나요?</span><button type="button" class="btn sm${AIFB[id] === 1 ? " on" : ""}" data-aifb="${esc(id)}" data-v="1" aria-pressed="${AIFB[id] === 1}">👍 도움 됐어요</button><button type="button" class="btn sm${AIFB[id] === -1 ? " on" : ""}" data-aifb="${esc(id)}" data-v="-1" aria-pressed="${AIFB[id] === -1}">👎 아쉬워요</button><span class="note" data-aifbmsg></span></div>` : ""}
    ${writing ? "" : '<p class="note" style="margin-top:8px">AI가 공고 자료를 요약한 의견으로 틀릴 수 있어요. 투자 권유가 아닙니다.</p>'}</div>`;
}
/* 목록 파일을 가볍게 하려고 따로 둔 자료: 사진 주소 앞부분, 최근 거래 사례 */
const PH_PREFIX = "https://www.onbid.co.kr/op/cm/syc/filemng/filemngprcs/FileMngPrcsController/dnldFile.do?";
const phU = (s) => (typeof s === "string" && s[0] === "~" ? PH_PREFIX + s.slice(1) : s);
let SAMPLES = null,
  SAMPLES_P = null;
let CSAMPLES = null,
  CSAMPLES_P = null;
function loadSamples(it) {
  const c = it.compare;
  if (!c || c.skip || c.samples) return;
  if (it.src === "court") {
    if (CSAMPLES) {
      c.samples = CSAMPLES[it.id] || [];
      return;
    }
    if (!CSAMPLES_P)
      CSAMPLES_P = fetch("court-samples.json?" + Date.now().toString().slice(0, -5))
        .then((r) => (r.ok ? r.json() : {}))
        .then((j) => {
          CSAMPLES = j.samples || {};
        })
        .catch(() => {
          CSAMPLES = {};
        });
    CSAMPLES_P.then(() => {
      if (c.samples) return;
      c.samples = CSAMPLES[it.id] || [];
      if (c.samples.length && route() === "auc-" + it.id) render();
    });
    return;
  }
  if (SAMPLES) {
    c.samples = SAMPLES[it.id] || [];
    return;
  }
  if (!SAMPLES_P)
    SAMPLES_P = fetch("auction-samples.json?" + Date.now().toString().slice(0, -5))
      .then((r) => (r.ok ? r.json() : {}))
      .then((j) => {
        SAMPLES = j.samples || {};
      })
      .catch(() => {
        SAMPLES = {};
      });
  SAMPLES_P.then(() => {
    if (c.samples) return;
    c.samples = SAMPLES[it.id] || [];
    if (c.samples.length && route() === "auc-" + it.id) render();
  });
}
const AUCAI = {};
async function loadAucAI(id, force) {
  if (!CFG.supabaseUrl) return;
  if (!force && AUCAI[id]) return;
  // 1) 저장된 의견이 있으면 그것을 보여준다 (모든 이용자 공유, 비용 없음)
  if (!force) {
    AUCAI[id] = { checked: true };
    if (sb && (await creditCfg()).enforce) {
      paintAucReport(id);
      return;
    } // 크레딧 차감 중에는 저장된 의견도 서버를 거쳐 받는다
    if (sb) {
      const { data } = await sb.from("auction_ai").select("data,created_at").eq("id", id).maybeSingle();
      if (data && data.data && data.data.v >= 4) {
        const it = AUC.items.find((x) => x.id === id);
        if (it && data.data.minp && +(data.data.listMinp ?? data.data.minp) !== +it.minp) {
          AUCAI[id] = { checked: true, stale: true };
          paintAucReport(id);
        } else {
          AUCAI[id] = { data: { ...data.data, at: data.created_at } };
          paintAucReport(id);
        }
      }
    }
    return;
  }
  if (!AUTH.session) {
    toast("AI 의견은 로그인 후 볼 수 있어요");
    location.hash = "#login";
    return;
  }
  AUCAI[id] = { loading: true };
  paintAucReport(id);
  try {
    const r = await fetch(`${CFG.supabaseUrl}/functions/v1/auction-ai`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + AUTH.session.access_token },
      body: JSON.stringify({ id, stream: true }),
    });
    // 스트리밍(줄 단위 JSON): 글이 만들어지는 대로 칸별로 채워 보여 주고, 마지막 done이 저장된 최종본
    if (r.ok && /ndjson/.test(r.headers.get("content-type") || "") && r.body) {
      const F = { 요약: "summary", 가격: "price", 입찰가: "bid", 장점: "pros", 위험: "risks", 확인: "checklist" };
      const live = { v: 5, summary: "", price: [], bid: [], pros: [], risks: [], checklist: [] };
      let fin = null,
        err = null,
        t = 0;
      const paint = () => {
        const n = Date.now();
        if (n - t > 250) {
          t = n;
          paintAucReport(id);
        }
      };
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const l = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!l) continue;
          let e;
          try {
            e = JSON.parse(l);
          } catch (_) {
            continue;
          }
          if (e.t === "start") {
            Object.assign(live, { range: e.range, nums: e.nums, src: e.src });
            AUCAI[id] = { loading: true, live };
            paint();
          } else if (e.t === "line" && F[e.k]) {
            const f = F[e.k];
            if (f === "summary") live.summary = (live.summary ? live.summary + " " : "") + e.v;
            else live[f].push(e.v);
            AUCAI[id] = { loading: true, live };
            paint();
          } else if (e.t === "done") fin = e;
          else if (e.t === "error") {
            err = e.message;
            creditSeen(e.credit);
          }
        }
      }
      creditSeen(fin?.credit);
      AUCAI[id] = fin?.data
        ? { data: { ...fin.data, at: fin.created_at } }
        : { error: err || "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
      paintAucReport(id);
      return;
    }
    const j = await r.json().catch(() => ({}));
    creditSeen(j.credit);
    AUCAI[id] =
      r.ok && j.data
        ? { data: { ...j.data, at: j.created_at } }
        : {
            credit: j.error === "credit",
            error:
              r.status === 404
                ? "AI 분석 서버 기능(auction-ai)이 아직 배포되지 않았어요."
                : j.message || "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
          };
  } catch (e) {
    AUCAI[id] = { error: "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  paintAucReport(id);
}
function paintAucReport(id) {
  if (route() === "auc-" + id) {
    const it = AUC.items.find((x) => x.id === id),
      e = $("#aucReport");
    if (it && e) e.innerHTML = aucReportHtml(it);
  }
}
/* 비슷한 물건이 실제로 최저가의 몇 %에 낙찰됐는지 (최근 6개월, 시·도+종류 → 전국 종류 → 전체 순) */
const WINR_C = {};
// 아파트는 전용면적대(60㎡ 미만·60~85㎡·85㎡ 이상) 값 쪽으로 건수만큼 당겨 쓴다 (scripts/market.mjs ratioA · 2026-12-23 검증 아파트 ±10% 61.9%→63.7%)
function aptAdj(d0, sido, sgg, cat, f, area, m) {
  if (cat !== "apt" || !area || !d0?.ratioA) return m;
  const A = area < 60 ? "s" : area < 85 ? "m" : "l";
  for (const k of [`*|apt|${f}|${A}`, `${sido}|apt|${f}|${A}`, `${sido}|${sgg}|apt|${f}|${A}`]) {
    const v = d0.ratioA[k];
    if (v) {
      const w = v[1] / (v[1] + 20);
      m = Math.exp(w * Math.log(v[0]) + (1 - w) * Math.log(m));
    }
  }
  return m;
}
function winRatio(sido, cat, court, fails, sgg, area) {
  const d0 = MKT.data;
  if (!d0 || !d0.months) return { r: 110, basis: "기본값" };
  // 법원경매: 지역·종류·유찰횟수별 '최저가 대비 낙찰가' 중간값 (2026-12 검증: 오차 중간값 12% → 8.8%)
  if (court && d0.ratioC) {
    const f = Math.min(+fails || 0, 3),
      cn = AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || "전체";
    for (const [k, lab] of [
      [`${sido}|${sgg}|${cat}|${f}`, `${sido} ${sgg} ${cn}`],
      [`${sido}|${cat}|${f}`, `${sido} ${cn}`],
      [`*|${cat}|${f}`, `전국 ${cn}`],
      [`*|*|${f}`, "전국 전체"],
    ]) {
      const v = d0.ratioC[k];
      if (v) {
        const r = Math.round(aptAdj(d0, sido, sgg, cat, f, area, v[0]) * 10) / 10;
        return {
          r,
          basis: `법원경매 ${lab} 유찰 ${f >= 3 ? "3회 이상" : f + "회"} 낙찰 ${v[1].toLocaleString()}건 기준${r !== v[0] ? " · 면적대 반영" : ""}`,
        };
      }
    }
  }
  // 법원경매 물건은 법원경매 낙찰 결과가 충분하면(10건 이상) 그것으로, 아니면 온비드 결과로
  const useC =
    court && Object.values(d0.monthsC || {}).reduce((n, m) => n + Object.values(m).reduce((k, b) => k + (b.rn || 0), 0), 0) >= 30;
  const d = { months: useC ? d0.monthsC : d0.months };
  const key = (useC ? "C|" : "") + sido + "|" + cat;
  if (WINR_C[key]) return WINR_C[key];
  const ms = Object.keys(d.months).sort().slice(-6);
  const sum = (f) => {
    let m = 0,
      n = 0;
    for (const mm of ms)
      for (const [k, b] of Object.entries(d.months[mm] || {})) {
        if (f(k) && b.rn) {
          m += b.m || 0;
          n += b.rn;
        }
      }
    return n ? { r: m / n, n } : { r: null, n: 0 };
  };
  let x = sum((k) => k === sido + "|" + cat),
    basis = `${sido} ${AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || ""}`.trim();
  if (x.n < 10) {
    x = sum((k) => k.endsWith("|" + cat));
    basis = `전국 ${AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || ""}`.trim();
  }
  if (x.n < 10) {
    x = sum(() => true);
    basis = "전국 전체";
  }
  const r = x.r ? Math.max(100, Math.min(160, x.r)) : 110;
  return (WINR_C[key] = { r, basis: x.r ? `${useC ? "법원경매 " : ""}${basis} 최근 6개월 ${x.n.toLocaleString()}건` : "기본값" });
}
function calcPrefill(it, a, bidW) {
  a = a || aucAnalyze(it);
  const bidW0 = bidW || a.expBid || a.fair?.mid || it.minp;
  const area = +(it.area || it.bldArea || 0),
    bid = bidW0 / 1e4,
    cl = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v))),
    land = it.cat === "land";
  return {
    legal: cl(bid * 0.005, 50, 200),
    evict: land ? 0 : cl(bid * 0.01, 100, 500),
    fix: land ? cl(bid * 0.005, 0, 300) : cl(bid * (it.cat === "nrg" || it.cat === "indu" ? 0.03 : 0.02), 200, 2000),
    name: it.title,
    type: CAT_TYPE(it.cat),
    area: area ? Math.round(area * 100) / 100 : "",
    appr: it.apsl ? Math.round(it.apsl / 1e4) : "",
    minp: Math.round(it.minp / 1e4),
    bid: Math.round(bidW0 / 1e4),
    sell: a.est ? Math.round(a.est / 1e4) : it.apsl ? Math.round(it.apsl / 1e4) : "",
    src: { id: it.id, title: it.title },
    adj: TAX.isAdj(it.sido, it.sgg),
    gongsi: land && it.gsj?.[1] && area ? Math.round((it.gsj[1] * area) / 1e4) : "",
  };
}

/* ---- 수익률 계산기 화면 ---- */
const cin = (k, label, unit = "만원", extra = "") =>
  `<label class="cf"><span>${label}</span><div class="cin"><input name="${k}" value="${esc(String(CALC[k] ?? ""))}" inputmode="decimal" autocomplete="off" ${extra}><i>${unit}</i></div>${unit === "만원" ? `<small data-h="${k}"></small>` : ""}</label>`;
