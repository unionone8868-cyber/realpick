// 법원경매정보(courtauction.go.kr) 부동산 경매 물건 수집 → court-auctions.json
// - 브라우저(Playwright)로 물건상세검색 화면을 열고, 그 화면 안에서 사이트와 같은 검색 요청을 보낸다.
// - 호출 사이 2.5~3.5초 쉬고, 차단(ipcheck=false) 신호가 오면 즉시 멈춘다.
// - 사람 이름(채무자·소유자 등)과 비고란은 저장하지 않는다.
import { chromium } from 'playwright';
import fs from 'node:fs';
import proj4 from 'proj4';
/* 목록의 WGS84 좌표는 정수로 잘려 오므로, 함께 오는 KATEC(TM) 좌표를 변환해 쓴다 */
const KATEC = '+proj=tmerc +lat_0=38 +lon_0=128 +k=0.9999 +x_0=400000 +y_0=600000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43';
const toWgs = (x, y) => { try { const [lo, la] = proj4(KATEC, 'WGS84', [x, y]); return la > 33 && la < 39 && lo > 124 && lo < 132 ? [+la.toFixed(6), +lo.toFixed(6)] : null } catch { return null } };
const B = 'https://www.courtauction.go.kr';
// COURT_MODE=plan: '매각예정물건'(매각기일은 잡혔지만 아직 매각 공고 전인 물건)을 따로 받아 court-plan.json에 저장 (2026-12 추가)
const PLAN = process.env.COURT_MODE === 'plan';
const DAYS = +(process.env.COURT_DAYS || 35), DRY = !!process.env.COURT_DRY, DIAG = !!process.env.COURT_DIAG, ONLY = (process.env.COURT_ONLY || '').split(',').filter(Boolean), MAXP = +(process.env.COURT_MAXPAGES || 80);
const sleep = ms => new Promise(r => setTimeout(r, ms)), pause = () => sleep(2500 + Math.random() * 1000);
const kst = d => new Date(Date.now() + 9 * 3600e3 + d * 86400e3).toISOString().slice(0, 10).replace(/-/g, '');
const strip = v => typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() : v;
const num = v => { const n = +String(v ?? '').replace(/[^\d.-]/g, ''); return isFinite(n) && String(v ?? '').trim() !== '' ? n : null };
const ymd = v => /^\d{8}$/.test(v || '') ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : null;
const hm = v => /^\d{4}$/.test(v || '') ? `${v.slice(0, 2)}:${v.slice(2)}` : null;
const SIDO = { '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '광주광역시': '광주', '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원특별자치도': '강원', '강원도': '강원', '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '전라북도': '전북', '전라남도': '전남', '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주' };
const sidoShort = s => SIDO[s] || (s || '').replace(/(특별자치도|특별자치시|특별시|광역시|도)$/, '').slice(0, 2);
// 주소에 시·도가 빠진 물건은 법정동 코드 앞 두 자리로 시·도를 정한다
const SDCD = { 11: '서울', 26: '부산', 27: '대구', 28: '인천', 29: '광주', 30: '대전', 31: '울산', 36: '세종', 41: '경기', 42: '강원', 51: '강원', 43: '충북', 44: '충남', 45: '전북', 52: '전북', 46: '전남', 47: '경북', 48: '경남', 50: '제주' };
const sidoOfRow = (r, sido) => SIDO[sido] || SDCD[String(r.srchHjguSiguCd || r.daepyoSidoCd || '').slice(0, 2)] || sidoShort(sido);
function catOf(r) { const u = strip(r.dspslUsgNm) || ''; if (/근린|상가|점포|사무|업무|숙박|공장|창고|의료|교육|종교|판매|운동|위락|주유/.test(u)) return 'com'; if (/아파트|다세대|연립|빌라|주택|다가구|오피스텔|도시형/.test(u)) return 'res'; if (r.lclsUtilCd === '10000' || /토지|대지|전|답|임야|잡종|과수|목장|도로|구거/.test(u)) return 'land'; return 'etc' }
// 매각 전 관심 신호: 법원 사이트 조회수(inqCnt)·관심물건 등록 수(gwansMulRegCnt) → court-interest.json (경쟁 물건 예측용)
const INT = new Map();
function map(r) {
  INT.set('C' + (r.boCd || '') + '-' + (r.saNo || '') + '-' + (r.maemulSer || '1'), [ymd(r.maeGiil), num(r.inqCnt) || 0, num(r.gwansMulRegCnt) || 0]);
  const minA = num(r.minArea), maxA = num(r.maxArea), apsl = num(r.gamevalAmt), minp = num(r.notifyMinmaePrice1) || num(r.minmaePrice); // minmaePrice는 직전 기일 최저가라, 이번 매각기일 최저가(notifyMinmaePrice1)를 먼저 쓴다 (2026-12 확인: 광주지법 50건 중 46건 차이)
  const sido = strip(r.hjguSido), addr = [sido, strip(r.hjguSigu), strip(r.hjguDong)].filter(Boolean).join(' ');
  const full = strip(r.printSt) || strip(r.convAddr) || [addr, strip(r.hjguRd), strip(r.daepyoLotno), strip(r.buldNm)].filter(Boolean).join(' ');
  return {
    id: 'C' + (r.boCd || '') + '-' + (r.saNo || '') + '-' + (r.maemulSer || '1'), src: 'court',
    caseNo: strip(r.srnSaNo) || strip(r.printCsNo) || r.saNo, item: num(r.maemulSer) || 1, court: strip(r.jiwonNm), dept: strip(r.jpDeptNm), tel: strip(r.tel) || null,
    title: full, addr, sido: sidoOfRow(r, sido), sgg: strip(r.hjguSigu), emd: strip(r.hjguDong) || null, sggCd: (r.srchHjguSiguCd || r.daepyoSiguCd || '').slice(0, 5) || null,
    usage: strip(r.dspslUsgNm) || null, uc: [r.lclsUtilCd, r.mclsUtilCd, r.sclsUtilCd], cat: catOf(r), jimok: strip(r.jimokList) || null,
    area: maxA || minA || null, struct: strip(r.pjbBuldList) || strip(r.jimokList) || null, unit: strip(r.buldList) || null,
    apsl, minp, ratio: apsl && minp ? Math.round(minp / apsl * 1000) / 10 : null, fails: num(r.yuchalCnt) || 0,
    saleDate: ymd(r.maeGiil), saleTime: hm(r.maeHh1), place: strip(r.maePlace) || null, status: r.mulStatcd || null,
    ...(() => { const w = num(r.xCordi) && num(r.yCordi) ? toWgs(num(r.xCordi), num(r.yCordi)) : null; return w ? { la: w[0], lo: w[1], geo: 'c' } : {} })()
  };
}
const browser = await chromium.launch();
const page = await (await browser.newContext({ locale: 'ko-KR' })).newPage();
let tmpl = null;
// 법원 사이트가 계속 통신을 열어 두는 때가 있어 networkidle을 못 기다리면 화면이 뜬 것만 보고 넘어간다
async function openPage(u) { try { await page.goto(u, { waitUntil: 'networkidle', timeout: 60000 }) } catch { await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90000 }); await sleep(5000) } }
page.on('request', q => { if (q.url().includes('searchControllerMain') && !tmpl && (!PLAN || (q.postData() || '').includes('PGJ157'))) tmpl = JSON.parse(q.postData()) });
if (PLAN) {
  // 메뉴 '매각예정물건'을 눌러 화면을 연 뒤 검색 → 사이트가 보내는 요청 형식(기간 포함)을 그대로 쓴다
  await openPage(B + '/pgj/index.on'); await sleep(3000);
  await page.evaluate(() => document.querySelector('#mf_wfm_header_anc_dspslSchdGdsSrch')?.click()); await sleep(8000);
  if (!tmpl) { try { await page.locator('input[type=button][value="검색"]').first().click(); await sleep(6000) } catch {} }
} else {
  await openPage(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00'); await page.waitForSelector('#mf_wfm_mainFrame_sbx_rletCortOfc', { timeout: 60000 });
  await sleep(2500);
  await page.selectOption('#mf_wfm_mainFrame_sbx_rletCortOfc', { index: 1 }); await sleep(2000);
  await page.click('input[type=button][value="검색"]'); await sleep(6000);
}
if (!tmpl) { console.error('검색 요청 형식을 잡지 못했어요'); process.exit(1) }
async function search(page_, size, cort) {
  const b = JSON.parse(JSON.stringify(tmpl)); Object.assign(b.dma_pageInfo, { pageNo: page_, pageSize: size, totalYn: 'Y' });
  Object.assign(b.dma_srchGdsDtlSrchInfo, PLAN ? { cortOfcCd: cort } : { cortOfcCd: cort, bidBgngYmd: kst(0), bidEndYmd: kst(DAYS) });
  return page.evaluate(async body => {
    const r = await fetch('/pgj/pgjsearch/searchControllerMain.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json', 'submissionid': 'mf_wfm_mainFrame_sbm_selectGdsDtlSrch', 'sc-userid': 'SYSTEM' }, body: JSON.stringify(body) });
    const t = await r.text(); try { return { s: r.status, j: JSON.parse(t) } } catch { return { s: r.status, raw: t.slice(0, 200) } }
  }, b);
}
// 전국 한 번에 되는지, 한 페이지 몇 건까지 되는지 확인
// 전국을 한 번에 넘기면 페이지 사이 순서가 흔들려 겹치거나 빠지는 물건이 생긴다 → 법원별로 나눠 받는다
const SIZE = 50, t = {};
let CORTS = await page.$$eval('#mf_wfm_mainFrame_sbx_rletCortOfc option', o => o.map(x => x.value).filter(v => /^B\d{6}$/.test(v)));
if (!CORTS.length) CORTS = await page.evaluate(async () => { const r = await fetch('/pgj/pgjComm/selectCortOfcCdLst.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json' }, body: '{}' }); const j = await r.json(); return (j.data?.result || []).map(x => x.cortOfcCd).filter(v => /^B\d{6}$/.test(v)) }).catch(() => []);
if (!CORTS.length) CORTS = await page.evaluate(async () => { const r = await fetch('/pgj/pgj002/selectCortOfcLst.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json' }, body: JSON.stringify({ cortExecrOfcDvsCd: '00079B' }) }); const j = await r.json(); return (j.data?.cortOfcLst || []).map(x => x.code).filter(v => /^B\d{6}$/.test(v)) }).catch(() => []);
console.log(PLAN ? '매각예정물건 · 기간 ' + tmpl.dma_srchGdsDtlSrchInfo.bidBgngYmd + '~' + tmpl.dma_srchGdsDtlSrchInfo.bidEndYmd : '', '법원 수', CORTS.length);
if (!CORTS.length) { console.error('법원 목록을 읽지 못했어요'); process.exit(1) }
if (ONLY.length) CORTS = CORTS.filter(c => ONLY.includes(c));
const out = new Map(); let calls = 0, blocked = false;
const FAILED = new Set(); // 오류 난 법원·차단으로 못 받은 법원 → 저장할 때 지난번 물건을 그대로 이어 쓴다
// 점검(COURT_DIAG): 법원별 총건수·받은 줄 수·서로 다른 물건 수, 겹친 줄이 같은 매각기일인지 다른 기일인지 센다 (저장 안 함)
const DG = { raw: 0, sameDate: 0, diffDate: 0, rows: [], dist: { adj: 0, page: 0, far: 0 }, keys: {} };
for (const cort of CORTS) {
  let pg = 1, total = null; const seen = new Map(), rawN = { n: 0 }, firstRow = new Map(), firstPos = new Map();
  while (pg <= MAXP) {
    await pause(); const r = await search(pg, SIZE, cort); calls++;
    const d = r.j?.data; if (d && d.ipcheck === false || /차단/.test(r.j?.message || '')) { blocked = true; console.log('차단 신호 → 멈춤'); break }
    if (r.s !== 200 || !d) { console.log('오류', cort, pg, r.s, r.raw || r.j?.message); FAILED.add(cort); break }
    total = num(d.dma_pageInfo?.totalCnt); const rows = d.dlt_srchResult || [];
    if (DIAG && pg === 1 && !DG.keysShown) { DG.keysShown = 1; const r0 = rows[0] || {}; console.log('[점검] 칸 이름·값', JSON.stringify(Object.fromEntries(Object.entries(r0).filter(([k, v]) => /cd|lotno|bun|ji|dong|rd|addr|pnu|sigu|sido/i.test(k)).map(([k, v]) => [k, String(v).slice(0, 40)])))) }
    for (const row of rows) { const m = map(row); if (DIAG) { rawN.n++; DG.raw++; const pd = seen.get(m.id);
        if (pd != null) { if (pd === m.saleDate) DG.sameDate++; else DG.diffDate++;
          const d = rawN.n - firstPos.get(m.id); DG.dist[d === 1 ? 'adj' : d < SIZE ? 'page' : 'far']++;
          const a = firstRow.get(m.id); for (const k of new Set([...Object.keys(a), ...Object.keys(row)])) if (JSON.stringify(a[k]) !== JSON.stringify(row[k])) DG.keys[k] = (DG.keys[k] || 0) + 1 }
        else { firstRow.set(m.id, row); firstPos.set(m.id, rawN.n) }
        seen.set(m.id, m.saleDate) } out.set(m.id, m) }
    if (pg === 1) process.stdout.write(`${cort}:${total} `);
    if (!rows.length || pg * SIZE >= (total || 0)) break; pg++;
    if (DRY && pg > 1) break;
  }
  if (DIAG) DG.rows.push(`${cort} 총${total} 받은줄${rawN.n} 물건${seen.size}`);
  if (blocked) { for (const c of CORTS.slice(CORTS.indexOf(cort))) FAILED.add(c); break; }
  if (DRY && CORTS.indexOf(cort) >= 2) break;
}
if (DIAG) { console.log('\n[점검]', DG.rows.join(' | ')); console.log('[점검] 받은 줄', DG.raw, '· 서로 다른 물건', out.size, '· 겹친 줄(같은 기일)', DG.sameDate, '· 겹친 줄(다른 기일)', DG.diffDate); console.log('[점검] 겹친 줄 거리', JSON.stringify(DG.dist), '· 서로 다른 칸', JSON.stringify(Object.entries(DG.keys).sort((a, b) => b[1] - a[1]).slice(0, 25))); await browser.close(); process.exit(0) }
console.log('');
await browser.close();
// 2026-12-28: 일부 법원만 실패하면 그 법원 물건이 통째로 빠진 채 저장되던 문제 → 그 법원은 지난번 물건(매각기일이 안 지난 것)을 이어 쓴다
//   단, 이번에 새로 받은 물건이 지난번의 85%보다 적으면 저장하지 않고 실패로 끝내 알림을 보낸다 (옛 자료로 채워 '방금 갱신'처럼 보이는 일 방지)
const fresh = out.size;
let prevCount = 0; try { prevCount = JSON.parse(fs.readFileSync(PLAN ? 'court-plan.json' : 'court-auctions.json', 'utf8')).count || 0 } catch {}
if (!DRY && !DIAG && !ONLY.length && (blocked || FAILED.size) && prevCount && fresh < prevCount * 0.85) { // 전부 정상으로 받았으면 줄어도 실제 변화(휴정기 등)로 보고 저장
  console.log('::error::새로 받은 물건', fresh, '건이 지난번', prevCount, '건의 85%보다 적어 저장하지 않음', blocked ? '(차단 신호)' : '', '못 받은 법원:', [...FAILED].join(','));
  process.exit(1);
}
if (FAILED.size && !DRY && !DIAG) {
  let prevItems = []; try { prevItems = JSON.parse(fs.readFileSync(PLAN ? 'court-plan.json' : 'court-auctions.json', 'utf8')).items || [] } catch {}
  const today0 = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); let kept = 0;
  for (const p of prevItems) {
    const cort = String(p.id || '').slice(1).split('-')[0];
    if (FAILED.has(cort) && !out.has(p.id) && (!p.saleDate || p.saleDate.slice(0, 10) >= today0)) { out.set(p.id, p); kept++ }
  }
  console.log('못 받은 법원', [...FAILED].join(','), '→ 지난번 물건', kept, '건 이어 씀');
}
const items = [...out.values()].sort((a, b) => (a.saleDate || '').localeCompare(b.saleDate || ''));
const geo = items.filter(i => i.la).length;
console.log('수집', items.length, '건 · 좌표', geo, '· 호출', calls, blocked ? '· 차단으로 중단' : '');
if (blocked) console.log('::warning::법원 사이트 차단 신호로 중간에 멈춤 (받은 만큼만 반영, 못 받은 부분은 지난번 자료 유지)');
if (DRY) { console.log('예시', JSON.stringify(items.slice(0, 2))); process.exit(0) }
if (!items.length || blocked && items.length < 100) { console.log('결과가 비어 기존 파일을 유지해요'); process.exit(0) }
// 차단으로 중간에 멈췄으면, 지난번보다 많이 적을 때는 기존 파일을 그대로 둔다 (물건이 목록에서 통째로 빠지는 일 방지)
if (blocked) { let prev = 0; try { prev = JSON.parse(fs.readFileSync(PLAN ? 'court-plan.json' : 'court-auctions.json', 'utf8')).count || 0 } catch {} if (items.length < prev * 0.9) { console.log('차단으로 일부만 받아(', items.length, '/ 지난번', prev, ') 기존 파일을 유지해요'); process.exit(0) } }
if (PLAN) {
  // 이미 공고된 물건(court-auctions.json)과 겹치면 뺀다
  let have = new Set(); try { have = new Set(JSON.parse(fs.readFileSync('court-auctions.json', 'utf8')).items.map(i => i.id)) } catch {}
  const plan = items.filter(i => !have.has(i.id) && i.saleDate);
  const w = tmpl.dma_srchGdsDtlSrchInfo;
  fs.writeFileSync('court-plan.json', JSON.stringify({ source: '대법원 법원경매정보 매각예정물건(courtauction.go.kr)', updatedAt: new Date().toISOString(), window: [w.bidBgngYmd, w.bidEndYmd], note: '매각기일은 잡혔지만 매각 공고 전인 물건. 일정·가격이 바뀔 수 있음. 사람 이름·비고는 저장하지 않음.', count: plan.length, items: plan }));
  console.log('예정물건 저장', plan.length, '건 (공고된 물건과 겹친', items.length - plan.length, '건 제외)');
  process.exit(0);
}
{ // 관심 신호 기록: 물건마다 매각기일 전 마지막으로 본 값 [매각기일, 조회수, 관심등록 수, 기록일]. 60일 보관
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); let prevI = {}; try { prevI = JSON.parse(fs.readFileSync('court-interest.json', 'utf8')).ids || {} } catch {}
  for (const [id, [d, v, w]] of INT) if (d && d >= today) prevI[id] = [d, v, w, today];
  const cutI = new Date(Date.now() + 9 * 3600e3 - 60 * 864e5).toISOString().slice(0, 10);
  for (const id in prevI) if (!prevI[id][0] || prevI[id][0] < cutI) delete prevI[id];
  fs.writeFileSync('court-interest.json', JSON.stringify({ updatedAt: new Date().toISOString(), note: 'id: [매각기일, 법원 사이트 조회수, 관심물건 등록 수, 기록일] — 매각기일 전 마지막 기록', ids: prevI }));
}
fs.writeFileSync('court-auctions.json', JSON.stringify({ source: '대법원 법원경매정보(courtauction.go.kr)', updatedAt: new Date().toISOString(), window: [kst(0), kst(DAYS)], note: '매각기일 기준 오늘부터 ' + DAYS + '일. 사람 이름·비고는 저장하지 않음.', count: items.length, items }));
