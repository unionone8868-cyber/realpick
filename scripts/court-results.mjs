// 법원경매 매각결과(낙찰·유찰) 수집 → court-results.json
// - 법원경매정보 '매각결과검색' 화면을 열고, 그 화면 안에서 사이트와 같은 검색 요청을 보낸다.
// - 전국 × 용도(중분류) × 결과(매각/유찰)로 최근 매각기일 결과를 받는다. 매일 돌면 날마다 새 기일 결과가 쌓인다.
// - 한 페이지 최대 50건(사이트 제한). 물건 수집과 다른 시간(저녁)에 따로 돌린다.
// - 호출 사이 2.5~3.5초 쉬고, 차단(ipcheck=false) 신호가 오면 즉시 멈춘다.
// - 사람 이름과 비고란은 저장하지 않는다. 60일치만 보관한다 (월별 통계는 market.json에 따로 남는다).
import { chromium } from 'playwright';
import fs from 'node:fs';
import { courtCat } from './auctions.mjs';
// 같은 건물·단지를 알아보는 열쇠: '시군구|동(리) 본번' (예: '강서구|화곡동 869') — 화면(js/03-court.js)의 bldKey와 같은 규칙
const bldKey = (sgg, t) => { const m = String(t || '').replace(/\s+/g, ' ').match(/(\S+?(?:동|리|가)\d*)\s+(?:산\s*)?(\d+)(?:-\d+)?/); return m ? `${sgg || ''}|${m[1]} ${m[2]}` : null; };
const B = 'https://www.courtauction.go.kr';
const DRY = !!process.env.COURT_DRY, KEEP_DAYS = 60, SIZE = 50, MAXP = 200;
const sleep = ms => new Promise(r => setTimeout(r, ms)), pause = () => sleep(2500 + Math.random() * 1000);
const num = v => { const n = +String(v ?? '').replace(/[^\d.-]/g, ''); return isFinite(n) && String(v ?? '').trim() !== '' ? n : null };
const ymd = v => /^\d{8}$/.test(v || '') ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : null;
const strip = v => typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : v;
const SIDO = { '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '광주광역시': '광주', '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원특별자치도': '강원', '강원도': '강원', '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '전라북도': '전북', '전라남도': '전남', '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주' };
const SDCD = { 11: '서울', 26: '부산', 27: '대구', 28: '인천', 29: '광주', 30: '대전', 31: '울산', 36: '세종', 41: '경기', 42: '강원', 51: '강원', 43: '충북', 44: '충남', 45: '전북', 52: '전북', 46: '전남', 47: '경북', 48: '경남', 50: '제주' };
const sidoShort = s => SIDO[s] || (s || '').replace(/(특별자치도|특별자치시|특별시|광역시|도)$/, '').slice(0, 2);
// 용도 중분류 (토지 1개, 건물 4개)
const USG = [['10000', '10100'], ['20000', '20100'], ['20000', '21100'], ['20000', '22100'], ['20000', '23100']];
const STAT = [['02', 1], ['03', 0]];   // 매각, 유찰

