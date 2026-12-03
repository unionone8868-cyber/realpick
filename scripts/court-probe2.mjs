// 브라우저로 물건 검색 화면을 열어 실제 검색 요청(본문·헤더)을 잡아 본다. 개인정보는 출력하지 않음.
import { chromium } from 'playwright';
const B = 'https://www.courtauction.go.kr';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(); const ctx = await b.newContext({ locale: 'ko-KR', viewport: { width: 1400, height: 1000 } }); const pg = await ctx.newPage();
let cap = null;
pg.on('dialog', async d => { console.log('DIALOG', d.message().slice(0, 200)); await d.accept() });
pg.on('request', r => { if (r.method() === 'POST' && r.url().includes('.on')) console.log('POST', r.url().replace(B, '')); if (r.url().includes('searchControllerMain')) cap = { headers: r.headers(), body: r.postData() }; });
pg.on('response', async r => { if (r.url().includes('searchControllerMain')) { try { const j = await r.json(); const d = j.data || {}; console.log('RESP', r.status(), 'total', d.dma_pageInfo && d.dma_pageInfo.totalCnt, 'rows', (d.dlt_srchResult || []).length, 'ipcheck', d.ipcheck); if (d.dlt_srchResult && d.dlt_srchResult[0]) console.log('KEYS', Object.keys(d.dlt_srchResult[0]).join(',')); } catch (e) { console.log('RESP', r.status(), 'nonjson') } } });
await pg.goto(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00', { waitUntil: 'networkidle', timeout: 60000 });
await sleep(3000);
const btns = await pg.$$eval('input[type=button],button,a', els => els.map(e => (e.value || e.textContent || '').trim()).filter(t => t && t.length < 8).slice(0, 80));
console.log('BUTTONS', JSON.stringify(btns));
await pg.selectOption('#mf_wfm_mainFrame_sbx_rletCortOfc', { index: 1 }); await sleep(2500);
const cands = await pg.$$('input[type=button][value="검색"]'); console.log('search buttons', cands.length);
for (const el of cands) { if (await el.isVisible()) { await el.click(); await sleep(7000); break } }
if (!cap) { const l = pg.getByText('검색', { exact: true }); const n = await l.count(); console.log('text 검색 count', n); for (let i = 0; i < n && !cap; i++) { try { if (await l.nth(i).isVisible()) { await l.nth(i).click({ timeout: 3000 }); await sleep(6000) } } catch (e) { } } }
if (cap) { console.log('REQ HEADERS', JSON.stringify(Object.fromEntries(Object.entries(cap.headers).filter(([k]) => !/cookie/i.test(k))))); console.log('REQ BODY', cap.body.slice(0, 4000)); }
const txt = await pg.evaluate(() => [...document.querySelectorAll('div,span,p')].filter(e => e.offsetParent && e.children.length === 0 && /선택|입력|확인|기간|일자|조회/.test(e.textContent) && e.textContent.length < 80).map(e => e.textContent.trim()).slice(0, 30));
console.log('VISIBLE', JSON.stringify(txt));
const dates = await pg.$$eval('input[type=text]', els => els.filter(e => e.offsetParent).map(e => e.id + '=' + e.value).slice(0, 20)); console.log('INPUTS', JSON.stringify(dates));
const sels = await pg.$$eval('select', els => els.map(e => ({ id: e.id, n: e.options.length, first: [...e.options].slice(0, 4).map(o => o.text) })));
console.log('SELECTS', JSON.stringify(sels).slice(0, 3000));
await b.close();
