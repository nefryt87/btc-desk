# nas_season.py - Nasdaq-100 seasonal calendar, Nov 28 - Feb 28, tested on daily highs, lows and closes since Oct 1985.
# usage: python3 nas_season.py <ndx_ohlc.csv> <out_dir>
# Writes nas_days (every trading day), nas_windows (date windows vs random windows of the same length), nas_months,
# nas_if (January after a given start) and nas_trade (the January long, several entries, with the plan's own stop).
import csv, json, random, statistics as st, sys
from bisect import bisect_left, bisect_right
from datetime import date, timedelta
SRC, OUT = sys.argv[1], sys.argv[2]
D = date.fromisoformat
rows = [(D(r[0]), *map(float, r[1:5])) for r in csv.reader(open(SRC)) if r[0][:1].isdigit()]
K = [r[0] for r in rows]; O = [r[1] for r in rows]; H = [r[2] for r in rows]; L = [r[3] for r in rows]; C = [r[4] for r in rows]
at = {k: i for i, k in enumerate(K)}
le = lambda d: bisect_right(K, d) - 1            # last session on or before d
ge = lambda d: bisect_left(K, d)
SEASONS = list(range(1985, 2026)); lab = lambda y: f"{y}/{str(y + 1)[2:]}"
def below200(d):
    i = le(d); return i >= 199 and C[i] < sum(C[i - 199:i + 1]) / 200
MODES = {"": set(SEASONS), "r_": set(range(2006, 2026)), "b_": {y for y in SEASONS if below200(date(y, 11, 27))}, "m_": {y for y in SEASONS if y % 4 == 2}}
med = lambda x: round(st.median(x), 2) if x else None
avg = lambda x: round(st.mean(x), 2) if x else None
mx = lambda x: round(max(x), 2) if x else None
mn = lambda x: round(min(x), 2) if x else None
ret = lambda i: (C[i] / C[i - 1] - 1) * 100
BASE = sum(ret(i) > 0 for i in range(1, len(C))) / (len(C) - 1)
def stats(o):
    up = [x for x in o if x["c"] > 0]; dn = [x for x in o if x["c"] <= 0]; g = lambda s, k: [x[k] for x in s]
    return {"up": len(up), "years": len(o), "median": med(g(o, "c")), "avg": avg(g(o, "c")), "up_close": med(g(up, "c")), "up_best": mx(g(up, "c")), "up_high": med(g(up, "h")),
            "up_max_high": mx(g(o, "h")), "dn_close": med(g(dn, "c")), "dn_worst": mn(g(dn, "c")), "dn_low": med(g(dn, "l")), "dn_worst_low": mn(g(o, "l")),
            "med_range": med([x["h"] - x["l"] for x in o]), "max_range": mx([x["h"] - x["l"] for x in o]), "med_low": med(g(o, "l")), "med_high": med(g(o, "h"))}
# ---- days ----
CLOSED = {date(2026, 12, 25): "Christmas", date(2027, 1, 1): "New Year", date(2027, 1, 18): "MLK Day", date(2027, 2, 15): "Presidents Day"}
days = [date(2026, 11, 28) + timedelta(i) for i in range(93)]
opened = [d for d in days if d.weekday() < 5 and d not in CLOSED]
full = [d for d in (date(2026, 11, 1) + timedelta(i) for i in range(120)) if d.weekday() < 5 and d not in CLOSED and d != date(2026, 11, 26)]
def slot(d):                                      # position in the month: nth session, or nth from the end over the last eight
    m = [x for x in full if x.month == d.month]; i = m.index(d); e = len(m) - i
    return (-e if e <= 8 else i + 1)
def slot_i(y, mth, k):
    yy = y if mth >= 11 else y + 1; a = ge(date(yy, mth, 1)); b = le(date(yy + (mth == 12), mth % 12 + 1, 1) - timedelta(1))
    i = b + 1 + k if k < 0 else a + k - 1
    return i if a <= i <= b and i > 0 else None
