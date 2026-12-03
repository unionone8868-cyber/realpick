// 법원경매정보(courtauction.go.kr) 접속 가능 여부 점검: 세션 받기 → 법원 코드 → 이번 달 매각공고 1개 법원
// 사람 이름 등 개인정보는 출력하지 않는다(필드 이름과 건수만).
const B = 'https://www.courtauction.go.kr';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let cookie = '';
async function get(path) {
  const r = await fetch(B + path, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, redirect: 'manual' });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) cookie = sc.map(c => c.split(';')[0]).join('; ');
  const t = await r.text();
  return { status: r.status, len: t.length, head: t.slice(0, 120).replace(/\s+/g, ' ') };
}
async function post(path, body, ref) {
  const r = await fetch(B + path, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json', 'Origin': B, 'Referer': B + ref, 'Cookie': cookie, 'submissionid': 'mf_wfm_mainFrame_sbm' }, body: JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch { }
  return { status: r.status, j, raw: t.slice(0, 200) };
}
const shape = (o, d = 0) => { if (Array.isArray(o)) return [`array(${o.length})`, o.length ? shape(o[0], d + 1) : null]; if (o && typeof o === 'object') return d > 3 ? '{…}' : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v, d + 1)])); return typeof o; };
const REF = '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ143M01.xml&pgjId=143M01';
console.log('warmup main', await get('/pgj/index.on'));
await sleep(2500);
console.log('warmup 143', await get(REF)); console.log('cookie names', cookie.split('; ').map(c => c.split('=')[0]));
await sleep(2500);
const c = await post('/pgj/pgjComm/selectCortOfcCdLst.on', {}, REF);
console.log('courts status', c.status, c.j ? JSON.stringify(shape(c.j)).slice(0, 800) : c.raw);
let court = null; try { const arr = Object.values(c.j.data).find(Array.isArray); court = arr[0]; console.log('court sample keys', Object.keys(court), 'count', arr.length); } catch (e) { }
await sleep(3000);
const ym = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7).replace('-', '');
const cd = court && (court.cortOfcCd || court.code || Object.values(court).find(v => /^B\d{6}$/.test(v))) || 'B000210';
const n = await post('/pgj/pgj143/selectRletDspslPbanc.on', { dma_srchDspslPbanc: { srchYmd: ym, cortOfcCd: cd, bidDvsCd: '000331', srchBtnYn: 'Y' } }, REF);
console.log('notices', cd, ym, 'status', n.status, n.j ? JSON.stringify(shape(n.j)).slice(0, 1500) : n.raw);

await sleep(3000);
const first = n.j && n.j.data && n.j.data.dlt_rletDspslPbancLst && n.j.data.dlt_rletDspslPbancLst[0];
if (first) {
  const d = await post('/pgj/pgj143/selectRletDspslPbancDtl.on', { dma_srchGnrlPbanc: { ...first } }, REF);
  console.log('detail status', d.status, d.j ? JSON.stringify(shape(d.j)).slice(0, 3000) : d.raw);
  try {
    const arrs = Object.entries(d.j.data).filter(([k, v]) => Array.isArray(v));
    for (const [k, a] of arrs) { console.log('detail arr', k, a.length); if (a[0]) { const s0 = {}; for (const [kk, vv] of Object.entries(a[0])) s0[kk] = /Nm$|nm$|Name/.test(kk) && !/cort|Cort|lcl|Lcl|use|Use|dspsl|Dspsl|jdbn|Jdbn/.test(kk) ? '(이름 생략)' : (typeof vv === 'string' ? vv.slice(0, 40) : vv); console.log('detail sample', JSON.stringify(s0).slice(0, 2500)); } }
  } catch (e) { console.log('detail parse err', e.message) }
}
