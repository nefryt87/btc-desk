# calendar_grades.py - how much evidence there is behind each calendar day and swing window, for BTC (UTC days) and the Nasdaq-100 (sessions).
# The rule was written down before the results were seen (research/PROTOCOL.md, bar 4):
#   grade 2 ("real")  both halves of the history lean the same way AND it survives a 10% false-discovery check (days) or beats the luck test (windows)
#   grade 1 ("weak")  both halves lean the same way and p < 0.10
#   grade 0           everything else, shown in gray
# usage: python3 calendar_grades.py <raw_dir> <out_dir>   writes cal.json: one row per market, with the next 130 days
import csv, json, math, random, statistics as st, sys
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
RAW, OUT = sys.argv[1], sys.argv[2]; D = date.fromisoformat; T = timedelta; random.seed(11)
today = datetime.now(timezone.utc).date()
btc = {D(r[0]): float(r[4]) for r in json.load(open(f"{RAW}/btc_bitstamp_1d.json"))}; btc = {k: v for k, v in btc.items() if date(2014, 9, 16) <= k < today}
ndx = {D(r[0]): float(r[4]) for r in csv.reader(open(f"{RAW}/ndx_ohlc.csv")) if r[0][:1].isdigit()}
def binom(k, n, p):
    pm = [math.comb(n, i) * p**i * (1 - p)**(n - i) for i in range(n + 1)]; return min(1, sum(x for x in pm if x <= pm[k] * (1 + 1e-9)))
