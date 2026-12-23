// 시험용(수동 실행): 실거래가 캐시(rtms-cache.json)로 시군구·종류별 월별 ㎡당 가격 중간값을 만든다 → 감정 이후 집값 변동 반영 시험에 씀
// 결과는 저장소에 넣지 않고 실행 결과물(artifact)로만 올린다
import fs from "fs";
import { readFile } from "fs/promises";
import { courtToItems, courtLawd } from "./auctions.mjs";
const cache = JSON.parse(fs.readFileSync("rtms-cache.json", "utf8"));
const sgg = JSON.parse(await readFile(new URL("./sgg-codes.json", import.meta.url), "utf8"));
const med = (a) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const band = (a) => (a < 60 ? "s" : a < 85 ? "m" : "l");
const idx = {};
for (const [ck, e] of Object.entries(cache.entries || {})) {
  const [cat, cd, ym] = ck.split(":");
  if (!["apt", "offi", "rh"].includes(cat) || !e?.rows) continue;
  const g = {};
  for (const d of e.rows) { const pm = d[2] / d[1]; if (!(pm > 0)) continue; (g["*"] ||= []).push(pm); if (cat === "apt") (g[band(d[1])] ||= []).push(pm); }
  for (const [b, a] of Object.entries(g)) ((idx[`${cat}:${cd}:${b}`] ||= {})[ym] = [Math.round(med(a) * 10) / 10, a.length]);
}
const map = {};
for (const f of ["court-auctions.json", "court-plan.json"]) {
  try { for (const it of courtToItems(JSON.parse(fs.readFileSync(f, "utf8")))) { const c = courtLawd(it, sgg); if (c) map[`${it.sido}|${it.sgg}`] = c; } } catch (e) { console.log(f, e.message); }
}
fs.writeFileSync("trend.json", JSON.stringify({ idx, map }));
console.log("시군구·종류", Object.keys(idx).length, "지역 열쇠", Object.keys(map).length, "캐시", Object.keys(cache.entries || {}).length);
// 결과물 내려받기가 막힌 환경용: 압축해서 로그에 찍는다
const z = (await import("zlib")).gzipSync(fs.readFileSync("trend.json")).toString("base64");
for (let i = 0; i < z.length; i += 8000) console.log("TRENDB64 " + z.slice(i, i + 8000));
