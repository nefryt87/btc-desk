# season.py - seasonal calendar Nov 28 - Feb 28 for BTC (Bitstamp daily, 12 seasons 2014/15-2025/26) and the
# Nasdaq-100 (FRED NASDAQ100 closes since 1986). Writes season_days.json, seasonal_v2.json, confluence_days.json,
# confluence_weeks.json and windows_feb.json. One method for every date, so the calendars agree with each other.
import json, sys, statistics as st, csv
from datetime import date, timedelta
RAW, OUT, EVF = sys.argv[1], sys.argv[2], sys.argv[3]
CODE = open(__file__).read()
D = date.fromisoformat
btc = {D(r[0]): r[1:] for r in json.load(open(f"{RAW}/btc_bitstamp_1d.json"))}   # o h l c
ndx = {D(r[0]): float(r[1]) for r in csv.reader(open(f"{RAW}/ndx.csv")) if r[0][:1].isdigit() and r[1] not in ("", ".")}
EV = {e["date"]: e["event"] for e in json.load(open(EVF))["rows"]}
SEASONS = list(range(2014, 2026))                      # 2014/15 ... 2025/26
lab = lambda y: f"{y}/{str(y + 1)[2:]}"
def sma200(series, d):
    ks = sorted(k for k in series if k <= d)[-200:]
    return sum(series[k][3] if isinstance(series[k], list) else series[k] for k in ks) / len(ks)
REGIME = [y for y in SEASONS if btc[date(y, 11, 27)][3] < sma200(btc, date(y, 11, 27))]
print("BTC below 200d on Nov 27:", REGIME)
def cal_days():
    d = date(2026, 11, 28)
    while d <= date(2027, 2, 28):
        yield d; d += timedelta(1)
def actual(y, d): return date(y if d.month >= 11 else y + 1, d.month, d.day)
med = lambda xs: round(st.median(xs), 2) if xs else None
mx = lambda xs: round(max(xs), 2) if xs else None
mn = lambda xs: round(min(xs), 2) if xs else None
def stats(obs):
    up = [o for o in obs if o["c"] > 0]; dn = [o for o in obs if o["c"] <= 0]
    return {"up": len(up), "years": len(obs), "median": med([o["c"] for o in obs]),
            "up_close": med([o["c"] for o in up]), "up_best": mx([o["c"] for o in up]), "up_high": med([o["h"] for o in up]), "up_max_high": mx([o["h"] for o in up]),
            "dn_close": med([o["c"] for o in dn]), "dn_worst": mn([o["c"] for o in dn]), "dn_low": med([o["l"] for o in dn]), "dn_worst_low": mn([o["l"] for o in dn]),
            "med_range": med([o["h"] - o["l"] for o in obs]), "max_range": mx([o["h"] - o["l"] for o in obs]),
            "med_low": med([o["l"] for o in obs]), "med_high": med([o["h"] for o in obs])}
def tier(up, n, mk):
    p = up / n; s = (9 / 12, 8 / 12, 4 / 12, 3 / 12) if mk == "BTC" else (0.70, 0.60, 0.40, 0.30)
    return "Strong up" if p >= s[0] else "Lean up" if p >= s[1] else "Strong down" if p <= s[3] else "Lean down" if p <= s[2] else "Coin flip"
sd, v2, btcday, swings = [], [], {}, []
for d in cal_days():
    obs = []
    for y in SEASONS:
        a = actual(y, d); p = btc.get(a - timedelta(1)); t = btc.get(a)
        if not p or not t: continue
        pc = p[3]; obs.append({"y": y, "c": (t[3] / pc - 1) * 100, "h": (t[1] / pc - 1) * 100, "l": (t[2] / pc - 1) * 100})
    A = stats(obs); B = stats([o for o in obs if o["y"] in REGIME])
    row = {"date": d.isoformat(), **A, **{"b_" + k: v for k, v in B.items()},
           "detail": " ".join(f"{lab(o['y'])}:{o['c']:+.1f}" for o in obs)}
    sd.append(row); btcday[d] = (A, B)
    swings.append({"date": d.isoformat(), "years": A["years"], "up_years": A["up"], "down_years": A["years"] - A["up"], "bear_years": B["years"], "bear_up": B["up"],
                   "median_low": A["med_low"], "median_high": A["med_high"], "median_range": A["med_range"],
                   "up_median_close": A["up_close"], "up_median_high": A["up_high"], "up_max_close": A["up_best"], "up_max_high": A["up_max_high"],
                   "dn_median_close": A["dn_close"], "dn_median_low": A["dn_low"], "dn_worst_close": A["dn_worst"], "dn_worst_low": A["dn_worst_low"]})
    v2.append({"key": "BTC|" + d.isoformat(), "market": "BTC", "date": d.isoformat(), "all_median": A["median"], "all_up": A["up"], "all_n": A["years"],
               "regime_median": B["median"], "regime_up": B["up"], "regime_n": B["years"], "lean": tier(A["up"], A["years"], "BTC"), "event": EV.get(d.isoformat(), "")})
