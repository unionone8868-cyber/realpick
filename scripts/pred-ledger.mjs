// 예상 낙찰가 기록부 (정확도 광고의 근거 자료)
// - 매일 데이터 갱신 뒤, 사이트가 그날 보여준 예상 낙찰가(court-snap.json)를 매각기일 '전'에 고정해 남긴다.
// - 매각기일이 지난 항목은 예상가를 절대 바꾸지 않는다. 낙찰 결과(court-results.json)만 나중에 붙인다.
// - 파일: pred-ledger/YYYY-MM.json (매각기일이 속한 달), 바뀔 때마다 log.txt에 SHA-256을 한 줄씩 덧붙인다.
//   git 커밋 시각 + 해시 기록으로 "결과가 나오기 전에 이 값이었다"를 다시 확인할 수 있다.
// 항목 형식: "물건ID|매각기일": [처음 기록일, 처음 예상가, 마지막 기록일, 마지막 예상가, 최저가, 결과(1 낙찰/0 유찰/null), 낙찰가]
//   금액 단위: 만 원 · 처음 기록일이 "snap"이면 기록부 시작 전(court-snap.json 기록)에서 옮겨 온 값
import { readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = new URL("../", import.meta.url);
const rd = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, root), "utf8")); } catch { return d; } };
const kst = new Date(Date.now() + 9 * 3600e3).toISOString(), today = kst.slice(0, 10);
const snap = (await rd("court-snap.json", { ids: {} })).ids || {};
const res = (await rd("court-results.json", { rows: [] })).rows || [];
const resBy = new Map(res.map((r) => [r[0] + "|" + r[1], r]));
const dir = new URL("pred-ledger/", root);
await mkdir(dir, { recursive: true });
const books = {}, dirty = new Set();
const book = async (m) => (books[m] ||= await rd(`pred-ledger/${m}.json`, { fields: ["first", "firstPred", "last", "lastPred", "minp", "won", "amt"], items: {} }));
let added = 0, updated = 0, scored = 0;
for (const [id, s] of Object.entries(snap)) {
  if (!Array.isArray(s) || !s[5] || !/^\d{6}$/.test(s[0])) continue;
  const date = `20${s[0].slice(0, 2)}-${s[0].slice(2, 4)}-${s[0].slice(4)}`, m = date.slice(0, 7), key = id + "|" + date;
  const b = await book(m), e = b.items[key];
  if (!e) {
    // 매각기일 당일 아침(입찰 전) 기록까지 인정. 이미 지난 매각기일은 기록부 시작 전 값으로 표시
    b.items[key] = date >= today ? [today, s[5], today, s[5], s[1], null, null] : ["snap", s[5], "snap", s[5], s[1], null, null];
    added++; dirty.add(m);
  } else if (date >= today && e[0] !== "snap" && (e[2] !== today || e[3] !== s[5])) {
    if (e[3] !== s[5]) { e[3] = s[5]; updated++; }
    e[2] = today; dirty.add(m);
  }
}
// 결과 붙이기: 기록부의 모든 달에서 아직 결과가 없는 항목
const months = new Set([...Object.keys(books), ...res.map((r) => r[1].slice(0, 7))]);
for (const m of months) {
  const b = await book(m);
  for (const [key, e] of Object.entries(b.items)) {
    if (e[5] != null) continue;
    const r = resBy.get(key); if (!r) continue;
    e[5] = r[2] ? 1 : 0; e[6] = r[2] ? Math.round(r[3] / 1e4) : null; scored++; dirty.add(m);
  }
}
for (const m of [...dirty].sort()) {
  const b = books[m]; b.updatedAt = kst.slice(0, 19) + "+09:00";
  b.note = "매각기일 전에 리얼픽이 보여준 예상 낙찰가 기록. 지난 매각기일의 예상가는 바꾸지 않음. 금액 단위 만 원. first=snap은 기록부 시작 전 court-snap.json에서 옮긴 값";
  const txt = JSON.stringify(b);
  await writeFile(new URL(`${m}.json`, dir), txt);
  const n = Object.keys(b.items).length;
  await appendFile(new URL("log.txt", dir), `${b.updatedAt} ${m}.json sha256=${createHash("sha256").update(txt).digest("hex")} items=${n}\n`);
}
console.log(`예상가 기록부: 새 항목 ${added} · 예상가 변경 ${updated} · 결과 붙임 ${scored} · 바뀐 파일 ${[...dirty].join(", ") || "없음"}`);