ob = lambda y, i: {"y": y, "c": ret(i), "h": (H[i] / C[i - 1] - 1) * 100, "l": (L[i] / C[i - 1] - 1) * 100}
nth = lambda n: f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"
MN = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
obs, sobs = {}, {}
for d in opened:
    act = lambda y: date(y if d.month >= 11 else y + 1, d.month, d.day)
    obs[d] = [ob(y, at[act(y)]) for y in SEASONS if act(y) in at and at[act(y)] > 0]
    k = slot(d); sobs[d] = [ob(y, i) for y in SEASONS for i in [slot_i(y, d.month, k)] if i]
# How many days would look special by luck? Shuffle each season's own sessions 1,000 times and rescan.
rng = random.Random(7)
def tstat(v): s = st.pstdev(v); return (sum(v) / len(v) - MU) / (s / len(v) ** .5) if s else 0
pool = {y: [ret(i) for i in range(ge(date(y, 11, 28)), le(date(y + 1, 2, 28)) + 1) if i > 0] for y in SEASONS}
MU = st.mean(x for v in pool.values() for x in v)
def scan(S):
    real = {d: tstat([x["c"] for x in S[d]]) for d in opened}; need = [(d, [x["y"] for x in S[d]]) for d in opened]; top, cnt = [], []
    for _ in range(1000):
        sh = {y: iter(rng.sample(v, len(v))) for y, v in pool.items()}; t = []
        for d, ys in need: t.append(abs(tstat([next(sh[y]) for y in ys])))
        top.append(max(t)); cnt.append(sum(x >= 1.96 for x in t))
    n = sum(abs(t) >= 1.96 for t in real.values())
    return {"t": real, "special": n, "luck": round(st.mean(cnt), 1), "luck_p": round(sum(c >= n for c in cnt) / 1000, 3), "best_p": {d: round(sum(x >= abs(t) for x in top) / 1000, 3) for d, t in real.items()}}
sc, ss = scan(obs), scan(sobs)
halves = lambda S, d: (avg([x["c"] for x in S[d] if x["y"] < 2006]), avg([x["c"] for x in S[d] if x["y"] >= 2006]))
def corr(a, b): ma, mb = st.mean(a), st.mean(b); return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b)) ** .5
hc = {n: round(corr([halves(S, d)[0] for d in opened], [halves(S, d)[1] for d in opened]), 2) for n, S in (("date", obs), ("slot", sobs))}
day_rows = []
for d in days:
    if d not in obs: day_rows.append({"date": d.isoformat(), "open": False, "closed": CLOSED.get(d, "Weekend")}); continue
    o, s, k = obs[d], sobs[d], slot(d); h1, h2 = halves(obs, d); s1, s2 = halves(sobs, d); z = stats(s)
    r = {"date": d.isoformat(), "open": True, **{p + a: v for p, ys in MODES.items() for a, v in stats([x for x in o if x["y"] in ys]).items()},
         "slot": f"{'last' if k == -1 else nth(-k) + '-to-last' if k < 0 else nth(k)} session of {MN[d.month]}", **{p + "s_" + a: v for p, ys in MODES.items() for a, v in stats([x for x in s if x["y"] in ys]).items() if a in ("up", "years", "median", "avg")},
         "h1": h1, "h2": h2, "t": round(sc["t"][d], 2), "s_t": round(ss["t"][d], 2), "p_all": min(sc["best_p"][d], ss["best_p"][d]),
         "detail": " ".join(f"{lab(x['y'])}:{x['c']:+.1f}" for x in o), "bear": " ".join(lab(x["y"]) for x in o if x["y"] in MODES["b_"]), "mid": " ".join(lab(x["y"]) for x in o if x["y"] in MODES["m_"])}
    a, b = r["up"] / r["years"] - BASE, r["s_up"] / r["s_years"] - BASE
    same = (h1 - MU) * (h2 - MU) > 0 and (s1 - MU) * (s2 - MU) > 0
    r["grade"] = ("Steady up lean" if a > 0 else "Steady down lean") if a * b > 0 and min(abs(a), abs(b)) >= .05 and same and (h1 - MU) * a > 0 else "Mixed evidence" if max(abs(a), abs(b)) >= .1 else "No lean"
    day_rows.append(r)
