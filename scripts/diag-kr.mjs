// 진단: 공시지가·지가변동률 API를 어디서 어떻게 부르면 되는지 확인 (키는 출력하지 않음)
const PROXY = process.env.KR_PROXY || "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/kr-proxy";
const pnu = "4888025023100100023";
const vw = (host) => `https://${host}/ned/data/getIndvdLandPriceAttr?key=${encodeURIComponent(process.env.VWORLD_KEY || "")}&domain=${encodeURIComponent("unionone8868-cyber.github.io")}&pnu=${pnu}&stdrYear=2025&format=json&numOfRows=10&pageNo=1`;
const dg = (path) => `https://apis.data.go.kr/1611000/nsdi/IndvdLandPriceService/attr/getIndvdLandPriceAttr?serviceKey=${encodeURIComponent(process.env.DATA_GO_KR_KEY || "")}&pnu=${pnu}&stdrYear=2025&format=json&numOfRows=10&pageNo=1`;
async function t(name, url, opt = {}) {
  const t0 = Date.now();
  try { const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...opt }); const b = (await r.text()).replace(/\s+/g, " ").slice(0, 260); console.log(`${name}: HTTP ${r.status} ${Date.now() - t0}ms | ${b}`); }
  catch (e) { console.log(`${name}: 실패 ${Date.now() - t0}ms | ${e.message} ${e.cause?.code || e.cause?.message || ""}`); }
}
await t("브이월드 직접", vw("api.vworld.kr"));
await t("브이월드 직접(브라우저 헤더)", vw("api.vworld.kr"), { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://unionone8868-cyber.github.io/" } });
await t("브이월드 http", vw("api.vworld.kr").replace("https://", "http://"));
await t("브이월드 서울경유", `${PROXY}?u=${encodeURIComponent(vw("api.vworld.kr"))}`);
await t("공공데이터포털 개별공시지가", dg());
// R-ONE: 한 달치에 지역이 몇 개인지
const reb = `https://www.reb.or.kr/r-one/openapi/SttsApiTblData.do?${new URLSearchParams({ KEY: process.env.REB_KEY || "", Type: "json", pIndex: "1", pSize: "1000", STATBL_ID: "A_2024_00903", DTACYCLE_CD: "MM", ITM_ID: "100001", START_WRTTIME: "202510", END_WRTTIME: "202510" })}`;
try {
  const j = await (await fetch(reb)).json(); const head = j.SttsApiTblData?.[0]?.head; const rows = j.SttsApiTblData?.[1]?.row || [];
  const dep = {}; for (const r of rows) { const d = String(r.CLS_FULLNM || "").split(">").length; dep[d] = (dep[d] || 0) + 1; }
  console.log("R-ONE 2025-10 한 달 행 수:", head?.[0]?.list_total_count, "깊이별:", JSON.stringify(dep), "항목:", [...new Set(rows.map(r => r.ITM_NM))].slice(0, 5).join(","), "예:", rows.slice(0, 3).map(r => r.CLS_FULLNM + "=" + r.DTA_VAL).join(" / "));
} catch (e) { console.log("R-ONE 실패", e.message); }
