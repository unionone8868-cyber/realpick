// 코드 검사 설정 (npx eslint js)
// 화면 코드(js/*.js)는 index.html에서 차례로 읽는 '전역 스크립트'라, 한 파일에서 만든 이름을 다른 파일에서 쓴다.
// → 모든 파일의 맨 바깥 선언 이름을 모아 전역 이름으로 알려 준다 (없는 이름을 쓰면 no-undef 로 잡힘)
import js from "@eslint/js";
import globals from "globals";
import * as espree from "espree";
import { readdirSync, readFileSync } from "node:fs";

const shared = {};
for (const f of readdirSync("js").filter((f) => /^\d\d-.*\.js$/.test(f))) {
  const ast = espree.parse(readFileSync(`js/${f}`, "utf8"), { ecmaVersion: "latest", sourceType: "script" });
  const add = (p) => {
    if (!p) return;
    if (p.type === "Identifier") shared[p.name] = "writable";
    else if (p.type === "ObjectPattern") p.properties.forEach((q) => add(q.value || q.argument));
    else if (p.type === "ArrayPattern") p.elements.forEach(add);
    else if (p.type === "AssignmentPattern") add(p.left);
    else if (p.type === "RestElement") add(p.argument);
  };
  for (const n of ast.body) {
    if (n.type === "FunctionDeclaration" || n.type === "ClassDeclaration") add(n.id);
    else if (n.type === "VariableDeclaration") n.declarations.forEach((d) => add(d.id));
  }
}
// 바깥 라이브러리·index.html 안 스크립트가 만드는 이름
const outside = {
  supabase: "readonly",
  Sentry: "readonly",
  gtag: "readonly",
  kakao: "readonly",
  REALPICK_CONFIG: "readonly",
  dataLayer: "readonly",
};

export default [
  { ignores: ["node_modules/**", "space/**", "sw.js", "config.js", "js/app.min.js"] },
  js.configs.recommended,
  {
    files: ["js/**/*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "script", globals: { ...globals.browser, ...shared, ...outside } },
    rules: {
      "no-unused-vars": "off", // 다른 파일에서 쓰는 함수가 많아 끔
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-redeclare": ["error", { builtinGlobals: false }],
      "no-useless-escape": "off",
      "no-control-regex": "off",
      "no-cond-assign": ["error", "except-parens"],
      "no-misleading-character-class": "off",
      "no-prototype-builtins": "off",
    },
  },
  {
    // 데이터 수집·갱신 스크립트와 시험 코드 (node로 실행)
    files: ["scripts/**/*.mjs", "tests/**/*.mjs", "*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node, ...globals.browser } }, // page.evaluate 안은 브라우저에서 실행
    rules: {
      "no-unused-vars": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-useless-escape": "off",
      "no-control-regex": "off",
      "no-cond-assign": ["error", "except-parens"],
    },
  },
];
