// 핵심 계산 시험: node --test tests/   (npm test)
// 틀리면 이용자 신뢰가 바로 깨지는 계산(세금·예상 낙찰가·명세서 권리·지원사업 지역·주소)을 고정된 값으로 확인한다.
// 세율 근거: js/03-tax.js 세금 계산 머리말 (2026.12.24 기준 법령, 출처 2곳 이상 + 독립 검수)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadApp } from "./env.mjs";
import { detectArea } from "../scripts/update.mjs";
import { lotAddress, unitOf, houseKey, gsjCompare } from "../scripts/court-gsj.mjs";

let g, TAX, win;
const near = (got, exp, tol = 2, msg) => assert.ok(Math.abs(got - exp) <= tol, `${msg || ""} 결과 ${got} / 기대 ${exp}`);
before(async () => {
  const market = JSON.parse(await readFile("tests/fixtures/market.json", "utf8"));
  const app = await loadApp({ market });
  assert.deepEqual(app.errors, [], "화면 코드 읽기 오류");
  g = app.g;
  TAX = g("TAX");
  win = app.w;
});
after(() => win?.close()); // 화면 코드의 타이머가 남아 시험이 끝나지 않는 것을 막음

test("양도·종합소득 기본세율, 법인세", () => {
  near(TAX.basic(1e8), 1956e4);
  near(TAX.basic(14e6), 84e4);
  near(TAX.basic(5e8), 5e8 * 0.4 - 2594e4);
  near(TAX.corp(1e8), 1e7);
  near(TAX.corp(3e8), 4e7);
  near(TAX.corp(1e8, true), 2e7, 2, "성실신고 소규모 법인");
  near(TAX.corp(3e10, true), 3e10 * 0.22 - 4e8, 2, "소규모 법인 200억 초과");
});

test("취득세 (명의·주택 수·조정대상지역)", () => {
  const a = (o, p = 5e8, area = 84, type = "house") => TAX.acqRate(p, type, area, o);
  assert.equal(a({ houses: 1 }), 1.1);
  assert.equal(a({ houses: 1 }, 7.5e8), 2.2);
  assert.equal(a({ houses: 1 }, 10e8, 100), 3.5);
  assert.equal(a({ houses: 2, adj: true }), 8.4);
  assert.equal(a({ houses: 2 }), 1.1);
  assert.equal(a({ houses: 3 }), 8.4);
  assert.equal(a({ houses: 3, adj: true }, 5e8, 100), 13.4);
  assert.equal(a({ houses: 4 }), 12.4);
  assert.equal(a({ owner: "corp" }), 12.4);
  assert.equal(a({ owner: "corp", gongsi: 9e7 }, 1.2e8, 59), 1.1, "공시 1억 이하 중과 제외");
  assert.equal(a({ owner: "corp" }, 5e8, 84, "biz"), 4.6);
});

test("재산세·종부세 (2026·2027·2028)", () => {
  near(TAX.prop("house", 3e8, true, 2026), 299400);
  near(TAX.prop("house", 3e8, true, 2027), (1.8e8 * 0.0025 - 18e4) * 1.2 + 1.8e8 * 0.0014, 2, "2027년 1주택은 60%·표준세율");
  near(TAX.prop("house", 3e8, false, 2027), (1.8e8 * 0.0025 - 18e4) * 1.2 + 1.8e8 * 0.0014);
  near(TAX.cptHouse(15e8, 2, 2026, { res: 7e8 }), 1872e3);
  {
    const b = (15e8 - (4e8 + (5e8 * 7) / 15)) * 0.7,
      t = 3e8 * 0.005 + 3e8 * 0.007 + (b - 6e8) * 0.013,
      c = b * 0.6 * 0.004 - 63e4;
    near(TAX.cptHouse(15e8, 2, 2027, { res: 7e8 }), (t - c) * 1.2, 2, "2027 다주택 공제 4억+5억×거주비중");
  }
  assert.equal(TAX.cptHouse(10e8, 1, 2026, {}), 0, "1주택 12억 공제");
  assert.equal(TAX.cptHouse(13e8, 1, 2027, { res: 13e8 }), 0, "2027 실거주 1주택 14억 공제");
  assert.ok(TAX.cptHouse(13e8, 1, 2027, { res: 0 }) > 0, "2027 비거주 1주택 12억 공제");
  near(TAX.cptHouse(5e8, 1, 2026, { owner: "corp" }), (3e8 * 0.027 - (3e8 * 0.6 * 0.0025 - 18e4)) * 1.2, 2, "법인 2.7% 공제 없음");
  assert.ok(TAX.cptHouse(20e8, 3, 2028, { adj: true }) > TAX.cptHouse(20e8, 3, 2027, { adj: true }), "2028 비율 80%");
  assert.ok(TAX.cptLand(60e8, 2028) > TAX.cptLand(60e8, 2027), "2028 토지 45억 초과 4%");
});

