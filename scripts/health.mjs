// 리얼픽 상태 점검 (하루 2번): 자동 작업이 제때 돌았는지, 서버 자료가 최신인지, 서버 기능에 오류가 쌓였는지 본다.
// 문제가 있으면 health-report.txt에 적고 1로 끝난다 → 워크플로가 GitHub 이슈(메일 알림)를 연다. 다시 정상이면 이슈를 닫는다.
// - 각 작업은 실패하면 스스로 알림을 열지만, 작업이 아예 안 돌았거나(GitHub 일정 지연·중단) 실패해도 넘어가게 해 둔 단계(서버 반영·기록부)는
//   여기서 "마지막으로 성공한 때"로 잡는다.
// - 서버 기능(Edge Function) 오류 수는 SUPABASE_PAT(Supabase 개인 액세스 토큰, GitHub 비밀 값)이 있을 때만 본다.
import { readFile, writeFile } from "node:fs/promises";
const REPO = process.env.GITHUB_REPOSITORY || "unionone8868-cyber/realpick", GH = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const REF = "yyfpkwxqgmwqslsdbilf", PAT = process.env.SUPABASE_PAT;
const cfg = await readFile(new URL("../config.js", import.meta.url), "utf8");
const pick = (k) => (cfg.match(new RegExp(k + "\\s*:\\s*['\"]([^'\"]+)['\"]")) || [])[1];
const SB = pick("supabaseUrl"), KEY = pick("supabaseAnonKey");
const now = Date.now(), hrs = (t) => (now - Date.parse(t)) / 36e5, h1 = (x) => Math.round(x * 10) / 10;
const kst = (t) => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
const bad = [], good = [];
const check = (ok, okMsg, badMsg) => (ok ? good : bad).push(ok ? okMsg : badMsg);

// 1) 자동 작업: 마지막 성공 시각
const JOBS = [["update-data.yml", "매일 데이터 갱신 (아침)", 30], ["court-results.yml", "낙찰 결과 수집 (저녁)", 30], ["court-blur.yml", "사진 처리 (하루 6번)", 12]];
for (const [f, name, lim] of JOBS) {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${f}/runs?status=success&per_page=1`, { headers: { Authorization: `Bearer ${GH}`, Accept: "application/vnd.github+json" } });
    const t = (await r.json()).workflow_runs?.[0]?.updated_at;
    check(t && hrs(t) <= lim, `${name}: 마지막 성공 ${kst(t)} (${h1(hrs(t))}시간 전)`, `${name}: ${t ? `마지막 성공이 ${h1(hrs(t))}시간 전 (${kst(t)})` : "성공 기록 없음"} — ${lim}시간 안에 성공해야 함`);
  } catch (e) { bad.push(`${name}: 점검 실패 (${e.message})`); }
}
// 1-1) 법원경매 물건: 작업 성공 기록이 아니라 자료 파일 시각으로 본다 (14:07 재시도 자리는 할 일이 없으면 건너뛰고 '성공'으로 끝나서)
try {
  const t = JSON.parse(await readFile(new URL("../court-auctions.json", import.meta.url), "utf8")).updatedAt;
  check(t && hrs(t) <= 30, `법원경매 물건 수집: 자료 ${kst(t)} (${h1(hrs(t))}시간 전)`, `법원경매 물건 수집: 자료가 ${t ? h1(hrs(t)) + "시간 전 (" + kst(t) + ")" : "확인 불가"} — 30시간 안이어야 함`);
} catch (e) { bad.push(`법원경매 물건 수집: 자료 파일을 못 읽음 (${e.message})`); }
// 2) 서버 검색 자료(court_items)가 최신인지 + 검색 응답
try {
  const rpc = (fn, body) => fetch(`${SB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) });
  const info = await (await rpc("court_info", {})).json();
  check(info?.updatedAt && hrs(info.updatedAt) <= 30, `서버 검색 자료: ${kst(info.updatedAt)} 반영 · ${info.count}건`, `서버 검색 자료: 마지막 반영이 ${info?.updatedAt ? h1(hrs(info.updatedAt)) + "시간 전" : "확인 불가"} — 아침 갱신의 '서버 반영' 단계를 확인`);
  const t0 = Date.now(), r = await rpc("court_search", { p: { limit: 24, group: true } }), ms = Date.now() - t0;
  check(r.ok, `서버 검색 응답: ${ms}ms`, `서버 검색 응답 오류: ${r.status} (${ms}ms)`);
} catch (e) { bad.push(`서버 검색 점검 실패: ${e.message}`); }
// 3) 예상 낙찰가 기록부가 매일 쌓이는지
try {
  const last = (await readFile(new URL("../pred-ledger/log.txt", import.meta.url), "utf8")).trim().split("\n").pop().split(" ")[0];
  check(hrs(last) <= 30, `예상가 기록부: 마지막 기록 ${kst(last)}`, `예상가 기록부: 마지막 기록이 ${h1(hrs(last))}시간 전`);
} catch (e) { bad.push(`예상가 기록부: 기록 파일을 못 읽음 (${e.message})`); }
// 4) 사이트 화면
try {
  const r = await fetch("https://unionone8868-cyber.github.io/realpick/", { redirect: "follow" });
  check(r.ok, "사이트 화면: 정상", `사이트 화면: 응답 ${r.status}`);
} catch (e) { bad.push(`사이트 화면: 접속 실패 (${e.message})`); }
// 5) 서버 기능 오류 (지난 24시간, 기능별 5xx 응답 수) — 기능마다 3번 이상이면 알림
if (PAT) {
  try {
    const H = { Authorization: `Bearer ${PAT}` };
    const fns = await (await fetch(`https://api.supabase.com/v1/projects/${REF}/functions`, { headers: H })).json();
    const slug = Object.fromEntries((fns || []).map((f) => [f.id, f.slug]));
    const sql = "select m.function_id as fid, count(*) as n from function_edge_logs cross join unnest(metadata) as m cross join unnest(m.response) as r where r.status_code >= 500 group by fid";
    const q = new URLSearchParams({ sql, iso_timestamp_start: new Date(now - 864e5).toISOString(), iso_timestamp_end: new Date(now).toISOString() });
    const j = await (await fetch(`https://api.supabase.com/v1/projects/${REF}/analytics/endpoints/logs.all?${q}`, { headers: H })).json();
    if (j.error) throw new Error(typeof j.error === "string" ? j.error : JSON.stringify(j.error).slice(0, 200));
    const rows = (j.result || []).map((x) => [slug[x.fid] || x.fid, +x.n]).sort((a, b) => b[1] - a[1]);
    const over = rows.filter(([, n]) => n >= 3);
    check(!over.length, `서버 기능 오류: 지난 24시간 ${rows.length ? rows.map(([s, n]) => `${s} ${n}번`).join(", ") : "없음"}`, `서버 기능 오류가 쌓임 (지난 24시간): ${over.map(([s, n]) => `${s} ${n}번`).join(", ")}`);
  } catch (e) { good.push(`서버 기능 오류: 점검을 못 함 (${e.message}) — 알림은 열지 않음`); }
} else good.push("서버 기능 오류: SUPABASE_PAT 비밀 값이 없어 건너뜀");

const report = [...bad.map((x) => "✗ " + x), ...good.map((x) => "✓ " + x)].join("\n");
console.log(report);
await writeFile("health-report.txt", report + "\n");
process.exit(bad.length ? 1 : 0);
