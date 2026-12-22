// 권리 표시(매각물건명세서 기호) × 낙찰 결과 묶어 보기 — 예상 낙찰가 계산식 시험용 (수동 실행)
// - 공개 보관함의 rights-0~9.json(있음/없음 기호만, 이름·원문 없음)과 court-results.json(낙찰 결과)을 물건번호로 맞춰
//   "R 물건번호 매각기일 기호들" 줄로 로그에 찍는다. 저장소에는 아무것도 남기지 않는다.
import { readFile } from "node:fs/promises";
const PUB = "https://yyfpkwxqgmwqslsdbilf.supabase.co/storage/v1/object/public/court-photos/";
const ids = {};
for (const f of ["rights.json", ...Array.from({ length: 10 }, (_, d) => `rights-${d}.json`)]) {
  try { const r = await fetch(PUB + f); if (r.ok) Object.assign(ids, (await r.json()).ids || {}); } catch { }
}
const cr = JSON.parse(await readFile(new URL("../court-results.json", import.meta.url), "utf8")).rows;
let n = 0;
for (const r of cr) { const v = ids[r[0]]; if (!v) continue; console.log("R", r[0], r[1], JSON.stringify(v)); n++; }
console.log("권리 표시", Object.keys(ids).length, "건 · 결과와 맞은 줄", n);
