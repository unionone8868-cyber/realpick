// 경공매 목록을 화면용으로 가볍게 만든다 (화면 속도 개선)
// - court-lite.json / auc-lite.json: 목록·필터·지도·카드에 필요한 값만, 항목 이름을 한 번만 적는 표 형식(fields + rows)으로
// - court-detail/00~47.json: 물건을 열 때만 필요한 값(담당계·전화·매각장소·구조 표시·시세 비교 기준 설명)을 48개 파일로 나눠 둔다
// - 원래 파일(court-list.json, auctions.json)은 서버 함수(AI 의견·관심 물건 알림)가 계속 쓰므로 그대로 둔다
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const rd = async (f) => { try { return JSON.parse(await readFile(new URL(f, ROOT), "utf8")); } catch { return null; } };
const wr = (f, d) => writeFile(new URL(f, ROOT), JSON.stringify(d) + "\n", "utf8");
export const SHARDS = 48;
export const shardOf = (id) => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % SHARDS; };
const DETAIL = ["tel", "place", "struct"];   // 법원경매: 상세 화면에서만 쓰는 값 (담당계 dept는 같은 건물 묶음 기준(org)에 쓰여 목록에 남김)
const CDETAIL = ["basis"];                          // 시세 비교 중 상세 화면에서만 쓰는 값

function table(items, skipTop = [], skipCmp = []) {
  const fields = [], cfields = [], fi = new Map(), ci = new Map();
  for (const it of items) for (const k of Object.keys(it)) if (k !== "compare" && !skipTop.includes(k) && !fi.has(k)) { fi.set(k, fields.length); fields.push(k); }
  for (const it of items) if (it.compare) for (const k of Object.keys(it.compare)) if (!skipCmp.includes(k) && k !== "samples" && !ci.has(k)) { ci.set(k, cfields.length); cfields.push(k); }
  const rows = items.map((it) => {
    const r = fields.map((k) => it[k] ?? null);
    while (r.length && r[r.length - 1] === null) r.pop();
    const c = it.compare ? cfields.map((k) => it.compare[k] ?? null) : 0;
    if (Array.isArray(c)) while (c.length && c[c.length - 1] === null) c.pop();
    return [c, ...r];
  });
  return { fields, cfields, rows };
}

export async function buildLite(log = console.log) {
  const out = {};
  const c = await rd("court-list.json");
  if (c?.items?.length) {
    const t = table(c.items, DETAIL, CDETAIL);
    const meta = { ...c }; delete meta.items;
    await wr("court-lite.json", { ...meta, lite: 1, detailShards: SHARDS, ...t });
    const sh = Array.from({ length: SHARDS }, () => ({}));
    for (const it of c.items) {
      const d = {}; for (const k of DETAIL) if (it[k] != null) d[k] = it[k];
      if (it.compare) for (const k of CDETAIL) if (it.compare[k] != null) d["c_" + k] = it.compare[k];
      if (Object.keys(d).length) sh[shardOf(it.id)][it.id] = d;
    }
    // 첫 화면용: 지금 이후 매각기일이 가까운 순 120건 (경공매 화면 기본 정렬) — 전체 목록이 오기 전에 바로 보여준다
    const nowK = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
    const open = c.items.filter((i) => (i.bidEnd || "") > nowK);
    const first = [...open].sort((a, b) => (a.bidEnd || "9").localeCompare(b.bidEnd || "9")).slice(0, 120);
    const ft = table(first, DETAIL, CDETAIL);
    await wr("court-first.json", { updatedAt: c.updatedAt, first: 1, lite: 1, total: open.length, ...ft });
    // 매각예정물건(공고 전): 따로 court-plan-lite.json (예정 물건을 보거나 검색할 때만 받음). 상세 값은 같은 court-detail 파일에 함께
    const pl = await rd("court-plan-list.json");
    if (pl?.items) {
      const pt = table(pl.items, DETAIL, CDETAIL), pm = { ...pl }; delete pm.items;
      await wr("court-plan-lite.json", { ...pm, lite: 1, ...pt });
      for (const it of pl.items) {
        const d = {}; for (const k of DETAIL) if (it[k] != null) d[k] = it[k];
        if (it.compare) for (const k of CDETAIL) if (it.compare[k] != null) d["c_" + k] = it.compare[k];
        if (Object.keys(d).length) sh[shardOf(it.id)][it.id] = d;
      }
      out.plan = [JSON.stringify(pl).length, JSON.stringify({ ...pm, ...pt }).length];
    }
    await rm(new URL("court-detail/", ROOT), { recursive: true, force: true });
    await mkdir(new URL("court-detail/", ROOT), { recursive: true });
    for (let i = 0; i < SHARDS; i++) await wr(`court-detail/${String(i).padStart(2, "0")}.json`, sh[i]);
    out.court = [JSON.stringify(c).length, JSON.stringify({ ...meta, ...t }).length];
  }
  const a = await rd("auctions.json");
  if (a?.items?.length) {
    const t = table(a.items);
    const meta = { ...a }; delete meta.items;
    await wr("auc-lite.json", { ...meta, lite: 1, ...t });
    out.auc = [JSON.stringify(a).length, JSON.stringify({ ...meta, ...t }).length];
  }
  for (const [k, [b, l]] of Object.entries(out)) log(`화면용 목록(${k}): ${(b / 1e6).toFixed(1)}MB → ${(l / 1e6).toFixed(1)}MB`);
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) await buildLite();
