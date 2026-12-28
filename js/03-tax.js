/* 리얼픽 세금·수익률 계산 엔진
 * 들어 있는 부분: 세금 계산(TAX: 양도세·취득세·재산세·종부세·법인세, 2026.12.24 기준 법령) · 수익률 계산(CALC_DEF, calcRun)
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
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
    if (type === "land" && o.farm) return 3.4; // 농지(전·답·과수원) 매매 3% + 농특세 0.2% + 지방교육세 0.2%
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
  const acqRate = TAX.acqRate(bid, type, area, { owner, houses: n, adj, gongsi: gIn, farm: !!c.farm }), // 공시 1억 이하 중과 제외는 공시가격을 직접 넣었을 때만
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
    deposit: Math.round((W(c.minp) * (+c.depRate || 10)) / 100),
    depRate: +c.depRate || 10,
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
