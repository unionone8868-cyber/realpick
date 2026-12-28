// 리얼픽 데이터 자동 수집 스크립트
// - 기업마당 지원사업정보 API  → notices.json  (환경변수 BIZINFO_API_KEY)
// - 한국은행 ECOS Open API      → rates.json    (환경변수 ECOS_API_KEY)
// - 온비드 공매 + 국토부 실거래가 → auctions.json (환경변수 DATA_GO_KR_KEY, 공공데이터포털 인증키)
// - 정책브리핑 정책뉴스(부동산)  → insight.json  (DATA_GO_KR_KEY, AI 해설은 ANTHROPIC_API_KEY 있을 때만)
// - 청약홈 분양정보 + LH 분양·임대 공고 → housing.json (DATA_GO_KR_KEY)
// - 온비드 입찰결과 → market.json (DATA_GO_KR_KEY, 시장 리포트의 낙찰가율 추이)
// - 공매 대표 사진 (DATA_GO_KR_KEY, 온비드 물건상세)
// - 주소 → 지도 좌표 (KAKAO_REST_KEY, 카카오 로컬 API)
// 키가 없는 쪽은 건너뛰고, 기존 파일은 그대로 둔다. Node 18 이상, 외부 패키지 없음.
import { readFile, writeFile } from "node:fs/promises";
import { buildAuctions } from "./auctions.mjs";
import { buildInsight } from "./insight.mjs";
import { buildHousing } from "./housing.mjs";
import { geocodeAll } from "./geocode.mjs";
import { courtLandPrices } from "./court-gsj.mjs";
import { buildPhotos } from "./photos.mjs";
import { buildDeals } from "./deals.mjs";
import { buildMarket, buildCourtMarket } from "./market.mjs";

const ROOT = new URL("../", import.meta.url);
const PH_PREFIX = "https://www.onbid.co.kr/op/cm/syc/filemng/filemngprcs/FileMngPrcsController/dnldFile.do?";   // 목록 파일 정리용 (아래 packAuctions)
const nowKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + "+09:00";
const todayKST = () => nowKST().slice(0, 10);