test("개인 양도세 (단기·중과·장특공·비과세)", () => {
  const c = (o) =>
    TAX.cgtPerson({ gain: 1e8, months: 24, type: "house", n: 1, adj: false, nonbiz: false, exempt: false, sell: 5e8, saleY: 2028, ...o })
      .tax;
  near(c({}), 20553500);
  near(c({ months: 18 }), 64350000, 2, "2년 미만 60%");
  near(c({ months: 10 }), 9750e4 * 0.7 * 1.1, 2, "1년 미만 70%");
  near(c({ months: 30, adj: true, n: 2, saleY: 2027 }), (1868.5e4 + 9750e4 * 0.05) * 1.1, 2, "2027 조정 2주택 +5%p");
  near(c({ months: 18, adj: true, n: 2, saleY: 2027 }), 64350000, 2, "2년 미만은 완화 없이 단기 60%가 더 큼");
  near(c({ months: 30, adj: true, n: 3, saleY: 2026 }), (1868.5e4 + 9750e4 * 0.3) * 1.1, 2, "2026 조정 3주택 +30%p");
  near(c({ months: 30, adj: true, n: 3, saleY: 2028 }), (1868.5e4 + 9750e4 * 0.15) * 1.1, 2, "2028 조정 3주택 +15%p");
  near(
    TAX.cgtPerson({ gain: 1e8, months: 60, type: "biz", n: 0, saleY: 2031 }).tax,
    TAX.basic(1e8 * 0.9 - 250e4) * 1.1,
    2,
    "상가 5년 장특 10%",
  );
  {
    const b = 1e8 * 0.92 - 250e4;
    near(
      TAX.cgtPerson({ gain: 1e8, months: 48, type: "land", nonbiz: true, n: 0, saleY: 2027 }).tax,
      (TAX.basic(b) + b * 0.1) * 1.1,
      2,
      "비사업용 토지 +10%p",
    );
  }
  near(
    TAX.cgtPerson({ gain: 1e8, months: 48, type: "land", nonbiz: true, n: 0, saleY: 2030 }).tax,
    (TAX.basic(9750e4) + 9750e4 * 0.2) * 1.1,
    2,
    "2028년~ +20%p·장특 배제",
  );
  assert.equal(c({ exempt: true, sell: 10e8 }), 0, "1주택 비과세");
  near(c({ exempt: true, sell: 10e8, months: 18 }), 64350000, 2, "2년 미만은 비과세 아님");
  near(
    TAX.cgtPerson({ gain: 1e8, months: 30, type: "house", n: 2, adj: true, saleY: 2026, noDed: true }).tax,
    (TAX.basic(1e8) + 1e8 * 0.2) * 1.1,
    2,
    "매매사업자 비교과세 기본공제 없음",
  );
});

