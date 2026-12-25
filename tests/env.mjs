// 시험 환경: 화면 코드(js/00~11)를 jsdom 창에 순서대로 읽어 전역 함수(TAX, calcRun, aucAnalyze, winRatio …)를 꺼내 쓴다.
// 바깥 서버(Supabase·카카오 등)는 부르지 않고, 데이터 파일은 저장소에서 읽는다.
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";
import { FILES } from "../scripts/build.mjs";

export async function loadApp({ market } = {}) {
  const html = (await readFile("index.html", "utf8")).replace(/<script[\s\S]*?<\/script>/g, "");
  const dom = new JSDOM(html, { url: "http://localhost/?srv=0#home", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.REALPICK_CONFIG = { supabaseUrl: "", supabaseAnonKey: "" };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.scrollTo = () => {};
  w.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  w.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  w.requestIdleCallback = (f) => setTimeout(f, 0);
  w.fetch = async (u) => {
    const url = new URL(String(u), "http://localhost/");
    if (url.host !== "localhost") throw new Error("외부 요청 막음: " + url.host);
    const p = decodeURIComponent(url.pathname.replace(/^\//, ""));
    try {
      const b = await readFile(p);
      return new w.Response(b, { status: 200 });
    } catch {
      return new w.Response("", { status: 404 });
    }
  };
  const errors = [];
  w.addEventListener("error", (e) => errors.push(e.message));
  // 파일 12개를 하나로 이어 한 번에 실행한다 (따로 eval 하면 const/let 이 파일마다 갇혀 서로 못 봄).
  // 끝에 꺼내기 함수(__get)를 같은 범위 안에 만들어, 시험에서 TAX·calcRun 같은 맨 바깥 이름을 읽는다.
  let code = "";
  for (const f of FILES) code += `\n/* ==== js/${f}.js ==== */\n` + (await readFile(`js/${f}.js`, "utf8"));
  try {
    w.eval(code + "\n;window.__get = (n) => eval(n);");
  } catch (e) {
    errors.push(e.message);
  }
  const g = (name) => w.__get(name);
  if (market) {
    const m = g("MKT");
    m.data = market;
    m.loaded = true;
  }
  return { w, g, errors };
}
