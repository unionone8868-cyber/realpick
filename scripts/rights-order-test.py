# 시험용(수동 실행, tenant-probe 작업에서 script=rights-order-test.py): 유찰된 물건의 매각물건명세서를 매각 8일 전보다 일찍 읽을 수 있는지 확인
# - 평소와 같은 간격(7~9초)으로 60건 안팎만 읽는다. 차단 신호가 오면 바로 멈춘다. 저장하지 않고 건수·날짜만 찍는다 (문장·이름은 찍지 않음)
import base64, collections, json, os, random, re, time
import requests
src = open("scripts/court_blur.py", encoding="utf-8").read()
cut = lambda a, b: src[src.index(a):src.index(b)]
B = "https://www.courtauction.go.kr"; PUB = "https://yyfpkwxqgmwqslsdbilf.supabase.co/storage/v1/object/public/court-photos/"
UA = re.search(r'^UA = "(.*)"', src, re.M)[1]; ORDER = []; MAXPIC = 0
exec(cut("class Blocked", "# ---------- 현황조사서 임차인 요약"))
items = json.load(open("court-list.json"))["items"]
rts = {}
for d in range(10):
    r = requests.get(PUB + "rights-%d.json" % d, timeout=30)
    if r.status_code == 200: rts.update(r.json().get("ids") or {})
day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(time.time() + 9 * 3600 + n * 86400))
wrt = lambda k: (rts.get(k) or [0] * 5)[4] if len(rts.get(k) or []) >= 5 else None
D = lambda i: (i.get("bidEnd") or "")[:10]
random.seed(7)
pick = lambda L, n: random.sample(L, min(n, len(L)))
old = day(-20).replace("-", "")
G = {
    "가. 유찰 있음 · 9일 넘게 남음 · 못 읽음": pick([i for i in items if (i.get("fails") or 0) > 0 and D(i) > day(9) and not wrt(i["id"])], 30),
    "나. 새 물건 · 9일 넘게 남음 · 못 읽음": pick([i for i in items if not (i.get("fails") or 0) and D(i) > day(9) and not wrt(i["id"])], 10),
    "다. 예전에 읽음 · 7일 안쪽 (다시 읽어 바뀌었나)": pick([i for i in items if day(0) < D(i) <= day(7) and wrt(i["id"]) and wrt(i["id"]) < old], 20),
}
print("권리 기록", len(rts), "건")
warm(); stop = False
for name, L in G.items():
    n = ok = same_w = same_f = 0; ages = collections.Counter()
    for i in L:
        if stop: break
        time.sleep(GAP + random.random() * 2)
        try: _, f = pictures(i["id"])
        except Blocked: print("차단 신호 → 멈춤"); stop = True; break
        except Exception as e: print("실패", str(e)[:60]); continue
        n += 1
        if f[3]:
            ok += 1; ages["%s월 작성" % f[3][:6]] += 1
        if name[0] == "다":
            o = rts[i["id"]]; same_w += o[4] == f[3]; same_f += (o[1], o[2]) == (f[0], f[1])
            if (o[1], o[2]) != (f[0], f[1]): print("  바뀜", o[1], o[2], o[4], "→", f[0], f[1], f[3])
    print(name, "| 읽음", n, "· 명세서 있음", ok, "·", dict(ages), *(["· 작성일 그대로", same_w, "· 표시 그대로", same_f] if name[0] == "다" else []))