test("조정대상지역 판정", () => {
  assert.ok(TAX.isAdj("서울", "강남구"));
  assert.ok(TAX.isAdj("경기", "성남시 분당구") && TAX.isAdj("경기", "과천시") && TAX.isAdj("경기", "수원시 영통구"));
  assert.ok(!TAX.isAdj("경기", "용인시 기흥구") && !TAX.isAdj("대구", "수성구") && !TAX.isAdj("경기", "성남시"));
});

test("수익률 계산기: 명의별 결과가 숫자로 나오고 법인 주택은 불리", () => {
  const calcRun = g("calcRun"),
    D = g("CALC_DEF")();
  const base = { ...D, bid: 30000, appr: 40000, sell: 40000, area: 84, months: 24, ltv: 60 };
  const r = Object.fromEntries(["person", "biz", "corp"].map((o) => [o, calcRun(base, { owner: o })]));
  for (const [o, x] of Object.entries(r))
    for (const k of ["acq", "holdTax", "cgt", "profit", "roi"]) assert.ok(Number.isFinite(x[k]), `${o}.${k}`);
  assert.equal(r.corp.acqRate, 12.4);
  assert.ok(r.corp.profit < r.person.profit, "법인 주택은 개인보다 순수익이 적어야 함");
  for (const exit of ["jeonse", "monthly"])
    assert.ok(Number.isFinite(calcRun({ ...base, exit, jdep: 15000, mdep: 2000, rent: 90 }).yearHold));
});

test("매각물건명세서 요약 → 권리 위험", () => {
  const sr = g("specRights");
  assert.equal(sr({}).level, "unknown", "명세서 없음");
  assert.equal(sr({ rt: ["", null, "20240101", "20261210"] }).level, "low");
  assert.equal(sr({ rt: ["keep", null, "20240101", "20261210"] }).level, "high");
  assert.equal(sr({ rt: ["", 3000, "20240101", "20261210"] }).level, "high", "인수 보증금");
  assert.equal(sr({ rt: ["share", null, "20240101", "20261210"] }).level, "mid");
  assert.equal(sr({ rt: ["extra", null, "20240101", "20261210"] }).level, "caution");
  // 현황조사서 임차인 요약 rt[4]
  const base = ["", null, "20200101", "20261210"];
  assert.equal(sr({ rt: [...base, [1, 1, "20190304", 5000, 1, 0]] }).level, "mid", "선순위 임차인(명세서엔 언급 없음) → 중간");
  assert.equal(
    sr({ rt: ["tenant", null, "20200101", "20261210", [1, 1, "20190304", 5000, 1, 0]] }).level,
    "high",
    "명세서에도 임차인 → 높음",
  );
  assert.equal(sr({ rt: [...base, [2, 0, "20210101", 3000, 1, 0]] }).level, "low", "모두 후순위 전입");
  assert.match(sr({ rt: [...base, [0, 0, null, null, 0, 1]] }).why.join(" "), /소유자/);
  assert.equal(sr({ rt: [...base, [1, null, "20190101", null, 0, 0]] }).level, "caution", "비교 불가");
  assert.deepEqual(Array.from(g("specialTags")({ rt: ["share lien", null, "x", "y"], title: "" })).sort(), ["유치권", "지분"].sort());
});

test("지원사업 지역 표시·신청 기간 문구", () => {
  const rl = g("regLabel"),
    pl = g("perLabel");
  assert.equal(rl({ region: "대구", area: "달성군" }), "대구 달성군");
  assert.equal(rl({ region: "서울", area: "용산구·마포구" }, true), "서울 용산구 등");
  assert.equal(rl({ region: "전국" }), "전국");
  assert.equal(pl({ reqstBegin: "2026-12-23", reqstEnd: "2026-12-23", budgetBased: true }), "2026-12-23 ~ 예산 소진 시");
  assert.equal(pl({ reqstBegin: "2026-12-01", reqstEnd: "2026-12-31" }, true), "12-01 ~ 12-31");
  assert.equal(detectArea({ region: "대구", pblancNm: "[대구] 달성군 2027년 중소기업 경영안정자금(이차보전) 지원계획 공고" }), "달성군");
  assert.equal(
    detectArea({ region: "대구", pblancNm: "[대구] 2027년 중소기업 육성자금 공고", bsnsSumryCn: "대구 소재 중소기업" }),
    undefined,
  );
  assert.equal(
    detectArea({ region: "서울", pblancNm: "[서울] 청년일자리 지원", bsnsSumryCn: "용산구, 은평구, 서대문구, 마포구 소재 기업" }),
    "용산구·은평구·서대문구·마포구",
  );
});