async function readJson(name, fallback) {
  try { return JSON.parse(await readFile(new URL(name, ROOT), "utf8")); } catch { return fallback; }
}
async function writeJson(name, data, compact = false) {
  await writeFile(new URL(name, ROOT), (compact ? JSON.stringify(data) : JSON.stringify(data, null, 1)) + "\n", "utf8");
}
async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60000) }); // 한 요청이 멈춰 작업 전체가 걸리지 않게
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url.replace(/(crtfcKey=|\/api\/\w+\/)[^/&]+/, "$1***")}`);
  return res.json();
}

/* ───────────── 기업마당 ───────────── */
const SIDO = ["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const SIDO_LONG = {
  "서울특별시":"서울","부산광역시":"부산","대구광역시":"대구","인천광역시":"인천","광주광역시":"광주","대전광역시":"대전",
  "울산광역시":"울산","세종특별자치시":"세종","경기도":"경기","강원특별자치도":"강원","강원도":"강원","충청북도":"충북",
  "충청남도":"충남","전북특별자치도":"전북","전라북도":"전북","전라남도":"전남","경상북도":"경북","경상남도":"경남","제주특별자치도":"제주"
};
const REALMS = ["기술","경영","수출","내수","창업","인력","금융","기타"];

export function stripHtml(s = "") {
  return String(s).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}
const ymd = raw => { const m = String(raw || "").match(/(\d{4})[-.]?(\d{2})[-.]?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };

export function detectRegion(title, hashtags, insttText) {
  const head = title.match(/^\s*\[([^\]]+)\]/);
  if (head) {
    for (const part of head[1].split(/[·ㆍ,\/\s]+/)) {
      if (SIDO.includes(part)) return part;
      if (SIDO_LONG[part]) return SIDO_LONG[part];
      if (part.startsWith("전남광주")) return "광주";
    }
  }
  for (const t of hashtags) { if (SIDO.includes(t)) return t; if (t === "전남광주") return "광주"; }
  for (const [long, short] of Object.entries(SIDO_LONG)) if (insttText.includes(long)) return short;
  return "전국";
}

// 시·군·구: 제목·해시태그·소관/수행기관에서 그 시도의 시군구 이름을 찾는다. 요약문은 "OO군 내/관내/소재"처럼 대상 지역을 말할 때만 본다
import { readFileSync } from "node:fs";
const SGG_BY_SIDO = (() => { const m = {}; try { for (const k of Object.keys(JSON.parse(readFileSync(new URL("./sgg-codes.json", import.meta.url), "utf8")))) { const [sd, g] = k.split(" "); if (g) (m[sd] ||= new Set()).add(g); } } catch {} return m; })();
const hasName = (text, g) => new RegExp(`(^|[^가-힣])${g}(?=$|[^가-힣]|청|내|관내|소재|민|지역|형|에|의|은|는|이|가|와|과|및)`).test(text);
export function detectArea(n) {
  const names = [...(SGG_BY_SIDO[n.region] || [])];
  if (!names.length) return undefined;
  // 1) 제목에 시군구가 있으면 그 지역 사업 2) 소관기관이 시군구(예: OO군)면 그 지역 3) 요약문이 "OO군 내/관내/소재"로 대상을 말하면 그 지역
  // (수행기관·해시태그는 사업을 맡은 기관의 소재지일 때가 많아 쓰지 않는다)
  const title = n.pblancNm.replace(/^\s*\[[^\]]*\]/, " ");
  let found = names.filter(g => hasName(title, g));
  if (!found.length) found = names.filter(g => hasName(n.jrsdInsttNm || "", g));
  if (!found.length) {   // "김해시ㆍ사천시 소재", "용산구, 은평구, 마포구 소재" 처럼 목록 전체를 잡는다
    const sm = `${n.bsnsSumryCn || ""} ${n.trgetNm || ""}`, alt = names.slice().sort((a, b) => b.length - a.length).join("|");
    const m = sm.match(new RegExp(`(?:^|[^가-힣])((?:${alt})(?:\\s*[,ㆍ·및]\\s*(?:${alt}))*)\\s*(?:내|관내|소재|에 (?:주|본)?사업장|에 사업장)`));
    if (m) found = names.filter(g => hasName(m[1], g));
  }
  return found.length ? (found.length <= 4 ? found.join("·") : found.slice(0, 3).join("·") + ` 외 ${found.length - 3}곳`) : undefined;
}

export function extractItems(body) {
  const ja = body?.jsonArray ?? body;
  if (Array.isArray(ja)) return ja;
  if (Array.isArray(ja?.item)) return ja.item;
  if (ja?.item && typeof ja.item === "object") return [ja.item];
  return [];
}

const absUrl = u => { try { return u ? new URL(String(u).trim(), "https://www.bizinfo.go.kr").href : null; } catch { return null; } };
// 첨부파일: 이름과 경로가 쉼표·@ 로 여러 개 이어질 수 있어 나눠서 짝을 맞춘다
function filesOf(it) {
  const out = [];
  const pair = (names, paths) => {
    const ns = String(names || "").split(/@|,(?=[^,]*\.\w{2,5}(?:,|$))/).map(s => s.trim()).filter(Boolean);
    const ps = String(paths || "").split(/@|,(?=https?:)/).map(s => s.trim()).filter(Boolean);
    ns.forEach((n, i) => out.push({ name: stripHtml(n), url: absUrl(ps[i]) }));
  };
  pair(it.printFileNm, it.printFlpthNm);
  pair(it.fileNm, it.flpthNm);
  const seen = new Set();
  return out.filter(f => f.name && !seen.has(f.name) && seen.add(f.name)).slice(0, 10);
}

export function normalizeNotice(it) {
  // 응답에는 같은 값이 두 이름으로 올 수 있다 (pblancId/seq, pblancNm/title, jrsdInsttNm/author 등)
  const id = it.pblancId || it.seq, title = stripHtml(it.pblancNm || it.title);
  if (!id || !title) return null;
  const hashtags = String(it.hashTags ?? it.hashtags ?? "").split(",").map(s => s.trim()).filter(Boolean);
  const period = String(it.reqstBeginEndDe ?? it.reqstDt ?? "").split("~").map(s => s.trim());
  const begin = ymd(period[0]), end = ymd(period[1]);
  const created = ymd(it.creatPnttm || it.pubDate) || todayKST();
  const realmRaw = stripHtml(it.pldirSportRealmLclasCodeNm || it.lcategory);
  const jrsd = stripHtml(it.jrsdInsttNm || it.author);
  return {
    pblancId: id,
    pblancNm: title,
    pblancUrl: absUrl(it.pblancUrl || it.link),
    realm: REALMS.includes(realmRaw) ? realmRaw : (realmRaw || "기타"),
    region: detectRegion(title, hashtags, `${jrsd} ${it.excInsttNm || ""}`),
    jrsdInsttNm: jrsd || "-",
    excInsttNm: stripHtml(it.excInsttNm) || jrsd || "-",
    reqstBegin: begin || created,
    reqstEnd: end || begin || created,
    budgetBased: !end,              // 끝 날짜가 없으면 상시·예산 소진 시까지로 본다
    creatPnttm: created,
    trgetNm: stripHtml(it.trgetNm) || "중소기업",
    inqireCo: Number(it.inqireCo) || 0,
    bsnsSumryCn: stripHtml(it.bsnsSumryCn || it.description).slice(0, 600) || undefined,
    reqstMthPapersCn: stripHtml(it.reqstMthPapersCn) || undefined,
    refrncNm: stripHtml(it.refrncNm) || undefined,
    applyUrl: absUrl(it.rceptEngnHmpgUrl) || undefined,
    files: filesOf(it),
    hashtags
  };
}

async function updateNotices(key) {
  const url = new URL("https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do");
  url.searchParams.set("crtfcKey", key);
  url.searchParams.set("dataType", "json");
  url.searchParams.set("searchCnt", "500");
  const fresh = extractItems(await getJson(url.href)).map(normalizeNotice).filter(Boolean);
  if (!fresh.length) throw new Error("기업마당 응답에 공고가 없습니다. 키 또는 응답 형식을 확인하세요.");

  // 기존 목록과 합친 뒤, 마감 후 60일 지난 공고는 정리한다
  const prev = await readJson("notices.json", { items: [] });
  const byId = new Map(prev.items.map(n => [n.pblancId, n]));
  for (const n of fresh) byId.set(n.pblancId, { ...byId.get(n.pblancId), ...n });
  const cutoff = new Date(Date.parse(todayKST()) - 60 * 864e5).toISOString().slice(0, 10);
  const items = [...byId.values()]
    .map(n => ({ ...n, area: detectArea(n) }))
    .filter(n => n.budgetBased || n.reqstEnd >= cutoff)
    .sort((a, b) => b.creatPnttm.localeCompare(a.creatPnttm))
    .slice(0, 1500);

  await writeJson("notices.json", { source: "기업마당 지원사업정보 Open API (bizinfo.go.kr)", updatedAt: nowKST(), items });
  // 화면 첫 로딩용 가벼운 판: 첨부 파일 목록(files)만 빼고 개수(nf)만 남긴다. 공고 상세를 열 때만 notices.json 전체를 받는다
  await writeJson("notices-lite.json", { source: "기업마당 지원사업정보 Open API (bizinfo.go.kr)", updatedAt: nowKST(), items: items.map(({ files, ...x }) => ({ ...x, nf: Array.isArray(files) ? files.length : 0 })) });
  console.log(`notices.json: 새로 받은 ${fresh.length}건, 저장 ${items.length}건`);
}

/* ───────────── 한국은행 ECOS ───────────── */
const ECOS = "https://ecos.bok.or.kr/api";
// 통계표 코드와 항목. code가 맞지 않으면 항목 이름(match)으로 다시 찾는다.
export const SERIES = [
  { key: "base",     label: "한국은행 기준금리",  stat: "722Y001", code: "0101000",      match: /기준금리/,       basis: "월말 기준" },
  { key: "credit",   label: "일반신용대출 금리",  stat: "121Y006", code: null,           match: /일반신용대출/,   basis: "예금은행 신규취급액 기준" },
  { key: "mortgage", label: "주택담보대출 금리",  stat: "121Y006", code: "BECBLA0302",   match: /주택담보대출/,   basis: "예금은행 신규취급액 기준" },
  { key: "jeonse",   label: "전세자금대출 금리",  stat: "121Y015", code: "BECBLB020210", match: /전세자금대출/,   basis: "예금은행 잔액 기준" }
];

async function findItemCode(key, s) {
  const body = await getJson(`${ECOS}/StatisticItemList/${key}/json/kr/1/200/${s.stat}`);
  const rows = body?.StatisticItemList?.row || [];
  const monthly = rows.filter(r => r.CYCLE === "M");
  const byCode = monthly.find(r => r.ITEM_CODE === s.code);
  if (byCode) return byCode.ITEM_CODE;
  const byName = monthly.find(r => s.match.test(r.ITEM_NAME));
  if (byName) return byName.ITEM_CODE;
  throw new Error(`${s.label}: ${s.stat}에서 항목을 찾지 못했습니다`);
}

function monthsBack(n) {
  const d = new Date(Date.parse(todayKST()));
  const end = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  d.setUTCMonth(d.getUTCMonth() - n);
  const start = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return [start, end];
}

async function updateRates(key) {
  const [start, end] = monthsBack(14);
  const series = [];
  for (const s of SERIES) {
    const item = await findItemCode(key, s);
    const body = await getJson(`${ECOS}/StatisticSearch/${key}/json/kr/1/100/${s.stat}/M/${start}/${end}/${item}`);
    if (body?.RESULT) throw new Error(`${s.label}: ${body.RESULT.CODE} ${body.RESULT.MESSAGE}`);
    const points = (body?.StatisticSearch?.row || [])
      .filter(r => r.DATA_VALUE !== "" && r.DATA_VALUE != null)
      .map(r => ({ t: `${r.TIME.slice(0, 4)}-${r.TIME.slice(4, 6)}`, v: Number(r.DATA_VALUE) }))
      .sort((a, b) => a.t.localeCompare(b.t));
    if (!points.length) throw new Error(`${s.label}: 데이터가 비어 있습니다`);
    series.push({ key: s.key, label: s.label, basis: s.basis, stat: s.stat, item, unit: "%", points });
  }
  await writeJson("rates.json", { source: "한국은행 경제통계시스템(ECOS)", updatedAt: nowKST(), series });
  console.log("rates.json: " + series.map(s => `${s.label} ${s.points.at(-1).t} ${s.points.at(-1).v}%`).join(", "));
}

/* ───────────── 실행 ───────────── */
if (import.meta.url === `file://${process.argv[1]}`) {
  let failed = false;
  const tasks = [
    ["BIZINFO_API_KEY", "기업마당 공고", updateNotices],
    ["ECOS_API_KEY", "ECOS 금리", updateRates],
    ["DATA_GO_KR_KEY", "정책뉴스 인사이트", key => buildInsight(key, { readJson, writeJson, nowKST })],
    ["DATA_GO_KR_KEY", "분양·임대 공고", key => buildHousing(key, { readJson, writeJson, nowKST })],
    ["DATA_GO_KR_KEY", "온비드 공매·실거래 비교", key => buildAuctions(key, { readJson, writeJson, nowKST })],
    ["DATA_GO_KR_KEY", "온비드 낙찰 결과 통계", key => buildMarket(key, { readJson, writeJson, nowKST })],
    ["DATA_GO_KR_KEY", "법원경매 낙찰 결과 통계", () => buildCourtMarket({ readJson, writeJson, nowKST })],
    ["DATA_GO_KR_KEY", "공매 대표 사진", key => buildPhotos(key, { readJson, writeJson })],
    ["DATA_GO_KR_KEY", "이번 주 실거래", () => buildDeals({ readJson, writeJson, nowKST })],
    ["KAKAO_REST_KEY", "지도 좌표", key => geocodeAll(key, { readJson, writeJson })],
    ["KAKAO_REST_KEY", "공시지가·공시가격(법원경매·공매)", key => courtLandPrices(key, { readJson, writeJson })]
  ];
  // 공공데이터포털 등이 잠깐 접속이 안 되는 일이 잦다 → 접속 문제(일시 장애)는 2회 연속(하루 1번 실행 → 이틀 연속)일 때만 '실패'로 알림
  // 코드 오류·키 문제처럼 일시 장애가 아닌 실패는 바로 알림. 기록: update-health.json (작업별 연속 실패 횟수)
  const TRANSIENT = /fetch failed|timed? ?out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket|other side closed|응답이 비었|HTTP 5\d\d|\b50[234]\b/i;
  const health = await readJson("update-health.json", {});
  for (const [env, name, fn] of tasks) {
    const key = process.env[env];
    if (!key) { console.log(`${name}: ${env}가 없어 건너뜁니다`); continue; }
    try { await fn(key); delete health[name]; }
    catch (e) {
      const h = (health[name] = { n: (health[name]?.n || 0) + 1, at: nowKST(), err: String(e.message).slice(0, 200) });
      const temp = TRANSIENT.test(e.message);
      if (!temp || h.n >= 2) failed = true;
      console.error(`${name} 실패${temp ? ` (접속 문제 ${h.n}회 연속${h.n >= 2 ? " → 알림" : " · 2회 연속이면 알림"})` : ""}: ${e.message}`);
    }
  }
  await writeJson("update-health.json", health);
  try { await packAuctions(); } catch (e) { console.error(`목록 파일 정리 실패: ${e.message}`); }
  try { const { buildLite } = await import("./lite.mjs"); await buildLite(); } catch (e) { console.error(`화면용 목록 만들기 실패: ${e.message}`); }
  if (failed) process.exitCode = 1;
}

