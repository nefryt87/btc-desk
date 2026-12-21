# desk_data.py - builds the BTC cycle + confluence desk datasets. Refreshed Dec 16, 2026 after the Dec 4-5 crash.
# Inputs: CoinMetrics community daily PriceUSD + CapMVRVCur (cm_all.json), Bitstamp daily OHLCV (bitstamp.csv, from the Bitstamp API),
# Refreshed again Dec 17 after the move to $46.5k.
# Hyperliquid BTC/XYZ100 daily candles + BTC funding history (hl.json), FRED DTWEXBGS broad dollar index (dxy.csv).
# Changes from the Dec 3 version: swing levels follow the post-crash structure; scorecard wording follows the readings.
import csv, json, math, statistics as st, sys
from datetime import date, datetime, timedelta, timezone
CM, BS, HL, DX, OUT = sys.argv[1:6]
CODE = open(__file__).read()
D = lambda s: date.fromisoformat(s[:10])

# ---------- load ----------
cm = json.load(open(CM))["data"]
P = {D(r["time"]): float(r["PriceUSD"]) for r in cm if r.get("PriceUSD")}
MV = {D(r["time"]): float(r["CapMVRVCur"]) for r in cm if r.get("CapMVRVCur")}
days = sorted(P)
bs = list(csv.reader(open(BS)))[2:]
O = {}
for r in bs:
    O[D(r[1])] = dict(o=float(r[3]), h=float(r[4]), l=float(r[5]), c=float(r[6]), v=float(r[8]))
hl = json.load(open(HL))
dx = [(D(r[0]), float(r[1])) for r in list(csv.reader(open(DX)))[1:] if r[1] not in ("", ".")]
LAST = max(d for d in days if d in MV)   # CoinMetrics MVRV can lag price by a day
days = [d for d in days if d <= LAST]

def meta(inputs, extra=None):
    m = [{"label": "desk_data.py", "value": CODE, "type": "code", "lang": "python"}, {"label": "Inputs", "value": inputs}]
    return m + (extra or [])