test("법원경매 주소 → 지번 (공시지가 조회용)", () => {
  assert.equal(lotAddress("전라남도 화순군 화순읍 이십곡리 373"), "전라남도 화순군 화순읍 이십곡리 373");
  assert.equal(lotAddress("경기도 용인시 수지구 신봉동 642-8 광교산 포레스타 101동 2층201호"), "경기도 용인시 수지구 신봉동 642-8");
  assert.equal(
    lotAddress("광주광역시 광산구 첨단중앙로152번길 17-12 제3층 제312호 (쌍암동,첨단에이엠씨티3차)"),
    "광주광역시 광산구 첨단중앙로152번길 17-12",
  );
});

test("예상 낙찰가 정확도 (고정 표본 3,000건, 회귀 방지)", async () => {
  // 2026-12-25 기준 측정: 전체 ±10% 61.5%, 아파트 65.7% → 1%p 넘게 떨어지면 실패
  const rows = JSON.parse(await readFile("tests/fixtures/sold.json", "utf8")).rows,
    wr = g("winRatio");
  let n = 0,
    hit = 0,
    an = 0,
    ah = 0;
  for (const r of rows) {
    const p = (r.minp * wr(r.sido, r.cat, true, r.fails, r.sgg, r.area).r) / 100,
      ok = Math.abs(p - r.amt) / r.amt <= 0.1;
    n++;
    if (ok) hit++;
    if (r.cat === "apt") {
      an++;
      if (ok) ah++;
    }
  }
  const all = (hit / n) * 100,
    apt = (ah / an) * 100;
  console.log(`  예상가 ±10% 적중: 전체 ${all.toFixed(1)}% · 아파트 ${apt.toFixed(1)}%`);
  assert.ok(all >= 60.5, `전체 ${all.toFixed(1)}% < 60.5%`);
  assert.ok(apt >= 64.7, `아파트 ${apt.toFixed(1)}% < 64.7%`);
});

test("주소 → 동·층·호, 주택 공시가격 열쇠", () => {
  assert.deepEqual(unitOf("경상북도 포항시 북구 흥해읍 초곡리 1761 초곡삼구트리니엔시티 106동 26층2603호"), {
    dong: "106",
    floor: "26",
    ho: "2603",
  });
  assert.deepEqual(
    unitOf("경상북도 포항시 남구 해도동 33-184 5층605호"),
    { dong: "", floor: "5", ho: "605" },
    "법정동(해도동)을 아파트 동으로 읽지 않음",
  );
  assert.deepEqual(unitOf("경상북도 포항시 북구 죽도동 209-13 뉴대원 나동 1층 109호"), { dong: "나", floor: "1", ho: "109" });
  assert.deepEqual(unitOf("경상북도 포항시 북구 장성동 1455-1 장성동롯데아파트 102동 19층 1901호"), {
    dong: "102",
    floor: "19",
    ho: "1901",
  });
  assert.deepEqual(unitOf("서울 마포구 망원동 10 지하1층 101호"), { dong: "", floor: "-1", ho: "101" });
  assert.equal(unitOf("경상북도 포항시 남구 효자동 533-33"), null);
  assert.deepEqual(unitOf("경기도 수원시 팔달구 우만동 484 201 다세대주택"), { dong: "", floor: "", ho: "201" }, "공매 주소 모양");
  assert.deepEqual(unitOf("광주광역시 북구 용봉동 1492 105동 301호 아파트"), { dong: "105", floor: "", ho: "301" });
  assert.equal(unitOf("경기도 수원시 팔달구 우만동 484 B101 다세대주택"), null, "지하(B)는 아직 안 함");
  const P = "4711325046117610000";
  assert.equal(houseKey({ cat: "apt", title: "포항시 초곡리 1761 106동 26층2603호", area: 84.98 }, P), `A|${P}|106|2603|84.98|26`);
  assert.equal(houseKey({ cat: "sh", title: "포항시 해도동 10-8" }, P), `H|${P}`);
  assert.equal(houseKey({ cat: "land", title: "포항시 효자동 533-33" }, P), null);
  assert.equal(houseKey({ cat: "apt", title: "포항시 106동 26층2603호" }, null), null);
});

