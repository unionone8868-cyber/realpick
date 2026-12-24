// 시험용(수동): 법원경매 물건 주소 → 카카오로 필지번호(PNU) 만들기 → 공시지가 조회가 되는 곳 확인 (키·응답 원문은 출력하지 않음)
import { readFile } from "node:fs/promises";
const c = JSON.parse(await readFile(new URL("../court-list.json", import.meta.url), "utf8"));
const lot = (t) => { const s = String(t || "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim(); const m = s.match(/^(.+?(?:동|리|가|읍|면)\d*\s+(?:산\s*)?\d+(?:-\d+)?)(?=\s|,|외|번지|$)/); return m ? m[1] : null; };
const pick = [...c.items.filter((i) => i.cat === "land").slice(0, 3), ...c.items.filter((i) => i.cat === "apt").slice(0, 3)];
const K = (process.env.KAKAO_REST_KEY || "").trim(), D = (process.env.DATA_GO_KR_KEY || "").trim(), V = (process.env.VWORLD_KEY || "").trim();
const y = new Date().getFullYear();
for (const it of pick) {
  const q = lot(it.title); let pnu = null, note = "";
  try {
    const r = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?size=1&query=${encodeURIComponent(q)}`, { headers: { Authorization: `KakaoAK ${K}` } });
    const d = (await r.json()).documents?.[0]?.address; note = `kakao ${r.status}`;
    if (d?.b_code) pnu = d.b_code + (d.mountain_yn === "Y" ? "2" : "1") + String(d.main_address_no || 0).padStart(4, "0") + String(d.sub_address_no || 0).padStart(4, "0");
  } catch (e) { note = "kakao 실패 " + e.message; }
  let a = "", b = "";
  if (pnu) {
    for (const yy of [y, y - 1]) {
      try { const r = await fetch(`https://apis.data.go.kr/1611000/nsdi/IndvdLandPriceService/attr/getIndvdLandPriceAttr?serviceKey=${encodeURIComponent(D)}&pnu=${pnu}&stdrYear=${yy}&format=json&numOfRows=5&pageNo=1`); const t = await r.text(); let p = null; try { const j = JSON.parse(t); p = j?.indvdLandPrices?.field?.[0]?.pblntfPclnd || null } catch {} a += ` ${yy}:${r.status}${p ? " ㎡당" + p : " " + t.replace(/\s+/g, " ").slice(0, 80)}`; } catch (e) { a += ` ${yy}:실패 ${e.message}`; }
    }
    try { const r = await fetch(`https://api.vworld.kr/ned/data/getIndvdLandPriceAttr?key=${encodeURIComponent(V)}&domain=unionone8868-cyber.github.io&pnu=${pnu}&stdrYear=${y - 1}&format=json&numOfRows=5&pageNo=1`); b = `${r.status}`; } catch (e) { b = "실패 " + (e.cause?.code || e.message); }
  }
  console.log(`[${it.cat}] ${q} → PNU ${pnu || "-"} (${note}) | 공공데이터포털:${a || " -"} | 브이월드: ${b || "-"}`);
}
