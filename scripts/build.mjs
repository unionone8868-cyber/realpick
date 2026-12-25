// 화면 코드 묶기: js/00-core.js … js/11-pwa.js (전역 스크립트, 아래 FILES 순서)를 순서대로 각각 압축해 js/app.min.js 하나로 묶는다.
// - 파일끼리 함수·변수를 그대로 나눠 쓰는 구조라 모듈로 바꾸지 않고, 맨 바깥 이름은 그대로 둔 채 압축한다 (esbuild transform, 스크립트 모드)
// - js/app.min.js.map: 파일별 구간(index map)으로 원래 파일·줄을 찾을 수 있다 (오류 감시·개발자 도구용)
// 사용: node scripts/build.mjs          (묶어서 저장)
//       node scripts/build.mjs --check  (저장된 묶음이 원본과 맞는지만 확인 → 자동 점검)
// 고친 뒤에는 node scripts/stamp.mjs 를 실행하면 묶기와 지문 갱신이 함께 된다.
import { transform } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";

export const FILES = ["00-core", "01-listings", "02-auctions", "02-detail", "02-rank", "03-tax", "03-report", "03-court", "04-analyzer", "05-market", "06-member", "07-admin", "08-community", "09-map", "10-router", "10-chat", "10-start", "11-pwa"];
export const OUT = "js/app.min.js";

export async function build() {
  const parts = [], sections = [];
  let line = 0;
  for (const f of FILES) {
    const src = await readFile(`js/${f}.js`, "utf8");
    const r = await transform(src, { loader: "js", minify: true, target: "es2020", charset: "utf8", sourcemap: "external", sourcefile: `js/${f}.js`, sourcesContent: true, legalComments: "none" });
    const code = r.code.replace(/\n+$/, "");
    sections.push({ offset: { line, column: 0 }, map: JSON.parse(r.map) });
    parts.push(code);
    line += code.split("\n").length;
  }
  const code = `${parts.join("\n")}\n//# sourceMappingURL=app.min.js.map\n`;
  const map = JSON.stringify({ version: 3, file: "app.min.js", sections });
  return { code, map };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { code, map } = await build();
  if (process.argv.includes("--check")) {
    const cur = await readFile(OUT, "utf8").catch(() => "");
    if (cur !== code) { console.error(`${OUT}이(가) 원본(js/*.js)과 다름 → node scripts/stamp.mjs 실행 필요`); process.exit(1); }
    console.log("묶음 정상");
  } else {
    await writeFile(OUT, code); await writeFile(`${OUT}.map`, map);
    console.log(`묶음 저장: ${OUT} ${(code.length / 1024).toFixed(0)}KB`);
  }
}
