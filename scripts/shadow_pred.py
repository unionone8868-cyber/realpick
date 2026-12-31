# 새 예상 낙찰가 계산식 비교 시험 (2026-12-31 시작, 화면에는 쓰지 않음)
# - 매일: 지금까지의 낙찰 결과로 배워, 앞으로 8일 안에 매각될 물건의 예상가를 history/shadow-YYYY-MM.json에 적는다. 매각기일이 지나면 고치지 않는다.
# - 결과가 나오면 화면에 보여 준 예상가(pred-ledger)와 같은 물건끼리 비교해 history/shadow-score.json에 적는다.
# - 배우는 자료: history/results-*.json(낙찰 결과, 지우지 않음) + history/feat-*.json(매각 전에 알 수 있던 시세·위치 값)
# 다시 재 보기: python3 scripts/shadow_pred.py backtest 2026-12-16
import glob, json, os, re, sys, time, warnings
import numpy as np, pandas as pd, lightgbm as lgb
warnings.filterwarnings("ignore")
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
KST = time.strftime("%Y-%m-%dT%H:%M:%S+09:00", time.gmtime(time.time() + 9 * 3600)); TODAY = KST[:10]
AHEAD = time.strftime("%Y-%m-%d", time.gmtime(time.time() + (9 + 8 * 24) * 3600))
FF = ["est", "comp", "cnt", "spread", "basis", "gsj", "hpc", "la", "lo", "minp0", "area0", "cat0"]   # 끝 3개: 목록의 최저가·면적·종류 (낙찰 결과 자료의 면적은 땅 면적이 섞여 뜻이 다름)
def rd(f, d=None):
    try: return json.load(open(f, encoding="utf-8"))
    except FileNotFoundError: return d
def wr(f, head, key, rows):   # 물건 하나를 한 줄로: 날마다 바뀐 줄만 저장소에 더해진다
    body = ",\n".join(json.dumps(k, ensure_ascii=False) + ":" + json.dumps(v, ensure_ascii=False, separators=(",", ":")) for k, v in sorted(rows.items(), key=lambda x: (x[0].split("|")[1], x[0])))
    open(f, "w", encoding="utf-8").write(json.dumps(head, ensure_ascii=False)[:-1] + ',"%s":{\n%s\n}}\n' % (key, body))
def bk(sgg, t):   # scripts/court-results.mjs bldKey와 같은 규칙
    m = re.search(r"(\S+?(?:동|리|가)\d*)\s+(?:산\s*)?(\d+)(?:-\d+)?", re.sub(r"\s+", " ", t or ""))
    return "%s|%s %s" % (sgg or "", m[1], m[2]) if m else None
def feat(i):
    c = i.get("compare") or {}; g = lambda k: (i.get(k) or [None, None])[1]
    return [c.get("est"), c.get("compEst"), c.get("count") or 0, c.get("spread"), (c.get("basis") or "-").split(" · ")[0][:14], g("gsj"), g("hpc"), i.get("la"), i.get("lo"), i.get("minp"), i.get("area"), i.get("cat")]
def results():
    rows = []; f = None
    for p in sorted(glob.glob("history/results-*.json")): j = rd(p); f = j["fields"]; rows += j["rows"]
    d = pd.DataFrame(rows, columns=f)
    F = {}
    for p in sorted(glob.glob("history/feat-*.json")): F.update(rd(p)["ids"])
    k = d.id + "|" + d.date; X = pd.DataFrame([F.get(x) or [None] * len(FF) for x in k], columns=FF, index=d.index)
    d = pd.concat([d, X], axis=1); has = d.minp0.notna()
    # 배울 때도 예상할 때와 똑같이 매각 전 목록 값을 쓴다. 목록 값이 없는 옛 결과(12월 초)는 면적을 비워 둔다
    d["minp"] = pd.to_numeric(d.minp0.where(has, d.minp)); d["area"] = pd.to_numeric(d.area0, errors="coerce"); d["cat"] = d["cat0"].where(d["cat0"].notna(), d["cat"]).fillna("etc")
    return d
def prep(d, hist, counts, cats):
    """매각 전에 알 수 있는 값만. hist = 낙찰된 과거 물건(y 있음), 그 물건 매각기일보다 앞선 것만 쓴다"""
    n = lambda c: pd.to_numeric(d[c], errors="coerce"); L = lambda v: np.log(v.where(v > 0))
    X = pd.DataFrame(index=d.index); mp, ap, ar = n("minp"), n("apsl"), n("area")
    X["f"] = n("fails").clip(0, 12); X["lr"] = L(mp / ap.clip(lower=1)); X["la"] = L(ap.clip(lower=1)); X["lm"] = L(mp); X["ar"] = L(ar.clip(lower=1)); X["pm"] = X.la - X.ar
    X["e"] = L(n("est") / mp); X["cm"] = L(n("comp") / mp); X["cnt"] = np.log1p(n("cnt")); X["sp"] = n("spread"); X["hp"] = L(n("hpc") / mp); X["gs"] = L(n("gsj")); X["lat"] = n("la"); X["lon"] = n("lo")
    for c in cats: X[c] = pd.Categorical(d[c], categories=cats[c])
    P = []
    for day, g in d.groupby("date"):
        h = hist[hist.date < day]; b = h.groupby("bk").y.agg(["median", "size"]).reindex(g.bk); s = h.groupby(["sgg", "cat"]).y.agg(["mean", "size"]).reindex(pd.MultiIndex.from_arrays([g.sgg, g.cat]))
        P.append(pd.DataFrame({"bm": b["median"].values, "bn": b["size"].fillna(0).values, "sm": s["mean"].values, "sn": s["size"].fillna(0).values}, index=g.index))
    X = X.join(pd.concat(P)); X["same"] = [counts.get((a, b), 1) for a, b in zip(d.date, d.bk)]
    return X
