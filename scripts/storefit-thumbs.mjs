// 스토어핏 카드 그림(space/th/*.webp) 만들기: 가구를 새로 넣거나 모양을 바꾼 뒤 한 번 돌린다.  node scripts/storefit-thumbs.mjs
// 로컬 서버(저장소 맨 위에서 python3 -m http.server 8820)가 떠 있어야 함. NM=three가 든 node_modules 경로(인터넷이 막힌 곳에서만)
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
const NM = process.env.NM;
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 500, height: 400 } });
await p.route("**/*", (r) => {
  const u = r.request().url();
  const m = NM && u.match(/npm\/three@0\.128\.0\/(.*)$/);
  if (m) return r.fulfill({ path: `${NM}/three/${m[1]}`, contentType: "application/javascript" });
  return /\/th\//.test(u) || (NM && !/localhost/.test(u)) ? r.abort() : r.continue();
});
await p.goto("http://localhost:8820/space/?debug=1&c=cafe&area=90", { waitUntil: "load" });
await p.waitForFunction(() => window.__sf);
await mkdir("space/th", { recursive: true });
const ks = await p.evaluate(() => [...new Set([...Object.keys(window.__sf.CAT), ...Object.values(window.__sf.CTH)])]);
const draw = (ks) =>
  p.evaluate((ks) => {
    const { TH, thDraw } = window.__sf,
      out = {};
    for (const k of ks) {
      delete TH.c[k];
      try {
        thDraw(k);
        out[k] = TH.r.domElement.toDataURL("image/webp", 0.85);
      } catch (e) {
        out[k] = null;
      }
    }
    return out;
  }, ks);
await draw(ks); // 첫 번째는 모델·재질을 불러오게 하는 용도
await p.waitForTimeout(12000);
const out = await draw(ks);
let n = 0;
for (const [k, u] of Object.entries(out))
  if (u) {
    await writeFile(`space/th/${k.replace("_", "b-")}.webp`, Buffer.from(u.split(",")[1], "base64"));
    n++;
  } else console.log("실패", k);
console.log(`${n}장 저장`);
await b.close();
