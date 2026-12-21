# ytd.py - year-to-date return for major markets and each one's correlation with BTC and the S&P 500.
# Inputs: Hyperliquid daily candles (ytd_hl.json: crypto perps and xyz-dex stock, index and commodity perps),
# FRED SP500 (spx.csv) for the S&P 500 itself and FRED DTWEXBGS (dxy.csv) for the broad dollar.
import csv, json, math, statistics as st, sys, time
from datetime import date, datetime, timedelta, timezone
HLF, SPX, DXY, OUT = sys.argv[1:5]
CODE = open(__file__).read()
Y0 = date(datetime.now(timezone.utc).year - 1, 12, 31)   # base: last year's final close; rolls over on Jan 1
def ser_hl(cs): return {datetime.fromtimestamp(c["t"] / 1000, timezone.utc).date(): float(c["c"]) for c in cs}
def ser_fred(fn): return {date.fromisoformat(r[0]): float(r[1]) for r in list(csv.reader(open(fn)))[1:] if r[1] not in ("", ".")}
hl = json.load(open(HLF))
A = [
    ("Bitcoin", "Crypto", ser_hl(hl["BTC"]), "Hyperliquid BTC perp"),
    ("Ether", "Crypto", ser_hl(hl["ETH"]), "Hyperliquid ETH perp"),
    ("Solana", "Crypto", ser_hl(hl["SOL"]), "Hyperliquid SOL perp"),
    ("Hyperliquid (HYPE)", "Crypto", ser_hl(hl["HYPE"]), "Hyperliquid HYPE perp"),
    ("S&P 500", "Index", ser_fred(SPX), "FRED SP500 / Yahoo (cash index close)"),
    ("Nasdaq-100 (XYZ100)", "Index", ser_hl(hl["xyz:XYZ100"]), "Hyperliquid xyz:XYZ100 perp"),
    ("Gold", "Commodity", ser_hl(hl["xyz:GOLD"]), "Hyperliquid xyz:GOLD perp"),
    ("Silver", "Commodity", ser_hl(hl["xyz:SILVER"]), "Hyperliquid xyz:SILVER perp"),
    ("WTI crude oil", "Commodity", ser_hl(hl["xyz:CL"]), "Hyperliquid xyz:CL perp"),
    ("US dollar (broad)", "Currency", ser_fred(DXY), "FRED DTWEXBGS (weekly lag)"),
    ("Nvidia", "Stock", ser_hl(hl["xyz:NVDA"]), "Hyperliquid xyz:NVDA perp"),
    ("Apple", "Stock", ser_hl(hl["xyz:AAPL"]), "Hyperliquid xyz:AAPL perp"),
    ("Tesla", "Stock", ser_hl(hl["xyz:TSLA"]), "Hyperliquid xyz:TSLA perp"),
    ("Strategy (MSTR)", "Stock", ser_hl(hl["xyz:MSTR"]), "Hyperliquid xyz:MSTR perp"),
    ("Coinbase", "Stock", ser_hl(hl["xyz:COIN"]), "Hyperliquid xyz:COIN perp"),
]
BTC = A[0][2]; SPXS = A[4][2]
def pct(a, b): return (b / a - 1) * 100
def corr(a, b):
    if len(a) < 10: return None
    ma, mb = st.mean(a), st.mean(b)
    cv = sum((x - ma) * (y - mb) for x, y in zip(a, b)); d = math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
    return round(cv / d, 2) if d else None
def paired(s1, s2, since):
    ks = sorted(k for k in set(s1) & set(s2) if k >= since)
    r1 = [math.log(s1[ks[i]] / s1[ks[i - 1]]) for i in range(1, len(ks))]
    r2 = [math.log(s2[ks[i]] / s2[ks[i - 1]]) for i in range(1, len(ks))]
    return r1, r2
last_btc = max(BTC)
rows = []
for name, grp, s, src in A:
    ks = sorted(s)
    base_d = max((k for k in ks if k <= Y0), default=None)
    since = None
    if base_d is None: base_d = ks[0]; since = base_d.isoformat()
    base = s[base_d]; ld = ks[-1]; px = s[ld]
    ytd_ks = [k for k in ks if k > base_d]
    hi = max([base] + [s[k] for k in ytd_ks]); lo = min([base] + [s[k] for k in ytd_ks])
    w90 = last_btc - timedelta(90)
    rows.append({"asset": name, "group": grp, "price": round(px, 2), "as_of": ld.isoformat(), "ytd_pct": round(pct(base, px), 1),
           "from_ytd_high_pct": round(pct(hi, px), 1), "ytd_low_to_now_pct": round(pct(lo, px), 1), "base_date": base_d.isoformat(), "partial_year_since": since,
           "corr_btc_90d": None if name == "Bitcoin" else corr(*paired(s, BTC, w90)), "corr_btc_ytd": None if name == "Bitcoin" else corr(*paired(s, BTC, Y0)),
           "corr_spx_90d": None if name == "S&P 500" else corr(*paired(s, SPXS, w90)), "corr_spx_ytd": None if name == "S&P 500" else corr(*paired(s, SPXS, Y0)),
           "source": src})
rows.sort(key=lambda r: -r["ytd_pct"])
asof = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())
meta = [{"label": "ytd.py", "value": CODE, "type": "code", "lang": "python"},
        {"label": "Inputs", "value": f"Hyperliquid candleSnapshot 1d; FRED SP500 (Yahoo when FRED lags) and DTWEXBGS; pulled {asof}"},
        {"label": "Method", "value": "YTD = last close vs the prior year-end close (or the first close, where a market listed later). Correlation = Pearson of daily log returns on the dates both series share: 90 days back from the last BTC candle, and since Dec 31. S&P pairs use only US trading days; Hyperliquid daily candles close at 00:00 UTC, 3 hours after the US cash close. The current day's candle is partial."}]
json.dump({"rows": rows, "meta": meta}, open(f"{OUT}/ytd.json", "w"), separators=(",", ":"))
for r in rows: print(r["asset"], r["ytd_pct"], r["from_ytd_high_pct"], r["corr_btc_90d"], r["as_of"])