def dump(name, rows, inputs, extra=None):
    json.dump({"rows": rows, "meta": meta(inputs, extra)}, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
def pct(a, b): return (b / a - 1) * 100
def sma(dt, n, series=P):
    ks = [d for d in sorted(series) if d <= dt][-n:]
    return sum(series[k] for k in ks) / len(ks) if len(ks) == n else None
CMI = f"CoinMetrics community API: btc PriceUSD, CapMVRVCur (daily, to {LAST})"

# ---------- cycles ----------
HALV = [date(2012, 11, 28), date(2016, 7, 9), date(2020, 5, 11), date(2024, 4, 20)]
def argext(a, b, f):
    seg = [d for d in days if a <= d <= b]
    return f(seg, key=lambda d: P[d])
peaks = [argext(HALV[i], HALV[i] + timedelta(800), max) for i in range(4)]
bottoms = [argext(peaks[i], HALV[i + 1], min) for i in range(3)]
cyc = []
for i in range(4):
    r = {"cycle": i + 1, "slug": f"c{i+1}", "halving": HALV[i].isoformat(), "peak_date": peaks[i].isoformat(), "peak_close": round(P[peaks[i]]),
         "days_halving_to_peak": (peaks[i] - HALV[i]).days}
    if i < 3:
        b = bottoms[i]
        r.update({"bottom_date": b.isoformat(), "bottom_close": round(P[b], 2), "days_peak_to_bottom": (b - peaks[i]).days,
                  "drawdown_pct": round(pct(P[peaks[i]], P[b]), 1), "days_bottom_to_next_halving": (HALV[i + 1] - b).days,
                  "days_bottom_to_next_peak": (peaks[i + 1] - b).days, "runup_multiple": round(P[peaks[i + 1]] / P[b], 1)})
    else:
        lo = argext(peaks[i], LAST, min)
        r.update({"bottom_date": None, "bottom_close": None, "days_peak_to_bottom": None, "drawdown_pct": None,
                  "low_so_far_date": lo.isoformat(), "low_so_far_close": round(P[lo]), "drawdown_so_far_pct": round(pct(P[peaks[i]], P[lo]), 1),
                  "days_since_peak": (LAST - peaks[i]).days})
    cyc.append(r)
dd = [c["drawdown_pct"] for c in cyc[:3]]
for i in range(1, 3):
    cyc[i]["drawdown_change_pts"] = round(dd[i] - dd[i - 1], 1)
ru = [cyc[i]["runup_multiple"] for i in range(3)]
for i in range(1, 3):
    cyc[i]["runup_shrink_factor"] = round(ru[i - 1] / ru[i], 2)
dump("cycles", cyc, CMI, [{"label": "Method", "value": "Peak = highest daily close within 800 days after each halving; bottom = lowest daily close between that peak and the next halving. Daily closes, so intraday wicks are lower/higher."}])

# ---------- projection ----------
pk = peaks[3]; pkp = P[pk]
p2b = [c["days_peak_to_bottom"] for c in cyc[:3]]
step = (dd[2] - dd[0]) / 2
proj_dd_mid = dd[2] + step
mv_lows = []
for i in range(3):
    seg = [d for d in days if peaks[i] <= d <= HALV[i + 1] and d in MV]
    mv_lows.append(min(MV[d] for d in seg))
real_now = P[LAST] / MV[LAST]
proj = [
    {"item": "Bottom date (earliest)", "slug": "date_early", "value": (pk + timedelta(min(p2b))).isoformat(), "basis": f"peak + {min(p2b)} days (shortest prior bear)"},
    {"item": "Bottom date (average)", "slug": "date_avg", "value": (pk + timedelta(round(st.mean(p2b)))).isoformat(), "basis": f"peak + {round(st.mean(p2b))} days (average)"},
    {"item": "Bottom date (latest)", "slug": "date_late", "value": (pk + timedelta(max(p2b))).isoformat(), "basis": f"peak + {max(p2b)} days (longest prior bear)"},
    {"item": "Price if drawdown trend holds", "slug": "px_trend", "value": round(pkp * (1 + proj_dd_mid / 100)), "basis": f"{proj_dd_mid:.1f}% drawdown (prior {dd[0]}, {dd[1]}, {dd[2]}; shallower by {step:.1f} pts a cycle)"},
    {"item": "Price at last cycle's drawdown", "slug": "px_last", "value": round(pkp * (1 + dd[2] / 100)), "basis": f"repeat {dd[2]}%"},
    {"item": "Realized price (MVRV = 1)", "slug": "px_real", "value": round(real_now), "basis": f"price / MVRV on {LAST}"},
    {"item": "Price at lowest prior bear MVRV", "slug": "px_mvrv_low", "value": round(real_now * max(mv_lows)), "basis": "realized price x the highest of the prior bear-market MVRV lows (" + ", ".join(f"{m:.2f}" for m in mv_lows) + ")"},
]
dump("projection", proj, CMI)

# ---------- overlays ----------
ov = []
for i in range(4):
    p0 = P[peaks[i]]
    for k in range(0, 1101, 3):
        d = peaks[i] + timedelta(k)
        if d > LAST: break
        ov.append({"cycle": f"{peaks[i].year} peak", "slug": f"c{i+1}", "days_since_peak": k, "pct_from_ath": round(pct(p0, P[d]), 1)})
    if i == 3 and (LAST - peaks[i]).days % 3:
        k = (LAST - peaks[i]).days
        ov.append({"cycle": f"{peaks[i].year} peak", "slug": "c4", "days_since_peak": k, "pct_from_ath": round(pct(p0, P[LAST]), 1)})
dump("overlay_peak", ov, CMI)
MID = [date(2014, 11, 4), date(2018, 11, 6), date(2022, 11, 8), date(2026, 11, 3)]
om = []
for m in MID:
    p0 = P[m]
    for k in range(-180, 366, 2):
        d = m + timedelta(k)
        if d > LAST: break
        om.append({"midterm": str(m.year), "slug": f"m{m.year}", "days_from_vote": k, "pct_from_vote": round(pct(p0, P[d]), 1)})
dump("overlay_midterm", om, CMI)

# ---------- monthly heatmap / quarters ----------
def mclose(y, m):
    ks = [d for d in days if d.year == y and d.month == m]
    return P[ks[-1]] if ks else None
mon = []
for y in range(2013, LAST.year + 1):
    for m in range(1, 13):
        py, pm = (y, m - 1) if m > 1 else (y - 1, 12)
        a, b = mclose(py, pm), mclose(y, m)
        if a is None or b is None: continue
        partial = (y, m) == (LAST.year, LAST.month)
        mon.append({"year": y, "month": m, "key": f"{y}-{m:02d}", "ret": round(pct(a, b), 1), "partial": partial})
dump("monthly", mon, CMI, [{"label": "Method", "value": "Month-end close to month-end close (UTC). The current month is partial."}])
qt = []
for y in range(2013, LAST.year + 1):
    row = {"year": y}
    for q, (m1, m2) in {"q1": (1, 3), "q4": (10, 12)}.items():
        a = mclose(y - 1, 12) if q == "q1" else mclose(y, 9)
        b = mclose(y, m2)
        row[q] = round(pct(a, b), 1) if a and b else None
    qt.append(row)
dump("quarters", qt, CMI)
R = {(r["year"], r["month"]): r["ret"] for r in mon if not r["partial"]}
def cond(name, slug, pairs):
    v = [x for _, x in pairs]
    return {"condition": name, "slug": slug, "cases": len(v), "green": sum(x > 0 for x in v), "median": round(st.median(v), 1) if v else None,
            "avg": round(st.mean(v), 1) if v else None, "years": ", ".join(f"{y}: {x:+.1f}" for y, x in pairs)}
yrs = range(2013, LAST.year + 1)
cd = [
    cond("December after a red November", "rednov_dec", [(y, R[(y, 12)]) for y in yrs if (y, 11) in R and R[(y, 11)] < 0 and (y, 12) in R]),
    cond("December after a green November", "grnnov_dec", [(y, R[(y, 12)]) for y in yrs if (y, 11) in R and R[(y, 11)] > 0 and (y, 12) in R]),
    cond("January after a red December", "reddec_jan", [(y + 1, R[(y + 1, 1)]) for y in yrs if (y, 12) in R and R[(y, 12)] < 0 and (y + 1, 1) in R]),
    cond("January after a green December", "grndec_jan", [(y + 1, R[(y + 1, 1)]) for y in yrs if (y, 12) in R and R[(y, 12)] > 0 and (y + 1, 1) in R]),
    cond("December in midterm years", "mid_dec", [(y, R[(y, 12)]) for y in (2014, 2018, 2022)]),
    cond("January after midterm years", "mid_jan", [(y + 1, R[(y + 1, 1)]) for y in (2014, 2018, 2022)]),
    cond("Q1 after midterm years (Jan-Mar)", "mid_q1", [(y + 1, round(pct(mclose(y, 12), mclose(y + 1, 3)), 1)) for y in (2014, 2018, 2022)]),
]
dump("conditionals", cd, CMI)

# ---------- valuation ----------
wk = [d for d in days if d.weekday() == 6]
def w200(dt):
    ks = [d for d in wk if d <= dt][-200:]
    return sum(P[k] for k in ks) / 200 if len(ks) == 200 else None
val_hist = []
for d in wk:
    if d < date(2013, 1, 1): continue
    w = w200(d)
    val_hist.append({"date": d.isoformat(), "price": round(P[d], 2), "realized": round(P[d] / MV[d], 2) if d in MV else None, "sma200w": round(w, 2) if w else None})
if val_hist[-1]["date"] != LAST.isoformat():
    val_hist.append({"date": LAST.isoformat(), "price": round(P[LAST], 2), "realized": round(real_now, 2), "sma200w": round(w200(LAST) or 0, 2)})
dump("valuation_history", val_hist, CMI, [{"label": "Method", "value": "Weekly (Sunday) closes. Realized price = price / MVRV. 200-week SMA of Sunday closes."}])
s200 = sma(LAST, 200); s111 = sma(LAST, 111); s350 = sma(LAST, 350)
ath = max(P[d] for d in days)
w200n = w200(LAST)
val = [
    {"metric": "Price (daily close)", "slug": "price", "value": round(P[LAST]), "unit": "$", "note": LAST.isoformat()},
    {"metric": "200-week SMA", "slug": "sma200w", "value": round(w200n), "unit": "$", "note": f"price {pct(w200n, P[LAST]):+.1f}% vs it"},
    {"metric": "200-day SMA", "slug": "sma200d", "value": round(s200), "unit": "$", "note": f"price {pct(s200, P[LAST]):+.1f}% vs it"},
    {"metric": "Mayer multiple", "slug": "mayer", "value": round(P[LAST] / s200, 2), "unit": "x", "note": "price / 200-day SMA; under 0.8 has marked deep value in past bears"},
    {"metric": "Realized price", "slug": "realized", "value": round(real_now), "unit": "$", "note": "average on-chain cost basis"},
    {"metric": "MVRV", "slug": "mvrv", "value": round(MV[LAST], 2), "unit": "x", "note": "prior bear lows: " + ", ".join(f"{m:.2f}" for m in mv_lows)},
    {"metric": "Pi Cycle: 111D SMA", "slug": "pi111", "value": round(s111), "unit": "$", "note": "top signal fires when it crosses above 2x 350D SMA"},
    {"metric": "Pi Cycle: 2x 350D SMA", "slug": "pi350x2", "value": round(2 * s350), "unit": "$", "note": f"gap {pct(2*s350, s111):+.0f}%: no top signal"},
    {"metric": "% from ATH", "slug": "from_ath", "value": round(pct(ath, P[LAST]), 1), "unit": "%", "note": f"ATH close ${ath:,.0f}"},
]
dump("valuation", val, CMI)

# ---------- technicals ----------
def ema_series(vals, n):
    k = 2 / (n + 1); e = vals[0]; out = []
    for v in vals: e = v * k + e * (1 - k); out.append(e)
    return out
def rsi(vals, n=14):
    g = l = 0
    for i in range(1, n + 1):
        ch = vals[i] - vals[i - 1]; g += max(ch, 0); l += max(-ch, 0)
    g /= n; l /= n
    for i in range(n + 1, len(vals)):
        ch = vals[i] - vals[i - 1]; g = (g * (n - 1) + max(ch, 0)) / n; l = (l * (n - 1) + max(-ch, 0)) / n
    return 100 - 100 / (1 + g / l) if l else 100
dc = [P[d] for d in days]
wc = [P[d] for d in wk] + ([P[LAST]] if wk[-1] != LAST else [])
tech = []
for n in (20, 50, 100, 200):
    tech.append({"indicator": f"Daily EMA {n}", "slug": f"ema{n}d", "value": round(ema_series(dc, n)[-1]), "kind": "level"})
for n in (20, 50, 100, 200):
    tech.append({"indicator": f"Weekly EMA {n}", "slug": f"ema{n}w", "value": round(ema_series(wc, n)[-1]), "kind": "level"})
tech.append({"indicator": "Daily RSI 14", "slug": "rsi_d", "value": round(rsi(dc), 1), "kind": "osc"})
tech.append({"indicator": "Weekly RSI 14", "slug": "rsi_w", "value": round(rsi(wc), 1), "kind": "osc"})
bd = sorted(O)
def avwap(a):
    num = den = 0
    for d in bd:
        if d < a: continue
        x = O[d]; tp = (x["h"] + x["l"] + x["c"]) / 3; num += tp * x["v"]; den += x["v"]
    return num / den
tech.append({"indicator": "Anchored VWAP from Oct 2025 ATH", "slug": "avwap_ath", "value": round(avwap(peaks[3])), "kind": "level"})
cyc_low = min((d for d in bd if date(2026, 11, 1) <= d), key=lambda d: O[d]["l"])
tech.append({"indicator": f"Anchored VWAP from {cyc_low:%b %-d} low", "slug": "avwap_low", "value": round(avwap(cyc_low)), "kind": "level"})
dump("technicals", tech, CMI + "; Bitstamp BTC/USD daily OHLCV (Bitstamp API) for VWAP")

vp = {}
for d in bd:
    if d.year < 2026: continue
    x = O[d]; lo, hi = x["l"], x["h"]
    b0, b1 = int(lo // 2000), int(hi // 2000)
    n = b1 - b0 + 1
    for b in range(b0, b1 + 1): vp[b] = vp.get(b, 0) + x["v"] / n
vprof = [{"bin_low": b * 2000, "bin_high": b * 2000 + 2000, "usd_volume_m": round(v / 1e6, 1)} for b, v in sorted(vp.items())]
dump("volume_profile", vprof, "Bitstamp BTC/USD daily OHLCV 2026; each day's USD volume spread evenly across its high-low range in $2k bins")

# ---------- derivatives / macro ----------
utc = lambda ms: datetime.fromtimestamp(ms / 1000, timezone.utc).date()
fund = hl["funding"]; byday = {}
for f in fund:
    byday.setdefault(utc(f["time"]), []).append(float(f["fundingRate"]))
fd = [{"date": d.isoformat(), "funding_apr_pct": round(st.mean(v) * 24 * 365 * 100, 1)} for d, v in sorted(byday.items())]
dump("funding", fd, "Hyperliquid fundingHistory BTC, last 60 days, hourly rates averaged per UTC day and annualized")
def closes(cs): return {utc(c["t"]): float(c["c"]) for c in cs}
hb, hx = closes(hl["btc_1d"]), closes(hl["xyz_1d"])
common = sorted(set(hb) & set(hx))
def rets(m, ks): return [math.log(m[ks[i]] / m[ks[i - 1]]) for i in range(1, len(ks))]
def corr(a, b):
    ma, mb = st.mean(a), st.mean(b)
    cv = sum((x - ma) * (y - mb) for x, y in zip(a, b)); return cv / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
macro = []
for n in (30, 90):
    ks = common[-(n + 1):]
    macro.append({"metric": f"BTC vs XYZ100 correlation ({n}d)", "slug": f"corr_xyz_{n}", "value": round(corr(rets(hb, ks), rets(hx, ks)), 2), "note": "daily log returns, Hyperliquid perps"})
xyz_ret = pct(hx[common[-31]], hx[common[-1]]); btc_ret = pct(hb[common[-31]], hb[common[-1]])
macro.append({"metric": "XYZ100 30-day change", "slug": "xyz_30d", "value": round(xyz_ret, 1), "note": f"BTC {btc_ret:+.1f}% over the same 30 days"})
dxd = dict(dx); dxl = dx[-1]
d30 = [v for d_, v in dx if d_ <= dxl[0] - timedelta(30)][-1]
macro.append({"metric": "Broad dollar index (FRED DTWEXBGS)", "slug": "dxy", "value": round(dxl[1], 2), "note": f"{dxl[0]}; {pct(d30, dxl[1]):+.1f}% over 30 days"})
bk = [d for d in sorted(dxd) if d in P and d >= dxl[0] - timedelta(130)]
macro.append({"metric": "BTC vs dollar correlation (90 obs)", "slug": "corr_dxy", "value": round(corr(rets(P, bk[-91:]), rets(dxd, bk[-91:])), 2), "note": "daily log returns on dollar-index dates"})
macro.append({"metric": "Hyperliquid BTC open interest", "slug": "oi", "value": round(float(hl["ctx"]["openInterest"])), "note": f"BTC; mark ${float(hl['ctx']['markPx']):,.0f}"})
macro.append({"metric": "Funding, 7-day avg (annualized)", "slug": "fund7", "value": round(st.mean(x["funding_apr_pct"] for x in fd[-7:]), 1), "note": "Hyperliquid BTC; % per year"})
dump("macro", macro, "Hyperliquid candleSnapshot BTC and xyz:XYZ100 (1d), metaAndAssetCtxs, fundingHistory; FRED DTWEXBGS; CoinMetrics PriceUSD")

# ---------- levels + confluence clusters ----------
fibA, fibB = P[bottoms[2]], ath
fibs = {f"Fib {r} of {fibA/1000:.1f}k-{fibB/1000:.0f}k": fibB - r * (fibB - fibA) for r in (0.382, 0.5, 0.618, 0.705, 0.786)}
L = []
def add(name, px, cat, slug=None): L.append({"level": name, "price": round(px), "category": cat, "slug": slug})   # slug: fixed name for the plan scripts, since labels carry dates that move
for k, v in fibs.items(): add(k, v, "Fibonacci")
t = {x["slug"]: x["value"] for x in tech}
for s, nm in [("ema20d", "Daily EMA 20"), ("ema50d", "Daily EMA 50"), ("ema200d", "Daily EMA 200"), ("ema50w", "Weekly EMA 50"), ("ema100w", "Weekly EMA 100"), ("ema200w", "Weekly EMA 200")]:
    add(nm, t[s], "Moving average")
add("200-week SMA", w200n, "Moving average"); add("200-day SMA", s200, "Moving average")
add("Anchored VWAP from ATH", t["avwap_ath"], "VWAP"); add(f"Anchored VWAP from {cyc_low:%b %-d} low", t["avwap_low"], "VWAP", "avwap_low")
add("Realized price (MVRV 1)", real_now, "On-chain"); add(f"Realized price x {max(mv_lows):.2f} (shallowest prior bear MVRV low)", real_now * max(mv_lows), "On-chain")
add("Drawdown-trend bottom", pkp * (1 + proj_dd_mid / 100), "Cycle"); add("Repeat of 2022 drawdown", pkp * (1 + dd[2] / 100), "Cycle")
# swing levels of the post-crash range (Bitstamp daily)
def hi_in(a, b): k = max((d for d in bd if a <= d <= b), key=lambda d: O[d]["h"]); return k, O[k]["h"]
def lo_in(a, b): k = min((d for d in bd if a <= d <= b), key=lambda d: O[d]["l"]); return k, O[k]["l"]
sw = [(f"{cyc_low:%b %-d} crash low", O[cyc_low]["l"]),
      ("Nov 21 low", O[date(2026, 11, 21)]["l"]),
      ("Dec 3 breakdown open", O[date(2026, 12, 3)]["o"])]
k, v = hi_in(date(2026, 12, 6), date(2026, 12, 10)); sw.append((f"{k:%b %-d} FOMC high", v))
k, v = hi_in(date(2026, 12, 11), date(2026, 12, 13)); sw.append((f"{k:%b %-d} high", v))
k, v = lo_in(date(2026, 12, 14), max(bd)); sw.append((f"{k:%b %-d} low", v))
k, v = hi_in(date(2026, 12, 16), max(bd)); sw.append((f"{k:%b %-d} high", v))
sw.append(("Jun 30 2026 low close", O[date(2026, 6, 30)]["c"]))
sw_slug = {0: "crash_low", 5: "range_low"}
for i, (nm, px) in enumerate(sw): add(nm, px, "Swing level", sw_slug.get(i))
top = max(vprof, key=lambda r: r["usd_volume_m"])
add("2026 volume-profile peak", (top["bin_low"] + top["bin_high"]) / 2, "Volume profile")
L.sort(key=lambda r: r["price"])
dump("levels", L, CMI + "; Bitstamp OHLCV; computed in desk_data.py")
cl = []; used = [False] * len(L)
for i, a in enumerate(L):
    if used[i]: continue
    grp = [j for j in range(i, len(L)) if not used[j] and L[j]["price"] <= a["price"] * 1.02]
    for j in grp: used[j] = True
    cats = sorted({L[j]["category"] for j in grp})
    lo, hi = L[grp[0]]["price"], L[grp[-1]]["price"]
    cl.append({"zone": f"${lo/1000:.1f}k-${hi/1000:.1f}k" if hi != lo else f"${lo/1000:.1f}k", "slug": f"z{round(lo)}", "low": lo, "high": hi, "mid": round((lo + hi) / 2),
               "strength": len(cats), "count": len(grp), "categories": ", ".join(cats), "members": "; ".join(L[j]["level"] for j in grp),
               "side": "support" if hi < P[LAST] else ("resistance" if lo > P[LAST] else "at price")})
cl.sort(key=lambda r: (-r["strength"], -r["count"]))
dump("clusters", cl, "levels dataset; clustering in desk_data.py (levels within 2% of each other; strength = number of independent categories)")

# ---------- backtest ----------
def fwd(d0, n):
    d1 = d0 + timedelta(n)
    return round(pct(P[d0], P[d1]), 1) if d1 in P else None
def maxdd_after(d0, n):
    seg = [P[d] for d in days if d0 <= d <= d0 + timedelta(n)]
    return round(pct(P[d0], min(seg)), 1)
bt = []
for i in range(4):
    a = peaks[i]; b = HALV[i + 1] if i < 3 else LAST
    seg = [d for d in days if a < d <= b]
    sigs = {
        "First close below 200-week SMA": next((d for d in seg if w200(d) and P[d] < w200(d)), None),
        "First MVRV below 1.0": next((d for d in seg if MV.get(d, 9) < 1.0), None),
        "First Mayer multiple below 0.8": next((d for d in seg if sma(d, 200) and P[d] / sma(d, 200) < 0.8), None),
        "First close below the 0.618 retrace of the run": None,
    }
    prior_low = P[bottoms[i - 1]] if i > 0 else min(P[d] for d in days if date(2011, 11, 1) <= d <= date(2012, 1, 1))
    f618 = P[a] - 0.618 * (P[a] - prior_low)
    sigs["First close below the 0.618 retrace of the run"] = next((d for d in seg if P[d] < f618), None)
    for nm, d0 in sigs.items():
        if d0 is None:
            bt.append({"bear": f"{a.year} peak", "signal": nm, "date": None, "price": None}); continue
        r = {"bear": f"{a.year} peak", "signal": nm, "date": d0.isoformat(), "price": round(P[d0]),
             "fwd30": fwd(d0, 30), "fwd90": fwd(d0, 90), "fwd180": fwd(d0, 180), "max_further_dd_180": maxdd_after(d0, 180),
             "days_before_bottom": (bottoms[i] - d0).days if i < 3 else None}
        r["verdict"] = None if i == 3 else ("near the low" if r["max_further_dd_180"] > -15 else "early: more downside followed")
        bt.append(r)
dump("backtest", bt, CMI, [{"label": "Method", "value": "For each bear (peak to next halving), the first day each signal fired; forward returns and the worst further drawdown within 180 days. 'Near the low' = less than 15% further downside. The current bear's rows are still running."}])

# ---------- scorecard ----------
pd = cyc[3]["days_since_peak"]
mo = {r["key"]: r["ret"] for r in mon}
MN = "January February March April May June July August September October November December".split()
prev_end = LAST.replace(day=1) - timedelta(1)
m_now, m_prev = mo.get(f"{LAST:%Y-%m}"), mo.get(f"{prev_end:%Y-%m}")
seas = f"{MN[LAST.month - 1]} {m_now:+.1f}% so far after a {m_prev:+.1f}% {MN[prev_end.month - 1]}"
cs = {(12, True): 0, (12, False): 1, (1, True): 2, (1, False): 3}.get((LAST.month, m_prev < 0))   # the base rate that fits this month
if cs is not None: seas += f"; {cd[cs]['condition']}: {cd[cs]['green']}/{cd[cs]['cases']} green, median {cd[cs]['median']:+.1f}%"
try:   # the next seven days of the seasonal calendar set the signal
    wk_days = [r for r in json.load(open(f"{OUT}/confluence_days.json"))["rows"] if LAST < D(r["date"]) <= LAST + timedelta(7)]
except Exception: wk_days = []
wk_pts = sum(r["season_points"] for r in wk_days) if wk_days else None
below = [x["indicator"] for x in tech if x["kind"] == "level" and x["slug"].startswith("ema") and P[LAST] < x["value"]]
emas = [x for x in tech if x["slug"].startswith("ema")]
f7 = macro[-1]["value"]; mvr = MV[LAST]
sc = [
    {"factor": "Cycle timing", "slug": "timing", "reading": f"{pd} days since peak; prior bears bottomed at {min(p2b)}-{max(p2b)} days",
     "signal": "Bullish" if pd >= min(p2b) else "Bearish", "why": "Inside or past the historical bottom window" if pd >= min(p2b) else "Too early for a cycle low"},
    {"factor": "Cycle depth", "slug": "depth", "reading": f"{cyc[3]['drawdown_so_far_pct']}% max close drawdown; trend projects {proj_dd_mid:.0f}%",
     "signal": "Bearish" if cyc[3]["drawdown_so_far_pct"] > proj_dd_mid + 5 else "Neutral",
     "why": "Shallower than the projected depth: room to fall" if cyc[3]["drawdown_so_far_pct"] > proj_dd_mid + 5 else "Within 5 points of the projected depth"},
    {"factor": "Seasonality", "slug": "season", "reading": seas,
     "signal": "Neutral" if wk_pts is None or abs(wk_pts) < 3 else ("Bullish" if wk_pts > 0 else "Bearish"),
     "why": "The seasonal calendar has no days left: extend it" if wk_pts is None else f"The next seven days score {wk_pts:+d} on the seasonal calendar"},
    {"factor": "Valuation", "slug": "valuation", "reading": f"MVRV {mvr:.2f}, Mayer {P[LAST]/s200:.2f}, price {pct(w200n, P[LAST]):+.0f}% vs 200W SMA",
     "signal": "Bullish" if mvr < 1 else "Neutral",
     "why": f"MVRV under 1 (price below the average cost basis), where past bears ended; prior lows reached {min(mv_lows):.2f}-{max(mv_lows):.2f}" if mvr < 1 else "Below the 200W SMA (cheap), but MVRV still above 1, where past bears ended"},
    {"factor": "Trend / momentum", "slug": "trend", "reading": f"Below {len(below)} of {len(emas)} daily and weekly EMAs; daily RSI {t['rsi_d']}, weekly RSI {t['rsi_w']}",
     "signal": "Bearish" if len(below) >= 6 else "Neutral", "why": "Downtrend intact; oversold RSI favours bounces, not a reversal yet" if len(below) >= 6 else "Price is reclaiming its moving averages"},
    {"factor": "Derivatives", "slug": "derivs", "reading": f"7d funding {f7:+.1f}% APR; OI {macro[-2]['value']:,} BTC",
     "signal": "Neutral" if abs(f7) < 5 else ("Bullish" if f7 < 0 else "Bearish"),
     "why": "Flat funding: no crowded longs or shorts to squeeze" if abs(f7) < 5 else ("Shorts are paying: squeeze fuel" if f7 < 0 else "Longs are paying up: crowded")},
    {"factor": "Macro", "slug": "macro", "reading": f"BTC-XYZ100 30d corr {macro[0]['value']}; XYZ100 {xyz_ret:+.1f}% vs BTC {btc_ret:+.1f}% (30d)",
     "signal": "Bearish" if btc_ret < xyz_ret - 10 else "Neutral", "why": "BTC lagging stocks badly: crypto-specific selling" if btc_ret < xyz_ret - 10 else "BTC moving with stocks"},
]
for x in sc: x["points"] = {"Bullish": 1, "Neutral": 0, "Bearish": -1}[x["signal"]]
dump("scorecard", sc, "Computed in desk_data.py from the cycles, valuation, technicals, monthly, conditionals and macro datasets")
print("LAST", LAST, "score", sum(x["points"] for x in sc))
for x in sc: print(x["factor"], x["signal"], "|", x["reading"])
print(val); print(tech); print(macro); print(proj)
for c in cl[:10]: print(c["zone"], c["strength"], c["side"], c["members"])
