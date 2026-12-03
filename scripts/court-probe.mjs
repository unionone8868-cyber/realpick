// 법원경매정보(courtauction.go.kr) 접속 가능 여부 점검: 세션 받기 → 법원 코드 → 이번 달 매각공고 1개 법원
// 사람 이름 등 개인정보는 출력하지 않는다(필드 이름과 건수만).
const B = 'https://www.courtauction.go.kr';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jar = {}; let cookie = '';
const eat = h => { for (const c of (h.getSetCookie ? h.getSetCookie() : [])) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1) } cookie = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ') };
async function get(path) {
  const r = await fetch(B + path, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, redirect: 'manual' });
  eat(r.headers);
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
const BODY = {"dma_pageInfo": {"pageNo": 1, "pageSize": 10, "bfPageNo": "", "startRowNo": "", "totalCnt": "", "totalYn": "Y", "groupTotalCount": ""}, "dma_srchGdsDtlSrchInfo": {"rletDspslSpcCondCd": "", "bidDvsCd": "000331", "mvprpRletDvsCd": "00031R", "cortAuctnSrchCondCd": "0004601", "rprsAdongSdCd": "", "rprsAdongSggCd": "", "rprsAdongEmdCd": "", "rdnmSdCd": "", "rdnmSggCd": "", "rdnmNo": "", "mvprpDspslPlcAdongSdCd": "", "mvprpDspslPlcAdongSggCd": "", "mvprpDspslPlcAdongEmdCd": "", "rdDspslPlcAdongSdCd": "", "rdDspslPlcAdongSggCd": "", "rdDspslPlcAdongEmdCd": "", "cortOfcCd": "B000210", "jdbnCd": "", "execrOfcDvsCd": "", "lclDspslGdsLstUsgCd": "", "mclDspslGdsLstUsgCd": "", "sclDspslGdsLstUsgCd": "", "cortAuctnMbrsId": "", "aeeEvlAmtMin": "", "aeeEvlAmtMax": "", "lwsDspslPrcRateMin": "", "lwsDspslPrcRateMax": "", "flbdNcntMin": "", "flbdNcntMax": "", "objctArDtsMin": "", "objctArDtsMax": "", "mvprpArtclKndCd": "", "mvprpArtclNm": "", "mvprpAtchmPlcTypCd": "", "notifyLoc": "off", "lafjOrderBy": "", "pgmId": "PGJ151F01", "csNo": "", "cortStDvs": "1", "statNum": 1, "bidBgngYmd": "20260508", "bidEndYmd": "20260522", "dspslDxdyYmd": "", "fstDspslHm": "", "scndDspslHm": "", "thrdDspslHm": "", "fothDspslHm": "", "dspslPlcNm": "", "lwsDspslPrcMin": "", "lwsDspslPrcMax": "", "grbxTypCd": "", "gdsVendNm": "", "fuelKndCd": "", "carMdyrMax": "", "carMdyrMin": "", "carMdlNm": "", "sideDvsCd": ""}};
const REF2 = '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00';
await sleep(3000); console.log('warmup 151', await get(REF2));
const kst = d => new Date(Date.now() + 9 * 3600e3 + d * 86400e3).toISOString().slice(0, 10).replace(/-/g, '');
async function search(cd, page, size) {
  const b = JSON.parse(JSON.stringify(BODY)); b.dma_pageInfo.pageNo = page; b.dma_pageInfo.pageSize = size; const q = b.dma_srchGdsDtlSrchInfo; q.cortOfcCd = cd; q.bidBgngYmd = kst(0); q.bidEndYmd = kst(14);
  const r = await fetch(B + '/pgj/pgjsearch/searchControllerMain.on', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json; charset=UTF-8', 'Accept': 'application/json, text/javascript, */*; q=0.01', 'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8', 'Origin': B, 'Referer': B + REF2, 'Cookie': cookie, 'X-Requested-With': 'XMLHttpRequest', 'submissionid': 'mf_wfm_mainFrame_sbm_selectGdsDtlSrch', 'sc-userid': 'SYSTEM' }, body: JSON.stringify(b) });
  eat(r.headers); const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch { } return { status: r.status, j, raw: t.slice(0, 300).replace(/\s+/g, ' ') };
}
for (const cd of ['B000210', '']) {
  await sleep(3500);
  const r = await search(cd, 1, 100);
  const d = r.j && r.j.data; const list = d && d.dlt_srchResult || [];
  console.log('search', JSON.stringify(cd), 'status', r.status, 'ipcheck', d && d.ipcheck, 'total', d && d.dma_pageInfo && d.dma_pageInfo.totalCnt, 'rows', list.length, r.j ? '' : r.raw);
  if (list[0] && cd) { const s0 = {}; for (const [k, v] of Object.entries(list[0])) s0[k] = typeof v === 'string' ? v.replace(/<[^>]*>/g, '').slice(0, 30) : v; console.log('row keys', Object.keys(list[0]).join(','));
    const pick = ['saNo','srnSaNo','maemulSer','mokmulSer','gamevalAmt','minmaePrice','yuchalCnt','mulStatcd','jinstatCd','maeGiil','lclsUtilCd','mclsUtilCd','sclsUtilCd','hjguSido','hjguSigu','hjguDong','buldNm','wgs84Xcordi','wgs84Ycordi','areaList','buldList','jiwonNm','mulBigo','docid'];
    console.log('row sample', JSON.stringify(Object.fromEntries(pick.map(k => [k, s0[k]])))); }
}
