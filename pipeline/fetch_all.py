# fetch_all.py: downloads every raw input the desk scripts use into <raw_dir>.
# Sources: Bitstamp (BTC daily OHLC), CoinMetrics community (price, MVRV), Hyperliquid (perps, funding),
# FRED (Nasdaq-100, S&P 500, broad dollar index). No API keys needed.
import csv, json, sys, time, urllib.request
from datetime import date

R = sys.argv[1]
UA = {"User-Agent": "Mozilla/5.0 (btc-desk refresh)"}

def get(u, data=None, h=None, tries=4):
    for i in range(tries):
        try:
            rq = urllib.request.Request(u, data=data, headers=h or UA)
            return urllib.request.urlopen(rq, timeout=60).read()
        except Exception as e:
            if i == tries - 1: raise
            print("retry", u[:80], e); time.sleep(5 * (i + 1))

# Each source is fetched on its own: if one is down, the others still refresh and the site flags the old one by its date.
def bitstamp():
    # Bitstamp daily OHLC since 2013: JSON [date,o,h,l,c] for season.py and the cryptodatadownload-style CSV for desk_data.py
    rows = {}; start = 1356998400  # 2013-01-01 UTC
    while True:
        d = json.loads(get(f"https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start={start}"))["data"]["ohlc"]
        if not d: break
        for k in d: rows[int(k["timestamp"])] = k
        last = int(d[-1]["timestamp"])
        if last <= start or len(d) < 1000: break
        start = last + 86400
    ts = sorted(rows)
    json.dump([[time.strftime('%Y-%m-%d', time.gmtime(t))] + [float(rows[t][k]) for k in ("open", "high", "low", "close")] for t in ts],
              open(R + "/btc_bitstamp_1d.json", "w"))
    with open(R + "/bitstamp.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["bitstamp api"]); w.writerow(["unix", "date", "symbol", "open", "high", "low", "close", "Volume BTC", "Volume USD"])
        for t in reversed(ts):
            k = rows[t]; c = float(k["close"]); v = float(k["volume"])
            w.writerow([t, time.strftime('%Y-%m-%d', time.gmtime(t)), "BTC/USD", k["open"], k["high"], k["low"], k["close"], v, v * c])
    print("bitstamp", len(ts), time.strftime('%Y-%m-%d', time.gmtime(ts[-1])))

def coinmetrics():
    # CoinMetrics community: PriceUSD, CapMVRVCur
    out = []; url = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=PriceUSD,CapMVRVCur&frequency=1d&start_time=2010-07-18&page_size=10000"
    while url:
        j = json.loads(get(url)); out += j["data"]; url = j.get("next_page_url")
    json.dump({"data": out}, open(R + "/cm_all.json", "w")); print("coinmetrics", len(out), out[-1]["time"][:10])

# Hyperliquid
U = "https://api.hyperliquid.xyz/info"
def hl(b): return json.loads(get(U, json.dumps(b).encode(), {"Content-Type": "application/json"}))
def hyperliquid():
    now = int(time.time() * 1000)
    H = {"btc_1d": hl({"type": "candleSnapshot", "req": {"coin": "BTC", "interval": "1d", "startTime": now - 400 * 86400000, "endTime": now}}),
         "xyz_1d": hl({"type": "candleSnapshot", "req": {"coin": "xyz:XYZ100", "interval": "1d", "startTime": now - 400 * 86400000, "endTime": now}})}
    f = []; t0 = now - 60 * 86400000
    while True:
        x = hl({"type": "fundingHistory", "coin": "BTC", "startTime": t0})
        if not x: break
        f += x
        if len(x) < 500: break
        t0 = x[-1]["time"] + 1
    H["funding"] = f
    m, c = hl({"type": "metaAndAssetCtxs"}); H["ctx"] = c[[u["name"] for u in m["universe"]].index("BTC")]
    json.dump(H, open(R + "/hl.json", "w")); print("hyperliquid", len(H["btc_1d"]), len(f))

    # YTD board: daily candles from Dec 20 of last year
    y = date.today().year - 1   # YTD needs closes from just before Jan 1
    s = min(int((date(y, 12, 20) - date(1970, 1, 1)).total_seconds() * 1000), now - 125 * 86400000)   # and 90+ days for the correlations
    ytd = {}
    for coin in ["BTC", "ETH", "SOL", "HYPE", "xyz:XYZ100", "xyz:GOLD", "xyz:SILVER", "xyz:CL", "xyz:NVDA", "xyz:AAPL", "xyz:TSLA", "xyz:MSTR", "xyz:COIN"]:
        try: ytd[coin] = hl({"type": "candleSnapshot", "req": {"coin": coin, "interval": "1d", "startTime": s, "endTime": now}})
        except Exception as e: print("ytd skip", coin, e)
    json.dump(ytd, open(R + "/ytd_hl.json", "w")); print("ytd", len(ytd))

for src in (bitstamp, coinmetrics, hyperliquid):
    try: src()
    except Exception as e: print(f"::warning title=Source down::{src.__name__}: {e}")

# FRED
import subprocess
for sid, fn, since in (("NASDAQ100", "ndx.csv", "1986-01-01"), ("SP500", "spx.csv", "2016-01-01"), ("DTWEXBGS", "dxy.csv", "2024-01-01")):
    u = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={since}"
    try:
        try: body = get(u, tries=2)
        except Exception:  # FRED sometimes drops urllib connections; curl usually gets through
            body = subprocess.run(["curl", "-sfL", "--retry", "3", "-A", "Mozilla/5.0", u], capture_output=True, check=True).stdout
        if body.count(b"\n") < 10: raise ValueError("too little data")
        open(R + "/" + fn, "wb").write(body); print("fred", sid, body.count(b"\n"), "rows")
    except Exception as e:
        print("WARNING: FRED", sid, "failed, keeping the previous", fn, "-", e)

# FRED drops out for days at a time: top the index files up with Yahoo's finished daily closes
from datetime import datetime, timezone, timedelta
def top_up(fn, sym):
    p = R + "/" + fn; body = open(p).read().rstrip("\n"); last = body.splitlines()[-1].split(",")[0]
    r = json.loads(get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=3mo&interval=1d", tries=2))["chart"]["result"][0]
    off = r["meta"]["gmtoffset"]; nowl = datetime.now(timezone.utc) + timedelta(seconds=off); add = []
    for t, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        d = datetime.fromtimestamp(t + off, timezone.utc).date()
        if c is None or d.isoformat() <= last or (d == nowl.date() and nowl.hour < 17): continue   # skip a session still trading
        add.append(f"{d},{c:.2f}")
    if add: open(p, "w").write("\n".join([body] + add) + "\n")
    print("yahoo top-up", fn, len(add), "days, now to", (add or [last])[-1][:10])
for fn, sym in (("ndx.csv", "%5ENDX"), ("spx.csv", "%5EGSPC")):
    try: top_up(fn, sym)
    except Exception as e: print(f"::warning title=Index feed::{fn} has no fresh source: {e}")

# Nasdaq-100 daily open/high/low/close for nas_season.py: the committed file goes back to 1985, this adds the finished sessions since
try:
    p = R + "/ndx_ohlc.csv"; body = open(p).read().rstrip("\n"); last = body.splitlines()[-1].split(",")[0]
    r = json.loads(get("https://query1.finance.yahoo.com/v8/finance/chart/%5ENDX?range=2y&interval=1d", tries=2))["chart"]["result"][0]
    off = r["meta"]["gmtoffset"]; nowl = datetime.now(timezone.utc) + timedelta(seconds=off); q = r["indicators"]["quote"][0]; add = []
    for t, *v in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"]):
        d = datetime.fromtimestamp(t + off, timezone.utc).date()
        if None in v or d.isoformat() <= last or (d == nowl.date() and nowl.hour < 17): continue
        add.append(f"{d}," + ",".join(f"{x:.2f}" for x in v))
    if add: open(p, "w").write("\n".join([body] + add) + "\n")
    print("ndx ohlc", len(add), "days added, now to", (add or [last])[-1][:10])
except Exception as e: print(f"::warning title=Index feed::ndx_ohlc.csv not updated: {e}")

# VIX index closes for the Nasdaq scorecard (Hyperliquid's xyz:VIX market is not the spot index)
try:
    r = json.loads(get("https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=1mo&interval=1d", tries=2))["chart"]["result"][0]
    off = r["meta"]["gmtoffset"]; nowl = datetime.now(timezone.utc) + timedelta(seconds=off); rows = []
    for t, v in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        d = datetime.fromtimestamp(t + off, timezone.utc).date()
        if v is not None and not (d == nowl.date() and nowl.hour < 16): rows.append({"date": d.isoformat(), "close": round(v, 2)})
    assert rows; json.dump(rows, open(R + "/vix.json", "w")); print("vix to", rows[-1])
except Exception as e: print(f"::warning title=Index feed::VIX not updated: {e}")
