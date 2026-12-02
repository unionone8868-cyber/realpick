// 진단: 공시지가·지가변동률 (키는 출력하지 않음)
import fs from "fs";
import { loadPriceIndex, applyPriceIndex } from "./priceindex.mjs";
const PROXY = "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/kr-proxy";
const key = (process.env.VWORLD_KEY || "").trim();
console.log("VWORLD_KEY 앞뒤 공백:", (process.env.VWORLD_KEY || "") !== key ? "있음" : "없음", "길이", key.length);
const pnu = "4888025023100100023";
const vw = `https://api.vworld.kr/ned/data/getIndvdLandPriceAttr?key=${encodeURIComponent(key)}&domain=${encodeURIComponent("unionone8868-cyber.github.io")}&pnu=${pnu}&stdrYear=2025&format=json&numOfRows=10&pageNo=1`;
async function t(name, url, opt = {}) {
  const t0 = Date.now();
  try { const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...opt }); const b = (await r.text()).replace(/\s+/g, " ").slice(0, 260); console.log(`${name}: HTTP ${r.status} ${Date.now() - t0}ms | ${b}`); }
  catch (e) { console.log(`${name}: 실패 ${Date.now() - t0}ms | ${e.message} ${e.cause?.code || e.cause?.message || ""}`); }
}
await t("브이월드 직접(키 정리)", vw);
await t("브이월드 서울경유(키 정리)", `${PROXY}?u=${encodeURIComponent(vw)}`);
const cache = {};
const items = JSON.parse(fs.readFileSync("auctions.json", "utf8")).items;
const c = await loadPriceIndex(cache, { log: console.log });
applyPriceIndex(items, c, { log: console.log });
const adj = items.filter(i => i.apslAdj && ["land", "nrg", "indu"].includes(i.cat));
console.log("토지·상가 보정된 물건:", adj.length, "예:", adj.slice(0, 3).map(i => i.apslAdjNote).join(" / "));