# ---- windows ----
def span(i0, i1): seg = range(i0 + 1, i1 + 1); return {"r": (C[i1] / C[i0] - 1) * 100, "dip": min(0, (min(L[i] for i in seg) / C[i0] - 1) * 100), "run": max(0, (max(H[i] for i in seg) / C[i0] - 1) * 100), "n": i1 - i0}
def cal(a, b): return lambda y: (le(date(y if a[0] >= 11 else y + 1, *a) - timedelta(1)), le(date(y if b[0] >= 11 else y + 1, *b)))
def santa(y): e = le(date(y, 12, 31)); return e - 5, e + 2
WIN = [("Nov 28 – Dec 7", cal((11, 28), (12, 7))), ("Dec 8–14", cal((12, 8), (12, 14))), ("Dec 15–23", cal((12, 15), (12, 23))), ("Dec 24–31", cal((12, 24), (12, 31))), ("Last 5 days of Dec + first 2 of Jan", santa),
       ("Jan 1–7", cal((1, 1), (1, 7))), ("Jan 8–14", cal((1, 8), (1, 14))), ("Jan 15–21", cal((1, 15), (1, 21))), ("Jan 22–31", cal((1, 22), (1, 31))), ("Dec 28 – Jan 29 (our trade)", cal((12, 28), (1, 29))), ("All of January", cal((1, 1), (1, 31))),
       ("Feb 1–7", cal((2, 1), (2, 7))), ("Feb 8–14", cal((2, 8), (2, 14))), ("Feb 15–21", cal((2, 15), (2, 21))), ("Feb 22–28", cal((2, 22), (2, 28)))]
win_rows = []
def null(n, ys, reps=2000):                       # same-length windows started on a random session of the same 12 months
    out = []; lo = {y: max(0, le(date(y, 6, 1))) for y in ys}; hi = {y: le(date(y + 1, 5, 31)) for y in ys}
    pre = {y: [(C[min(i + n, len(C) - 1)] / C[i] - 1) * 100 for i in range(lo[y], hi[y] + 1)] for y in ys}
    for _ in range(reps): out.append(sum(rng.choice(pre[y]) for y in ys) / len(ys))
    return out
for name, f in WIN:
    x = [(y, span(*f(y))) for y in SEASONS]; n = round(st.median(s["n"] for _, s in x)); nu = null(n, SEASONS); m = st.mean(nu); a = st.mean(s["r"] for _, s in x)
    row = {"window": name, "sessions": n, "normal": round(m, 2), "p": round(sum(abs(v - m) >= abs(a - m) for v in nu) / len(nu), 3), "early": avg([s["r"] for y, s in x if y < 2006]), "late": avg([s["r"] for y, s in x if y >= 2006]),
           "detail": " ".join(f"{lab(y)}:{s['r']:+.1f}" for y, s in x)}
    for p, ys in MODES.items():
        v = [s for y, s in x if y in ys]; r = [s["r"] for s in v]
        row.update({p + "years": len(v), p + "up": sum(q > 0 for q in r), p + "median": med(r), p + "avg": avg(r), p + "worst": mn(r), p + "best": mx(r), p + "dip": med([s["dip"] for s in v]), p + "worst_dip": mn([s["dip"] for s in v]), p + "run": med([s["run"] for s in v])})
    win_rows.append(row)
for i, r in enumerate(sorted(win_rows, key=lambda r: r["p"])): r["p_fair"] = round(min(1, r["p"] * (len(win_rows) - i)), 3)   # Holm: corrects for testing many windows
q = 0
for r in sorted(win_rows, key=lambda r: r["p"]): q = r["p_fair"] = max(q, r["p_fair"])
for r in win_rows:
    up = r["avg"] > r["normal"]; same = (r["early"] > r["normal"]) == up and (r["late"] > r["normal"]) == up
    r["verdict"] = ("Strong" if up else "Weak") + ", solid" if r["p_fair"] < .05 and same else ("Better" if up else "Worse") + " than normal, not proven" if r["p"] < .1 and same else "No clear edge"
