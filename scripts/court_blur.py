# 법원경매 사진 가림 처리 → Supabase 보관함(court-photos)
# - 진행 중인 법원경매 물건의 사진을 법원경매정보에서 받아(물건당 1번 요청), 사람 얼굴·차량 번호판을 찾는다.
# - 첫 사진은 얼굴·번호판을 모자이크한 작은 썸네일(t.webp)로 보관하고,
#   모든 사진의 가릴 위치는 boxes.json 으로 보관한다 (상세 화면이 사진을 보여주기 전에 이 위치를 가린다).
# - 원본 사진은 저장하지 않는다. 매각이 끝난 물건의 파일은 지운다.
# - 홈에 나오는 물건 → 매각기일이 가까운 물건(주거용 먼저) 순으로, 한 번에 LIMIT 건·105분까지만 처리한다.
#   법원 사이트는 상세 조회가 짧은 시간에 몰리면 막으므로 요청 사이 7~9초 쉬고, 차단 신호가 오면 그때까지 한 것을 저장하고 멈춘다.
import base64, io, json, os, random, re, sys, time
import cv2, numpy as np, requests
from PIL import Image

B = "https://www.courtauction.go.kr"
SUPA = "https://yyfpkwxqgmwqslsdbilf.supabase.co"
PUB = SUPA + "/storage/v1/object/public/court-photos/"
STORE = SUPA + "/functions/v1/court-store"
LIMIT = int(os.environ.get("BLUR_LIMIT", "450"))
DRY = bool(os.environ.get("BLUR_DRY"))
ORDER = ["000241", "000245", "000243", "000242", "000247", "000244", "000246"]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
MAXPIC = 10
NOPEOPLE = {"000244", "000246", "000247"}   # 위치도·지적도·개황도: 그림이라 사람·차가 없다

# ---------- 모델 ----------
from ultralytics import YOLO
from huggingface_hub import hf_hub_download, list_repo_files
coco = YOLO("yolov8n.pt")   # 사람(0)·차량(2,3,5,7) 찾기용
def plate_model():
    for repo in ["morsetechlab/yolov11-license-plate-detection", "yasirfaizahmed/license-plate-object-detection", "AZIIIIIIIIZ/License-plate-detection"]:
        try:
            pts = sorted([f for f in list_repo_files(repo) if f.endswith(".pt")], key=lambda f: (0 if re.search(r"(v1n|[^a-z]n\.pt|nano)", f) else 1, len(f)))
            if pts:
                p = hf_hub_download(repo, pts[0]); print("번호판 모델:", repo, pts[0]); return YOLO(p)
        except Exception as e:
            print("번호판 모델 실패", repo, str(e)[:120])
    return None
plate = plate_model()
yunet_path = "face_yunet.onnx"
if not os.path.exists(yunet_path):
    r = requests.get("https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx", timeout=60); r.raise_for_status()
    open(yunet_path, "wb").write(r.content)
face = cv2.FaceDetectorYN.create(yunet_path, "", (320, 320), 0.6, 0.3, 5000)