// 목록 파일 가볍게: 상세 화면에서만 쓰는 '최근 거래 사례'는 auction-samples.json으로 빼고, 사진 주소의 공통 앞부분을 줄인다
// 홈 화면용 법원경매 후보: 아직 매각 전이고 주변 시세보다 30~60% 싸게 시작하는 물건 (전체 목록은 커서 홈에서 받지 않는다)
// 할인율 큰 순으로만 고르면 60% 상한 바로 아래 물건만 모인다 → 비교 거래가 많은(추정이 믿을 만한) 물건을 먼저, 아파트·오피스텔 우선
function rel(i) { const c = i.compare || {}; return Math.min(c.count || 0, 60) - (c.mix ? 20 : 0) - (c.low ? 20 : 0) + (/^(apt|offi)$/.test(i.cat || "") ? 15 : 0); }   // function: 위쪽 main()이 먼저 실행되므로 const면 초기화 전 오류 (12-25 수정)
async function writeCourtHome(items) {
  const now = Date.now(), open = (i) => i.bidEnd && Date.parse(i.bidEnd.replace(" ", "T") + ":00+09:00") > now;
  const cheap = items.filter((i) => open(i) && i.compare && !i.compare.skip && !i.compare.bundle && i.compare.count >= 5 && i.compare.minVsEst <= -30 && i.compare.minVsEst > -60 && (i.compare.apslVsEst == null || i.compare.apslVsEst > -25))
    .sort((a, b) => rel(b) - rel(a) || String(a.bidEnd || "").localeCompare(String(b.bidEnd || ""))).slice(0, 60);
  // 홈 배너 숫자: 매각 전 전체 건수, 시세보다 30% 이상 싸게 시작하는 건수
  const live = items.filter(open), n30 = live.filter((i) => i.compare && !i.compare.skip && !i.compare.bundle && i.compare.minVsEst <= -30).length;
  // listAt: 법원에서 목록을 마지막으로 모은 시각 (court-auctions.json) → 화면이 오래된 목록이면 '갱신 지연' 안내 (12-25 수집 중단 재발 대비)
  // 2026-12-28: 원본(court-auctions)과 화면용 목록(court-list) 중 더 오래된 시각 — 화면용 목록만 멈춰도 안내가 뜨게
  const ts = [(await readJson("court-auctions.json", null))?.updatedAt, (await readJson("court-list.json", null))?.updatedAt].filter(Boolean);
  const listAt = ts.length ? ts.sort((a, b) => Date.parse(a) - Date.parse(b))[0] : null;
  await writeJson("court-home.json", { updatedAt: nowKST(), listAt, open: live.length, cheap: n30, count: cheap.length, items: cheap }, true);
  await writeCourtSnap(items);
}
/* 매각기일이 지나면 물건이 목록에서 빠지므로, 매일 각 물건의 '시세 대비 %'와 '그날 사이트가 보여준 예상 낙찰가'를 따로 남겨 둔다.
   - 낙찰 결과(court-results.json)와 맞춰 시세 할인율을 예상 낙찰가에 반영하고, 매각 결과 화면에서 "리얼픽 예상 → 실제"를 보여주는 데 쓴다.
   형식: ids[id] = [매각기일(YYMMDD), 최저가(만 원), 시세 대비 %|null, 거래 사례 수, 참고용(1/0), 예상 낙찰가(만 원)|null] · 매각기일 기준 60일 보관 */