# ---- months ----
mon = []
for m in range(1, 13):
    x = []
    for y in range(1985, 2027):
        a = ge(date(y, m, 1)); e = le(date(y + (m == 12), m % 12 + 1, 1) - timedelta(1))
        if a < 1 or e < a or K[a].month != m or (y, m) == (K[-1].year, K[-1].month) or K[a].day > 7: continue
        seg = range(a, e + 1); x.append((y, (C[e] / C[a - 1] - 1) * 100, K[max(seg, key=lambda i: H[i])].day, K[min(seg, key=lambda i: L[i])].day))
    bk = lambda j, X: ",".join(str(sum(1 for r in X if min(3, (r[j] - 1) // 7) == b)) for b in range(4)); r = {"m": m, "month": MN[m][:3]}
    for p, f in (("", lambda y: True), ("b_", lambda y: y % 4 == 2), ("r_", lambda y: y >= 2006)):
        X = [z for z in x if f(z[0])]; v = [z[1] for z in X]
        r.update({p + "avg": round(st.mean(v), 1), p + "median": round(st.median(v), 1), p + "up": sum(q > 0 for q in v), p + "years": len(v), p + "best": round(max(v), 1), p + "worst": round(min(v), 1), p + "hi_buckets": bk(2, X), p + "lo_buckets": bk(3, X)})
    r["best_year"] = max(x, key=lambda z: z[1])[0]; r["worst_year"] = min(x, key=lambda z: z[1])[0]; r["bear_detail"] = " ".join(f"{z[0]}:{z[1]:+.1f}" for z in x if z[0] % 4 == 2); mon.append(r)
# ---- January after a given start ----
pct = lambda a, b: (C[b] / C[a] - 1) * 100
X = []
for y in SEASONS:
    n0, dec, s0, f5, e = le(date(y, 11, 30)), le(date(y, 12, 31)), le(date(y, 9, 30)), le(date(y, 12, 31)) + 5, le(date(y + 1, 1, 31))
    X.append({"y": y, "jan": pct(dec, e), "rest": pct(f5, e), "dec": pct(n0, dec), "q4": pct(s0, dec) if s0 >= 0 else None, "f5": pct(dec, f5), "b": below200(date(y, 12, 22)), "last": pct(dec - 5, dec)})
IF = [("Every year", "jan", lambda x: True), ("December was down", "jan", lambda x: x["dec"] < 0), ("December was up", "jan", lambda x: x["dec"] > 0), ("Oct–Dec was down", "jan", lambda x: x["q4"] is not None and x["q4"] < 0), ("Below the 200-day average on Dec 22 (now)", "jan", lambda x: x["b"]),
      ("Last 5 days of December were down", "jan", lambda x: x["last"] < 0), ("First 5 days of January were up", "rest", lambda x: x["f5"] > 0), ("First 5 days of January were down", "rest", lambda x: x["f5"] <= 0)]
if_rows = [{"case": n, "covers": "January" if k == "jan" else "Rest of January", "years": len(v), "up": sum(q > 0 for q in v), "median": med(v), "avg": avg(v), "worst": mn(v), "best": mx(v)} for n, k, f in IF for v in [[x[k] for x in X if f(x)]]]
# ---- the January long: entries compared, with the plan's stop (under the 10-session low and at least one daily ATR) ----
def atr(i, n=14): return sum(max(H[j] - L[j], abs(H[j] - C[j - 1]), abs(L[j] - C[j - 1])) for j in range(i - n + 1, i + 1)) / n
def trade(i, e, stop="plan"):                     # stop: "plan", "wide" (7.5%, about what the plan stop is this year) or "none"
    px = C[i]; sl = px * .925 if stop == "wide" else min(min(L[i - 9:i + 1]) * .999, px - atr(i)); out = None
    for j in range(i + 1, e + 1):
        if stop != "none" and L[j] <= sl: out = min(O[j], sl); break
    res = ((out or C[e]) / px - 1) * 100 - .1; return {"r": res, "R": res / ((px - sl) / px * 100), "stopped": out is not None, "dip": min(0, (min(L[i + 1:e + 1]) / px - 1) * 100), "sl": (px - sl) / px * 100}
def first_down(y, a):
    i = ge(date(y, *a))
    while C[i] >= C[i - 1]: i += 1
    return i
ENT = [("Buy Dec 23", lambda y: le(date(y, 12, 23))), ("Buy Dec 28", lambda y: ge(date(y, 12, 28))), ("First down day from Dec 28 (our rule)", lambda y: first_down(y, (12, 28))), ("Buy Dec 31", lambda y: le(date(y, 12, 31))), ("Buy the 5th session of January", lambda y: le(date(y, 12, 31)) + 5)]
tr = []
for n, f in ENT:
    for s in ("plan", "wide", "none"):
        T = [(y, trade(f(y), le(date(y + 1, 1, 29)), s)) for y in SEASONS]
        for p, ys in MODES.items():
            v = [t for y, t in T if y in ys]
            tr.append({"entry": n, "stop": s, "set": {"": "All", "r_": "Last 20", "b_": "Below 200-day", "m_": "Midterm"}[p], "years": len(v), "won": sum(t["r"] > 0 for t in v), "median": med([t["r"] for t in v]), "avg": avg([t["r"] for t in v]), "avg_R": avg([t["R"] for t in v]),
                       "stopped": sum(t["stopped"] for t in v), "worst": mn([t["r"] for t in v]), "dip": med([t["dip"] for t in v]), "stop_dist": med([t["sl"] for t in v])})
# Is the January long special below the 200-day average, or does Nasdaq just bounce there at any time of year?
B22 = [i for i in range(199, len(C) - 22) if C[i] < sum(C[i - 199:i + 1]) / 200]; fwd = [(C[i + 22] / C[i] - 1) * 100 for i in B22]
bw = [span(*WIN[9][1](y))["r"] for y in sorted(MODES["b_"])]; ba = st.mean(bw)
draw = [st.mean(rng.choice(fwd) for _ in bw) for _ in range(5000)]
notb = [span(*WIN[9][1](y))["r"] for y in SEASONS if y not in MODES["b_"]]
ctl = {"b_up": sum(v > 0 for v in bw), "b_years": len(bw), "b_avg": avg(bw), "ctl_avg": avg(fwd), "ctl_up": round(100 * sum(v > 0 for v in fwd) / len(fwd)), "ctl_p": round(sum(v >= ba for v in draw) / len(draw), 3), "above_avg": avg(notb), "above_up": sum(v > 0 for v in notb), "above_years": len(notb)}
facts = {**ctl, "sessions": len(K), "first": K[0].isoformat(), "last": K[-1].isoformat(), "seasons": len(SEASONS), "base_up": round(BASE * 100, 1), "days": len(opened), "special_date": sc["special"], "luck_date": sc["luck"], "p_date": sc["luck_p"], "special_slot": ss["special"], "luck_slot": ss["luck"], "p_slot": ss["luck_p"],
         "half_corr_date": hc["date"], "half_corr_slot": hc["slot"], "best_day_p": min(min(sc["best_p"].values()), min(ss["best_p"].values())), "bear_seasons": " ".join(lab(y) for y in sorted(MODES["b_"])), "mid_seasons": " ".join(lab(y) for y in sorted(MODES["m_"])), "in_bear_now": below200(date(2026, 11, 27))}
meta = [{"label": "Inputs", "value": f"Yahoo ^NDX daily OHLC {K[0]} to {K[-1]}"}, {"label": "nas_season.py", "value": open(__file__).read(), "type": "code", "lang": "python"}]
for n, r in (("nas_days", day_rows), ("nas_windows", win_rows), ("nas_months", mon), ("nas_if", if_rows), ("nas_trade", tr), ("nas_facts", [facts])):
    json.dump({"rows": r, "meta": meta if n == "nas_days" else meta[:1]}, open(f"{OUT}/{n}.json", "w"), separators=(",", ":")); print(n, len(r))
print(facts)
