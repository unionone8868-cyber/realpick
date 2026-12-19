# 시험용(한 번만): 공고 전 예정 물건에도 법원 사이트에 사진이 있는지 12건만 확인. 저장 안 함
import re, sys, time, requests
B = "https://www.courtauction.go.kr"
S = requests.Session(); S.headers.update({"User-Agent": "Mozilla/5.0", "Accept-Language": "ko-KR,ko;q=0.9"})
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=40)
for line in sys.argv[1].split(","):
    cid, day, cat = line.split(" ")
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", cid)
    try:
        r = S.post(B + "/pgj/pgj15B/selectAuctnCsSrchRslt.on", timeout=40, json={"dma_srchGdsDtlSrch": {"csNo": m[2], "cortOfcCd": m[1], "dspslGdsSeq": m[3], "pgmId": "PGJ151F01", "srchInfo": {}}},
                   headers={"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "submissionid": "mf_wfm_mainFrame_sbm_selectGdsDtlSrch"})
        d = (r.json().get("data") or {})
        if d.get("ipcheck") is False: print("차단 신호, 멈춤"); break
        pics = [p for p in ((d.get("dma_result") or {}).get("csPicLst") or []) if p.get("picFile")]
        print(day, cat, "사진", len(pics), "장")
    except Exception as e: print(day, cat, "오류", str(e)[:60])
    time.sleep(8)
