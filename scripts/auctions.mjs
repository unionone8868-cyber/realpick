// 온비드 공매 물건 수집 + 국토부 실거래가 비교
// - 온비드:   한국자산관리공사_차세대 온비드 부동산 물건목록 조회서비스
// - 실거래가: 국토교통부 토지·상업업무용·아파트·연립다세대·단독다가구·오피스텔·공장창고 매매 신고 자료
// 모두 공공데이터포털(data.go.kr) 인증키 하나로 호출합니다 (환경변수 DATA_GO_KR_KEY).
//
// 비교 방식
//   1) 감정가 대비 최저입찰가 (온비드 자료)
//   2) 같은 동네·같은 종류 최근 12개월 실거래의 ㎡당 중앙값 × 물건 면적 = "주변 시세 추정"
//      아파트는 같은 단지·비슷한 면적 거래를 먼저 찾습니다.
//   실거래 공개 자료는 지번 일부가 가려져 있어 "이 물건의 직전 거래가"는 알 수 없습니다.
import { readFile } from "node:fs/promises";
import { addBuildingInfo } from "./building.mjs";
import { addOnbidDetails } from "./onbiddetail.mjs";
import { loadPriceIndex, applyPriceIndex } from "./priceindex.mjs";

const ONBID = "https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getRlstCltrList2";
const ONBID_DETAIL = "https://www.onbid.co.kr/op/cltrpbancinf/cltrdtl/CltrDtlController/mvmnCltrDtl.do";
const ONBID_SEARCH = "https://www.onbid.co.kr/op/cltrpbancinf/clbtcltrclg/cltrclbtcltrclg/CltrClbtCltrClgController/mvmnCltrRlstClg.do";
// 재산유형 코드: 압류·기타일반·국유·공유 등. 자료가 없는 코드는 NO_DATA로 바로 넘어간다 (예보·수탁 재산 확인용으로 넓게 조회)
const PRPT_DIVS = ["0007", "0005", "0010", "0002", "0008", "0001", "0003", "0004", "0006", "0009", "0011"];

const RT = "https://apis.data.go.kr/1613000";
export const RTMS = {
  land: { url: `${RT}/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade`, label: "토지" },
  nrg:  { url: `${RT}/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade`,   label: "상업업무용" },
  apt:  { url: `${RT}/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade`,   label: "아파트" },
  rh:   { url: `${RT}/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2`,   label: "연립다세대" }, // 2026년 새 주소 (공공데이터포털 상세기능 기준)
  sh:   { url: `${RT}/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade`,     label: "단독다가구" },
  offi: { url: `${RT}/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade`, label: "오피스텔" },
  indu: { url: `${RT}/RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade`, label: "공장창고" }
};
const MONTHS = 12;            // 비교에 쓰는 기간
const MAX_CALLS_PER_API = Number(process.env.RTMS_MAX_CALLS || 5000); // 실거래가 API마다 한 번 실행에 쓰는 호출 상한 (운영계정 기준. 한도를 넘으면 그 API만 멈추고 다음 날 이어서 받음)

const SIDO_FULL = [
  ["서울", ["서울특별시", "서울시"]], ["부산", ["부산광역시"]], ["대구", ["대구광역시"]], ["인천", ["인천광역시"]],
  ["광주", ["광주광역시"]], ["대전", ["대전광역시"]], ["울산", ["울산광역시"]], ["세종", ["세종특별자치시"]],
  ["경기", ["경기도"]], ["강원", ["강원특별자치도", "강원도"]], ["충북", ["충청북도"]], ["충남", ["충청남도"]],
  ["전북", ["전북특별자치도", "전라북도"]], ["전남", ["전라남도"]], ["전남광주", ["전남광주통합특별시"]], ["경북", ["경상북도"]], ["경남", ["경상남도"]],
  ["제주", ["제주특별자치도"]]
];
const SHORTS = SIDO_FULL.map(s => s[0]);
export function sidoOf(sdNm, addr) {
  const s = String(sdNm || "").trim();
  if (SHORTS.includes(s)) return s;
  for (const [short, longs] of SIDO_FULL) if (longs.includes(s)) return short;
  // 주소 맨 앞 낱말만 본다 (세종대왕면 → 세종 같은 오인 방지)
  const head = String(addr || "").trim().split(/\s+/)[0];
  for (const [short, longs] of SIDO_FULL) if (head === short || longs.includes(head)) return short;
  return "";
}

