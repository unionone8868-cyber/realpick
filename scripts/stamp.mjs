// index.html이 읽는 css/js 파일 주소 뒤에 내용 지문(?v=…)을 붙인다.
// 파일을 고치면 주소가 바뀌어, 이용자 브라우저·서비스워커가 예전 파일을 쓰는 일이 없다.
// 사용: node scripts/stamp.mjs        (고쳐서 저장)
//       node scripts/stamp.mjs --check (지문이 맞는지만 확인, 틀리면 실패 → 자동 점검에서 사용)
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const html = await readFile("index.html", "utf8");
let out = html;
const re = /(<(?:script|link)[^>]+(?:src|href)=")((?:js|css)\/[\w.-]+\.(?:js|css))\?v=([\w]+)(")/g;
const bad = [];
for (const m of html.matchAll(re)) {
  const h = createHash("sha1").update(await readFile(m[2])).digest("hex").slice(0, 10);
  if (h !== m[3]) bad.push(m[2]);
  out = out.replace(m[0], `${m[1]}${m[2]}?v=${h}${m[4]}`);
}
if (process.argv.includes("--check")) {
  if (bad.length) { console.error("index.html의 파일 지문이 맞지 않음:", bad.join(", "), "→ node scripts/stamp.mjs 실행 필요"); process.exit(1); }
  console.log("파일 지문 정상");
} else { if (out !== html) await writeFile("index.html", out); console.log(bad.length ? "지문 갱신: " + bad.join(", ") : "바뀐 파일 없음"); }
