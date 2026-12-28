# build_site.py: copies pipeline output into public/data, writes the manifest and the page.
# usage: python3 build_site.py <data_dir>   (data_dir holds <dataset>.json files)
import json, os, re, sys, time

ROOT = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(ROOT, 'public')
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'pipeline', 'out')

FILES = ("accumulation_backtest accumulation_plan backtest balanced_price clusters conditionals confluence_days "
         "confluence_weeks cycles day_swings days events extremes funding levels leverage_study macro "
         "month_stats monthly overlay_midterm overlay_peak path plan_buckets plan_entries plan_exits "
         "projection quarters roadmap scorecard season_days seasonal_v2 technicals valuation valuation_history "
         "volume_profile week_ahead windows ytd plan_rules plan_review nas_signal nas_days nas_windows nas_months nas_if nas_trade nas_facts season_track season_tests").split()
CALLS = {"live_price": ("get_ticker", {"instrument_name": "BTC_USD"})}
for tf, ids in (("15m", ["ltf_15m"]), ("1h", ["ltf_1h", "vwap_1h"]), ("4h", ["ltf_4h", "vwap_4h"]), ("1D", ["ltf_1d", "vwap_1d"]), ("7D", ["ltf_1w"])):
    for i in ids: CALLS[i] = ("get_candlestick", {"instrument_name": "BTC_USD", "timeframe": tf})

os.makedirs(os.path.join(PUB, 'data'), exist_ok=True)
sources = {}
missing = []
for n in FILES:
    p = os.path.join(SRC, n + '.json')
    if not os.path.exists(p): missing.append(n); continue
    j = json.load(open(p))
    if isinstance(j, dict) and j.get('meta'): j['meta'] = [m for m in j['meta'] if m.get('type') != 'code']   # the script source is in the repo, no need to download it
    json.dump(j, open(os.path.join(PUB, 'data', n + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    sources[n] = {"kind": "file", "url": "data/" + n + ".json"}
for n, (tool, args) in CALLS.items(): sources[n] = {"kind": "call", "call": {"tool": tool, "args": args}}
sources["hl_account"] = {"kind": "account"}
sources["market"] = {"kind": "market"}
sources["daily3"] = {"kind": "daily"}
if missing: sys.exit("missing datasets: " + ", ".join(missing))

row0 = lambda n: json.load(open(os.path.join(PUB, 'data', n + '.json')))['rows']
asof = [{"name": "On-chain data", "date": next(r['note'] for r in row0('valuation') if r['slug'] == 'price'), "max_days": 4},
        {"name": "Nasdaq closes", "date": row0('nas_signal')[0]['date'], "max_days": 6},      # a long weekend is up to five days
        {"name": "BTC seasonal data", "date": row0('season_tests')[0]['asof_btc'], "max_days": 3}]

version = time.strftime('%Y%m%d%H%M', time.gmtime())
manifest = {"version": version, "built_at": time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), "sources": sources, "asof": asof}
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
acct = ("<section class='dk-card' id='account'><h2 class='dk-h2'>My Hyperliquid account <span class='acct-live'>live</span></h2>"
        "<p class='dk-note'>Read-only, from the public API for wallet 0xD6c3…9028. Refreshes every minute.</p><div class='pn-gs' data-draw='pn-guard'></div>"
        "<div data-draw='acct' data-source='hl_account' style='min-height:90px'></div></section> ")
assert '<!--ACCOUNT-->' in body
body = body.replace('<!--ACCOUNT-->', acct, 1)
body += "<script src='js/desk-acct.js?v=" + version + "'></script>"

head = f"""<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>BTC + Nasdaq trading desk</title>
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
# The research groups live on their own page, so the main page stays short. Both come from index.src.html.
i, j = body.index("<div class='rs-h' id='research'>"), body.index("<details class='dk-foot' id='notes'>")
research, main = body[i:j], body[:i] + ("<a class='rs-link' href='research.html'><b>Research</b><span>Chart detail, seasonality, long-term cycle, macro and "
    "everything that was tested. Nothing there is a plan trade.</span></a>") + body[j:]
k, l = body.index("<header id='overview'>"), i
rhead = ("<header id='overview'><h1 class='dk-title'>Research</h1></header> <nav class='dk-nav' aria-label='Sections'><a href='index.html' class='nav-hot'>← Trading desk</a>"
         "<a href='#g-chart'>BTC chart</a><a href='#g-season'>Seasonality</a><a href='#g-cycle'>Cycle</a><a href='#g-macro'>Macro</a><a href='#g-ideas'>Test results</a></nav> <p class='dk-note'>Background and test results. Nothing here is a plan trade.</p> ")
def page(name, title, html):
    h = head.replace('<title>BTC + Nasdaq trading desk</title>', '<title>' + title + '</title>').replace('<body>', '<body data-page="' + ('main' if name == 'index.html' else 'research') + '">')
    open(os.path.join(PUB, name), 'w').write(h + html + "\n</div></body></html>\n")
page('index.html', 'BTC + Nasdaq trading desk', main)
page('research.html', 'Research · BTC + Nasdaq desk', body[:k] + rhead + re.sub(r"<div class='rs-h' id='research'>.*?</div>", '', body[l:], count=1, flags=re.S))
print("built", version, len(sources), "sources")
