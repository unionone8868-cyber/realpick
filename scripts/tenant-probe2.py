# 시험용(수동 실행): 물건 상세 화면 정의 파일에서 매각물건명세서·현황조사서를 부르는 주소 이름만 찾는다 (개인정보 없음)
import re, requests
B = "https://www.courtauction.go.kr"
S = requests.Session(); S.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0", "Accept-Language": "ko-KR"})
S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30)
seen, todo = set(), ["/pgj/ui/pgj100/PGJ15BM01.xml"]
while todo and len(seen) < 25:
    p = todo.pop(0)
    if p in seen: continue
    seen.add(p)
    try: t = S.get(B + p, timeout=30).text
    except Exception as e: print("실패", p, e); continue
    eps = sorted(set(re.findall(r'/pgj/[\w/]+\.on', t)))
    subs = sorted(set(re.findall(r'id="(sbm_[\w]+)"', t)))
    print("화면", p, len(t), "자")
    for e in eps: print("   주소", e)
    for s in subs: print("   요청", s)
    for m in re.finditer(r'(명세서|현황조사|임차|점유)', t):
        print("   글", t[max(0, m.start() - 80):m.end() + 80].replace("\n", " ")[:200])
        break
    for x in sorted(set(re.findall(r'/pgj/ui/[\w/]+\.xml', t))):
        if x not in seen and re.search(r'15B|151|15[0-9A-Z]', x): todo.append(x)
