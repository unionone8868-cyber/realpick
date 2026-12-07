// 보고용 시안: 법원경매 물건 몇 건의 사진을 받아 작업 산출물(아티팩트)로만 남긴다. 저장소에는 올리지 않는다.
import { chromium } from 'playwright';
import fs from 'node:fs';
const B = 'https://www.courtauction.go.kr', sleep = ms => new Promise(r => setTimeout(r, ms));
const ids = JSON.parse(process.env.DEMO_IDS || '[]'); fs.mkdirSync('demo', { recursive: true });
const b = await chromium.launch(); const pg = await (await b.newContext({ locale: 'ko-KR' })).newPage();
await pg.goto(B + '/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00', { waitUntil: 'domcontentloaded', timeout: 90000 }); await sleep(6000);
const meta = {};
for (const id of ids) {
  const m = id.match(/^C(B\d{6})-(\d+)-(\d+)$/); if (!m) continue;
  await sleep(3000);
  let res = [];
  for (let tr = 0; tr < 3 && !res.length; tr++) { try { res = await pg.evaluate(async ([cort, cs, seq]) => {
    const r = await fetch('/pgj/pgj15B/selectAuctnCsSrchRslt.on', { method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Accept': 'application/json', 'submissionid': 'mf_wfm_mainFrame_sbm_selectGdsDtlSrchDtlInfo', 'sc-userid': 'SYSTEM' }, body: JSON.stringify({ dma_srchGdsDtlSrch: { csNo: cs, cortOfcCd: cort, dspslGdsSeq: seq, pgmId: 'PGJ151F01', srchInfo: {} } }) });
    const j = await r.json(); return (j.data?.dma_result?.csPicLst || []).map(p => ({ t: p.cortAuctnPicDvsCd, f: p.picFile }));
  }, [m[1], m[2], m[3]]); } catch (e) { console.log(id, '재시도', e.message.slice(0, 60)); await sleep(8000) } }
  const NAME = { '000241': '전경도', '000244': '위치도', '000245': '관련사진', '000247': '개황도' };
  meta[id] = [];
  res.slice(0, 8).forEach((p, k) => { const ext = p.f.startsWith('/9j') ? 'jpg' : p.f.startsWith('R0lG') ? 'gif' : p.f.startsWith('iVBOR') ? 'png' : 'bin'; const fn = `${id}_${k}.${ext}`; fs.writeFileSync('demo/' + fn, Buffer.from(p.f, 'base64')); meta[id].push({ t: NAME[p.t] || p.t, fn }) });
  console.log(id, res.length, '장');
}
fs.writeFileSync('demo/meta.json', JSON.stringify(meta));
// 작업 환경에서 받을 수 있게 기록으로 내보낸다 (실행 기록은 받은 직후 삭제)
if (process.env.DEMO_DUMP) { console.log('META ' + JSON.stringify(meta)); for (const [id, arr] of Object.entries(meta)) for (const p of arr.slice(0, 5)) { const b64 = fs.readFileSync('demo/' + p.fn).toString('base64'); for (let i = 0; i < b64.length; i += 60000) console.log(`PART ${p.fn} ${i} ${b64.slice(i, i + 60000)}`) } }
await b.close();
