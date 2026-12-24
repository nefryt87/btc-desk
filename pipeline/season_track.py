# season_track.py - the seasonal calendar against what really happened, and three tests behind it: is the January high
# already in, does an early run use up the January move, and is a big options expiry bearish.
# usage: python3 season_track.py <raw_dir> <out_dir>   reads season_days and nas_days, writes season_track.json and season_tests.json
import csv, json, statistics as st, sys
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
RAW, OUT = sys.argv[1], sys.argv[2]; D = date.fromisoformat; T = timedelta
btc = {D(r[0]): list(map(float, r[1:5])) for r in json.load(open(f"{RAW}/btc_bitstamp_1d.json"))}
today = datetime.now(timezone.utc).date(); btc = {k: v for k, v in btc.items() if k < today}          # finished days only
nr = [(D(r[0]), *map(float, r[1:5])) for r in csv.reader(open(f"{RAW}/ndx_ohlc.csv")) if r[0][:1].isdigit()]
K = [r[0] for r in nr]; H = [r[2] for r in nr]; L = [r[3] for r in nr]; C = [r[4] for r in nr]; le = lambda d: bisect_right(K, d) - 1
rows = lambda n: json.load(open(f"{OUT}/{n}.json"))["rows"]
med = lambda v: round(st.median(v), 1); up = lambda v: sum(x > 0 for x in v)
lean = lambda s, hi, lo: 1 if s >= hi else -1 if s <= lo else 0
track = []
for r in rows("season_days"):
    d = D(r["date"])
    if d in btc and d - T(1) in btc:
        track.append({"market": "BTC", "date": r["date"], "up": r["up"], "years": r["years"], "lean": lean(r["up"] / r["years"], .6, .4), "usual": r["median"], "actual": round((btc[d][3] / btc[d - T(1)][3] - 1) * 100, 2)})
for r in rows("nas_days"):
    d = D(r["date"])
    if r["open"] and d in K: i = K.index(d); track.append({"market": "Nasdaq", "date": r["date"], "up": r["up"], "years": r["years"], "lean": lean(r["up"] / r["years"], .62, .48), "usual": r["median"], "actual": round((C[i] / C[i - 1] - 1) * 100, 2)})
for t in track: t["hit"] = None if t["lean"] == 0 else int((t["actual"] > 0) == (t["lean"] > 0))
# --- tests ---
Y = range(2014, 2026); NY = range(1985, 2026); b = lambda d: btc[d][3]; span = lambda a, z: [a + T(i) for i in range((z - a).days + 1)]
bh = lambda a, z: max(btc[x][1] for x in span(a, z)); r_ = lambda a, z: (b(z) / b(a) - 1) * 100
below = lambda y: (lambda i: i >= 199 and C[i] < sum(C[i - 199:i + 1]) / 200)(le(date(y, 11, 27)))
def nrun(y): i = le(date(y, 12, 24)); return (C[i] / min(L[i - 6:i + 1]) - 1) * 100
njan = lambda y: (C[le(date(y + 1, 1, 29))] / C[le(date(y, 12, 27))] - 1) * 100
def nhigh(y): i, j, e = le(date(y, 12, 24)), le(date(y, 12, 27)), le(date(y + 1, 1, 29)); return max(H[j + 1:e + 1]) > max(H[i - 9:i + 1])
brun = lambda y: r_(date(y, 12, 21), date(y, 12, 24)); bjan = lambda y: r_(date(y, 12, 31), date(y + 1, 1, 7))
def fri(y, m):
    e = (date(y, m, 28) + T(4)).replace(day=1) - T(1)
    while e.weekday() != 4: e -= T(1)
    return e
ex = [q for q in (fri(y, m) for y in range(2018, 2027) for m in (3, 6, 9, 12)) if q + T(2) in btc]; dx = [q for q in ex if q.month == 12]
early = [njan(y) for y in NY if nrun(y) >= 4]; calm = [njan(y) for y in NY if nrun(y) < 4]
bearly = [bjan(y) for y in Y if brun(y) >= 3.8]; bcalm = [bjan(y) for y in Y if brun(y) < 3.8]
now_n = round(nrun(2026), 1) if K[-1] >= date(2026, 12, 21) else None; last = max(btc)
sc = lambda m: [t["hit"] for t in track if t["market"] == m and t["hit"] is not None]
tests = {"asof_btc": last.isoformat(), "asof_nas": K[-1].isoformat(),
    "btc_hit": sum(sc("BTC")), "btc_n": len(sc("BTC")), "nas_hit": sum(sc("Nasdaq")), "nas_n": len(sc("Nasdaq")),
    "btc_since": round((b(last) / b(date(2026, 11, 27)) - 1) * 100, 1), "nas_since": round((C[-1] / C[le(date(2026, 11, 27))] - 1) * 100, 1),
    "btc_usual": med([r_(date(y, 11, 27), date(y, last.month, last.day)) for y in Y]) if last.year == 2026 else None,
    "nas_usual": med([(C[le(date(y, K[-1].month, K[-1].day))] / C[le(date(y, 11, 27))] - 1) * 100 for y in NY]) if K[-1].year == 2026 else None,
    "btc_newhigh7": sum(bh(date(y + 1, 1, 1), date(y + 1, 1, 7)) > bh(date(y, 12, 17), date(y, 12, 24)) for y in Y), "btc_newhigh31": sum(bh(date(y + 1, 1, 1), date(y + 1, 1, 31)) > bh(date(y, 12, 17), date(y, 12, 24)) for y in Y), "btc_years": len(Y),
    "nas_newhigh": sum(nhigh(y) for y in NY), "nas_years": len(NY), "nas_newhigh_b": sum(nhigh(y) for y in NY if below(y)), "nas_years_b": sum(below(y) for y in NY),
    "nas_run": now_n, "nas_early_up": up(early), "nas_early_n": len(early), "nas_early_med": med(early), "nas_calm_up": up(calm), "nas_calm_n": len(calm), "nas_calm_med": med(calm),
    "nas_early_b_up": up([njan(y) for y in NY if nrun(y) >= 4 and below(y)]), "nas_early_b_n": sum(nrun(y) >= 4 and below(y) for y in NY),
    "btc_early_up": up(bearly), "btc_early_n": len(bearly), "btc_early_med": med(bearly), "btc_calm_up": up(bcalm), "btc_calm_n": len(bcalm), "btc_calm_med": med(bcalm),
    "exp_n": len(ex), "exp_before_dn": sum(r_(q - T(3), q - T(1)) < 0 for q in ex), "exp_after_dn": sum(r_(q, q + T(2)) < 0 for q in ex), "exp_after_med": med([r_(q, q + T(2)) for q in ex]),
    "dec_n": len(dx), "dec_before_dn": sum(r_(q - T(3), q - T(1)) < 0 for q in dx), "dec_after_dn": sum(r_(q, q + T(2)) < 0 for q in dx)}
meta = [{"label": "Inputs", "value": f"Bitstamp BTC/USD daily to {last}, Yahoo ^NDX daily to {K[-1]}"}]
for n, r in (("season_track", track), ("season_tests", [tests])): json.dump({"rows": r, "meta": meta}, open(f"{OUT}/{n}.json", "w"), separators=(",", ":"))
print(tests)