# Nasdaq-100: same calendar date in each year it traded; drawdown years = index >= 8% under its 52-week high at the last November close
nk = sorted(ndx)
def prev_close(a):
    i = nk.index(a); return ndx[nk[i - 1]] if i else None
DD = []
for y in range(1986, 2026):
    lastnov = max(k for k in nk if k.year == y and k.month == 11)
    hi = max(ndx[k] for k in nk if lastnov - timedelta(365) < k <= lastnov)
    if ndx[lastnov] <= hi * 0.92: DD.append(y)
print("NDX drawdown seasons:", DD)
for d in cal_days():
    if d.weekday() >= 5: continue
    obs = []
    for y in range(1986, 2026):
        a = actual(y, d)
        if a in ndx and prev_close(a): obs.append((y, (ndx[a] / prev_close(a) - 1) * 100))
    al = [r for _, r in obs]; dd = [r for y, r in obs if y in DD]
    if len(al) < 10: continue
    up = sum(r > 0 for r in al); dup = sum(r > 0 for r in dd)
    v2.append({"key": "NDX|" + d.isoformat(), "market": "NDX", "date": d.isoformat(), "all_median": med(al), "all_up": up, "all_n": len(al),
               "regime_median": med(dd), "regime_up": dup, "regime_n": len(dd), "lean": tier(up, len(al), "NDX"), "event": EV.get(d.isoformat(), "")})
# windows (about a week each) for the confluence score
WIN = [("Nov 28–30", (11, 28), (11, 30)), ("Dec 1–7", (12, 1), (12, 7)), ("Dec 8–14", (12, 8), (12, 14)), ("Dec 15–21", (12, 15), (12, 21)),
       ("Dec 22–25", (12, 22), (12, 25)), ("Dec 26–31", (12, 26), (12, 31)), ("Jan 1–7", (1, 1), (1, 7)), ("Jan 8–14", (1, 8), (1, 14)),
       ("Jan 15–21", (1, 15), (1, 21)), ("Jan 22–31", (1, 22), (1, 31)), ("Feb 1–7", (2, 1), (2, 7)), ("Feb 8–14", (2, 8), (2, 14)),
       ("Feb 15–21", (2, 15), (2, 21)), ("Feb 22–28", (2, 22), (2, 28))]
wins = []
for n, a, b in WIN:
    rs = []
    for y in SEASONS:
        s = actual(y, date(2026 if a[0] >= 11 else 2027, *a)); e = actual(y, date(2026 if b[0] >= 11 else 2027, *b))
        pc = btc[s - timedelta(1)][3]; seg = [btc[s + timedelta(i)] for i in range((e - s).days + 1)]
        rs.append((y, (seg[-1][3] / pc - 1) * 100, (min(c[2] for c in seg) / pc - 1) * 100, (max(c[1] for c in seg) / pc - 1) * 100))
    al = [r for r in rs]; br = [r for r in rs if r[0] in REGIME]
    wins.append({"window": n, "years": len(al), "up_years": sum(r[1] > 0 for r in al), "median_return": med([r[1] for r in al]),
                 "median_worst_dip": med([r[2] for r in al]), "median_best_run": med([r[3] for r in al]),
                 "bear_years": len(br), "bear_up_years": sum(r[1] > 0 for r in br), "bear_median_return": med([r[1] for r in br]),
                 "bear_median_worst_dip": med([r[2] for r in br]), "bear_median_best_run": med([r[3] for r in br])})
wmap = {w["window"]: w for w in wins}
def window_of(d):
    for n, a, b in WIN:
        if d.month == a[0] and a[1] <= d.day <= b[1]: return n
