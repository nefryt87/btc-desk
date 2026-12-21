# build_site.py: copies pipeline output into public/data, writes the manifest and the page.
# usage: python3 build_site.py <data_dir>   (data_dir holds <dataset>.json files)
import json, os, re, shutil, sys, time

ROOT = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(ROOT, 'public')
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'pipeline', 'out')

FILES = ("accumulation_backtest accumulation_plan backtest balanced_price clusters conditionals confluence_days "
         "confluence_weeks cycles day_swings days events extremes funding levels leverage_study liq_levels macro "
         "month_stats monthly overlay_midterm overlay_peak path plan_buckets plan_entries plan_exits playbook "
         "projection quarters roadmap scorecard season_days seasonal_v2 technicals valuation valuation_history "
         "volume_profile week_ahead week_trades windows ytd").split()
CALLS = {"live_price": ("get_ticker", {"instrument_name": "BTC_USD"}), "live_xyz": ("get_ticker", {"instrument_name": "XYZ100", "coin": "xyz:XYZ100"})}
for tf, ids in (("15m", ["ltf_15m"]), ("1h", ["ltf_1h", "vwap_1h"]), ("4h", ["ltf_4h", "vwap_4h"]), ("1D", ["ltf_1d", "vwap_1d"]), ("7D", ["ltf_1w"])):
    for i in ids: CALLS[i] = ("get_candlestick", {"instrument_name": "BTC_USD", "timeframe": tf})

os.makedirs(os.path.join(PUB, 'data'), exist_ok=True)
sources = {}
missing = []
for n in FILES:
    p = os.path.join(SRC, n + '.json')
    if not os.path.exists(p): missing.append(n); continue
    shutil.copy(p, os.path.join(PUB, 'data', n + '.json'))
    sources[n] = {"kind": "file", "url": "data/" + n + ".json"}
for n, (tool, args) in CALLS.items(): sources[n] = {"kind": "call", "call": {"tool": tool, "args": args}}
sources["liq_saved"] = {"kind": "store", "path": "data/liq/latest"}
sources["hl_account"] = {"kind": "account"}
if missing: sys.exit("missing datasets: " + ", ".join(missing))

version = time.strftime('%Y%m%d%H%M', time.gmtime())
manifest = {"version": version, "built_at": time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), "sources": sources}
params = json.load(open(os.path.join(ROOT, 'pipeline', 'params.json')))
open(os.path.join(PUB, 'data', 'manifest.js'), 'w').write(
    "window.__initDash(" + json.dumps(manifest) + ", " + json.dumps(params) + ");\n")

json.dump({'version': version}, open(os.path.join(PUB, 'data', 'version.json'), 'w'))

# ---- page ----
body = open(os.path.join(PUB, 'index.src.html')).read()
body = re.sub(r"<meta name='dash-[^>]*>\s*", '', body)
body = re.sub(r"@font-face \{[^}]*\}\s*", '', body)                     # fonts come from Google Fonts below
body = body.replace("'DK Inter'", "'Inter'").replace("'DK Grotesk'", "'Space Grotesk'")
body = re.sub(r"<script src='([a-z0-9-]+\.js)'>", lambda m: "<script src='js/" + m.group(1) + "?v=" + version + "'>", body)
acct = ("<section class='dk-card' id='account' style='order:-17'><h2 class='dk-h2'>My Hyperliquid account <span class='acct-live'>live</span></h2>"
        "<p class='dk-note'>Read-only, from the public API for wallet 0xD6c3…9028. Refreshes every minute.</p>"
        "<div data-draw='acct' data-source='hl_account' style='min-height:90px'></div></section> ")
body = body.replace("<nav class='dk-nav'", acct + "<nav class='dk-nav'", 1)
body = body.replace("<a href='#trade-desk'", "<a href='#account' class='nav-hot'>Account</a><a href='#trade-desk'", 1)
body += "<script src='js/desk-acct.js?v=" + version + "'></script>"

head = f"""<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>BTC Seasonal Map: cycle + confluence desk</title>
<meta name="robots" content="noindex">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300..800&family=Space+Grotesk:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/base.css?v={version}">
<script src="https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js"></script>
<script src="js/runtime.js?v={version}"></script>
<script src="data/manifest.js?v={version}"></script>
</head><body><div id="dash-root">
<p class="site-stamp" id="site-stamp" data-built="{manifest['built_at']}">Data built {manifest['built_at'].replace('T', ' ')[:16]} UTC · live prices from Hyperliquid</p>
"""
open(os.path.join(PUB, 'index.html'), 'w').write(head + body + "\n</div></body></html>\n")
print("built", version, len(sources), "sources")