test("공시지가 기반 토지 시세 추정", () => {
  const mk = (i, o) => ({
    id: "x" + i,
    cat: "land",
    sido: "경북",
    title: "포항시 땅 " + i,
    area: 100,
    gsj: [2026, 10000],
    apsl: 2e6,
    minp: 1.4e6,
    ...o,
  });
  // 실거래 비교된 토지 10건: ㎡당 20,000원 = 공시지가의 2배
  const items = Array.from({ length: 10 }, (_, i) => mk(i, { compare: { perM2: 20000, est: 2e6, count: 30 } }));
  items.push(mk("a", { compare: { skip: "비교할 만한 최근 실거래가 부족해요" } })); // → 추정됨 (100㎡ × 10,000 × 2 = 200만)
  items.push(mk("b", { apsl: 9e6 })); // 감정가와 2배 넘게 차이 → 안 함
  items.push(mk("c", { title: "포항시 땅 지분" })); // 지분 → 안 함
  const r = gsjCompare(items);
  assert.equal(r.n, 1);
  const a = items.find((i) => i.id === "xa").compare;
  assert.equal(a.src, "gsj");
  assert.equal(a.est, 2e6);
  assert.equal(a.minVsEst, -30);
  assert.ok(!items.find((i) => i.id === "xb").compare && !items.find((i) => i.id === "xc").compare);
  assert.equal(gsjCompare(items).n, 1, "다시 돌려도 같은 결과");
  const onbid = [mk("o", { area: undefined, landArea: 100 })]; // 공매는 landArea
  assert.equal(gsjCompare(onbid, items).n, 1, "공매 토지도 진행 물건 배율로 추정");
  assert.equal(onbid[0].compare.est, 2e6);
  assert.ok(!g("cheapOK")({ ...items.find((i) => i.id === "xa"), apsl: 2e6 }), "공시지가 추정은 '싼 물건' 목록에서 제외");
});

test("매각 정보: 주택 공시가격 표시, 계산기에 공시가격 채움", () => {
  const html = g("hpcRow")({ cat: "apt", hpc: [2026, 145000000], apsl: 290000000 });
  assert.match(html, /공동주택가격/);
  assert.match(html, /2026년 공시/);
  assert.match(html, /2\.0배/);
  assert.match(g("hpcRow")({ cat: "sh", hpc: [2026, 96300000] }), /개별주택가격/);
  assert.equal(g("hpcRow")({ cat: "apt" }), "");
});

test("S등급 조건 (아직 꺼 둠)", () => {
  const sq = g("sQualifies");
  const base = { grade: "A", score: 90, basis: "mkt", rights: { level: "low" }, tags: [], c: { count: 25 }, sim: { roi: 28 } };
  assert.equal(g("S_GRADE_ON"), false, "대표님 확인 전에는 꺼 둠");
  assert.ok(sq(base));
  assert.ok(!sq({ ...base, rights: { level: "unknown" } }), "명세서 안 읽은 물건 제외");
  assert.ok(!sq({ ...base, tags: ["지분"] }), "특수물건 제외");
  assert.ok(!sq({ ...base, basis: "gsj" }), "공시지가 추정 제외");
  assert.ok(!sq({ ...base, c: { count: 6 } }), "거래 사례 부족 제외");
  assert.ok(!sq({ ...base, score: 88 }));
  assert.ok(!sq({ ...base, sim: { roi: 12 } }));
});