# low timing: midterm-vote lags of past lows, and the date of each bear season's lowest close (Nov 15 - Feb 28)
VOTE = date(2026, 11, 3)
MID_LAGS = {13: "2022 low came 13 days after the vote", 39: "2018 low came 39 days after the vote", 71: "2015 low came 71 days after the 2014 vote"}
LOWS = {}
for y in REGIME:
    seg = [k for k in btc if date(y, 11, 15) <= k <= date(y + 1, 2, 28)]
    lo = min(seg, key=lambda k: btc[k][3]); LOWS[(lo.month, lo.day)] = f"{lab(y)} season low ({lo:%b %-d})"
print("bear season lows:", LOWS)
cal = []
for d in cal_days():
    A, B = btcday[d]; pts = 0; why = []
    if A["median"] > 0 and A["up"] >= 8: pts += 1; why.append(f"all seasons up {A['up']}/{A['years']}")
    elif A["median"] < 0 and A["up"] <= 4: pts -= 1; why.append(f"all seasons up only {A['up']}/{A['years']}")
    if B["median"] > 0.3: pts += 1; why.append(f"bear seasons median {B['median']:+.2f}%")
    elif B["median"] < -0.3: pts -= 1; why.append(f"bear seasons median {B['median']:+.2f}%")
    w = window_of(d); wr = wmap.get(w)
    if wr["median_return"] >= 1 and wr["bear_median_return"] >= 0: pts += 1; why.append(f"{w} window strong")
    elif wr["median_return"] <= -1 or wr["bear_median_return"] <= -2: pts -= 1; why.append(f"{w} window weak")
    low = [t for lag, t in MID_LAGS.items() if abs((d - (VOTE + timedelta(lag))).days) <= 3]
    for (mm, dd_), t in LOWS.items():
        ref = date(2026 if mm >= 11 else 2027, mm, dd_)
        if abs((d - ref).days) <= 3: low.append(t)
    bias = "Strength" if pts >= 2 else "Weakness" if pts <= -2 else "Lean up" if pts == 1 else "Lean down" if pts == -1 else "Mixed"
    cal.append({"date": d.isoformat(), "weekday": d.strftime("%a"), "season_points": pts, "bias": bias, "low_timing": len(low), "low_reasons": "; ".join(low),
                "event": EV.get(d.isoformat(), ""), "reasons": "; ".join(why)})
weeks = {}
for c in cal:
    d = D(c["date"]); weeks.setdefault(d - timedelta(d.weekday()), []).append(c)
wrows = []
for wk, cs in sorted(weeks.items()):
    sp = sum(c["season_points"] for c in cs); lt = sum(1 for c in cs if c["low_timing"]); evl = [c["event"] for c in cs if c["event"]]
    big = [e for e in evl if "FOMC decision" in e or "CPI" in e or "jobs report" in e]
    if lt >= 3 and sp >= 3: v = "Best long window: low-timing cluster plus seasonal strength"
    elif lt >= 3 and sp <= 0: v = "Low-timing cluster: scale in spot / watch for a sweep-and-reclaim long"
    elif sp >= 3: v = "Seasonal strength: favor longs, take profit into strength"
    elif sp <= -3: v = "Seasonal weakness: favor shorts on bounces or wait"
    elif lt >= 3: v = "Low-timing cluster with seasonal support: best long window"
    else: v = "Mixed: trade levels only"
    if big: v += "; event risk, half size around " + ", ".join(big)
    wrows.append({"week_of": wk.isoformat(), "days": f"{D(cs[0]['date']):%b %-d}–{D(cs[-1]['date']):%b %-d}", "season_points": sp, "low_timing_days": lt, "events": "; ".join(evl), "verdict": v})
code = {"label": "season.py", "value": CODE, "type": "code", "lang": "python"}
src = {"label": "Inputs", "value": f"Bitstamp BTC/USD daily candles 2013-11-01 to {max(btc)}; FRED NASDAQ100 closes 1986 to {max(ndx)}; events dataset"}
sets = {"label": "Sets", "value": f"BTC bear seasons = closed below the 200-day SMA on Nov 27: {', '.join(lab(y) for y in REGIME)}. Nasdaq drawdown seasons = 8%+ under the 52-week high at the last November close: {', '.join(map(str, DD))}."}
for name, rows in (("season_days", sd), ("seasonal_v2", v2), ("confluence_days", cal), ("confluence_weeks", wrows), ("windows_feb", wins), ("day_swings", swings)):
    json.dump({"rows": rows, "meta": [code, src, sets]}, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
    print(name, len(rows))
