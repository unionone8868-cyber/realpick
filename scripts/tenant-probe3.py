# 시험용(수동 실행): 화면 정의 파일의 관련 부분 글만 출력 (개인정보 없음, 문서 조회 요청은 보내지 않음)
import re, requests
B = "https://www.courtauction.go.kr"
S = requests.Session(); S.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0", "Accept-Language": "ko-KR"})
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
for p, pats in [("/pgj/ui/pgj100/PGJ15AF01.xml", [r"dspslSpcfcViewOpen", r"Ecdoc|ecdoc|ECDOC"]), ("/pgj/ui/pgj100/PGJ15BM01.xml", [r"gdsDspslDocId", r"명세서"]),
                ("/pgj/ui/pgj100/PGJ15BP01.xml", [r"로봇|captcha|Captcha|robot|차단", r"selectCurstExmndc"])]:
    t = S.get(B + p, timeout=30).text
    print("==", p)
    for pat in pats:
        for i, m in enumerate(re.finditer(pat, t)):
            if i >= 4: break
            print("  [" + pat + "]", re.sub(r"\s+", " ", t[max(0, m.start() - 250):m.end() + 250])[:520])
