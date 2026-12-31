// 자동 점검: 올릴 때마다 주요 화면이 깨지지 않았는지 확인 (GitHub Actions에서 실행)
// - 파일 위치(리얼픽 메인 / 스토어핏)가 바뀌지 않았는지
// - 데이터 파일이 제대로 된 JSON인지
// - 리얼픽 주요 화면과 스토어핏 업종 12가지가 오류 없이 열리는지, 주거 배치에 문 없는 방이 없는지
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const fails = [];
const ok = (cond, msg) => { console.log(`${cond ? "✓" : "✗"} ${msg}`); if (!cond) fails.push(msg); };
const ROOT = process.cwd();
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  try { const b = await readFile(join(ROOT, p)); res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(8765);
const BASE = "http://localhost:8765";

// 1) 파일 위치
const rootHtml = await readFile("index.html", "utf8"), spaceHtml = await readFile("space/index.html", "utf8");
ok(/<title>리얼픽 부동산/.test(rootHtml), "맨 바깥 index.html = 리얼픽 메인");
ok(/<title>리얼픽 스토어핏/.test(spaceHtml), "space/index.html = 스토어핏");

// 2) 데이터 파일
for (const f of ["auctions.json", "auction-rounds.json", "market.json", "housing.json", "deals.json", "rates.json", "notices.json", "insight.json"]) {
  try { const j = JSON.parse(await readFile(f, "utf8")); ok(true, `${f} 읽기`); if (f === "auctions.json") ok((j.items || []).length > 1000, `공매 물건 ${j.items?.length}건 (1,000건 이상)`); }
  catch (e) { ok(false, `${f} 읽기 실패: ${e.message}`); }
}

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
async function page(url, w = 1280, h = 900) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const pg = await ctx.newPage(), errs = [];
  pg.on("pageerror", e => errs.push(String(e.message || e)));
  await pg.route("**/*", async r => {
    const u = r.request().url();
    if (process.env.THREE_DIR && u.includes("three@0.128.0/")) { try { return r.fulfill({ body: await readFile(join(process.env.THREE_DIR, u.split("three@0.128.0/")[1])), contentType: "text/javascript" }); } catch { return r.abort(); } }
    if (process.env.THREE_DIR && /cdn\.jsdelivr\.net/.test(u)) return r.abort();   // 로컬 시험: 바깥 CDN 대신
    return /localhost|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u) ? r.continue() : r.abort();
  });
  await pg.goto(url, { waitUntil: "load" }); return { pg, errs, ctx };
}

// 3) 리얼픽 주요 화면
{
  const { pg, errs, ctx } = await page(BASE + "/#home");
  await pg.waitForTimeout(4000);
  const firstId = await pg.evaluate(async () => { const j = await (await fetch("auctions.json")).json(); return j.items[0].id; });
  for (const r of ["#home", "#auctions", "#market", "#community", `#auc-${firstId}`]) {
    await pg.evaluate(h => { location.hash = h }, r); await pg.waitForTimeout(2500);
    const txt = await pg.evaluate(() => document.body.innerText.length);
    ok(txt > 200, `리얼픽 ${r} 화면 내용 표시`);
  }
  await pg.goto(BASE + "/?app=1#home"); await pg.waitForTimeout(3000);
  ok(await pg.evaluate(() => document.documentElement.classList.contains("app-ui")), "리얼픽 앱 화면(?app=1) 전환");
  ok(errs.length === 0, `리얼픽 화면 오류 없음${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}

// 3-2) 법원경매 서버 검색(court_search·court_map): 물건 수와 응답 (네트워크가 막힌 곳에서는 건너뜀)
{
  const cfg = await readFile("config.js", "utf8"), U = cfg.match(/supabaseUrl:\s*"([^"]+)"/)?.[1], K = cfg.match(/supabaseAnonKey:\s*"([^"]+)"/)?.[1];
  const rpc = async (fn, body) => { const r = await fetch(`${U}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: K, Authorization: "Bearer " + K }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(fn + " " + r.status); return r.json(); };
  let net = true; try { await fetch(U + "/rest/v1/", { method: "HEAD" }); } catch { net = false; }
  if (!net) console.log("· 서버 검색 확인 건너뜀 (이 환경에서 Supabase 연결 불가)");
  else {
    try { const ms = []; let j; for (const q of [{}, {}, { sort: "disc" }, { words: ["수성구"] }]) { const t0 = Date.now(); j = await rpc("court_search", { p: { limit: 24, group: true, ...q } }); ms.push(Date.now() - t0); }
      const j0 = await rpc("court_search", { p: { limit: 24, group: true } }); ok(j0 && j0.total > 1000 && j0.items?.length === 24, `서버 검색 법원경매 ${j0?.total}건 · 응답 ${ms.join(" / ")}ms`); }
    catch (e) { ok(false, "서버 검색(court_search) 응답: " + e.message); }
    try { const j = await rpc("court_map", { p: { lv: 13 } }); ok(j && j.total > 1000 && (j.sido || []).length > 5, `서버 지도 시·도 묶음 ${(j?.sido || []).length}개`); }
    catch (e) { ok(false, "서버 지도(court_map) 응답: " + e.message); }
  }
}

// 4) 스토어핏: 업종 12가지 + 주거 배치 문 점검
{
  const { pg, errs, ctx } = await page(BASE + "/space/?area=90&c=cafe&debug=1", 1400, 900);
  await pg.waitForFunction(() => window.__sf, null, { timeout: 60000 }).catch(() => {});
  const started = await pg.evaluate(() => !!window.__sf);
  ok(started, "스토어핏 3D 화면 시작");
  if (started) {
  const res = await pg.evaluate(() => {
    const f = window.__sf, S = f.S, out = {};
    for (const c of ["bbq", "pizza", "cafe", "office", "salon", "conv", "study", "holdem", "nail", "academy", "pub", "pilates", "apt", "house"]) {
      S.concept = c; S.design = null; S.dWalls = []; S.uWalls = []; S.uRooms = []; S.cut = [];
      try { f.refresh(); out[c] = f.furnG.children.length; } catch (e) { out[c] = "오류: " + e.message; }
    }
    // 주거: 크기·입구를 바꿔가며 문 없는 방 / 못 들어가는 방 확인
    const inR = (r, x, z) => x > r.x0 + .001 && x < r.x1 - .001 && z > r.z0 + .001 && z < r.z1 - .001;
    let n = 0, bad = [];
    for (const c of ["apt", "house"]) for (const W of [8, 11, 14]) for (const D of [7, 9, 11]) for (const door of ["bottom", "left"]) {
      S.concept = c; S.W = W; S.D = D; S.door = door; S.off = (door === "bottom" ? W : D) / 2; S.design = null;
      try { f.refresh() } catch (e) { bad.push(`${c} ${W}x${D} 오류`); continue }
      const rs = S.res?.rooms || []; n++;
      for (const r of rs) if (r.closed && !r.door) bad.push(`${c} ${W}x${D} ${door}: ${r.n} 문 없음`);
    }
    return { out, n, bad };
  });
  for (const [c, v] of Object.entries(res.out)) ok(typeof v === "number" && v > 0, `스토어핏 ${c} 자동 배치 (가구 ${v}개)`);
  ok(res.bad.length === 0, `주거 배치 ${res.n}가지 모두 문 있음${res.bad.length ? ": " + res.bad.slice(0, 3).join(" | ") : ""}`);
  }
  ok(errs.length === 0, `스토어핏 화면 오류 없음${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}

await browser.close(); server.close();
console.log(fails.length ? `\n문제 ${fails.length}건` : "\n모두 정상");
process.exit(fails.length ? 1 : 0);