const num = v => { if (v === null || v === undefined || v === "") return null; const n = Number(String(v).replace(/[,\s]/g, "")); return Number.isFinite(n) ? n : null; };
const digits = v => String(v || "").replace(/\D/g, "");
function dt(v) {
  const d = digits(v);
  if (/^(2999|9999)/.test(d)) return "";
  if (d.length >= 12) return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`;
  if (d.length >= 8) return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  return "";
}
const keyDt = v => digits(v).slice(0, 12);
const nowKstDigits = () => new Date(Date.now() + 9 * 3600e3).toISOString().replace(/\D/g, "").slice(0, 12);
export const normKey = k => { const s = String(k || "").trim(); try { return s.includes("%") ? decodeURIComponent(s) : s; } catch { return s; } };

/* ───────── 물건 종류 → 비교할 실거래 자료 ───────── */
const LAND_JIMOK = { "대지": "대", "대": "대", "전": "전", "답": "답", "과수원": "과수원", "임야": "임야", "잡종지": "잡종지", "공장용지": "공장용지", "창고용지": "창고용지", "주차장": "주차장", "도로": "도로", "구거": "구거", "하천": "하천", "목장용지": "목장용지", "학교용지": "학교용지", "주유소용지": "주유소용지", "종교용지": "종교용지", "체육용지": "체육용지", "유원지": "유원지", "묘지": "묘지", "제방": "제방", "유지": "유지", "공원": "공원", "광천지": "광천지", "염전": "염전", "사적지": "사적지", "철도용지": "철도용지", "수도용지": "수도용지", "양어장": "양어장" };
export function categoryOf(m, s, title) {
  const t = `${m || ""} ${s || ""}`;
  if (/아파트/.test(t)) return "apt";
  if (/오피스텔/.test(t)) return "offi";
  if (/다세대|연립|빌라/.test(t)) return "rh";
  if (/단독|다가구|주택/.test(t)) return "sh";
  if (/공장|창고/.test(t) && !/용지/.test(t)) return "indu";
  if (/근린|상가|업무|판매|숙박|사무|의료|교육|상업|노유자|위락|문화|종교시설/.test(t)) return "nrg";
  if (/토지/.test(m || "") || LAND_JIMOK[String(s || "").trim()]) return "land";
  return null;
}

/* ───────── 법원경매 (court-auctions.json: scripts/courtauction.mjs가 모은 원자료) ───────── */
export function courtCat(c) {
  const u = String(c.usage || "");
  if (/아파트/.test(u)) return "apt";
  if (/^오피스텔$/.test(u)) return "offi";
  if (/연립|다세대|빌라/.test(u)) return "rh";
  if (/단독|다가구/.test(u)) return "sh";
  if (/공장|창고/.test(u) && !/용지/.test(u)) return "indu";
  if (c.uc?.[0] === "10000" || LAND_JIMOK[u.trim()]) return "land";
  if (/근린|상가|사무|업무|숙박|판매|의료|교육|운동|위락|오피스텔/.test(u)) return "nrg";
  // 용도가 '기타'로만 온 물건: 용도 코드(중분류)와 물건 이름·건물 내역으로 다시 판단한다
  const mcl = String(c.uc?.[1] || ""), t = `${c.title || ""} ${c.struct || ""}`;
  if (mcl === "20100") {
    if (/아파트/.test(t)) return "apt";
    if (/오피스텔/.test(t)) return "offi";
    if (/다세대|연립|빌라|맨션|\d+호/.test(t)) return "rh";
    return "sh";
  }
  if (mcl === "21100" || mcl === "23100") return /오피스텔/.test(t) ? "offi" : "nrg";
  if (mcl === "22100") return /공장|창고/.test(t) ? "indu" : "nrg";
  return null;
}
// 자동차·중기·권리 등 부동산이 아닌 물건은 리얼픽에 올리지 않는다
export const courtIsRealty = (c) => !(c.uc?.[0] === "30000" || c.uc?.[0] === "40000" || /자동차|중기|선박|항공기/.test(String(c.usage || "")));
// 법원경매 목록의 면적(maxArea)은 물건에 따라 대지 전체 면적·한 층 면적이 섞여 들어온다.
// 건물은 건물 내역(struct)에 적힌 ㎡ 값으로 다시 잡는다: 호수가 있는 집합건물은 전유면적 하나, 단독·건물 한 동은 층별 면적의 합.
export function courtBldArea(c) {
  const t = String(c.struct || "");
  const nums = [...t.matchAll(/([\d,]+(?:\.\d+)?)\s*㎡/g)].map(m => +m[1].replace(/,/g, "")).filter(v => v > 0 && v < 100000);
  if (!nums.length) return c.area || null;
  if (c.unit || /\d+호/.test(String(c.title || "")) || nums.length === 1) return Math.round(nums[0] * 100) / 100;
  return Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
}
export function courtToItems(court, nowDigits = nowKstDigits()) {
  const today = `${nowDigits.slice(0, 4)}-${nowDigits.slice(4, 6)}-${nowDigits.slice(6, 8)}`;
  return (court?.items || []).filter(c => c.saleDate && c.saleDate >= today && courtIsRealty(c)).map(c => {
    const cat = courtCat(c), land = c.uc?.[0] === "10000";
    return {
      id: c.id, src: "court", title: c.unit && !String(c.title || "").replace(/\s/g, "").includes(String(c.unit).replace(/\s/g, "")) ? `${c.title} ${c.unit}` : (c.title || ""), addr: c.addr || "", sido: c.sido || "", sgg: c.sgg || "", emd: c.emd || "",
      sggCd: c.sggCd || null, pnu: null, usage: `${land ? "토지" : "건물"} > ${c.usage || ""}`, cat, jimok: LAND_JIMOK[String(c.jimok || c.usage || "").trim()] || null,
      share: /지분/.test(`${c.title} ${c.struct || ""}`), bundle: false,
      landArea: cat === "land" ? c.area : null, bldArea: cat === "land" ? null : courtBldArea(c),
      apsl: c.apsl, minp: c.minp, ratio: c.ratio, fails: c.fails || 0,
      prpt: "법원경매", org: [c.court, c.dept].filter(Boolean).join(" "), method: "매각", status: "입찰준비중",
      bidStart: `${c.saleDate} ${c.saleTime || "10:00"}`, bidEnd: `${c.saleDate} ${c.saleTime || "10:00"}`, rounds: null, link: null,
      caseNo: c.caseNo, itemNo: c.item, court: c.court, dept: c.dept, tel: c.tel, place: c.place, struct: c.struct ? String(c.struct).slice(0, 120) : null,
      ...(c.la ? { la: c.la, lo: c.lo, geo: "c" } : {})
    };
  });
}

/* ───────── 온비드 ───────── */
function parseOnbid(body) {
  let d = body?.response ?? body;
  const h = d?.header || d?.result || {};
  const rc = String(h.resultCode ?? "00"), msg = String(h.resultMsg ?? "");
  if (rc === "03" || /NODATA/i.test(msg)) return [];
  if (!["00", "0", "000", ""].includes(rc)) throw new Error(`온비드 API 오류 ${rc}: ${msg}`);
  let items = d?.body?.items ?? [];
  if (items && !Array.isArray(items)) items = items.item ?? [];
  if (items && !Array.isArray(items)) items = [items];
  return items.filter(i => i && typeof i === "object");
}
async function fetchText(url) {
  const res = await fetch(url);
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 160)}`);
  return text;
}
function apiErrorFromXml(text) {
  const auth = text.match(/<returnAuthMsg>([^<]*)<\/returnAuthMsg>/)?.[1];
  const reason = text.match(/<returnReasonCode>([^<]*)<\/returnReasonCode>/)?.[1];
  if (auth) return `${auth} (${reason || "-"})`;
  const rc = text.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
  const rm = text.match(/<resultMsg>([^<]*)<\/resultMsg>/)?.[1];
  if (rc && !["00", "000", "0"].includes(rc.trim())) return `${rc} ${rm || ""}`.trim();
  return null;
}
async function fetchOnbidRows(key, log) {
  const rows = [], errors = [];
  for (const div of PRPT_DIVS) {
    for (let page = 1; page <= 40; page++) {
      const u = new URL(ONBID);
      Object.entries({ serviceKey: key, pageNo: page, numOfRows: 500, resultType: "json", prptDivCd: div, pvctTrgtYn: "N" })
        .forEach(([k, v]) => u.searchParams.set(k, v));
      let items;
      try {
        const text = (await fetchText(u.href)).trim();
        if (text.startsWith("<")) { const m = apiErrorFromXml(text) || text.slice(0, 120); if (!/NO_?DATA/i.test(m)) errors.push(`${div}: ${m}`); break; }
        items = parseOnbid(JSON.parse(text));
      } catch (e) { errors.push(`${div} p${page}: ${e.message}`); break; }
      rows.push(...items);
      if (items.length < 500) break;
    }
    log(`  온비드 재산유형 ${div}: 누적 ${rows.length}행`);
  }
  return { rows, errors };
}
function detailUrl(r) {
  const keys = ["onbidCltrno", "onbidPbancNo", "pbctNo", "pbctCdtnNo"];
  if (!keys.every(k => r[k])) return ONBID_SEARCH;
  const q = new URLSearchParams({ cltrScrnGrpCd: "0001", cltrPrptDivCd: r.prptDivCd || r.cltrPrptDivCd || "" });
  keys.forEach(k => q.set(k, r[k]));
  return `${ONBID_DETAIL}?${q}`;
}
const STATUS_NAME = { "0001": "입찰준비중", "0002": "입찰진행중", "0003": "입찰마감", "0006": "개찰중", "0009": "수의계약가능", "0010": "낙찰", "0011": "유찰", "0012": "취소" };

