# 시험용(수동 실행): 법원 물건 상세 응답에 임차인·점유 관계 항목이 있는지 '항목 이름'만 확인한다.
# 값(이름·금액·날짜 등)은 찍지도 저장하지도 않는다. 물건 3건만 조회.
import json, re, time, requests
B = "https://www.courtauction.go.kr"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
L = json.load(open("court-list.json"))["items"]
import datetime
T = (datetime.datetime.utcnow() + datetime.timedelta(hours=9, days=3)).strftime("%Y-%m-%d")
F = [i for i in L if str(i.get("bidEnd") or "") >= T]
ids = [i["id"] for i in F if i.get("cat") in ("rh", "sh")][:2] + [i["id"] for i in F if i.get("cat") == "apt"][:1]
def shape(v, depth=0):
    if isinstance(v, dict): return {k: shape(x, depth + 1) for k, x in v.items()} if depth < 2 else "{...}"
    if isinstance(v, list): return [f"{len(v)}건", sorted(v[0].keys()) if v and isinstance(v[0], dict) else None]
    return type(v).__name__
for cid in ids:
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", cid)
    r = S.post(B + "/pgj/pgj15B/selectAuctnCsSrchRslt.on", timeout=40, json={"dma_srchGdsDtlSrch": {"csNo": m[2], "cortOfcCd": m[1], "dspslGdsSeq": m[3], "pgmId": "PGJ151F01", "srchInfo": {}}},
               headers={"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "submissionid": "mf_wfm_mainFrame_sbm_selectGdsDtlSrchDtlInfo", "sc-userid": "SYSTEM"})
    j = r.json(); dd = j.get("data") or {}
    print("물건", cid[:12] + "…", "상태", r.status_code, "최상위", sorted(j.keys()), "data", {k: type(v).__name__ for k, v in dd.items()}, "메시지", str(j.get("message"))[:60])
    d = dd.get("dma_result") or {}
    print("  dma_result", {k: (type(v).__name__ + (f"[{len(v)}]" if isinstance(v, (list, dict)) else "")) for k, v in d.items()}, "ipcheck", dd.get("ipcheck"))
    for k, v in d.items():
        if isinstance(v, list): print("  목록", k, len(v), "건", sorted(v[0].keys()) if v and isinstance(v[0], dict) else "")
        elif isinstance(v, dict): print("  묶음", k, sorted(v.keys()))
    time.sleep(8)
