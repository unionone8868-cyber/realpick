// 진단: 해외(GitHub) 서버에서 브이월드·R-ONE을 직접 부를 때와 서울 중계를 거칠 때 결과 비교 (키는 출력하지 않음)
import fs from "fs";
const PROXY = process.env.KR_PROXY || "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/kr-proxy";
const items = JSON.parse(fs.readFileSync("auctions.json", "utf8")).items;
const pnu = items.find(i => i.cat === "land" && /^\d{19}$/.test(String(i.pnu || "")))?.pnu;
const vw = `https://api.vworld.kr/ned/data/getIndvdLandPriceAttr?key=${encodeURIComponent(process.env.VWORLD_KEY || "")}&domain=${encodeURIComponent(process.env.VWORLD_DOMAIN || "unionone8868-cyber.github.io")}&pnu=${pnu}&stdrYear=2025&format=json&numOfRows=10&pageNo=1`;
const reb = `https://www.reb.or.kr/r-one/openapi/SttsApiTblData.do?${new URLSearchParams({ KEY: process.env.REB_KEY || "", Type: "json", pIndex: "1", pSize: "5", STATBL_ID: "A_2024_00903", DTACYCLE_CD: "MM", ITM_ID: "100001", START_WRTTIME: "202501", END_WRTTIME: "202512" })}`;
async function t(name, url) {
  const t0 = Date.now();
  try { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); const b = (await r.text()).replace(/\s+/g, " ").slice(0, 220); console.log(`${name}: HTTP ${r.status} ${Date.now() - t0}ms | ${b}`); }
  catch (e) { console.log(`${name}: 실패 ${Date.now() - t0}ms | ${e.message} ${e.cause?.code || e.cause?.message || ""}`); }
}
await t("브이월드 직접", vw);
await t("브이월드 서울경유", `${PROXY}?u=${encodeURIComponent(vw)}`);
await t("R-ONE 지가변동률 직접", reb);
await t("R-ONE 지가변동률 서울경유", `${PROXY}?u=${encodeURIComponent(reb)}`);
