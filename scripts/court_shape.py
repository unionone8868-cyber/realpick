# 시험용(수동, 1회성): 매각물건명세서 '문서 열기'가 되는지 1건만 시험한다 (사람이 버튼 누르는 것과 같은 순서, 요청 4~5번, 간격 6초)
#   ① 물건 상세 조회 ② 명세서 열람 등록(insertDspslGdsSpecArtcWdrwInf.on → encParam, url) ③ 문서 뷰어 열기 (url에 encParam 전달)
# - 값은 출력하지 않는다(모양·길이·상태 코드·HTML 안의 주소/폼 이름만). 저장 안 함. 차단 신호면 바로 멈춘다.
import json, re, time, requests
from datetime import datetime, timedelta, timezone
B = "https://www.courtauction.go.kr"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
H = {"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "sc-userid": "SYSTEM"}
shape = lambda v: re.sub(r"[가-힣]", "가", re.sub(r"[A-Za-z]", "a", re.sub(r"\d", "9", str(v))))[:60]
# 0) 화면 파일에서 docFlag 만드는 부분만 출력
t = ""
i = t.find("scwin.btn_dspslGdsSpcfc1_onclick = function")
print("---- 버튼 코드 ----\n", re.sub(r"\s+", " ", t[i:i + 1500]))
j = t.find("sbm_insertDspslGdsSpecLogInfo_submitdone")
print("---- 등록 후 코드 ----\n", re.sub(r"\s+", " ", t[j:j + 1800]))
time.sleep(4)
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
kst = datetime.now(timezone(timedelta(hours=9)))
lo, hi = (kst + timedelta(days=2)).strftime("%Y-%m-%d"), (kst + timedelta(days=5)).strftime("%Y-%m-%d")
it = [i for i in json.load(open("court-list.json"))["items"] if lo <= (i.get("bidEnd") or "") <= hi and i.get("cat") == "apt"][0]
m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", it["id"])
time.sleep(6)
r = S.post(B + "/pgj/pgj15B/selectAuctnCsSrchRslt.on", timeout=40, json={"dma_srchGdsDtlSrch": {"csNo": m[2], "cortOfcCd": m[1], "dspslGdsSeq": m[3], "pgmId": "PGJ151F01", "srchInfo": {}}}, headers={**H, "submissionid": "mf_wfm_mainFrame_sbm_selectGdsDtlSrchDtlInfo"})
d = (r.json().get("data") or {}); print("\n① 상세", r.status_code, "ipcheck", d.get("ipcheck"))
if d.get("ipcheck") is False: raise SystemExit("차단 신호 → 멈춤")
g = (d.get("dma_result") or {}).get("dspslGdsDxdyInfo") or {}
print("   realMulKind", g.get("realMulKind"), "orvParam 길이", len(str(g.get("orvParam") or "")), "ecdocId 길이", len(str(g.get("dspslGdsSpcfcEcdocId") or "")))
time.sleep(6)
body = {"dma_dspslGdsSpecLog": {"cortOfcCd": g.get("cortOfcCd"), "csNo": g.get("csNo"), "dspslGdsSeq": g.get("dspslGdsSeq"), "orvParam": g.get("orvParam"), "dspslGdsSpcfcEcdocId": g.get("dspslGdsSpcfcEcdocId"), "cortAuctnMbrsId": "NONUSER", "docFlag": "1"}}
r = S.post(B + "/pgj/pgj15B/insertDspslGdsSpecArtcWdrwInf.on", timeout=40, json=body, headers={**H, "submissionid": "mf_wfm_mainFrame_sbm_insertDspslGdsSpecLogInfo"})
print("② 열람 등록", r.status_code, r.headers.get("content-type"), "오류 문구(사이트 안내문, 개인정보 아님):", re.sub(r"\d{6,}", "#", r.text[:400]) if r.status_code != 200 else "")
try: print("   메시지:", (r.json().get("message") or r.json().get("errors") or "")[:200] if isinstance(r.json(), dict) else "")
except Exception: pass
try:
    j2 = r.json(); info = ((j2.get("data") or {}).get("dma_dspslSpcfcInfo") or {})
    print("   키", list((j2.get("data") or {}).keys()), "scsYn", info.get("scsYn"), "url", info.get("url"), "encParam 길이", len(str(info.get("encParam") or "")))
except Exception as e:
    print("   JSON 아님", shape(r.text)); info = {}
if info.get("url") and info.get("encParam"):
    time.sleep(6)
    import base64
    pd = base64.b64encode(json.dumps({"encParam": info["encParam"], "pspTkn": "NA", "pspSid": "NA"}, separators=(",", ":")).encode()).decode()
    r = S.get(info["url"] + "?paramData=" + pd, timeout=40, headers={"Referer": B + "/"})
    print("③ 뷰어", r.status_code, r.headers.get("content-type"), len(r.content), "바이트 · 최종 주소", r.url.split("?")[0])
    tx = r.text if "html" in (r.headers.get("content-type") or "") else ""
    for u in sorted(set(re.findall(r"(?:src|href|action)=[\"']([^\"']+)", tx)))[:30]: print("   주소:", u[:120])
    for u in sorted(set(re.findall(r"(?:streamdocs|StreamDocs|/v4/|documents|sdoc|pdf)[\w/.\-]*", tx)))[:20]: print("   단서:", u[:120])
    print("   제목/로그인 여부:", shape(re.findall(r"<title>(.*?)</title>", tx, re.S)[:1]), "로그인" in tx)