def market(name, S, split, need):
    ks = sorted(S); R = {b: (S[b] / S[a] - 1) * 100 for a, b in zip(ks, ks[1:])}; base = sum(v > 0 for v in R.values()) / len(R)
    group = lambda items: (lambda m: [m.setdefault((k.month, k.day), []).append((k.year, v)) for k, v in items] and m)({})
    halves = lambda v: [[x for y, x in v if y < split], [x for y, x in v if y >= split]]
    def grade(v):   # (p, both halves agree, direction)
        up = sum(x > 0 for _, x in v); a, b = ((sum(x > 0 for x in h) / len(h) if h else base) - base for h in halves(v)); t = up / len(v) - base
        return binom(up, len(v), base), a * b > 0 and a * t > 0, 1 if t > 0 else -1
    md = {k: v for k, v in group(R.items()).items() if len(v) >= 8}; G = {k: grade(v) for k, v in md.items()}
    order = sorted(G, key=lambda k: G[k][0]); cut = max([i + 1 for i, k in enumerate(order) if G[k][0] <= .10 * (i + 1) / len(order)], default=0); fdr = set(order[:cut])
    gr = {k: g[2] * (2 if k in fdr and g[1] else 1 if g[0] < .10 and g[1] else 0) for k, g in G.items()}
    by = {}; [by.setdefault(k.year, []).append(k) for k in R]; luck = []
    for _ in range(100):   # the same count when each year's days are shuffled
        z = []
        for y, d in by.items(): v = [R[k] for k in d]; random.shuffle(v); z += zip(d, v)
        luck.append(sum(1 for v in group(z).values() if len(v) >= 8 and (lambda g: g[0] < .10 and g[1])(grade(v))))
    calls = []   # walk forward: every year called only from the years before it
    for v in md.values():
        for y, x in v:
            h = [z > 0 for q, z in v if q < y]
            if len(h) >= need:
                u = sum(h) / len(h)
                if u >= .6 or u <= .4: calls.append((u >= .6, x))
    pct = lambda c: round(100 * sum(x > 0 for x in c) / len(c), 1)
    # swing windows: every start day, 5, 10 and 15 calendar days long, against the normal move for that length
    def close(d): i = bisect_right(ks, d) - 1; return S[ks[i]] if i >= 0 and (d - ks[i]).days < 6 else None
    W = {}
    for L in (5, 10, 15):
        for doy in range(365):
            for y in range(ks[0].year, ks[-1].year + 1):
                a = date(y, 1, 1) + T(doy) - T(1); b = a + T(L); p, q = (close(a), close(b)) if a >= ks[0] and b <= ks[-1] else (None, None)
                if p and q: W.setdefault((L, doy), []).append((y, (q / p - 1) * 100))
    drift = {L: st.mean(x for (l, _), v in W.items() if l == L for _, x in v) for L in (5, 10, 15)}; sd = {L: st.pstdev([x for (l, _), v in W.items() if l == L for _, x in v]) for L in (5, 10, 15)}
    tv = lambda v, L: (sum(v) / len(v) - drift[L]) / (sd[L] / len(v)**.5) if len(v) > 3 else 0
    E = [(tv([x for _, x in v], L), *[tv(h, L) for h in halves(v)], L, doy, v) for (L, doy), v in W.items()]
    P = {L: {} for L in (5, 10, 15)}; [P[L].setdefault(y, {}).__setitem__(doy, x) for (L, doy), v in W.items() for y, x in v]; best = []
    for _ in range(100):   # luck: the strongest window when every year is shifted by a random number of days
        off = {y: random.randrange(365) for y in by}; best.append(max(abs(tv(v, L)) for L in P for doy in range(0, 365, 2) for v in [[P[L][y][(doy + off[y]) % 365] for y in P[L] if (doy + off[y]) % 365 in P[L][y]]] if len(v) >= 8))
    bar = sorted(best)[94]; pick = []
    for e in sorted(E, key=lambda e: -abs(e[0])):
        if abs(e[0]) < 1.645 or e[1] * e[2] <= 0 or e[0] * e[1] <= 0: continue
        u = sum(x > 0 for _, x in e[5]) / len(e[5])
        if (u - .5) * e[0] <= 0: continue   # one big year isn't a pattern: most years must agree
        if any((e[4] - q[4]) % 365 < q[3] or (q[4] - e[4]) % 365 < e[3] for q in pick): continue   # no overlaps
        pick.append(e)
    wins = []
    for t, _, _, L, doy, v in pick:
        for y in (today.year, today.year + 1):
            a = date(y, 1, 1) + T(doy); b = a + T(L - 1)
            if b >= today - T(7) and a <= today + T(130): wins.append({"from": a.isoformat(), "to": b.isoformat(), "dir": 1 if t > 0 else -1, "grade": 2 if abs(t) > bar else 1, "avg": round(st.mean(x for _, x in v), 1), "normal": round(drift[L], 1), "up": sum(x > 0 for _, x in v), "n": len(v)})
    days = {}
    for i in range(-7, 131):
        d = today + T(i); v = md.get((d.month, d.day))
        if v: days[d.isoformat()] = {"g": gr[(d.month, d.day)], "up": sum(x > 0 for _, x in v), "n": len(v), "typ": round(st.median(abs(x) for _, x in v), 1), "yrs": [[y, round(x, 1)] for y, x in v]}
    g, r = [x for u, x in calls if u], [x for u, x in calls if not u]
    return {"market": name, "asof": ks[-1].isoformat(), "since": ks[1].year, "base": round(100 * base, 1), "days": days, "windows": sorted(wins, key=lambda w: w["from"]),
            "test": {"days": len(md), "real": sum(abs(x) == 2 for x in gr.values()), "weak": sum(abs(x) == 1 for x in gr.values()), "luck": round(st.mean(luck)), "green_n": len(g), "green_up": pct(g), "red_n": len(r), "red_up": pct(r), "win_real": sum(abs(e[0]) > bar for e in pick)}}
rows = [market("BTC", btc, 2020, 5), market("NAS", ndx, 2006, 15)]
json.dump({"rows": rows, "meta": [{"label": "Source", "value": "Bitstamp daily closes since 2014, Nasdaq-100 daily closes since 1985. Rules in research/PROTOCOL.md"}]}, open(f"{OUT}/cal.json", "w"), separators=(",", ":"))
for r in rows: print(r["market"], r["asof"], r["base"], r["test"], [(k, v["g"], f'{v["up"]}/{v["n"]}') for k, v in r["days"].items() if v["g"]], [(w["from"], w["to"], w["avg"], f'{w["up"]}/{w["n"]}', w["grade"]) for w in r["windows"]], sep="\n  ")