// 회차 단위 행 → 물건 단위 (아직 끝나지 않은 가장 이른 회차)
export function toAuctionItems(raw, sgg, nowDigits = nowKstDigits()) {
  // 온비드가 준 필지코드(PNU)로 "시도 시군구 → 코드"를 배워 둔다 (2026년 새로 생긴 시·구도 처리)
  const learned = {};
  for (const r of raw) {
    const p = digits(r.ltnoPnu); if (p.length < 5) continue;
    const a = (r.zadrNm || r.cltrAdr || "").trim(), sd = sidoOf(r.lctnSdnm, a), sg = String(r.lctnSggnm || "").trim();
    if (sd && sg) learned[`${sd} ${sg}`] = p.slice(0, 5);
  }
  const groups = new Map();
  for (const r of raw) { const no = r.cltrMngNo; if (no) (groups.get(no) || groups.set(no, []).get(no)).push(r); }
  const out = [];
  for (const [no, rounds] of groups) {
    const live = rounds.filter(r => { const e = keyDt(r.cltrBidEndDt); return e && !/^(2999|9999)/.test(e) && e >= nowDigits.slice(0, e.length); });
    if (!live.length) continue;
    const cur = live.sort((a, b) => (keyDt(a.cltrBidBgngDt) || "9").localeCompare(keyDt(b.cltrBidBgngDt) || "9"))[0];
    if (/임대/.test(cur.dspsMthodNm || "")) continue;
    // 회차별 입찰 일정 (상세 화면용, 별도 파일로 저장): [시작, 마감, 최저입찰가]
    const seen = new Set();
    const rnds = rounds.map(r => [dt(r.cltrBidBgngDt), dt(r.cltrBidEndDt), num(r.lowstBidPrcIndctCont) ?? num(r.lowstBidPrc)])
      .filter(r => r[0] && !seen.has(r[0]) && seen.add(r[0])).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 40);
    const addr = (cur.zadrNm || cur.cltrAdr || cur.cltrRadr || [cur.lctnSdnm, cur.lctnSggnm, cur.lctnEmdNm].filter(Boolean).join(" ")).trim();
    const sido = sidoOf(cur.lctnSdnm, addr);
    const sggNm = String(cur.lctnSggnm || "").trim();
    const pnu = digits(cur.ltnoPnu);
    const sggCd = pnu.length >= 5 ? pnu.slice(0, 5) : (sido === "세종" ? "36110" : (learned[`${sido} ${sggNm}`] || sgg[`${sido} ${sggNm}`] || sgg[`${sido} ${sggNm.split(" ")[0]}`] || null));
    const usageM = cur.cltrUsgMclsCtgrNm || "", usageS = cur.cltrUsgSclsCtgrNm || "";
    const title = String(cur.onbidCltrNm || addr || no).trim();
    const landA = num(cur.landSqms), bldA = num(cur.bldSqms);
    const apsl = num(cur.apslEvlAmt), minp = num(cur.lowstBidPrcIndctCont) ?? num(cur.lowstBidPrc);
    let status = String(cur.pbctStatNm || "");
    if (!status || /^\d+$/.test(status)) status = STATUS_NAME[status || cur.pbctStatCd] || status;
    out.push({
      id: String(no), title, addr, sido, sgg: sggNm, emd: String(cur.lctnEmdNm || "").trim(), sggCd, pnu: pnu || null,
      usage: [usageM, usageS].filter(Boolean).join(" > "), cat: categoryOf(usageM, usageS, title), jimok: LAND_JIMOK[String(usageS).trim()] || null,
      share: /지분/.test(title),
      bundle: /외\s*\d*\s*필지|등\s*\d+\s*필지|\d+\s*필지|외\s*\d+\s*개|및\s*(지상)?\s*(건물|건축물)|토지\s*및\s*건물|일괄/.test(title),
      landArea: landA, bldArea: bldA,
      apsl, minp, ratio: apsl && minp ? Math.round(minp / apsl * 1000) / 10 : null,
      // 유찰 횟수: 온비드 값이 0으로 비어 오는 경우가 많아, 이번 공고에서 이미 지난 회차 수로 보완한다
      fails: Math.max(num(cur.usbdNft) ?? 0, rounds.filter(r => (keyDt(r.cltrBidBgngDt) || "9") < (keyDt(cur.cltrBidBgngDt) || "0")).map(r => keyDt(r.cltrBidBgngDt)).filter((v, i, a) => a.indexOf(v) === i).length),
      // 재공매: 이번 공고 첫 회차부터 감정가보다 낮게 시작 → 이전 공고에서 유찰돼 가격이 내려온 물건
      ...(apsl && (rnds[0]?.[2] ?? minp) && (rnds[0]?.[2] ?? minp) / apsl < 0.95 ? { relist: 1 } : {}),
      prpt: cur.prptDivNm || "", org: cur.orgNm || cur.rqstOrgNm || "",
      method: cur.dspsMthodNm || "", status,
      bidStart: dt(cur.cltrBidBgngDt), bidEnd: dt(cur.cltrBidEndDt), rounds: rnds.length > 1 ? rnds : null,
      // 온비드 상세 주소 재료 (화면에서 주소를 만든다: 파일 크기 절약)
      link: ["onbidCltrno", "onbidPbancNo", "pbctNo", "pbctCdtnNo"].every(k => cur[k]) ? [cur.onbidCltrno, cur.onbidPbancNo, cur.pbctNo, cur.pbctCdtnNo, cur.prptDivCd || cur.cltrPrptDivCd || ""].map(String) : null
    });
  }
  return out;
}

