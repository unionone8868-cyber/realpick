// 법원경매 물건 상세 화면이 사진을 어디서 받는지 확인 (개인정보는 출력하지 않음)
import { chromium } from 'playwright';
const B = 'https://www.courtauction.go.kr', sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(); const ctx = await b.newContext({ locale: 'ko-KR', viewport: { width: 1400, height: 1000 } }); const pg = await ctx.newPage();
const seen = [];
pg.on('response', async r => {
  const u = r.url(); if (!u.startsWith(B)) return;
  const ct = r.headers()['content-type'] || '';
  if (/image/.test(ct)) { seen.push('IMG ' + u.replace(B, '').slice(0, 200)); return }
  if (r.request().method() === 'POST' && /\.on/.test(u)) {
    let keys = ''; try { const j = await r.json(); const walk = (o, p = '') => { if (Array.isArray(o)) { if (o[0]) walk(o[0], p + '[0]'); return } if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (/pic|img|photo|file|path|Pic|Img|Photo|File|Path|Url|url/.test(k)) keys += ` ${p}.${k}=${String(v).slice(0, 80)}`; walk(v, p + '.' + k) } }; walk(j) } catch { }
    seen.push('POST ' + u.replace(B, '') + ' body=' + (r.request().postData() || '').slice(0, 300) + ' KEYS:' + keys.slice(0, 1200));
  }
});
await pg.goto(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00', { waitUntil: 'domcontentloaded', timeout: 90000 }); await sleep(8000);
await sleep(2000); await pg.selectOption('#mf_wfm_mainFrame_sbx_rletCortOfc', { index: 1 }); await sleep(1500);
await pg.click('input[type=button][value="검색"]'); await sleep(7000);
seen.length = 0;
// 결과 첫 줄의 사건번호 링크 클릭
const links = await pg.$$('a'); let clicked = false;
for (const a of links) { const t = (await a.textContent() || '').trim(); if (/^\d{4}타경\d+/.test(t) && await a.isVisible()) { await a.click(); clicked = true; break } }
console.log('clicked', clicked); await sleep(9000);
console.log(seen.join('\n'));
const imgs = await pg.$$eval('img', is => is.filter(i => i.offsetParent && i.naturalWidth > 80).map(i => i.src.slice(0, 200)).slice(0, 15)); console.log('VISIBLE IMGS', JSON.stringify(imgs));
await b.close();
