# 시험용(수동, 1회성): 법원경매 상세 응답에 '매각물건명세서 점유자 표'(전입일·확정일자 등)가 들어 있는지 "모양"만 확인한다.
# - 이미 사진 작업이 쓰는 상세 조회(물건당 1번)와 같은 요청을 3건만, 8초 간격으로 보낸다. 차단 신호면 바로 멈춘다.
# - 값은 출력하지 않는다: 글자는 가/a, 숫자는 9로 바꾼 '모양'만 (사람 이름·금액이 그대로 찍히지 않게). 저장도 하지 않는다.
import json, re, sys, time, requests
from datetime import datetime, timedelta, timezone
B = "https://www.courtauction.go.kr"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
def shape(v):
    s = re.sub(r"[가-힣]", "가", re.sub(r"[A-Za-z]", "a", re.sub(r"\d", "9", str(v))))
    return s[:40] + ("…" if len(s) > 40 else "")
def walk(o, p="", depth=0):
    if depth > 4: return
    if isinstance(o, dict):
        for k, v in o.items():
            if k in ("picFile",): print(f"{p}.{k}: (사진 데이터)"); continue
            if isinstance(v, (dict, list)): walk(v, f"{p}.{k}", depth + 1)
            else: print(f"{p}.{k} = {shape(v)}" if v not in (None, "") else f"{p}.{k} = (빈 값)")
    elif isinstance(o, list):
        print(f"{p}: 목록 {len(o)}개")
        if o: walk(o[0], f"{p}[0]", depth + 1)
kst = datetime.now(timezone(timedelta(hours=9)))
lo, hi = (kst + timedelta(days=1)).strftime("%Y-%m-%d"), (kst + timedelta(days=6)).strftime("%Y-%m-%d")
items = [i for i in json.load(open("court-list.json"))["items"] if lo <= (i.get("bidEnd") or "") <= hi and i.get("cat") in ("apt", "rh", "sh")]
pick = items[:1] + [i for i in items if "tenant" in str(i.get("rt") or "")][:1] + items[len(items) // 2:len(items) // 2 + 1]
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
for it in pick[:3]:
    time.sleep(8)
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", it["id"])
    r = S.post(B + "/pgj/pgj15B/selectAuctnCsSrchRslt.on", timeout=40, json={"dma_srchGdsDtlSrch": {"csNo": m[2], "cortOfcCd": m[1], "dspslGdsSeq": m[3], "pgmId": "PGJ151F01", "srchInfo": {}}},
               headers={"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "submissionid": "mf_wfm_mainFrame_sbm_selectGdsDtlSrchDtlInfo", "sc-userid": "SYSTEM"})
    print("\n==== 물건", it["cat"], "매각", it.get("bidEnd"), "HTTP", r.status_code)
    if r.status_code != 200: break
    d = (r.json().get("data") or {})
    if d.get("ipcheck") is False: print("차단 신호 → 멈춤"); break
    walk(d, "data")
