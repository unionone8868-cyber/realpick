// S등급 후보 세기 (수동): node scripts/s-count.mjs 물건.json  — 물건.json = 서버 court_items의 d 배열(명세서 rt 있는 매각 전 물건)
// 결과: 전체 건수, 등급별 건수, S 후보(sOk) 수, A인데 S가 아닌 이유별 건수
import { readFile } from "node:fs/promises";
import { loadApp } from "../tests/env.mjs";
process.chdir(new URL("..", import.meta.url).pathname);
const market = JSON.parse(await readFile("tests/fixtures/market.json", "utf8"));
const { g, w } = await loadApp({ market });
const items = JSON.parse(await readFile(process.argv[2], "utf8"));
const an = g("aucAnalyze");
const cnt = { A: 0, S: 0, B: 0, other: 0 },
  why = {};
for (const it of items) {
  it.src = "court";
  try {
    const a = an(it);
    if (a.sOk) cnt.S++;
    if (a.grade === "A") cnt.A++;
    else if (a.grade === "B") cnt.B++;
    else cnt.other++;
    if (a.grade === "A" && !a.sOk) {
      const k = [
        a.score < 92 && "점수<92",
        a.rights.level !== "low" && "권리:" + a.rights.level,
        (g("specialTags")(it) || []).length && "특수",
        (a.c?.mix || a.c?.low) && "표본",
        !(a.sim && a.sim.roi >= 20) && "수익<20",
      ]
        .filter(Boolean)
        .join(",");
      why[k] = (why[k] || 0) + 1;
    }
  } catch (e) {
    cnt.err = (cnt.err || 0) + 1;
  }
}
console.log(items.length, cnt, why);
w.close();
process.exit(0);