const browser = await chromium.launch();
const page = await (await browser.newContext({ locale: 'ko-KR' })).newPage();
// 첫 화면(물건 수집과 같은 주소)으로 세션을 연 뒤, 매각결과 화면은 열리면 열고 안 열려도 그대로 진행한다 (검색 요청은 같은 사이트 안에서 보내면 된다)
await page.goto(B + '/pgj/index.on', { waitUntil: 'networkidle', timeout: 90000 }); await sleep(3000);
try { await page.goto(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ158M00.xml', { waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) { console.log('매각결과 화면 열기 실패 → 첫 화면에서 진행:', e.name); }
await sleep(4000);
async function search(lcl, mcl, st, pageNo) {
  return page.evaluate(async ([lcl, mcl, st, pageNo, size]) => {
    const body = { dma_pageInfo: { pageNo, pageSize: size, bfPageNo: '', startRowNo: '', totalCnt: '', totalYn: 'Y', groupTotalCount: '' },
      dma_srchGdsDtlSrchInfo: { statNum: '3', pgmId: 'PGJ158M01', cortStDvs: '1', cortOfcCd: '', jdbnCd: '', csNo: '', rprsAdongSdCd: '', rprsAdongSggCd: '', rprsAdongEmdCd: '', rdnmSdCd: '', rdnmSggCd: '', rdnmNo: '', auctnGdsStatCd: st, lclDspslGdsLstUsgCd: lcl, mclDspslGdsLstUsgCd: mcl, sclDspslGdsLstUsgCd: '', dspslAmtMin: '', dspslAmtMax: '', aeeEvlAmtMin: '', aeeEvlAmtMax: '', flbdNcntMin: '', flbdNcntMax: '', lafjOrderBy: '' } };
    const r = await fetch('/pgj/pgjsearch/selectDspslSchdRsltSrch.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json', 'submissionid': 'mf_wfm_mainFrame_sbm_selectDspslRsltSrch', 'SC-Userid': 'SYSTEM' }, body: JSON.stringify(body) });
    const t = await r.text(); try { return { s: r.status, j: JSON.parse(t) } } catch { return { s: r.status, raw: t.slice(0, 200) } }
  }, [lcl, mcl, st, pageNo, SIZE]);
}
// 행: [물건번호, 매각기일, 매각1/유찰0, 매각가, 최저가, 감정가, 시도, 시군구, 종류, 유찰횟수, 면적, 건물열쇠, 조회수, 관심등록 수]
const got = new Map(); let calls = 0, blocked = false;
outer: for (const [lcl, mcl] of USG) for (const [st, won] of STAT) {
  for (let pg = 1; pg <= MAXP; pg++) {
    await pause(); const r = await search(lcl, mcl, st, pg); calls++;
    const d = r.j?.data;
    if (d && d.ipcheck === false || /차단/.test(r.j?.message || '')) { blocked = true; console.log('차단 신호 → 멈춤'); break outer }
    if (r.s !== 200 || !d) { console.log('오류', mcl, st, pg, r.s, r.raw || r.j?.message); break }
    const rows = d.dlt_srchResult || [], total = num(d.dma_pageInfo?.totalCnt) || 0;
    if (DRY && calls === 1 && rows[0]) {   // 시험 실행: 응답에 어떤 항목이 있는지 확인 (이름·비고 값은 찍지 않는다)
      console.log('항목', Object.keys(rows[0]).join(','));
      const pick = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => /cnt|ncnt|num|bid|ipc|jnum|Cnt/i.test(k) && !/nm|name|bigo|rmk/i.test(k)));
      for (const r of rows.slice(0, 3)) console.log('숫자 항목', JSON.stringify(pick(r)));
    }
    for (const x of rows) {
      const id = 'C' + x.boCd + '-' + x.saNo + '-' + (x.maemulSer || '1'), date = ymd(x.maeGiil);
      if (!date) continue;
      const usage = strip(x.dspslUsgNm) || '';
      const cat = courtCat({ usage, uc: [x.lclsUtilCd] }) || 'etc';
      got.set(id + '|' + date, [id, date, won, won ? num(x.maeAmt) || 0 : 0, num(x.minmaePrice) || 0, num(x.gamevalAmt) || 0, (SIDO[strip(x.hjguSido)] || SDCD[String(x.srchHjguSiguCd || x.daepyoSidoCd || '').slice(0, 2)] || sidoShort(strip(x.hjguSido))), strip(x.hjguSigu) || '', cat, num(x.yuchalCnt) || 0, num(x.maxArea) || num(x.minArea) || null, bldKey(strip(x.hjguSigu), strip(x.printSt) || ''), num(x.inqCnt), num(x.gwansMulRegCnt)]);
    }
    if (pg === 1) process.stdout.write(`${mcl}/${st}:${total} `);
    if (!rows.length || pg * SIZE >= total) break;
    if (DRY) break;
  }
  if (DRY && calls >= 3) break;
}
console.log('');
await browser.close();
console.log('수집', got.size, '건 · 호출', calls, blocked ? '· 차단으로 중단' : '');
if (blocked) console.log('::warning::법원 사이트 차단 신호로 중간에 멈춤 (받은 만큼만 반영, 못 받은 부분은 지난번 자료 유지)');
if (DRY) { console.log('예시', JSON.stringify([...got.values()].slice(0, 3))); process.exit(0) }
if (!got.size) { console.log('결과가 비어 기존 파일을 유지해요'); process.exit(0) }
let prev = []; try { prev = JSON.parse(fs.readFileSync('court-results.json', 'utf8')).rows || [] } catch { }
const map = new Map(prev.map(r => [r[0] + '|' + r[1], r]));
for (const [k, r] of got) map.set(k, r);
const cut = new Date(Date.now() + 9 * 3600e3 - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
const rows = [...map.values()].filter(r => r[1] >= cut).sort((a, b) => b[1].localeCompare(a[1]));
fs.writeFileSync('court-results.json', JSON.stringify({ source: '대법원 법원경매정보 매각결과', updatedAt: new Date().toISOString(), note: '최근 ' + KEEP_DAYS + '일 매각기일 결과. 사람 이름·비고는 저장하지 않음.', fields: ['id', 'date', 'won', 'amt', 'minp', 'apsl', 'sido', 'sgg', 'cat', 'fails', 'area', 'bk', 'views', 'watch'], rows }));
console.log('court-results.json', rows.length, '행');
// 계산식 학습용 보관: 달마다 history/results-YYYY-MM.json에 쌓고 지우지 않는다 (2026-12-31~). 화면은 읽지 않는다
fs.mkdirSync('history', { recursive: true });
const FL = ['id', 'date', 'won', 'amt', 'minp', 'apsl', 'sido', 'sgg', 'cat', 'fails', 'area', 'bk', 'views', 'watch'], byM = {};
for (const r of map.values()) (byM[r[1].slice(0, 7)] ||= []).push(r);
for (const [m, list] of Object.entries(byM)) {
  const f = `history/results-${m}.json`, all = new Map();
  if (fs.existsSync(f)) for (const r of JSON.parse(fs.readFileSync(f, 'utf8')).rows) all.set(r[0] + '|' + r[1], r);   // 못 읽으면 여기서 멈춘다 (빈 파일로 덮어쓰지 않게)
  for (const r of list) all.set(r[0] + '|' + r[1], r);
  const out = [...all.values()].sort((a, b) => a[1].localeCompare(b[1]) || (a[0] < b[0] ? -1 : 1));
  fs.writeFileSync(f, `{"note":"법원경매 매각결과 보관 (사람 이름·비고 없음)","fields":${JSON.stringify(FL)},"rows":[\n${out.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
  console.log(f, out.length, '행');
}
