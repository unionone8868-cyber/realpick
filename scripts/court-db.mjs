// 법원경매 목록(공고 물건 + 공고 전 예정 물건)을 Supabase 표(court_items)에 올린다 → 화면은 필요한 만큼만 서버에서 받아 간다
// - update-data 작업에서 lite.mjs 다음에 실행. GitHub 서명 토큰(OIDC)으로 court-sync 서버 함수만 부른다 (비밀번호 없음)
// - 새 묶음에 다 넣고 마지막에 한 번에 바꿔 끼우므로, 중간에 실패해도 이용자는 이전 목록을 본다
// - 아래 묶기·싼 물건 기준은 js/02-auctions.js(aucBldg·aucGKey), js/03-report.js(cheapOK)와 같아야 한다
import { readFile } from "node:fs/promises";
const URL_ = "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/court-sync";
const DETAIL = ["tel", "place", "struct"];
const rd = async (f) => {
  try {
    return JSON.parse(await readFile(new URL("../" + f, import.meta.url), "utf8"));
  } catch {
    return null;
  }
};

export function aucBldg(t) {
  return String(t || "")
    .replace(/\s+(제?\s?[A-Za-z]?\d+(-\d+)?\s?(층|호))(\s*[,및]\s*(제?\s?[A-Za-z]?\d+(-\d+)?\s?(층|호)))*/g, " ")
    .replace(/\s+외\s*\d+\s*(세대|개호|호실|필지)?/g, " ")
    .replace(/\s+(근린생활시설|아파트|오피스텔|다세대주택|업무시설|도시형생활주택|숙박시설|공장|창고|상가)(\s*등)?\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s,]+$/, "")
    .trim();
}
export function aucGKey(it) {
  const t = String(it.title || "");
  const m = t.match(/^(.+?(?:동|리|가|로|길)\d*\s*(?:산\s*)?\d+(?:-\d+)?)(?=[\s,]|$)/);
  return (m ? m[1] : aucBldg(t)) + "|" + (it.bidEnd || "").slice(0, 10) + "|" + (it.org || "");
}
const tooCheap = (i) => !!(i.compare && !i.compare.skip && i.compare.minVsEst != null && i.compare.minVsEst <= -70);
const cmpOdd = (i) => !!(i.compare && !i.compare.skip && ((i.compare.apslVsEst != null && i.compare.apslVsEst <= -40) || tooCheap(i)));
const overApsl = (i) => !!(+i.apsl && +i.minp > +i.apsl * 1.05);
const cheapOK = (i) => !!(i.compare && !i.compare.skip && !i.compare.bundle && !i.compare.src && !cmpOdd(i) && !overApsl(i));

// 매각물건명세서 요약(court_blur가 읽어 둔 권리 표시: 기호·인수 가능 보증금·최선순위 설정일·명세서 작성일, 이름·원문 없음)
//   명세서가 나온(작성일 있는) 물건만 d.rt = [기호들, 보증금(만 원), 최선순위 설정일, 명세서 작성일] 로 붙인다
const PUB = "https://yyfpkwxqgmwqslsdbilf.supabase.co/storage/v1/object/public/court-photos/";
let RIGHTS = {};
export async function loadRights(log = console.log) {
  const R = {};
  for (let d = 0; d < 10; d++) {
    try {
      const r = await fetch(PUB + `rights-${d}.json?t=${Date.now()}`);
      if (r.ok) Object.assign(R, (await r.json()).ids || {});
    } catch {}
  }
  RIGHTS = R;
  const n = Object.values(R).filter((v) => v?.[4]).length;
  log(`court-db: 명세서 권리 표시 ${n}건 (읽은 물건 ${Object.keys(R).length}건)`);
  return R;
}
export function toRow(src, plan) {
  const it = { ...src };
  for (const k of DETAIL) delete it[k];
  {
    const r = RIGHTS[it.id];
    if (r && r[4]) it.rt = [r[1] || "", r[2] ?? null, r[3] || null, r[4], ...(r[5] ? [r[5]] : [])];
  } // rt[4] = 현황조사서 임차인 요약 (court_blur.py tenants())
  if (it.compare) {
    it.compare = { ...it.compare };
    delete it.compare.samples;
    delete it.compare.basis;
  }
  if (plan) it.plan = 1;
  const org = [it.court, it.dept].filter(Boolean).join(" "),
    land = !!(it.land || it.cat === "land");
  const g = { ...it, org },
    title = String(it.title || "");
  const grouped = aucBldg(title) !== title.trim();
  const c = it.compare;
  return {
    id: it.id,
    plan: !!plan,
    sido: it.sido || null,
    sgg: it.sgg || null,
    cat: it.cat || null,
    usage_t:
      String(it.usage || "")
        .split(" > ")
        .pop() || null,
    org,
    apsl: it.apsl ?? null,
    minp: it.minp ?? null,
    ratio: it.ratio ?? null,
    fails: it.fails || 0,
    bid_end: it.bidEnd || null,
    la: it.landArea ?? (land ? (it.area ?? null) : null),
    ba: it.bldArea ?? (land ? null : (it.area ?? null)),
    share: !!it.share || /지분/.test(title),
    cheap: cheapOK(it) && c.minVsEst < 0,
    mve: c && !c.skip && c.minVsEst != null ? c.minVsEst : null,
    gkey: grouped ? aucGKey(g) : null,
    gname: aucBldg(title),
    txt: [title, it.addr, org, it.caseNo, it.id].filter(Boolean).join(" "),
    lat: it.la ?? null,
    lon: it.lo ?? null,
    d: it,
  };
}

