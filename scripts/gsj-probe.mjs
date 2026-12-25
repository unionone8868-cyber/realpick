// 시험용(수동): 공동주택가격·개별주택가격 응답 모양 확인 → vworld-probe 서버 함수(서울 리전, GitHub 서명 토큰으로만 호출)
import { readFile } from "node:fs/promises";
import { lotAddress } from "./court-gsj.mjs";
const c = JSON.parse(await readFile(new URL("../court-list.json", import.meta.url), "utf8"));
const K = (process.env.KAKAO_REST_KEY || "").trim(), y = new Date().getFullYear();
async function pnu(q) {
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?size=1&query=${encodeURIComponent(q)}`, { headers: { Authorization: `KakaoAK ${K}` } });
  const d = (await r.json()).documents?.[0]?.address;
  return d?.b_code ? d.b_code + (d.mountain_yn === "Y" ? "2" : "1") + String(d.main_address_no || 0).padStart(4, "0") + String(d.sub_address_no || 0).padStart(4, "0") : null;
}
const apt = [], house = [];
for (const it of [...c.items.filter((i) => i.cat === "apt").slice(0, 2), ...c.items.filter((i) => i.cat === "rh").slice(0, 2)]) {
  const p = await pnu(lotAddress(it.title)); if (!p) continue;
  const dong = (it.title.match(/(\S+)동\s+(?:\d+층|제?\d+층)/) || [])[1] || "", ho = (it.title.match(/(\d+)호/) || [])[1] || "";
  console.log(it.cat, it.title, "→", p, "동", dong, "호", ho);
  apt.push({ qs: [`pnu=${p}&stdrYear=${y}`, `pnu=${p}&stdrYear=${y}&dongNm=${encodeURIComponent(dong)}&hoNm=${encodeURIComponent(ho)}`, `pnu=${p}&stdrYear=${y - 1}&hoNm=${encodeURIComponent(ho)}`] });
}
for (const it of c.items.filter((i) => i.cat === "sh").slice(0, 3)) { const p = await pnu(lotAddress(it.title)); if (p) { console.log("sh", it.title, "→", p); house.push(`pnu=${p}&stdrYear=${y}`, `pnu=${p}&stdrYear=${y - 1}`); } }
const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const tok = (await (await fetch(u + "&audience=realpick-land-price", { headers: { Authorization: "Bearer " + t } })).json()).value;
const r = await fetch("https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/vworld-probe", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, "x-region": "ap-northeast-2" }, body: JSON.stringify({ apt, house }) });
console.log("HTTP", r.status);
for (const x of await r.json()) console.log(JSON.stringify(x));
