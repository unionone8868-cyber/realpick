# 시험용(수동, 1회성): 현황조사서 조회(selectCurstExmndc.on)가 되는지 2건만 시험 — 대표님·변호사 확인 후(2026-12-26)
# - 사진 작업과 같은 세션 방식, 요청 간격 8초. 차단 신호(ipcheck=false)면 바로 멈춘다.
# - 값은 출력하지 않는다: 글자는 가/a, 숫자는 9로 바꾼 '모양'만 (사람 이름이 찍히지 않게). 저장 안 함.
import json, re, time, requests
from datetime import datetime, timedelta, timezone
B = "https://www.courtauction.go.kr"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
H = {"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "sc-userid": "SYSTEM"}
def shape(v):
    s = re.sub(r"[가-힣]", "가", re.sub(r"[A-Za-z]", "a", re.sub(r"\d", "9", str(v))))
    return s[:50] + ("…" if len(s) > 50 else "")
def walk(o, p="", depth=0):
    if depth > 5: return
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, (dict, list)): walk(v, f"{p}.{k}", depth + 1)
            else: print(f"{p}.{k} = {shape(v)}" if v not in (None, "") else f"{p}.{k} = (빈 값)")
    elif isinstance(o, list):
        print(f"{p}: 목록 {len(o)}개")
        for x in o[:2]: walk(x, f"{p}[]", depth + 1)
kst = datetime.now(timezone(timedelta(hours=9)))
lo, hi = (kst + timedelta(days=2)).strftime("%Y-%m-%d"), (kst + timedelta(days=10)).strftime("%Y-%m-%d")
items = [i for i in json.load(open("court-list.json"))["items"] if lo <= (i.get("bidEnd") or "") <= hi and i.get("cat") in ("apt", "rh")]
pick = [i for i in items if "tenant" in str(i.get("rt") or "")][:1] + items[:1]
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
for it in pick[:2]:
    time.sleep(8)
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", it["id"])
    r = S.post(B + "/pgj/pgj15B/selectCurstExmndc.on", timeout=40, json={"dma_srchCurstExmn": {"cortOfcCd": m[1], "csNo": m[2], "auctnInfOriginDvsCd": "2", "ordTsCnt": ""}}, headers={**H, "submissionid": "mf_wfm_mainFrame_sbm_selectCurstExmndc"})
    print("\n==== 물건", it["cat"], "매각", it.get("bidEnd"), "HTTP", r.status_code)
    try: j = r.json()
    except Exception: print("JSON 아님", shape(r.text[:200])); continue
    d = j.get("data") or {}
    if d.get("ipcheck") is False: print("차단 신호 → 멈춤"); break
    if r.status_code != 200: print("오류 문구:", re.sub(r"\d{6,}", "#", r.text[:300])); continue
    walk(d, "data")