async function writeCourtSnap(items) {
  const prev = await readJson("court-snap.json", { ids: {} });
  const ids = prev.ids || {};
  const MK = await readJson("market.json", {}), R = MK?.ratioC || {}, RA = MK?.ratioA || {};
  // 아파트는 전용면적대 값 쪽으로 당겨 쓴다 (js/03-court.js aptAdj와 같은 규칙)
  const aptAdj = (i, f, m) => { if (i.cat !== "apt" || !i.area) return m; const A = i.area < 60 ? "s" : i.area < 85 ? "m" : "l";
    for (const k of [`*|apt|${f}|${A}`, `${i.sido}|apt|${f}|${A}`, `${i.sido}|${i.sgg}|apt|${f}|${A}`]) { const v = RA[k]; if (v) { const w = v[1] / (v[1] + 20); m = Math.exp(w * Math.log(v[0]) + (1 - w) * Math.log(m)); } } return m; };
  const ratio = (i) => { const f = Math.min(+i.fails || 0, 3); for (const k of [`${i.sido}|${i.sgg}|${i.cat}|${f}`, `${i.sido}|${i.cat}|${f}`, `*|${i.cat}|${f}`, `*|*|${f}`]) if (R[k]) return aptAdj(i, f, R[k][0]); return null; };
  for (const i of items) {
    const c = i.compare, d = String(i.bidEnd || "").slice(2, 10).replace(/-/g, "");
    if (!i.minp || d.length !== 6) continue;
    const ok = c && !c.skip && !c.bundle && Number.isFinite(c.minVsEst), r = ratio(i);
    ids[i.id] = [d, Math.round(i.minp / 1e4), ok ? Math.round(c.minVsEst * 10) / 10 : null, ok ? c.count || 0 : 0, ok && c.low ? 1 : 0, r ? Math.round(i.minp * r / 100 / 1e4) : null];
  }
  const cut = new Date(Date.now() + 9 * 3600e3 - 60 * 864e5).toISOString().slice(2, 10).replace(/-/g, "");
  for (const [k, v] of Object.entries(ids)) if (!Array.isArray(v) || v[0] < cut) delete ids[k];
  await writeJson("court-snap.json", { updatedAt: nowKST(), note: "id: [매각기일 YYMMDD, 최저가(만 원), 시세 대비 %, 거래 사례 수, 참고용, 그날 예상 낙찰가(만 원)]", ids }, true);
}
async function packAuctions() {
  const a = await readJson("auctions.json", null);
  if (!a?.items?.length) return;
  const before = JSON.stringify(a).length, samples = {};
  for (const it of a.items) {
    const c = it.compare;
    if (c?.samples?.length) { samples[it.id] = c.samples; delete c.samples; }
    else if (c && Array.isArray(c.samples)) delete c.samples;
    if (typeof it.ph === "string" && it.ph.startsWith(PH_PREFIX)) it.ph = "~" + it.ph.slice(PH_PREFIX.length);
  }
  // 이미 떼어 둔 파일(거래 사례가 없음)을 다시 처리하면 빈 사례 파일로 덮이므로, 새 사례가 있을 때만 쓴다
  if (Object.keys(samples).length) await writeJson("auction-samples.json", { updatedAt: nowKST(), samples }, true);
  else console.log("auction-samples.json: 새 거래 사례가 없어 기존 파일 유지");
  await writeJson("auctions.json", a, true);
  // 법원경매 목록도 같은 방식으로 거래 사례를 따로 떼어 둔다
  const c = await readJson("court-list.json", null);
  if (c?.items?.length) {
    const cs = {};
    for (const it of c.items) { const k = it.compare; if (k?.samples?.length) { cs[it.id] = k.samples; delete k.samples; } else if (k && Array.isArray(k.samples)) delete k.samples; }
    if (Object.keys(cs).length) await writeJson("court-samples.json", { updatedAt: nowKST(), samples: cs }, true);
    else console.log("court-samples.json: 새 거래 사례가 없어 기존 파일 유지");
    await writeJson("court-list.json", c, true);
    await writeCourtHome(c.items);
  }
  console.log(`목록 파일 정리: ${(before / 1e6).toFixed(1)}MB → ${(JSON.stringify(a).length / 1e6).toFixed(1)}MB (거래 사례 ${Object.keys(samples).length}건 분리)`);
}