async function oidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL,
    t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error("GitHub 서명 토큰을 받을 수 없어요 (id-token: write 권한 필요)");
  const r = await fetch(u + "&audience=realpick-court-sync", { headers: { Authorization: "Bearer " + t } });
  return (await r.json()).value;
}
let TOK = null,
  TOK_AT = 0;
async function call(body) {
  for (let k = 0; ; k++) {
    if (!TOK || Date.now() - TOK_AT > 240e3) {
      TOK = await oidc();
      TOK_AT = Date.now();
    }
    try {
      const r = await fetch(URL_, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOK },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      if (r.status < 500 || k >= 3) throw new Error(`court-sync ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    } catch (e) {
      if (k >= 3) throw e;
    }
    await new Promise((s) => setTimeout(s, 5000 * (k + 1)));
  }
}

export async function syncCourtDb(log = console.log) {
  const c = await rd("court-list.json");
  // 예정 물건: 같은 작업에서 만든 court-plan-list.json, 없으면 저장소에 있는 court-plan-lite.json(표 형식)을 풀어 쓴다
  let p = await rd("court-plan-list.json");
  if (!p) {
    const l = await rd("court-plan-lite.json");
    if (l?.rows)
      p = {
        updatedAt: l.updatedAt,
        items: l.rows.map((r) => {
          const o = {};
          for (let i = 1; i < r.length; i++) if (r[i] !== null) o[l.fields[i - 1]] = r[i];
          if (Array.isArray(r[0])) {
            const co = {};
            r[0].forEach((v, i) => {
              if (v !== null) co[l.cfields[i]] = v;
            });
            o.compare = co;
          }
          return o;
        }),
      };
  }
  if (!c?.items?.length) {
    log("court-db: 목록 없음 → 건너뜀");
    return;
  }
  await loadRights(log);
  const have = new Set(c.items.map((i) => i.id));
  const rows = [...c.items.map((i) => toRow(i, false)), ...(p?.items || []).filter((i) => !have.has(i.id)).map((i) => toRow(i, true))];
  const sggs = {},
    usages = {};
  for (const r of rows) {
    if (r.sido) (sggs[r.sido] ||= new Set()).add(r.sgg || "");
    if (r.usage_t) usages[r.usage_t] = (usages[r.usage_t] || 0) + 1;
  }
  const info = {
    updatedAt: c.updatedAt,
    planUpdatedAt: p?.updatedAt || null,
    open: c.items.length,
    plan: rows.length - c.items.length,
    note: c.note || "",
    sggs: Object.fromEntries(Object.entries(sggs).map(([k, v]) => [k, [...v].filter(Boolean).sort()])),
    usages: Object.entries(usages).sort((a, b) => b[1] - a[1]),
  };
  const t0 = Date.now();
  const { batch } = await call({ op: "begin" });
  const N = 800;
  for (let i = 0; i < rows.length; i += N) await call({ op: "rows", batch, rows: rows.slice(i, i + N) });
  const r = await call({ op: "commit", batch, count: rows.length, updatedAt: new Date().toISOString(), info });
  log(
    `court-db: ${rows.length}건(예정 ${info.plan}) → 묶음 ${batch} 반영 · ${((Date.now() - t0) / 1000).toFixed(0)}초 · 정리 ${r.cleaned ? "완료" : "실패"}`,
  );
}
if (import.meta.url === `file://${process.argv[1]}`) await syncCourtDb();