/* ───────── 실거래가 (XML) ───────── */
export function parseRtmsXml(xml) {
  const err = apiErrorFromXml(xml);
  if (err) throw new Error(err);
  const total = num(xml.match(/<totalCount>(\d+)<\/totalCount>/)?.[1]) ?? 0;
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const o = {};
    for (const f of m[1].matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) o[f[1]] = f[2].trim();
    items.push(o);
  }
  return { total, items };
}
// 비교에 필요한 값만 남긴다: [동, 면적㎡, 금액(만원), 꼬리표, 거래일, 층, 건축연도, 건물종류, 용도지역]
export function compactDeal(cat, it) {
  if (String(it.cdealType || "").trim() === "O") return null;           // 해제된 거래
  if (/지분/.test(it.shareDealingType || "")) return null;               // 지분 거래
  const amt = num(it.dealAmount);
  const area = cat === "land" ? num(it.dealArea)
    : cat === "nrg" || cat === "indu" ? num(it.buildingAr)
    : cat === "sh" ? (num(it.totalFloorAr) ?? num(it.plottageAr))
    : num(it.excluUseAr);
  if (!amt || !area) return null;
  const tag = cat === "land" ? (it.jimok || "") : cat === "apt" ? (it.aptNm || "") : cat === "offi" ? (it.offiNm || "")
    : cat === "rh" ? (it.mhouseNm || "") : cat === "nrg" ? (it.buildingUse || "") : cat === "sh" ? (it.houseType || "") : (it.buildingUse || "");
  const day = `${it.dealYear}-${String(it.dealMonth).padStart(2, "0")}-${String(it.dealDay || 1).padStart(2, "0")}`;
  // 6번째부터: 층, 건축연도, 건물 종류(집합/일반), 용도지역 — 같은 조건끼리 비교하려고 남긴다
  const s = v => String(v ?? "").trim() || null;
  return [String(it.umdNm || "").trim(), Math.round(area * 100) / 100, amt, String(tag).trim(), day,
    num(it.floor) ?? null, num(it.buildYear) ?? null, s(it.buildingType), s(it.landUse)];
}
function ymList(n) {
  const d = new Date(Date.now() + 9 * 3600e3), out = [];
  for (let i = 0; i < n; i++) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); out.push(`${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, "0")}`); }
  return out;
}
// 주소가 새 버전(…2)으로 바뀌는 경우가 있어, 안 되면 다른 이름을 차례로 시도하고 되는 주소를 기억한다
function urlCandidates(cat) {
  const m = RTMS[cat].url.match(/^(.*\/)(RTMSDataSvc\w+?)(2?)\/(get\w+?)(2?)$/);
  if (!m) return [RTMS[cat].url];
  const [, root, svc, , op] = m, list = [RTMS[cat].url];
  for (const s of [svc + "2", svc]) for (const o of [op, op + "2"]) list.push(`${root}${s}/${o}`);
  return [...new Set(list)];
}
const workingUrl = {}, urlErrors = {};
async function rtmsCall(key, cat, params) {
  const cands = workingUrl[cat] ? [workingUrl[cat]] : urlCandidates(cat);
  let lastErr;
  for (const base of cands) {
    const u = new URL(base);
    Object.entries({ serviceKey: key, ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
    try { const r = parseRtmsXml(await fetchText(u.href)); workingUrl[cat] = base; return r; }
    catch (e) {
      lastErr = e; (urlErrors[cat] ||= {})[base.replace(/^.*1613000\//, "")] = String(e.message).slice(0, 60);
      if (/LIMITED_NUMBER|HTTP 429/i.test(e.message) || workingUrl[cat]) throw e;
    }
  }
  throw lastErr;
}
async function fetchRtmsMonth(key, cat, sggCd, ym) {
  const rows = [];
  for (let page = 1; page <= 20; page++) {
    const { total, items } = await rtmsCall(key, cat, { LAWD_CD: sggCd, DEAL_YMD: ym, pageNo: page, numOfRows: 1000 });
    for (const it of items) { const c = compactDeal(cat, it); if (c) rows.push(c); }
    if (page * 1000 >= total) return { rows, calls: page };
  }
  return { rows, calls: 20 };
}

/* ───────── 비교 계산 ───────── */
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const sameDong = (deal, item) => {
  const u = deal[0]; if (!u) return false;
  const last = item.emd.split(/\s+/).pop();
  return !!last && (u === item.emd || u.endsWith(last) || item.emd.endsWith(u) || item.addr.includes(u));
};
// 건물 용도를 실거래 '건물용도' 값과 맞추기 위한 낱말
const USE_KEYS = ["근린", "업무", "숙박", "판매", "의료", "교육", "공장", "창고", "위락", "운동", "노유자", "종교", "문화"];
const useKey = s => USE_KEYS.find(k => String(s || "").includes(k)) || null;
// 아주 튀는 거래(상·하위 10%)를 빼고 중앙값을 낸다 (표본이 10건 이상일 때)
const trimmedMedian = a => { const s = [...a].sort((x, y) => x - y); if (s.length >= 10) { const k = Math.floor(s.length * 0.1); return median(s.slice(k, s.length - k)); } return median(s); };

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const floorClass = f => f == null ? null : f < 0 ? "B" : f === 1 ? "1" : f <= 3 ? "2-3" : "4+";
const FLOOR_NAME = { B: "지하", "1": "1층", "2-3": "2~3층", "4+": "4층 이상" };

export function compareItem(item, deals) {
  if (!item.cat || !deals) return null;
  if (item.share) return { skip: "지분 물건은 면적 기준 비교에서 뺐어요" };
  // 묶음 물건: 토지·상가·공장은 전체 면적으로 비교해 보고(오차가 커서 표시), 아파트·주택 묶음은 뺀다
  const bundleOk = item.bundle && ["land", "nrg", "indu"].includes(item.cat);
  if (item.bundle && !bundleOk) return { skip: "여러 호실·건물을 묶은 물건이라 면적 기준 비교에서 뺐어요" };
  // 면적: 건축물대장에서 확인한 전유면적이 있으면 그것(실거래도 전용면적 기준)
  const rawArea = item.cat === "land" ? (item.landArea || null) : (item.bldArea || (item.cat === "sh" ? item.landArea : null));
  const area = item.unitArea && item.cat !== "land" && item.cat !== "sh" ? item.unitArea : rawArea;
  if (!area || !item.minp) return null;
  if (!item.apsl) return { skip: "감정가가 없어 비교 결과를 검증할 수 없어 생략했어요" };
  const within = (d, lo, hi) => d[1] >= area * lo && d[1] <= area * hi;
  const dong = deals.filter(d => sameDong(d, item));
  const fc = floorClass(item.unit?.floor), sameFloor = d => fc && floorClass(d[5]) === fc;
  const age = item.useYear || null, sameAge = d => age && d[6] && Math.abs(d[6] - age) <= 10;
  const bt = item.cat === "nrg" || item.cat === "indu" ? (item.unit?.ho ? "집합" : "일반") : null, sameBt = d => bt && d[7] === bt;
  const fl = fc ? ` ${FLOOR_NAME[fc]}` : "";
  const tries = [];
  if (item.cat === "apt" || item.cat === "offi" || item.cat === "rh") {
    const names = [...new Set(deals.map(d => d[3]).filter(n => n && n.length >= 2 && item.title.includes(n)))];
    if (names.length) {
      const same = deals.filter(d => names.includes(d[3]));
      if (fc) tries.push([`같은 단지 비슷한 면적·층(${FLOOR_NAME[fc]})`, same.filter(d => within(d, .85, 1.15) && (fc === "4+" ? floorClass(d[5]) === "4+" || floorClass(d[5]) === "2-3" : sameFloor(d))), 2]);
      tries.push(["같은 단지 비슷한 면적", same.filter(d => within(d, .85, 1.15)), 1]);
      tries.push(["같은 단지", same.filter(d => within(d, .6, 1.6)), 2]);
    }
    if (age) tries.push(["같은 동 비슷한 면적·연식", dong.filter(d => within(d, .85, 1.15) && sameAge(d)), 3]);
    tries.push(["같은 동 비슷한 면적", dong.filter(d => within(d, .85, 1.15)), 3]);
    tries.push(["같은 동 비슷한 면적", dong.filter(d => within(d, .8, 1.2)), 3]);
    if (age) tries.push(["같은 시군구 비슷한 면적·연식", deals.filter(d => within(d, .85, 1.15) && sameAge(d)), 5]);
    tries.push(["같은 시군구 비슷한 면적", deals.filter(d => within(d, .85, 1.15)), 5]);
    tries.push(["같은 시군구 비슷한 면적", deals.filter(d => within(d, .8, 1.2)), 5]);
  } else if (item.cat === "land") {
    const j = item.jimok;
    if (j) {
      tries.push([`같은 동 같은 지목(${j}) 비슷한 넓이`, dong.filter(d => d[3] === j && within(d, .5, 2)), 3]);
      tries.push([`같은 동 같은 지목(${j})`, dong.filter(d => d[3] === j && within(d, .2, 5)), 3]);
    }
    tries.push(["같은 동 토지", dong.filter(d => within(d, .2, 5)), 3]);
    if (j) {
      tries.push([`같은 시군구 같은 지목(${j}) 비슷한 넓이`, deals.filter(d => d[3] === j && within(d, .5, 2)), 5]);
      tries.push([`같은 시군구 같은 지목(${j})`, deals.filter(d => d[3] === j && within(d, .2, 5)), 5]);
    }
  } else {
    const k = useKey(item.usage) || useKey(item.title);
    const sameUse = d => k && String(d[3] || "").includes(k);
    const btName = bt === "집합" ? "구분상가" : bt === "일반" ? "건물 통째" : "";
    // 층으로 잘게 나누면 표본이 적어 오히려 틀렸다 → 층을 빼고 비교한 뒤, 시군구 전체에서 본 '층별 가격 차이'만 곱한다
    if (bt) {
      tries.push([`같은 동 ${btName}${k ? ` ${k}` : ""}`, dong.filter(d => sameBt(d) && (!k || sameUse(d)) && within(d, .4, 2.5)), 4]);
      tries.push([`같은 동 ${btName}`, dong.filter(d => sameBt(d) && within(d, .4, 2.5)), 4]);
      tries.push([`같은 시군구 ${btName}${k ? ` ${k}` : ""}`, deals.filter(d => sameBt(d) && (!k || sameUse(d)) && within(d, .5, 2)), 6]);
    }
    if (k) tries.push([`같은 동 같은 용도(${k})`, dong.filter(d => sameUse(d) && within(d, .5, 2)), 3]);
    tries.push(["같은 동 비슷한 면적", dong.filter(d => within(d, .5, 2)), 3]);
    tries.push(["같은 동", dong.filter(d => within(d, .3, 3)), 3]);
    if (k) tries.push([`같은 시군구 같은 용도(${k})`, deals.filter(d => sameUse(d) && within(d, .5, 2)), 5]);
    tries.push(["같은 시군구", deals.filter(d => within(d, .3, 3)), 5]);
  }
  // 마지막 기준: 거래가 적어도(1~2건) '참고용'으로 시세를 잡는다. 감정가를 절반 이상 섞어 한두 건에 휘둘리지 않게 한다
  const LOW = true;
  if (item.cat === "apt" || item.cat === "offi" || item.cat === "rh") {
    const names = [...new Set(deals.map(d => d[3]).filter(n => n && n.length >= 2 && item.title.includes(n)))];
    if (names.length) tries.push(["같은 단지", deals.filter(d => names.includes(d[3]) && within(d, .5, 2)), 1, LOW]);
    tries.push(["같은 동 비슷한 면적", dong.filter(d => within(d, .6, 1.6)), 1, LOW]);
    tries.push(["같은 시군구 비슷한 면적", deals.filter(d => within(d, .7, 1.4)), 2, LOW]);
  } else if (item.cat === "land") {
    if (item.jimok) tries.push([`같은 동 같은 지목(${item.jimok})`, dong.filter(d => d[3] === item.jimok && within(d, .1, 10)), 1, LOW]);
    tries.push(["같은 동 토지", dong.filter(d => within(d, .1, 10)), 1, LOW]);
    if (item.jimok) tries.push([`같은 시군구 같은 지목(${item.jimok})`, deals.filter(d => d[3] === item.jimok && within(d, .1, 10)), 2, LOW]);
  } else {
    tries.push(["같은 동", dong.filter(d => within(d, .2, 5)), 1, LOW]);
    tries.push(["같은 시군구", deals.filter(d => within(d, .2, 5)), 2, LOW]);
  }
  // 표본이 충분한 기준부터 차례로 계산하되, 감정가와 3배 넘게 차이 나면(면적·용도가 안 맞는 경우가 대부분) 다음 기준으로 넘어간다
  let sawOdd = false;
  for (const [basis, list, min, low] of tries) {
    if (list.length < min) continue;
    const per = list.map(d => d[2] * 10000 / d[1]);
    let perM2 = trimmedMedian(per), floorAdj = null;
    if (bt === "집합" && fc && !item.unit?.fi) {
      // 같은 시군구 구분상가의 층대별 ㎡당 중간값으로, '비교 거래들의 층 구성' 대비 이 물건 층대가 얼마나 비싼지 곱한다 (0.7~1.6배)
      const pool = deals.filter(d => d[7] === "집합" && d[5] != null), pm = d => d[2] * 10000 / d[1];
      const medBy = {}; for (const d of pool) (medBy[floorClass(d[5])] ||= []).push(pm(d));
      for (const k2 of Object.keys(medBy)) medBy[k2] = medBy[k2].length >= 6 ? median(medBy[k2]) : null;
      const inList = list.filter(d => d[5] != null && medBy[floorClass(d[5])]);
      if (medBy[fc] && inList.length >= Math.min(4, list.length)) {
        const base = inList.reduce((s2, d) => s2 + medBy[floorClass(d[5])], 0) / inList.length;
        const f = Math.min(1.6, Math.max(0.7, medBy[fc] / base));
        if (Math.abs(f - 1) >= 0.05) { perM2 *= f; floorAdj = Math.round(f * 100) / 100; }
      }
    }
    const compEst = Math.round(perM2 * area);
    const ap = item.apslAdj || item.apsl;
    if (ap && (compEst > ap * 3 || compEst < ap / 3)) { sawOdd = true; continue; }
    // 비교 거래끼리 가격이 많이 벌어지면(사분위 비율 2배 이상) 그 물건을 직접 본 감정가를 섞는다
    // 신탁공매는 감정가가 오래된 경우가 많아 감정가 무게를 낮춘다
    const spread = list.length >= 4 ? q(per, .75) / q(per, .25) : (list.length >= 2 ? Math.max(...per) / Math.min(...per) : 1);
    let est = compEst, mix = 0;
    if (spread >= 2 || list.length < 3) {
      mix = Math.min(0.6, (spread >= 4 ? 0.6 : spread >= 3 ? 0.5 : spread >= 2 ? 0.35 : 0.25)) * (/신탁/.test(item.org || "") ? 0.5 : 1);
    }
    if (low) mix = Math.max(mix, 0.5);
    if (mix) est = Math.round(Math.exp((1 - mix) * Math.log(compEst) + mix * Math.log(ap)));
    const recent = [...list].sort((a, b) => b[4].localeCompare(a[4])).slice(0, 5)
      .map(d => ({ dong: d[0], area: d[1], amount: d[2] * 10000, tag: d[3] || null, date: d[4], ...(d[5] != null ? { floor: d[5] } : {}) }));
    return {
      basis: `${low ? "참고용(거래 적음) · " : ""}${basis}${floorAdj ? ` · ${FLOOR_NAME[fc]} 보정 ×${floorAdj}` : ""} · 최근 ${MONTHS}개월 ${list.length}건${bundleOk ? " · 묶음 물건 전체 면적 기준" : ""}${item.unitArea && area === item.unitArea ? " · 건축물대장 전유면적" : ""}`, count: list.length,
      perM2: Math.round(perM2), est, area, compEst, spread: Math.round(spread * 10) / 10, ...(mix ? { mix: Math.round(mix * 100) } : {}),
      minVsEst: Math.round((item.minp / est - 1) * 1000) / 10,
      apslVsEst: item.apsl ? Math.round((item.apsl / compEst - 1) * 1000) / 10 : null,
      ...(bundleOk ? { bundle: 1 } : {}), ...(low ? { low: 1 } : {}),
      samples: recent
    };
  }
  if (sawOdd) return { skip: "주변 실거래와 감정가 차이가 너무 커서 비교를 생략했어요" };
  if (item.bundle) return { skip: "여러 필지·건물을 묶은 물건이라 면적 기준 비교에서 뺐어요" };
  return { skip: "비교할 만한 최근 실거래가 부족해요" };
}

/* 법원경매 시군구 코드 → 실거래가(국토부) 코드
   - 법원경매정보의 시군구 코드는 실거래가 코드와 다른 곳이 많다 (예: 서울 금천구 11540↔11545, 인천 부평구 28240↔28237).
     그래서 이름으로 코드표를 먼저 찾고, 코드표에 없는 새 구(화성시 만세구 등)만 법원 코드를 쓴다.
   - 2026-07-01 광주광역시·전라남도가 전남광주통합특별시(12)로 바뀌었고, 실거래가 API는 지난 달 자료까지 새 코드(12xxx)로만 준다. */
const GJ_JN = {
  "광주 동구": "12210", "광주 서구": "12240", "광주 남구": "12270", "광주 북구": "12300", "광주 광산구": "12330",
  "전남 목포시": "12110", "전남 여수시": "12130", "전남 순천시": "12150", "전남 나주시": "12170", "전남 광양시": "12190",
  "전남 담양군": "12710", "전남 곡성군": "12720", "전남 구례군": "12730", "전남 고흥군": "12740", "전남 보성군": "12750",
  "전남 화순군": "12760", "전남 장흥군": "12770", "전남 강진군": "12780", "전남 해남군": "12790", "전남 영암군": "12800",
  "전남 무안군": "12810", "전남 함평군": "12820", "전남 영광군": "12830", "전남 장성군": "12840", "전남 완도군": "12850",
  "전남 진도군": "12860", "전남 신안군": "12870",
};
const GJ_GU = new Set(["동구", "서구", "남구", "북구", "광산구"]);
export function courtLawd(it, sgg) {
  const sido = it.sido || "", name = (it.sgg || "").trim(), court = /^\d{5}$/.test(it.sggCd || "") ? it.sggCd : null;
  if (sido === "광주" || sido === "전남" || /^(29|46|12)/.test(court || "")) {
    const k = GJ_GU.has(name) && (sido === "광주" || /^(29|12[23])/.test(court || "")) ? `광주 ${name}` : `전남 ${name}`;
    if (GJ_JN[k]) return GJ_JN[k];
    if (court?.startsWith("12")) return court;
  }
  const exact = sgg[`${sido} ${name}`];
  if (exact) return exact;
  if (court && name.includes(" ")) return court;           // 코드표에 없는 새 일반구 (화성시 만세구 등)
  return sgg[`${sido} ${name.split(" ")[0]}`] || court || null;
}

/* ───────── 실행 ───────── */
export async function buildAuctions(key, { readJson, writeJson, nowKST, log = console.log }) {
  key = normKey(key);
  const sgg = JSON.parse(await readFile(new URL("./sgg-codes.json", import.meta.url), "utf8"));
  // 2026-12-28: 온비드가 실패해도 법원경매 처리는 계속한다 (예전엔 여기서 멈춰 법원경매 목록까지 갱신이 안 됐음 — 12-27 실제 발생)
  //   온비드 실패 시: 공매 파일(auctions.json·auction-rounds.json)은 지난 것을 그대로 두고, 마지막에 실패로 알린다
  let onbidFail = null;
  let { rows, errors } = await fetchOnbidRows(key, log).catch((e) => ({ rows: [], errors: [String(e.message)] }));
  if (!rows.length) onbidFail = "온비드 응답이 비었어요. " + (errors[0] || "활용신청 승인 여부를 확인하세요.");
  let items = onbidFail ? [] : toAuctionItems(rows, sgg);
  // 온비드 연결이 중간에 끊겨 일부만 받으면(지난번의 70% 미만) 1분 쉬고 한 번 더 받고, 그래도 적으면 이번엔 저장하지 않는다
  // (2026-12-14: 연결 끊김으로 5,940건 → 666건만 저장된 일이 있었음)
  const prevN = ((await readJson("auctions.json", null))?.items || []).filter(i => i.src !== "court").length;
  if (!onbidFail && errors.length && prevN >= 500 && items.length < prevN * 0.7) {
    log(`  온비드: ${items.length}건만 받음 (지난번 ${prevN}건, 오류 ${errors.length}건) → 1분 뒤 다시 받기`);
    await new Promise(r => setTimeout(r, 60e3));
    ({ rows, errors } = await fetchOnbidRows(key, log));
    items = toAuctionItems(rows, sgg);
    if (errors.length && items.length < prevN * 0.7) { onbidFail = `온비드 응답이 일부만 와서(${items.length}건, 지난번 ${prevN}건) 이번엔 공매 목록을 바꾸지 않아요: ${errors[0]}`; items = []; }
  }
  // 광주·전남 공매 물건도 새 코드(12xxx)로 실거래가를 찾는다
  for (const it of items) if (/^(29|46)/.test(it.sggCd || "")) it.sggCd = courtLawd(it, sgg);
  log(`  온비드: 회차 ${rows.length}행 → 진행 중 물건 ${items.length}건${errors.length ? ` (오류 ${errors.length}건: ${errors[0]})` : ""}`);
  // 법원경매 물건도 같은 방법으로 시세를 비교한다 (파일은 따로 저장)
  let courtN = 0;
  try { const ci = courtToItems(await readJson("court-auctions.json", null)); for (const it of ci) it.sggCd = courtLawd(it, sgg); courtN = ci.length; items.push(...ci); log(`  법원경매: 물건 ${ci.length}건 합침`);
    // 매각예정물건(공고 전): 시세 비교는 같이 하고 파일은 court-plan-list.json으로 따로
    const have = new Set(ci.map(i => i.id)), pi = courtToItems(await readJson("court-plan.json", null)).filter(i => !have.has(i.id));
    for (const it of pi) { it.sggCd = courtLawd(it, sgg); it.plan = 1; it.status = "공고 전"; }
    items.push(...pi); if (pi.length) log(`  법원경매 매각예정: ${pi.length}건 합침`); } catch (e) { log("  법원경매 합치기 실패: " + e.message); }
  const onbidOnly = () => items.filter(it => it.src !== "court");

  // 실거래가 캐시: 지난달 이전 자료는 거의 바뀌지 않으므로 한 번 받으면 재사용
  const cache = await readJson("rtms-cache.json", { v: 1, entries: {} });
  const months = ymList(MONTHS), recentSet = new Set(months.slice(0, 2));
  const need = new Map(); // "cat:sgg" -> 물건 수
  for (const it of items) if (it.cat && it.sggCd && !it.share) { const k = `${it.cat}:${it.sggCd}`; need.set(k, (need.get(k) || 0) + 1); }
  const order = [...need.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  let calls = 0; const failedApis = new Map(), callsByApi = {}, apiErrors = {};
  const tasks = [];
  for (const k of order) for (const ym of months) {
    const ck = `${k}:${ym}`, e = cache.entries[ck];
    const stale = !e || (recentSet.has(ym) && Date.now() - Date.parse(e.t) > 3 * 864e5);
    if (stale) tasks.push([k, ym, ck]);
  }
  // 예전 형식(층·건물종류 없음) 캐시는 새 형식으로 다시 받는다. 없는 자료를 먼저 받고 남는 호출로 천천히 바꾼다
  for (const k of order) for (const ym of months) {
    const ck = `${k}:${ym}`, e = cache.entries[ck];
    if (e && !e.v2 && !tasks.some(t => t[2] === ck)) tasks.push([k, ym, ck, "upgrade"]);
  }
  let i = 0;
  async function worker() {
    while (i < tasks.length) {
      const [k, ym, ck] = tasks[i++]; const [cat, sggCd] = k.split(":");
      if (failedApis.has(cat) || (callsByApi[cat] || 0) >= MAX_CALLS_PER_API) continue;
      try {
        const r = await fetchRtmsMonth(key, cat, sggCd, ym); calls += r.calls; callsByApi[cat] = (callsByApi[cat] || 0) + r.calls;
        cache.entries[ck] = { t: new Date().toISOString(), v2: 1, rows: r.rows };
      } catch (e) {
        calls++; callsByApi[cat] = (callsByApi[cat] || 0) + 1;
        const m = String(e.message);
        const why = /LIMITED_NUMBER|HTTP 429/i.test(m) ? "quota" : /SERVICE_KEY|NOT_REGISTERED|ACCESS_DENIED|NO_OPENAPI|UNREGISTERED/i.test(m) ? "auth" : null;
        apiErrors[RTMS[cat].label] = (m.match(/[A-Z_]{8,}_ERROR|[A-Z_]{8,}/)?.[0] || m).slice(0, 80);
        if (why) failedApis.set(cat, why);
      }
    }
  }
  await Promise.all([1, 2, 3, 4].map(worker));
  // 12개월보다 오래된 캐시 정리
  for (const ck of Object.keys(cache.entries)) if (!months.includes(ck.split(":")[2])) delete cache.entries[ck];
  const pending = tasks.filter(([, , ck]) => !cache.entries[ck]).length, upgradeLeft = Object.values(cache.entries).filter(e => !e.v2).length;
  log(`  실거래가: 호출 ${calls}회, 남은 조회 ${pending}건, 새 형식으로 바꿀 자료 ${upgradeLeft}건${failedApis.size ? `, 사용 못한 자료: ${[...failedApis].map(([c, m]) => `${RTMS[c].label}(${m})`).join(", ")}` : ""}`);

  try { await addOnbidDetails(onbidOnly(), cache, key, { log }); } catch (e) { log("  온비드 상세 실패: " + e.message); }
  try { applyPriceIndex(items, await loadPriceIndex(cache, { log }), { log }); } catch (e) { log("  감정가 환산 실패: " + e.message); }
  try { await addBuildingInfo(onbidOnly(), cache, key, { log }); } catch (e) { log("  건축물대장 실패: " + e.message); }
  let compared = 0;
  for (const it of items) {
    if (!it.cat || !it.sggCd) { it.compare = it.cat ? { skip: "시군구 코드를 찾지 못했어요" } : null; continue; }
    const keys = months.map(ym => `${it.cat}:${it.sggCd}:${ym}`);
    if (failedApis.get(it.cat) === "auth" && keys.some(k => !cache.entries[k])) { it.compare = { skip: `${RTMS[it.cat].label} 실거래가 자료를 쓸 수 없어요 (활용신청 확인)` }; continue; }
    if (keys.some(k => !cache.entries[k])) { it.compare = { pending: true, skip: "주변 실거래 시세를 모으는 중이에요" }; continue; }
    it.compare = compareItem(it, keys.flatMap(k => cache.entries[k].rows));
    if (it.compare && !it.compare.skip) compared++;
  }
  // 토지 공시지가 기반 시세 추정·주택 공시가격은 뒤 단계(scripts/court-gsj.mjs, 서울 서버 경유)에서 법원경매와 함께 붙인다
  items.sort((a, b) => (a.bidEnd || "9").localeCompare(b.bidEnd || "9"));
  // 정확도 점검: 실거래로만 낸 추정(감정가 섞기 전)이 감정가와 30% 안에 드는 비율 (종류별)
  const acc = {};
  for (const it of items) { const c = it.compare; if (!c || c.skip || c.src || !c.compEst || !it.apsl) continue; const a = acc[it.cat] ||= { n: 0, in30: 0 }; a.n++; if (Math.abs(c.compEst / (it.apslAdj || it.apsl) - 1) <= 0.3) a.in30++; }
  for (const a of Object.values(acc)) a.pct = Math.round(a.in30 / a.n * 100);
  log("  시세 정확도(감정가 30% 이내): " + Object.entries(acc).map(([k, a]) => `${k} ${a.pct}%(${a.n})`).join(", "));
  // 화면에 필요한 값만 남겨 파일을 가볍게
  const slim = items.map(it => {
    const o = { ...it, area: it.cat === "land" ? it.landArea : (it.bldArea ?? it.landArea) };
    for (const k of ["pnu", "emd", "jimok", "bundle", "sggCd", "rounds", "unit"]) delete o[k];
    if (!o.share) delete o.share;
    if (o.compare?.samples) o.compare = { ...o.compare, samples: o.compare.samples.slice(0, 3) };
    if (o.compare?.pending) o.compare = { pending: true, skip: o.compare.skip };
    return o;
  });
  await writeJson("rtms-cache.json", cache, true);
  // 등급 검증용: 물건마다 '그날 우리가 본 값'을 남겨 두고, 나중에 실제 낙찰 결과와 맞춰 본다 (200일 보관)
  try {
    const snap = await readJson("grade-snap.json", { items: {} }), day = nowKST().slice(0, 10);
    for (const it of slim) {
      if (it.src === "court") continue;
      const c = it.compare && !it.compare.skip && !it.compare.pending ? it.compare : null;
      snap.items[it.id] = { d: day, t: String(it.title || "").slice(0, 50), cat: it.cat || null, u: String(it.usage || "").split(" > ").pop(), org: it.org || "",
        apsl: it.apsl || 0, minp: it.minp || 0, fails: it.fails || 0, sh: it.share ? 1 : 0,
        c: c ? { est: c.est, count: c.count, apslVsEst: c.apslVsEst ?? null, ...(c.src ? { src: c.src } : {}) } : null };
    }
    const cut = new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10);
    for (const [k, v] of Object.entries(snap.items)) if (v.d < cut) delete snap.items[k];
    snap.updatedAt = nowKST();
    await writeJson("grade-snap.json", snap, true);
  } catch (e) { log("  grade-snap 저장 실패: " + e.message); }
  // 회차별 입찰 일정은 상세 화면에서만 쓰므로 따로 저장 (목록 파일을 가볍게)
  // 법원경매 목록은 물건이 많아 늘 같은 값(출처·처분 방식 등)은 빼고 화면에서 채운다
  const courtAll = slim.filter(it => it.src === "court").map(it => { const o = { ...it }; for (const k of ["src", "prpt", "method", "status", "bidStart", "link", "org", "landArea", "bldArea"]) delete o[k]; if (it.cat === "land") o.land = 1; return o; });
  const courtSlim = courtAll.filter(it => !it.plan), planSlim = courtAll.filter(it => it.plan);
  await writeJson("court-plan-list.json", { source: "대법원 법원경매정보 매각예정물건 · 국토교통부 실거래가", updatedAt: nowKST(), count: planSlim.length,
    note: "매각기일은 잡혔지만 매각 공고 전인 물건입니다. 일정·최저가가 바뀌거나 취하될 수 있습니다.", items: planSlim }, true);
  if (courtSlim.length || courtN) await writeJson("court-list.json", {
    source: "대법원 법원경매정보 · 국토교통부 실거래가", updatedAt: nowKST(), count: courtSlim.length,
    note: "법원경매 물건은 매각기일 기준 앞으로 5주 치입니다. 사건 상세(권리관계·명세서)는 법원경매정보에서 확인하세요.",
    stats: { items: courtSlim.length, compared: courtSlim.filter(it => it.compare && !it.compare.skip).length }, items: courtSlim
  }, true);
  const onbidSlim = slim.filter(it => it.src !== "court");
  if (onbidFail) { log(`court-list.json: ${courtSlim.length}건 갱신 · 공매는 지난 목록 유지`); throw new Error(onbidFail); }
  await writeJson("auction-rounds.json", { updatedAt: nowKST(), rounds: Object.fromEntries(items.filter(it => it.rounds).map(it => [it.id, it.rounds])) }, true);
  await writeJson("auctions.json", {
    source: "한국자산관리공사 온비드 · 국토교통부 실거래가 (공공데이터포털)", updatedAt: nowKST(),
    note: `주변 시세 추정은 같은 동네·같은 종류의 최근 ${MONTHS}개월 실거래 ㎡당 중앙값에 물건 면적을 곱한 값입니다. 실제 시세나 낙찰가와 다를 수 있습니다.`,
    stats: { items: onbidSlim.length, compared, accuracy: acc, skips: items.reduce((m, it) => { const k = it.compare?.skip; if (k) m[k] = (m[k] || 0) + 1; return m; }, {}), rtmsCalls: calls, callsByApi, pending, apiErrors, urlErrors: Object.fromEntries(Object.entries(urlErrors).filter(([c]) => !workingUrl[c])), workingUrl },
    items: onbidSlim
  }, true);
  log(`auctions.json: 물건 ${onbidSlim.length}건 · court-list.json: ${courtSlim.length}건, 시세 비교 ${compared}건`);
}