def detect(img):
    """가릴 영역 [x,y,w,h] (0~1 비율) 목록"""
    h, w = img.shape[:2]; boxes = []
    def add(x1, y1, x2, y2, pad=0.15):
        x1, y1, x2, y2 = float(x1), float(y1), float(x2), float(y2)
        bw, bh = x2 - x1, y2 - y1
        x1 -= bw * pad; y1 -= bh * pad; x2 += bw * pad; y2 += bh * pad
        x1, y1, x2, y2 = max(0, x1), max(0, y1), min(w, x2), min(h, y2)
        if x2 - x1 > 2 and y2 - y1 > 2: boxes.append([round(x1 / w, 4), round(y1 / h, 4), round((x2 - x1) / w, 4), round((y2 - y1) / h, 4)])
    # 얼굴
    s = 640 / max(h, w) if max(h, w) > 640 else 1.0
    small = cv2.resize(img, (int(w * s), int(h * s))) if s < 1 else img
    face.setInputSize((small.shape[1], small.shape[0]))
    _, fs = face.detect(small)
    faces = []
    for f in (fs if fs is not None else []):
        x, y, fw, fh = [float(v) / s for v in f[:4]]
        if fw * fh > 0.25 * w * h: continue
        faces.append((x, y, x + fw, y + fh)); add(x, y, x + fw, y + fh, 0.25)
    # 사람: 얼굴을 못 찾은 사람은 머리 쪽(위 22%)을 가린다
    for b in coco(img, conf=0.35, classes=[0], verbose=False)[0].boxes.xyxy.tolist():
        x1, y1, x2, y2 = b
        if (y2 - y1) > 0.9 * h: continue
        if not any(fx1 >= x1 - 5 and fx2 <= x2 + 5 and fy1 >= y1 - 5 and fy2 <= y2 + 5 for fx1, fy1, fx2, fy2 in faces):
            add(x1, y1, x2, y1 + (y2 - y1) * 0.22, 0.1)
    # 번호판
    # 번호판: 가로로 긴 작은 직사각형만 (도면·문서 사진에서 크게 잘못 잡히는 것을 거른다)
    if plate is not None:
        for b in plate(img, conf=0.3, verbose=False)[0].boxes.xyxy.tolist():
            bw, bh = b[2] - b[0], b[3] - b[1]
            if bh > 0 and 1.2 <= bw / bh <= 8 and bw * bh <= 0.06 * w * h: add(*b, 0.2)
    return boxes