def fit_predict(Xa, y, Xb):
    return np.mean([lgb.LGBMRegressor(objective="l1", n_estimators=350, learning_rate=.03, num_leaves=15, min_child_samples=25, subsample=.8, subsample_freq=1, colsample_bytree=.6, reg_lambda=5, verbose=-1, random_state=s).fit(Xa, y).predict(Xb) for s in range(3)], 0)
def train_set():
    allr = results(); w = allr[(allr.won == 1) & (allr.amt > 0) & (allr.minp > 0) & (allr.amt >= allr.minp * .98)].copy(); w["y"] = np.log(w.amt / w.minp)
    w["basis"] = w.basis.fillna("-"); cats = {"cat": sorted(w.cat.unique()), "sido": sorted(w.sido.dropna().unique()), "basis": list(w.basis.value_counts().index[:15])}
    return allr, w, cats
def stat(e): return {"n": len(e), "w10": round(float((e <= .1).mean() * 100), 1), "w20": round(float((e <= .2).mean() * 100), 1), "med": round(float(np.median(e) * 100), 1)}
def score(rows):   # [종류, 시도, 새 예상가, 화면 예상가, 낙찰가]
    d = pd.DataFrame(rows, columns=["cat", "sido", "new", "old", "amt"]); out = {}
    for k, g in [("전체", d), *d.groupby("cat"), ("대구 아파트", d[(d.cat == "apt") & (d.sido == "대구")])]:
        if len(g): out[k] = {"new": stat((g.new / g.amt - 1).abs()), "old": stat((g.old / g.amt - 1).abs())}
    return out
def ledger():
    out = {}
    for p in glob.glob("pred-ledger/2*.json"): out.update({k: v[3] * 1e4 for k, v in rd(p)["items"].items() if v[3]})
    return out
def main():
    allr, w, cats = train_set(); led = ledger()
    if len(sys.argv) > 2 and sys.argv[1] == "backtest":
        X = prep(w, w, allr.groupby(["date", "bk"]).size(), cats); rows = []
        for day in sorted(x for x in w.date.unique() if x >= sys.argv[2]):
            te = w.date == day; tr = w.date < day; p = np.exp(fit_predict(X[tr], w.y[tr], X[te])) * w.minp[te]
            rows += [(a.cat, a.sido, q, led[a.id + "|" + a.date], a.amt) for a, q in zip(w[te].itertuples(), p) if a.id + "|" + a.date in led]
        for k, v in score(rows).items(): print(k, v)
        return
    src = rd("court-list.json"); live = []
    for i in src["items"]:
        d = (i.get("bidEnd") or "")[:10]
        if d >= TODAY and i.get("minp"): live.append([i["id"], d, i["minp"], i.get("apsl"), i.get("sido"), i.get("sgg"), i.get("cat"), i.get("fails") or 0, i.get("area"), bk(i.get("sgg"), i.get("title"))] + feat(i))
    o = pd.DataFrame(live, columns=["id", "date", "minp", "apsl", "sido", "sgg", "cat", "fails", "area", "bk"] + FF); counts = o.groupby(["date", "bk"]).size()
    o = o[o.date <= AHEAD].copy(); o["cat"] = o["cat"].fillna("etc")
    # 매각 전에 알 수 있던 값 저장 (다음 계산식을 배우는 자료). 결과가 나온 뒤 유찰된 물건은 뺀다
    lost = set((allr.id + "|" + allr.date)[allr.won == 0])
    for m, g in o.groupby(o.date.str[:7]):
        p = f"history/feat-{m}.json"; ids = (rd(p) or {}).get("ids", {}); ids.update({a.id + "|" + a.date: [None if isinstance(v, float) and np.isnan(v) else v for v in (getattr(a, f) for f in FF)] for a in g.itertuples()})
        wr(p, {"note": "매각 전에 알 수 있던 시세·위치 값 (낙찰가 계산식 학습용)", "fields": FF}, "ids", {k: v for k, v in ids.items() if k not in lost})
    if len(o):
        Xa = prep(w, w, allr.groupby(["date", "bk"]).size(), cats); Xo = prep(o, w, counts, cats); o["p"] = np.exp(fit_predict(Xa, w.y, Xo)) * o.minp
        for m, g in o.groupby(o.date.str[:7]):
            p = f"history/shadow-{m}.json"; ids = (rd(p) or {}).get("ids", {})
            for a in g.itertuples(): k = a.id + "|" + a.date; ids[k] = [ids.get(k, [KST[:16]])[0], KST[:16], round(a.p / 1e4)]
            wr(p, {"note": "새 계산식 예상가(시험 중, 화면에 쓰지 않음) [처음 적은 때, 마지막으로 적은 때, 예상가 만 원]"}, "ids", ids)
        print("예상가 적음", len(o), "건 · 배운 낙찰", len(w), "건")
    sh = {}
    for p in glob.glob("history/shadow-2*.json"): sh.update(rd(p)["ids"])
    rows = [(a.cat, a.sido, sh[k][2] * 1e4, led[k], a.amt) for a in w.itertuples() for k in [a.id + "|" + a.date] if k in sh and k in led]
    if rows:
        days = sorted(a.date for a in w.itertuples() if a.id + "|" + a.date in sh and a.id + "|" + a.date in led)
        json.dump({"updatedAt": KST, "note": "같은 물건에서 새 계산식(new)과 화면 예상가(old) 비교. w10/w20 = 오차 10/20% 이내 비율, med = 오차 가운데 값", "from": days[0], "to": days[-1], "score": score(rows)}, open("history/shadow-score.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        for k, v in score(rows).items(): print(k, v)
main()
