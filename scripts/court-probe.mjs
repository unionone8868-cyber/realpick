// 시험용: 법원경매정보 '매각예정물건' 화면과 요청 형식 확인 (저장 안 함, 사람 이름 출력 안 함)
import { chromium } from 'playwright';
const B = 'https://www.courtauction.go.kr', sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch();
const page = await (await browser.newContext({ locale: 'ko-KR' })).newPage();
const reqs = [];
page.on('response', async r => {
  const u = r.url(); if (!/\.on(\?|$)/.test(u) || /index\.on/.test(u)) return;
  let body = ''; try { body = await r.text() } catch {}
  reqs.push({ u, post: r.request().postData()?.slice(0, 1500), body });
});
await page.goto(B + '/pgj/index.on', { waitUntil: 'networkidle', timeout: 90000 }); await sleep(3000);
// 메뉴 데이터에서 '예정' 들어간 항목 찾기
const hits = new Set();
for (const x of reqs) for (const m of x.body.matchAll(/.{0,160}예정.{0,160}/g)) hits.add(m[0]);
const html = await page.content(); for (const m of html.matchAll(/.{0,160}예정.{0,160}/g)) hits.add(m[0]);
console.log('== 예정 언급', hits.size); [...hits].slice(0, 40).forEach(h => console.log('  ', h.replace(/\s+/g, ' ')));
const paths = [...new Set([...[...hits].join(' ').matchAll(/PGJ\w{5,8}\.xml|pgj\d{3}\/\w+\.xml|w2xPath=[^"'&\s]+/g)].map(m => m[0]))];
console.log('== 후보 화면', paths);
// 메뉴 글자로 클릭 시도
reqs.length = 0;
await page.evaluate(() => document.querySelector('#mf_wfm_header_anc_dspslSchdGdsSrch')?.click()); console.log('메뉴 클릭(스크립트)'); await sleep(8000);
const sels = await page.$$eval('select', a => a.map(s => s.id + ':' + s.options.length + ':' + [...s.options].slice(0, 4).map(o => o.value + '=' + o.text).join('|')));
console.log('== 선택 상자', sels);
const btns = await page.$$eval('input[type=button],button', a => a.filter(b => b.offsetParent).map(b => (b.value || b.innerText || '').trim()).filter(Boolean).slice(0, 40));
console.log('== 버튼', btns);
console.log('== 현재 주소', page.url());
await sleep(2000);
// 화면 안 검색 버튼 누르기
try { const b = page.locator('input[type=button][value="검색"]').first(); if (await b.count()) { await b.click(); await sleep(6000); console.log('검색 클릭') } } catch (e) { console.log('검색 실패', e.message.slice(0, 80)) }

// 예정물건 검색 요청 형식으로 전국 법원별 건수만 확인 (한 법원당 1번, 3초 간격)
const tm = reqs.find(x => x.u.includes('searchControllerMain') && (x.post || '').includes('PGJ157'));
if (!tm) { console.log('예정물건 요청 못 잡음'); process.exit(0) }
const tmpl = JSON.parse(tm.post); console.log('기간', tmpl.dma_srchGdsDtlSrchInfo.bidBgngYmd, tmpl.dma_srchGdsDtlSrchInfo.bidEndYmd);
const corts = (JSON.parse(reqs.find(x => x.u.includes('selectCortOfcLst')).body).data.cortOfcLst).map(c => c.code);
const call = (cort, size) => page.evaluate(async body => { const r = await fetch('/pgj/pgjsearch/searchControllerMain.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json', 'submissionid': 'mf_wfm_mainFrame_sbm_selectGdsDtlSrch', 'sc-userid': 'SYSTEM' }, body: JSON.stringify(body) }); return r.json() }, (() => { const b = JSON.parse(JSON.stringify(tmpl)); b.dma_srchGdsDtlSrchInfo.cortOfcCd = cort; Object.assign(b.dma_pageInfo, { pageNo: 1, pageSize: size }); return b })());
let tot = 0, days = {}, sample = null;
for (const c of ['B000210','B000240']) {
  await sleep(2500 + Math.random() * 1000);
  const j = await call(c, c === 'B000210' ? 100 : 10); if (j?.data?.ipcheck === false) { console.log('차단 신호, 멈춤'); break }
  const n = +(j?.data?.dma_pageInfo?.totalCnt || 0); tot += n; process.stdout.write(`${c}:${n}${j?.data ? '' : '(오류 ' + JSON.stringify(j).slice(0, 80) + ')'} `);
  for (const r of j?.data?.dlt_srchResult || []) { if (c === 'B000210') console.log('ID', 'C' + r.boCd + '-' + r.saNo + '-' + (r.maemulSer || '1'), r.maeGiil, r.mulStatcd); days[r.maeGiil] = (days[r.maeGiil] || 0) + 1; if (!sample) sample = r }
}
console.log('== 전국 예정물건 합계', tot, '(법원', corts.length, ')');
console.log('== 서울중앙 매각일 분포', JSON.stringify(Object.fromEntries(Object.entries(days).sort())));
if (sample) console.log('== 예시 값', JSON.stringify({ maeGiil: sample.maeGiil, gamevalAmt: sample.gamevalAmt, minmaePrice: sample.minmaePrice, notify1: sample.notifyMinmaePrice1, yuchal: sample.yuchalCnt, mulStatcd: sample.mulStatcd, jinstatCd: sample.jinstatCd, usage: sample.dspslUsgNm, x: sample.xCordi }));
await browser.close(); process.exit(0);
for (const x of reqs) {
  let j = null; try { j = JSON.parse(x.body) } catch {}
  const d = j?.data || {}; const keys = Object.keys(d);
  const lists = keys.filter(k => Array.isArray(d[k]));
  console.log('-- 요청', x.u.replace(B, ''), '\n   본문', (x.post || '').slice(0, 900));
  console.log('   응답 키', keys.join(','), lists.map(k => `${k}:${d[k].length}`).join(' '), JSON.stringify(d.dma_pageInfo || '').slice(0, 200));
  for (const k of lists) if (d[k][0]) console.log('   첫 행 필드', k, Object.keys(d[k][0]).join(','));
}
const txt = (await page.innerText('body').catch(() => '')).replace(/\s+/g, ' ');
console.log('== 화면 글자 일부', txt.slice(0, 1500));
await browser.close();
