/* global AUC, ANA -- 브라우저 안(page.evaluate)에서 쓰는 화면 코드 이름 */
// 화면 흐름 시험: npm run test:e2e  (실제 브라우저로 이용자가 하는 순서대로 눌러 본다)
// - 바깥 서버(Supabase·카카오 등)는 막고, 저장소의 데이터 파일만으로 연다 (?srv=0)
// - 각 흐름이 끝날 때 화면 오류(pageerror)가 하나도 없어야 통과
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
};
let server, browser, BASE;

before(async () => {
  server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    try {
      const b = await readFile(join(ROOT, p));
      res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" });
      res.end(b);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, r));
  BASE = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(path, { w = 1280, h = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  const pg = await ctx.newPage(),
    errs = [];
  pg.on("pageerror", (e) => errs.push(String(e.message || e)));
  await pg.route("**/*", (r) =>
    /^https?:\/\/localhost[:/]|fonts\.(googleapis|gstatic)\.com/.test(r.request().url()) ? r.continue() : r.abort(),
  );
  await pg.goto(BASE + path, { waitUntil: "load" });
  const done = async () => {
    await ctx.close();
    assert.deepEqual(errs, [], "화면 오류");
  };
  return { pg, done };
}
const go = (pg, hash) => pg.evaluate((h) => (location.hash = h), hash);
const auctionsReady = (pg) =>
  pg.waitForFunction(
    () => typeof AUC !== "undefined" && AUC.loaded && document.querySelectorAll('#app a[href^="#auc-"]').length > 10,
    null,
    { timeout: 30000 },
  );

test("홈 → 로딩 표시가 사라지고 주요 숫자가 보임", async () => {
  const { pg, done } = await open("/?srv=0#home");
  await pg.waitForFunction(
    () => !document.querySelector("#app .sk, #app .ld-skel") && document.querySelector("#app").innerText.length > 300,
    null,
    { timeout: 30000 },
  );
  assert.match(await pg.innerText("#app"), /경매|공매/);
  await done();
});

test("경매 목록 → 상세(매각 정보·입찰보증금) → 뒤로 가면 보던 위치", async () => {
  const { pg, done } = await open("/?srv=0#auctions", { h: 900 });
  await auctionsReady(pg);
  await pg.evaluate(() => scrollTo(0, 2000));
  await pg.waitForTimeout(300);
  const y0 = await pg.evaluate(() => scrollY);
  assert.ok(y0 > 1000, "목록이 충분히 김");
  const href = await pg.evaluate(() => {
    const a = [...document.querySelectorAll('#app a[href^="#auc-"]')].find((a) => {
      const t = a.getBoundingClientRect().top;
      return t > 100 && t < 700;
    });
    return a && a.getAttribute("href");
  });
  assert.ok(href, "화면 안에 물건 링크");
  await pg.click(`#app a[href="${href}"]`);
  await pg.waitForFunction(() => /^#auc-/.test(location.hash) && document.querySelector("#aucSale"), null, { timeout: 15000 });
  const sale = await pg.innerText("#aucSale");
  assert.match(sale, /매각 정보/);
  assert.match(sale, /입찰보증금|최저가|감정가/);
  await pg.goBack();
  await pg.waitForFunction(() => location.hash === "#auctions", null, { timeout: 10000 });
  await pg.waitForTimeout(1200);
  const y1 = await pg.evaluate(() => scrollY);
  assert.ok(Math.abs(y1 - y0) < 300, `뒤로 가기 위치 ${y1} (처음 ${y0})`);
  await done();
});

test("목록 썸네일에 등급 표시, 등급 순위 페이지", async () => {
  const { pg, done } = await open("/?srv=0#auctions");
  await auctionsReady(pg);
  assert.ok((await pg.locator("#app .agrade").count()) > 0, "썸네일 등급");
  await go(pg, "#rank");
  await pg.waitForFunction(() => document.querySelectorAll(".rank-it").length > 5, null, { timeout: 30000 });
  const tabs = await pg.locator("[data-ranktab]").allInnerTexts();
  assert.ok(tabs.length >= 3, "순위 탭");
  await done();
});

test("물건 분석기: 사건번호 입력 → 법원·주소 자동 채움", async () => {
  const { pg, done } = await open("/?srv=0#auctions");
  await auctionsReady(pg);
  const it = await pg.evaluate(() => {
    const i = AUC.items.find((i) => i.src === "court" && i.cat === "apt" && i.apsl && i.caseNo);
    return i && { caseNo: i.caseNo, addr: i.addr || "" };
  });
  assert.ok(it, "법원 아파트 물건 있음");
  await go(pg, "#analyze");
  await pg.waitForSelector("#anaForm input[name=caseNo]");
  await pg.fill("#anaForm input[name=caseNo]", it.caseNo);
  await pg.waitForFunction(
    () => document.getElementById("anaSug")?.innerText.length > 0 || (typeof ANA !== "undefined" && ANA.f?.addr),
    null,
    { timeout: 10000 },
  );
  if (await pg.locator('[data-anapick="0"]').count()) await pg.click('[data-anapick="0"]');
  await pg.waitForFunction(() => typeof ANA !== "undefined" && ANA.f?.addr, null, { timeout: 10000 });
  const f = await pg.evaluate(() => ANA.f);
  assert.ok(f.addr && f.addr.length > 5, `주소 자동 채움: ${f.addr}`);
  await done();
});

test("수익률 계산기: 명의 바꾸면 명의별 비교·세금 근거 표시", async () => {
  const { pg, done } = await open("/?srv=0#auctions", { h: 1600 });
  await auctionsReady(pg);
  const id = await pg.evaluate(() => AUC.items.find((i) => i.src === "court" && i.cat === "apt" && i.compare && !i.compare.skip)?.id);
  assert.ok(id, "비교 가능한 아파트");
  await go(pg, "#auc-" + id);
  await pg.waitForSelector("[data-calcfrom]", { timeout: 15000 });
  await pg.click("[data-calcfrom]");
  await pg.waitForSelector("#calcOut", { timeout: 15000 });
  await pg.click('[data-calcowner="corp"]');
  await pg.waitForTimeout(400);
  const out = await pg.innerText("#calcOut");
  assert.match(out, /명의별 비교/);
  assert.match(out, /세금 계산 근거/);
  assert.match(out, /12\.4%|13\.4%/, "법인 주택 취득세 중과");
  assert.doesNotMatch(out, /NaN|undefined|Infinity/);
  await done();
});

test("앱 화면(?app=1): 하단 탭으로 경매·등급 이동", async () => {
  const { pg, done } = await open("/?srv=0&app=1#home", { w: 390, h: 844 });
  await pg.waitForFunction(
    () => document.documentElement.classList.contains("app-ui") && document.querySelector("#app").innerText.length > 200,
    null,
    { timeout: 30000 },
  );
  await go(pg, "#auctions");
  await auctionsReady(pg);
  const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, `가로 넘침 ${overflow}px`);
  await go(pg, "#rank");
  await pg.waitForFunction(() => document.querySelectorAll(".rank-it").length > 5, null, { timeout: 30000 });
  await done();
});

test("예측 성적표: 숫자·종류별 표·기록 확인값이 보임", async () => {
  const { pg, done } = await open("/?srv=0#track");
  await pg.waitForSelector(".trk-bars", { timeout: 20000 });
  const t = await pg.innerText("#app");
  assert.match(t, /실제 낙찰가와 차이/);
  assert.match(t, /물건 종류별/);
  assert.match(t, /기록 확인값 보기/);
  assert.ok(await pg.$(".trk-ledger li"), "기록 확인값 목록");
  assert.doesNotMatch(t, /NaN|undefined/);
  await done();
});
