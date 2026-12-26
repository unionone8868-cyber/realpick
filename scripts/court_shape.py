# 시험용(수동, 1회성): 법원경매 상세 화면이 '매각물건명세서' 문서를 어떻게 여는지 화면 정의 파일(공개 XML/JS)에서 찾아본다.
# - 상세 조회(물건 데이터)는 부르지 않는다. 화면 파일 몇 개만 받아 관련 줄을 출력. 사람 정보 없음. 저장 안 함.
import re, time, requests
B = "https://www.courtauction.go.kr"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
PAT = re.compile(r"ecdoc|Ecdoc|ECDOC|ecfs|명세서|Spcfc|encParam|streamdocs|StreamDocs|popup|openPopup|window\.open|\.on['\"]", re.I)
seen = set()
def grab(path, depth=0):
    if path in seen or len(seen) > 12: return
    seen.add(path); time.sleep(3)
    r = S.get(B + path, timeout=30); print(f"\n#### {path} HTTP {r.status_code} {len(r.text)}자")
    if r.status_code != 200: return
    t = r.text
    for m in PAT.finditer(t):
        a = max(0, m.start() - 120); line = t[a:m.end() + 160].replace("\n", " ")
        if any(k in line for k in ("Spcfc", "ecdoc", "Ecdoc", "명세서", "ecfs", "encParam", "streamdocs", "StreamDocs")): print("  …", line)
    if depth < 1:
        for inc in sorted(set(re.findall(r"(/pgj/ui/[\w/]+\.xml)", t)))[:8]:
            if re.search(r"15B|Spcfc|Doc|doc|pop", inc): grab(inc, depth + 1)
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
grab("/pgj/ui/pgj100/PGJ15BM01.xml")
