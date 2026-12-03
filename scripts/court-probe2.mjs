// 브라우저로 물건 검색 화면을 열어 실제 검색 요청(본문·헤더)을 잡아 본다. 개인정보는 출력하지 않음.
import { chromium } from 'playwright';
const B = 'https://www.courtauction.go.kr';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(); const ctx = await b.newContext({ locale: 'ko-KR', viewport: { width: 1400, height: 1000 } }); const pg = await ctx.newPage();
let cap = null;
pg.on('request', r => { if (r.url().includes('searchControllerMain')) cap = { headers: r.headers(), body: r.postData() }; });
pg.on('response', async r => { if (r.url().includes('searchControllerMain')) { try { const j = await r.json(); const d = j.data || {}; console.log('RESP', r.status(), 'total', d.dma_pageInfo && d.dma_pageInfo.totalCnt, 'rows', (d.dlt_srchResult || []).length, 'ipcheck', d.ipcheck); if (d.dlt_srchResult && d.dlt_srchResult[0]) console.log('KEYS', Object.keys(d.dlt_srchResult[0]).join(',')); } catch (e) { console.log('RESP', r.status(), 'nonjson') } } });
await pg.goto(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00', { waitUntil: 'networkidle', timeout: 60000 });
await sleep(3000);
const btns = await pg.$$eval('input[type=button],button,a', els => els.map(e => (e.value || e.textContent || '').trim()).filter(t => t && t.length < 8).slice(0, 80));
console.log('BUTTONS', JSON.stringify(btns));
const el = await pg.$('input[value="검색"], button:has-text("검색"), a:has-text("검색")');
if (el) { await el.click(); await sleep(6000); } else console.log('no search button');
if (cap) { console.log('REQ HEADERS', JSON.stringify(Object.fromEntries(Object.entries(cap.headers).filter(([k]) => !/cookie/i.test(k))))); console.log('REQ BODY', cap.body.slice(0, 4000)); }
await b.close();