def mosaic(img, boxes):
    out = img.copy(); h, w = out.shape[:2]
    for x, y, bw, bh in boxes:
        x1, y1, x2, y2 = int(x * w), int(y * h), int((x + bw) * w), int((y + bh) * h)
        roi = out[y1:y2, x1:x2]
        if roi.size == 0: continue
        k = max(1, min(roi.shape[0], roi.shape[1]) // 8)
        sm = cv2.resize(roi, (max(1, roi.shape[1] // k), max(1, roi.shape[0] // k)), interpolation=cv2.INTER_LINEAR)
        out[y1:y2, x1:x2] = cv2.GaussianBlur(cv2.resize(sm, (roi.shape[1], roi.shape[0]), interpolation=cv2.INTER_NEAREST), (0, 0), max(1, k / 2))
    return out

# ---------- 법원경매정보 ----------
class Blocked(Exception): pass
GAP = float(os.environ.get("BLUR_GAP", "7"))
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
def warm():
    # 법원 사이트가 몇 분씩 응답하지 않을 때가 있어 2·4·6·8분 쉬고 다시 (다섯 번 다 안 되면 오류로 멈춤 → 실패 알림)
    for k in range(5):
        try: S.get(B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ151F00.xml&pgjId=151F00", timeout=30); return
        except requests.exceptions.RequestException as e:
            if k == 4: raise
            print("법원 사이트 연결 안 됨, 다시 시도", k + 1, str(e)[:60]); time.sleep(120 * (k + 1))
def warm_ok():
    # 다섯 번 다 안 되면 False → 지금까지 한 것을 저장하고 조용히 멈춘다 (법원 사이트가 오래 안 되면 상태 점검(health)이 12시간 기준으로 알림)
    try: warm(); return True
    except requests.exceptions.RequestException as e: print("법원 사이트가 계속 연결되지 않음 → 저장하고 멈춤:", str(e)[:80]); return False
def pictures(cid):
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", cid)
    r = S.post(B + "/pgj/pgj15B/selectAuctnCsSrchRslt.on", timeout=40, json={"dma_srchGdsDtlSrch": {"csNo": m[2], "cortOfcCd": m[1], "dspslGdsSeq": m[3], "pgmId": "PGJ151F01", "srchInfo": {}}},
               headers={"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "submissionid": "mf_wfm_mainFrame_sbm_selectGdsDtlSrchDtlInfo", "sc-userid": "SYSTEM"})
    if r.status_code != 200: raise RuntimeError("court %d" % r.status_code)
    j = r.json(); d = (j.get("data") or {})
    if d.get("ipcheck") is False: raise Blocked()
    L = [p for p in ((d.get("dma_result") or {}).get("csPicLst") or []) if p.get("picFile")]
    rank = lambda c: ORDER.index(c) if c in ORDER else 99
    # court-photos 서버와 같은 순서 (종류 순서 → 번호 순서)
    L.sort(key=lambda p: (rank(p.get("cortAuctnPicDvsCd")), int(p.get("cortAuctnPicSeq") or 0)))
    return [(p["picFile"], p.get("cortAuctnPicDvsCd")) for p in L[:MAXPIC]], rights((d.get("dma_result") or {}))

# ---------- 권리 표시 (예상 낙찰가 검증용) ----------
# 매각물건명세서 요약에서 '있다/없다'만 짧은 기호로 남긴다. 글 자체·사람 이름은 저장하지 않는다.
EMPTY_RE = re.compile(r"^[\s\-–—.·]*(해당\s*사항\s*없음|해당\s*없음|없\s*음|무|-)?[\s\-–—.·]*$")
KW = [("lien", r"유치권"), ("sup", r"법정지상권"), ("share", r"지분"), ("farm", r"농지취득|농취증"), ("viol", r"위반건축"),
      ("nolandright", r"대지권\s*미등기|대지권\s*없"), ("tenant", r"대항력|선순위\s*임차|임차인"), ("sepreg", r"별도\s*등기"),
      ("bulk", r"일괄\s*매각"), ("extra", r"제시\s*외"), ("grave", r"분묘"), ("noroad", r"맹지"), ("resale", r"재매각"), ("special", r"특별\s*매각\s*조건")]
# 낱말 바로 뒤에 부정이 붙은 경우만 '있음'에서 뺀다 ('유치권 신고 없음'). 사이에 다른 말이 끼면('대항력 있는 임차인 배당요구 없음') 그대로 위험
NEG_AFTER = re.compile(r"^\s*[:：(]?\s*((신고된|신고|주장|관련|사항|권리|등기|등재|사실|기지권)\s*){0,2}(은|는|이|가|도)?\s*(없(음|다|습니다|고|어요|는\s*것)|미신고|해당\s*(사항\s*)?없|아님|아닙|아니|존재하지\s*않|않음)")
def pos_hit(rx, txt):
    return any(not NEG_AFTER.match(txt[m.end():]) for m in re.finditer(rx, txt))
def won(t):
    # "50,000,000원", "5,000만원", "1억 5천만원", "3천만원", "1억원" → 원 (못 읽으면 None)
    t = t.replace(",", "").replace(" ", "").split("원")[0]
    U = {"억": 1e8, "천만": 1e7, "백만": 1e6, "만": 1e4, "천": 1e3, "백": 1e2, "": 1}
    parts = re.findall(r"(\d+(?:\.\d+)?)(억|천만|백만|만|천|백)?", t)
    v = sum(float(n) * U[u or ""] for n, u in parts)
    return int(v) if v >= 1e5 else None
def rights(d):
    # 반환: [기호들, 인수 가능 보증금(만 원)|None, 최선순위 설정일 YYYYMMDD|None, 명세서 작성일|None]
    #   보증금은 명세서 요약 문장에서 '보증금' 바로 뒤 금액 중 가장 큰 값만 숫자로 남긴다 (문장·이름은 저장하지 않음)
    g = d.get("dspslGdsDxdyInfo") or {}
    keep, sup = g.get("ndstrcRghCtt"), g.get("sprfcExstcDts")
    txt = " ".join(str(v or "") for v in [keep, sup, g.get("gdsSpcfcRmk"), g.get("dspslGdsRmk")])
    f = []
    if keep and not EMPTY_RE.match(str(keep)): f.append("keep")
    if sup and not EMPTY_RE.match(str(sup)): f.append("supx")
    f += [k for k, rx in KW if pos_hit(rx, txt)]
    amts = []
    for m in re.finditer(r"보증금", txt):
        seg = txt[m.end():m.end() + 30]
        mm = re.search(r"\d[\d,]*(?:\.\d+)?\s*(?:억|천|백|만)?[\d,\s억천백만]*원", seg)
        if mm:
            v = won(mm.group(0))
            if v: amts.append(v)
    if re.search(r"인수", txt) and amts: f.append("takeamt")
    base = re.search(r"(20\d{2}|19\d{2})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})", str(g.get("tprtyRnkHypthcStngDts") or ""))
    base = "%s%02d%02d" % (base[1], int(base[2]), int(base[3])) if base else None
    wrt = re.sub(r"\D", "", str(g.get("gdsSpcfcWrtYmd") or ""))[:8] or None
    return [" ".join(sorted(set(f))), round(max(amts) / 1e4) if amts else None, base, wrt]

# ---------- 현황조사서 임차인 요약 (2026-12-26, 대표님·변호사 확인: 법원이 공개하는 자료) ----------
# 사건 단위 조회 1번(selectCurstExmndc.on). 이름·주소·조사 문장은 저장하지 않고 숫자·날짜만 남긴다.
# 반환: [임차인 수, 선순위 여부(1 최선순위 설정일보다 먼저 전입한 임차인 있음 / 0 없음 / None 비교 불가),
#        가장 이른 전입일 YYYYMMDD|None, 보증금 합계(만 원)|None, 확정일자 있는 임차인 있음 1/0, 소유자 점유 1/0]
TEN_CACHE = {}
def ymd(t):
    m = re.search(r"((?:19|20)\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})", str(t or ""))
    return "%s%02d%02d" % (m[1], int(m[2]), int(m[3])) if m else None
def tenants(cid, base):
    m = re.match(r"^C(B\d{6})-(\d{8,16})-(\d{1,3})$", cid)
    key = m[1] + m[2]
    if key not in TEN_CACHE:
        r = S.post(B + "/pgj/pgj15B/selectCurstExmndc.on", timeout=40, json={"dma_srchCurstExmn": {"cortOfcCd": m[1], "csNo": m[2], "auctnInfOriginDvsCd": "2", "ordTsCnt": ""}},
                   headers={"Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "Origin": B, "Referer": B + "/pgj/index.on?w2xPath=/pgj/ui/pgj100/PGJ15BM01.xml&pgjId=15BM01", "submissionid": "mf_wfm_mainFrame_sbm_selectCurstExmndc", "sc-userid": "SYSTEM"})
        if r.status_code != 200: raise RuntimeError("court %d" % r.status_code)
        d = r.json().get("data") or {}
        if d.get("ipcheck") is False: raise Blocked()
        TEN_CACHE[key] = d
    d = TEN_CACHE[key]
    rlet = d.get("dlt_ordTsRlet") or []
    if not d.get("dma_curstExmnMngInf") and not rlet: return None   # 현황조사서가 아직 없음
    # 한 사건에 물건이 여럿이면 이 물건(물건번호)에 해당하는 목적물의 임차인만. 나눌 수 없으면 비교 불가
    mine = [x for x in rlet if str(x.get("dspslObjctSeq")) == m[3]]
    objs = {str(x.get("objctSeq")) for x in mine} if mine else ({str(x.get("objctSeq")) for x in rlet} if len({str(x.get("dspslObjctSeq")) for x in rlet}) <= 1 else None)
    L = [t for t in (d.get("dlt_ordTsLserLtn") or []) if objs is None or str(t.get("objctSeq")) in objs]
    mv = [ymd(t.get("mvinDtlCtt")) for t in L]
    deps = [won(str(t.get("lesDposDts") or "") + "원") for t in L]
    dep = sum(v for v in deps if v) if any(deps) else None
    conf = 1 if any(ymd(t.get("rgstryCrtcpCfmtnCtt")) for t in L) else 0
    own = 1 if not L and any(re.search(r"소유자|채무자", str(x.get("gdsPossCtt") or "")) for x in (mine or rlet)) else 0
    if objs is None: senior = None
    elif not L: senior = 0
    elif not base or not all(mv): senior = 1 if base and any(v and v < base for v in mv) else None
    else: senior = 1 if any(v < base for v in mv) else 0
    first = min([v for v in mv if v], default=None)
    return [len(L), senior, first, round(dep / 1e4) if dep else None, conf, own]

# ---------- 보관함 ----------
def oidc():
    u, t = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL"), os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN")
    r = requests.get(u + "&audience=realpick-court-store", headers={"Authorization": "Bearer " + t}, timeout=30); r.raise_for_status()
    return r.json()["value"]
TOK = {"v": None, "at": 0}
def store(body):
    if DRY: return {"ok": True}
    if not TOK["v"] or time.time() - TOK["at"] > 240: TOK["v"], TOK["at"] = oidc(), time.time()
    for k in range(4):   # Supabase가 잠깐 5xx(520 등)를 내면 쉬었다가 다시 (2026-12-15 실패 원인)
        try: r = requests.post(STORE, json=body, headers={"Authorization": "Bearer " + TOK["v"]}, timeout=90)
        except requests.exceptions.RequestException as e:   # 저장 서버 응답이 늦으면(읽기 시간 초과) 쉬었다가 다시
            if k == 3: raise
            time.sleep(10 * (k + 1)); continue
        if r.status_code == 200: return r.json()
        if r.status_code < 500 or k == 3: raise RuntimeError("store %d %s" % (r.status_code, r.text[:200]))
        time.sleep(5 * (k + 1))
b64 = lambda b: base64.b64encode(b).decode()
shard = lambda k: int(re.sub(r"\D", "", k.rsplit("-", 1)[0])[-1:] or 0)   # 사건번호 끝자리로 보관 기록 파일을 나눈다

def main():
    items = json.load(open("court-list.json"))["items"]
    # 공고 전 예정 물건(court-plan-lite.json)도 같이: 공고 나기 전에 사진을 준비해 둔다
    try:
        pl = json.load(open("court-plan-lite.json")); F = pl["fields"]
        have = {i["id"] for i in items}
        # 예정 물건도 법원 사이트에 사진이 있음 (2026-12-19 12건 시험: 12건 모두 7~74장) → 전부 처리, 매각일 가까운 순
        items += [x for x in ({F[j - 1]: v for j, v in enumerate(r) if j > 0} for r in pl["rows"]) if x.get("id") not in have]
    except Exception as e: print("예정 물건 목록 없음", str(e)[:60])
    now = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600))
    live = {i["id"]: i for i in items if (i.get("bidEnd") or "") > now}
    try: idx = requests.get(PUB + "index.json", timeout=30).json()
    except Exception: idx = {"ids": {}}
    # 처리한 물건 전체(목록에서 잠시 빠진 것 포함)는 keep-0~9.json(파일 하나 512KB 제한이라 나눔), 화면이 읽는 index.json은 지금 진행 중인 물건만
    done, seen, kept_ok = dict(idx.get("ids") or {}), {}, True
    for c, d in (idx.get("g") or {}).items():
        for p, v in d.items():
            for x in v.split(","): done["C%s-%s%s" % (c, p, x)] = 1
    for d in range(10):
        try:
            r = requests.get(PUB + "keep-%d.json" % d, timeout=30)
            if r.status_code == 200:
                for k, v in (r.json().get("ids") or {}).items(): done[k] = v[0]; seen[k] = v[1]
            elif r.status_code not in (400, 404): kept_ok = False
        except Exception: kept_ok = False
    if not kept_ok: print("보관 기록을 다 못 읽어 이번엔 지우지 않음")
    today_s = now[:10]
    for k in done:
        if k in live or k not in seen: seen[k] = today_s
    # 유찰되면 다음 매각기일(보통 한 달 뒤)까지 목록에서 빠졌다가 다시 나오므로, 마지막으로 본 지 35일이 지난 것만 지운다
    cut_keep = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 9 * 3600 - 35 * 86400))
    gone = [k for k in done if k not in live and seen.get(k, today_s) < cut_keep] if kept_ok else []
    for i in range(0, len(gone), 400):
        store({"op": "del", "paths": [p for k in gone[i:i + 400] for p in (k + "/t.webp", k + "/boxes.json")]})
    for k in gone: done.pop(k, None); seen.pop(k, None)
    print("보관 중", len(done), "(진행 중", len([k for k in done if k in live]), ") · 지운 물건", len(gone))
    # 권리 표시는 매각이 끝나도 남겨 둔다 (낙찰 결과와 맞춰 보려고). 120일 지난 것만 지운다
    # 파일 하나 512KB 제한 → rights-0~9.json으로 나눠 저장 (예전 rights.json도 읽어 합친다, 2026-12)
    rts = {}
    for f in ["rights.json"] + ["rights-%d.json" % d for d in range(10)]:
        try:
            r = requests.get(PUB + f, timeout=30)
            if r.status_code == 200: rts.update(r.json().get("ids") or {})
        except Exception: pass
    cut = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 9 * 3600 - 120 * 86400))
    rts = {k: v for k, v in rts.items() if v and v[0] >= cut}
    try: home = [i["id"] for i in json.load(open("court-home.json"))["items"]]
    except Exception: home = []
    # 처리 순서: 홈 물건 → 매각기일이 가까운 순(같은 날이면 주거용 먼저)
    #   목록이 매각기일 순으로 보이므로 화면 위쪽 물건부터 사진이 생긴다. 유찰돼 한 달 뒤 다시 나와도 사진을 다시 처리하지 않는다(35일 보관)
    def rank(i): return 0 if i.get("cat") in ("apt", "rh", "offi", "sh") else 1
    order = [k for k in home if k in live] + [i["id"] for i in sorted(live.values(), key=lambda i: ((i.get("bidEnd") or "")[:10], rank(i), i.get("bidEnd") or ""))]
    todo, picked = [], set()
    for k in order:
        if k not in picked and k not in done: picked.add(k); todo.append(k)
    todo = todo[:LIMIT]
    print("이번에 처리", len(todo), "/ 남은 물건", len([k for k in live if k not in done]))
    n = nb = nfail = 0; t_last = 0
    if not warm_ok(): return
    def save_index():
        cur = [k for k, v in done.items() if k in live and v == 1]   # 화면은 사진 있는 물건만 본다
        # 512KB 제한 때문에 묶어서 적는다: g[법원][사건번호 앞 8자리] = "뒷자리-물건번호,..." (예: CB000510-20240130007251-1 → g.B000510["20240130"]에 "007251-1")
        g = {}
        for k in cur:
            m = re.match(r"^C(B\d{6})-(\d{8})(\d*)-(\d+)$", k)
            if m: g.setdefault(m[1], {}).setdefault(m[2], []).append(m[3] + "-" + m[4])
        g = {c: {p: ",".join(v) for p, v in d.items()} for c, d in g.items()}
        store({"op": "put", "files": [{"path": "index.json", "b64": b64(json.dumps({"updatedAt": now, "count": len(cur), "g": g}, separators=(",", ":")).encode())},
                                      *[{"path": "keep-%d.json" % d, "b64": b64(json.dumps({"updatedAt": now, "note": "처리한 물건 [사진 있음 1/0, 마지막으로 목록에서 본 날] · 35일 보관", "ids": {k: [v, seen.get(k, today_s)] for k, v in done.items() if shard(k) == d}}, separators=(",", ":")).encode())} for d in range(10)],
                                      *[{"path": "rights-%d.json" % d, "b64": b64(json.dumps({"updatedAt": now, "note": "매각물건명세서의 권리 표시 [읽은 날, 기호들, 인수 가능 보증금(만 원), 최선순위 설정일, 명세서 작성일, 현황조사서 임차인 요약[임차인 수, 선순위 1/0/null, 가장 이른 전입일, 보증금 합계(만 원), 확정일자 있음, 소유자 점유]] (이름·주소·원문 없음). 매각 후에도 120일 보관", "ids": {k: v for k, v in rts.items() if shard(k) == d}}, separators=(",", ":"), ensure_ascii=False).encode())} for d in range(10)]]})
    t_start = time.time(); MAXMIN = float(os.environ.get("BLUR_MAX_MIN", "105"))
    # 권리 다시 읽기: 매각물건명세서는 매각기일 7일 전쯤 올라오므로, 사진을 먼저 처리한 물건은 매각 8일 전부터 한 번 더 읽는다 (화면의 권리 위험·등급에 쓴다)
    #   (명세서 작성일이 기록되면 다시 읽지 않음 · 2026-12-24부터 모든 용도 · 사진 밀린 물건이 1,500건 넘으면 한 번에 300건, 아니면 500건, 최대 40분 · 사진 처리와 같은 간격으로)
    #   사진 처리 시간(105분)은 권리 읽기가 끝난 뒤부터 센다 → 사진 붙는 속도는 그대로
    soon = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600 + 8 * 86400))
    #   2026-12-26: 매각 8일 안쪽인데 명세서를 아직 못 읽은 물건이 많으면(300건 넘음) 권리 읽기에 최대 75분·700건까지 쓴다 (요청 간격은 그대로)
    #   → 이용자가 곧 입찰할 물건의 '권리 확인 전'을 먼저 줄인다. 대신 사진 처리 시간을 그만큼 줄여 작업 전체 시간(165분 한도)은 넘지 않게
    RES = {"apt", "rh", "sh", "offi"}   # 현황조사서 임차인은 주거용만 (요청 수를 아끼려고)
    need_r = lambda k: not (len(rts.get(k) or []) >= 5 and rts[k][4])
    need_t = lambda k: (live[k].get("cat") in RES) and len(rts.get(k) or []) >= 5 and bool(rts[k][4]) and len(rts[k]) < 6
    rall = [k for k, i in sorted(live.items(), key=lambda kv: kv[1].get("bidEnd") or "") if (i.get("bidEnd") or "") <= soon and k in done and need_r(k)]
    #   현황조사서(임차인): 명세서를 읽은 주거용 물건 중 아직 안 본 것 · 한 번에 최대 TEN_MAX건(기본 250) · 같은 사건은 한 번만 요청
    tall = [k for k, i in sorted(live.items(), key=lambda kv: kv[1].get("bidEnd") or "") if (i.get("bidEnd") or "") <= soon and k in done and need_t(k)]
    TEN_MAX = 0 if DRY else int(os.environ.get("TEN_MAX") or 250)
    #   2026-12-27: 75분 실행에서 차단 신호가 두 번(12-26 03:19Z, 12-26 22:05Z) → 다시 최대 40분으로 되돌림 (사용자 결정)
    rmin = 40
    rtodo = rall[:(10 if DRY else int(os.environ.get("RIGHTS_LIMIT") or (300 if len([k for k in live if k not in done]) > 1500 else 500)))]
    print("권리 다시 읽기", len(rtodo), "건 (8일 안쪽 못 읽은 물건", len(rall), "건 · 최대", rmin, "분)")
    nr = nt = 0; blocked = False
    order = list(dict.fromkeys(rtodo + tall[:TEN_MAX]))
    order.sort(key=lambda k: live[k].get("bidEnd") or "")
    print("현황조사서(임차인) 볼 물건", min(len(tall), TEN_MAX), "/", len(tall), "건")
    for cid in order:
        if time.time() - t_start > rmin * 60: break
        if need_r(cid) and cid in rtodo:
            time.sleep(GAP + random.random() * 2)
            try: _, rflag = pictures(cid)
            except Blocked: print("차단 신호 → 권리 다시 읽기 멈춤"); blocked = True; break
            except Exception as e: print("권리 읽기 실패", cid, str(e)[:60]); continue
            rts[cid] = [now[:10]] + rflag; nr += 1
            if DRY and nr <= 3: print("권리 예시", rflag[0], "보증금", rflag[1], "기준일 있음" if rflag[2] else "-", "명세서", "있음" if rflag[3] else "-")
        if need_t(cid) and nt < TEN_MAX:
            key = cid.split("-")[0] + cid.split("-")[1]
            if key not in TEN_CACHE: time.sleep(GAP + random.random() * 2)
            try: tv = tenants(cid, rts[cid][3])
            except Blocked: print("차단 신호 → 현황조사서 멈춤"); blocked = True; break
            except Exception as e: print("현황조사서 실패", cid, str(e)[:60]); continue
            if tv is not None: rts[cid] = rts[cid][:5] + [tv]; nt += 1
    if nt: print("현황조사서 임차인 요약", nt, "건 · 선순위 임차인 있음", sum(1 for k in order if len(rts.get(k) or []) > 5 and rts[k][5] and rts[k][5][1] == 1))
    if nr or nt: save_index(); print("권리 다시 읽음", nr, "건 · 보증금 금액 있음", sum(1 for k in rtodo if len(rts.get(k) or []) > 2 and rts[k][2]))   # 예전 기록은 칸이 짧을 수 있음 (12-24 실패 원인)
    if blocked: print("차단 신호라 사진 처리도 건너뜀 (다음 작업 때 다시)"); return
    if DRY: print("시험 실행: 사진 처리는 건너뜀"); return
    MAXMIN = min(MAXMIN, max(30, 150 - (time.time() - t_start) / 60))   # 권리 읽기에 쓴 만큼 사진 시간을 줄임 (작업 한도 165분, 준비 시간 여유 15분)
    t_start = time.time()
    for cid in todo:
        if time.time() - t_start > MAXMIN * 60: print("시간 한도", round(MAXMIN), "분 → 저장하고 멈춤"); break
        wait = GAP + random.random() * 2 - (time.time() - t_last)   # 사진 처리에 걸린 시간만큼 덜 쉰다
        if wait > 0: time.sleep(wait)
        t_last = time.time()
        try:
            try: pics, rflag = pictures(cid)
            except requests.exceptions.ConnectionError:   # 법원 서버가 쉬는 연결을 끊은 경우: 새 연결로 한 번 더
                time.sleep(2); S.close()
                if not warm_ok(): break
                pics, rflag = pictures(cid)
        except Blocked:
            print("차단 신호 → 지금까지", n, "건 저장하고 멈춤"); break
        except Exception as e:
            nfail += 1; print("실패", cid, str(e)[:80])
            if nfail >= 8: print("실패가 많아 멈춤"); break
            if not warm_ok(): break
            continue
        P = []; thumb = None
        for i, (s, code) in enumerate(pics):
            try:
                img = cv2.imdecode(np.frombuffer(base64.b64decode(s), np.uint8), cv2.IMREAD_COLOR)
                if img is None: P.append({"len": len(s), "b": None}); continue
                if max(img.shape[:2]) > 1280:
                    sc = 1280 / max(img.shape[:2]); img = cv2.resize(img, (int(img.shape[1] * sc), int(img.shape[0] * sc)), interpolation=cv2.INTER_AREA)
                bx = [] if code in NOPEOPLE else detect(img); nb += len(bx); P.append({"len": len(s), "b": bx})
                if i == 0:
                    t = mosaic(img, bx); h, w = t.shape[:2]; sc = min(1, 480 / w)
                    t = cv2.resize(t, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)
                    buf = io.BytesIO(); Image.fromarray(cv2.cvtColor(t, cv2.COLOR_BGR2RGB)).save(buf, "WEBP", quality=62); thumb = buf.getvalue()
            except Exception as e:
                P.append({"len": len(s), "b": None}); print("사진 처리 실패", cid, i, str(e)[:80])
        files = [{"path": cid + "/boxes.json", "b64": b64(json.dumps({"v": 1, "p": P}, separators=(",", ":")).encode())}]
        if thumb: files.append({"path": cid + "/t.webp", "b64": b64(thumb)})
        store({"op": "put", "files": files})
        done[cid] = 1 if thumb else 0; seen[cid] = today_s; n += 1; rts[cid] = [now[:10]] + rflag
        if n % 50 == 0: save_index(); print("…", n, "건 · 가린 곳", nb)
        if DRY and n >= 3:
            print("시험 예시", cid, json.dumps(P)[:300]); break
    save_index()
    print("완료", n, "건 · 가린 곳", nb, "· 보관 중", len(done))

main()