test("자동 작업(workflow)마다 스크립트가 쓰는 패키지를 설치하는지", async () => {
  // 12-25 사고: playwright가 package.json 개발용 목록에 들어가면서 '--omit=dev' 설치에서 빠져 법원경매 수집이 이틀 멈춤 → 같은 실수를 미리 잡는다
  const { readdir } = await import("node:fs/promises");
  const pkg = JSON.parse(await readFile("package.json", "utf8")),
    deps = Object.keys(pkg.dependencies || {}),
    dev = Object.keys(pkg.devDependencies || {});
  const bare = (spec) => (spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
  const seen = new Map();
  async function needs(file) {
    if (seen.has(file)) return seen.get(file);
    const out = new Set();
    seen.set(file, out);
    let src = "";
    try {
      src = await readFile(file, "utf8");
    } catch {
      return out;
    }
    for (const m of src.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|^import\s*)["']([^"']+)["']/gm)) {
      const s = m[1];
      if (
        s.startsWith("node:") ||
        /^(fs|path|url|os|crypto|child_process|http|https|zlib|util|stream|events|assert|readline|process|buffer|timers)(\/|$)/.test(s)
      )
        continue;
      if (s.startsWith(".")) {
        const p = new URL(s, "file://" + process.cwd() + "/" + file).pathname.slice(process.cwd().length + 1);
        for (const x of await needs(p)) out.add(x);
      } else if (!s.startsWith("npm:") && !s.startsWith("http")) out.add(bare(s));
    }
    return out;
  }
  const problems = [];
  for (const f of (await readdir(".github/workflows")).filter((x) => x.endsWith(".yml"))) {
    const y = await readFile(".github/workflows/" + f, "utf8");
    const runs = [...y.matchAll(/node\s+(scripts\/[\w.-]+\.mjs)/g)].map((m) => m[1]);
    if (!runs.length) continue;
    const have = new Set();
    for (const line of y
      .split("\n")
      .map((l) => l.replace(/\s#.*$/, ""))
      .filter((l) => /npm (ci|i|install)\b/.test(l))) {
      const omitDev = /--omit[= ]dev/.test(line);
      if (/npm ci\b/.test(line)) [...deps, ...(omitDev ? [] : dev)].forEach((p) => have.add(p));
      for (const m of line.matchAll(/npm (?:i|install)\b([^&|#]*)/g))
        m[1]
          .split(/\s+/)
          .filter((t) => t && !t.startsWith("-"))
          .map((t) => bare(t.replace(/@[^@/]*$/, "")))
          .forEach((p) => {
            if (omitDev && dev.includes(p)) problems.push(`${f}: ${p}는 개발용 목록에 있어 --omit=dev면 설치되지 않음`);
            else have.add(p);
          });
    }
    for (const r of runs) for (const p of await needs(r)) if (!have.has(p)) problems.push(`${f}: ${r}가 쓰는 ${p}를 설치하지 않음`);
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("시세보다 70% 넘게 싸게 나온 물건: 등급 최고 C, '싼 물건' 제외", () => {
  const it = {
    id: "CTEST-1",
    src: "court",
    cat: "apt",
    sido: "서울",
    sgg: "강남구",
    title: "테스트 아파트",
    apsl: 5e8,
    minp: 1.2e8,
    fails: 5,
    compare: { est: 5e8, count: 40, minVsEst: -76, apslVsEst: 0, area: 84 },
  };
  assert.ok(g("tooCheap")(it));
  assert.ok(!g("cheapOK")(it), "싼 물건 목록 제외");
  const a = g("aucAnalyze")(it);
  assert.ok(["C", "D", "E"].includes(a.grade), `등급 ${a.grade}`);
  assert.ok(a.cons.some((t) => /70|숫자에 안 잡힌 이유/.test(t) || /비교를 그대로 믿기 어려워요/.test(t)));
  assert.ok(!g("tooCheap")({ ...it, compare: { ...it.compare, minVsEst: -50 } }));
});

test("법원 상세 문구 검색 결과가 명세서 요약의 경고(인수 보증금·선순위 임차인)를 지우지 않음", () => {
  const merge = g("mergeRights"),
    sr = g("specRights");
  const s = sr({ rt: ["", 3000, "20240101", "20261210"] });
  assert.equal(s.level, "high");
  const c = { level: "none", court: 1, tags: [], why: ["명세서상 특이사항 없음 · 임차인 대항력만 원문으로 확인하세요"] };
  const m = merge(s, c);
  assert.equal(m.level, "high", "더 위험한 쪽");
  assert.ok(!m.why.some((w) => /특이사항 없음/.test(w)), "모순되는 문구는 빼기");
  const c2 = { level: "high", tags: ["유치권 신고"], why: ["유치권 신고"] };
  const m2 = merge(sr({ rt: ["", null, "20240101", "20261210"] }), c2);
  assert.equal(m2.level, "high");
  assert.ok(m2.why.includes("유치권 신고"));
  // 상세 화면 전체 계산에서도 유지
  const a = g("aucAnalyze")({
    id: "CTEST-2",
    src: "court",
    cat: "apt",
    sido: "서울",
    apsl: 3e8,
    minp: 2e8,
    rt: ["", 3000, "20240101", "20261210"],
    _rights: c,
  });
  assert.equal(a.rights.level, "high");
});

test("권리 문구: 낱말 바로 뒤 부정만 '없음' (2026-12-28)", async () => {
  const posHit = g("posHit");
  const CASES = [
    ["대항력 있는 임차인 배당요구 없음", /대항력/, true],
    ["선순위 임차인 배당요구 없음", /선순위\s*(전세권|가처분|가등기|임차)/, true],
    ["유치권 신고 있으나 점유 없음", /유치권/, true],
    ["유치권 신고 없음", /유치권/, false],
    ["유치권: 해당사항 없음", /유치권/, false],
    ["유치권 미신고", /유치권/, false],
    ["유치권 성립 여부 알 수 없음", /유치권/, true],
    ["위반건축물 아님", /위반\s*건축물/, false],
    ["대지권 없음", /대지권\s*(이\s*)?(없|미등기|불명)/, true],
    ["유치권 신고된 사실 없음", /유치권/, false],
    ["유치권(신고 없음)", /유치권/, false],
    ["유치권 존재하지 않음", /유치권/, false],
    ["분묘 기지권 없음", /분묘/, false],
    ["대항력 없는 임차인 있음", /임차인/, true],
  ];
  for (const [t, re, exp] of CASES) assert.equal(posHit(t, re), exp, t);
  // 수집 스크립트(court_blur.py)도 같은 판단인지
  const { execFileSync } = await import("node:child_process");
  const py = `import re,json,sys\nsrc=open('scripts/court_blur.py',encoding='utf-8').read()\nns={'re':re}\nexec(src[src.index('NEG_AFTER = '):src.index('def won(t):')],ns)\nC=json.loads(sys.argv[1])\nprint(json.dumps([ns['pos_hit'](rx,t) for t,rx in C]))`;
  const pc = CASES.map(([t, re]) => [t, re.source]);
  const out = JSON.parse(execFileSync("python3", ["-c", py, JSON.stringify(pc)], { encoding: "utf8" }));
  assert.deepEqual(
    out,
    CASES.map((c) => c[2]),
    "court_blur.py 판단이 화면과 다름",
  );
});
