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
         "volume_profile week_ahead windows ytd plan_rules plan_review nas_signal nas_daily nas_vix nas_days nas_windows nas_months nas_if nas_trade nas_facts season_track season_tests cal setup_tests").split()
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
sources["m15"] = {"kind": "m15"}
if missing: sys.exit("missing datasets: " + ", ".join(missing))

row0 = lambda n: json.load(open(os.path.join(PUB, 'data', n + '.json')))['rows']
asof = [{"name": "On-chain data", "date": next(r['note'] for r in row0('valuation') if r['slug'] == 'price'), "max_days": 4},
        {"name": "Nasdaq closes", "date": row0('nas_signal')[0]['date'], "max_days": 6},      # a long weekend is up to five days
        {"name": "VIX", "date": row0('nas_vix')[0]['date'], "max_days": 6},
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
body = body.replace("'DK Inter'", "'IBM Plex Sans'").replace("'DK Grotesk'", "'IBM Plex Sans'")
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
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/base.css?v={version}">
<script src="https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js"></script>
<script src="js/runtime.js?v={version}"></script>
<script src="data/manifest.js?v={version}"></script>
</head><body><div id="dash-root">
<p class="site-stamp" id="site-stamp" data-built="{manifest['built_at']}">Data built {manifest['built_at'].replace('T', ' ')[:16]} UTC · live prices from Hyperliquid</p>
"""
i, j = body.index("<div class='rs-h' id='research'>"), body.index("<details class='dk-foot' id='notes'>")
k, l = body.index("<header id='overview'>"), i
rhead = ("<header id='overview'><h1 class='dk-title'>Research</h1></header> <nav class='dk-nav' aria-label='Sections'><a href='index.html' class='nav-hot'>← Trading desk</a>"
         "<a href='#g-chart'>BTC chart</a><a href='#g-season'>Seasonality</a><a href='#g-cycle'>Cycle</a><a href='#g-macro'>Macro</a><a href='#g-ideas'>Test results</a></nav> <p class='dk-note'>Background and test results. Nothing here is a plan trade.</p> ")
def page(name, title, html):
    h = head.replace('<title>BTC + Nasdaq trading desk</title>', '<title>' + title + '</title>').replace('<body>', '<body data-page="' + 'research' + '">')
    open(os.path.join(PUB, name), 'w').write(h + html + "\n</div></body></html>\n")
page('research.html', 'Research · BTC + Nasdaq desk', body[:k] + rhead + re.sub(r"<div class='rs-h' id='research'>.*?</div>", '', body[l:], count=1, flags=re.S))

# ---- the main page: src/desk.html, css/desk.css and js/desk-main.js ----
js = lambda *n: ''.join("<script src='js/" + x + ".js?v=" + version + "'></script>" for x in n)
desk = head[:head.index('<body>')].replace('css/base.css', 'css/desk.css').replace('<meta charset', '<meta name="theme-color" content="#0e1217">\n<meta charset', 1)
open(os.path.join(PUB, 'index.html'), 'w').write(desk + '<body data-page="main">\n' + open(os.path.join(ROOT, 'src', 'desk.html')).read().replace('{BUILT}', manifest['built_at'])
    + js('plan-engine', 'signal-engine', 'nas-engine', 'desk-calc', 'desk-main') + "\n</body></html>\n")

# ---- live pages: one market each, everything computed in the browser from streaming prices ----
style = re.search(r"<style>.*?</style>", body, re.S).group(0)
def live(name, mkt, title, extra_nav, blocks):
    h = head.replace('<title>BTC + Nasdaq trading desk</title>', '<title>' + title + ' live desk</title>').replace('<body>', '<body data-page="live" data-mkt="' + mkt + '">')
    other = ('btc.html', 'BTC') if mkt == 'XYZ100' else ('nasdaq.html', 'Nasdaq')
    top = ("<div class='dk lv'><nav class='dk-nav' aria-label='Pages'><a href='index.html' class='nav-hot'>← Plan</a><a href='" + other[0] + "' class='nav-hot'>" + other[1] + " live</a><a href='#setups'>Setups</a><a href='#chart'>Chart</a><a href='#levels'>Levels</a>" + extra_nav + "</nav>"
        "<section class='dk-card' id='price'><div class='lv-top'><h1 class='lv-name'>" + title + "</h1><span id='lv-beat' class='lv-beat'>Connecting…</span></div><div class='lv-px' id='lv-px'>—</div><div class='lv-sub'><b id='lv-chg'>—</b><span id='lv-fund'></span><span id='lv-sess'></span></div>"
        "<div data-draw='lv-call' class='pn-call' style='min-height:64px'></div><div data-draw='lv-pos'></div></section>")
    chart = ("<section class='dk-card' id='chart'><h2 class='dk-h2'>Chart</h2><div class='lv-tfs' role='group' aria-label='Timeframe'>" + ''.join("<button type='button' data-tf='" + t + "'" + (" class='on' aria-pressed='true'" if t == '1h' else " aria-pressed='false'") + ">" + t + "</button>" for t in ('15m', '1h', '4h', '1D')) + "</div>"
        "<div data-draw='lv-chart' style='min-height:300px'></div><p class='dk-sub'>Blue is the weekly VWAP. Times are Central.</p></section>")
    levels = "<section class='dk-card' id='levels'><h2 class='dk-h2'>Levels around price</h2><p class='dk-note'>Recalculated as price moves. These are places to watch, not trades.</p><div data-draw='lv-levels' style='min-height:300px'></div></section>"
    tf = ("<section class='dk-card' id='trend'><h2 class='dk-h2'>Trend by timeframe</h2><p class='dk-note'>Context only. Trading 4h Heikin-Ashi flips on their own lost money in testing.</p><div class='dk-tw'><table class='dk-table lv-t'><thead><tr><th>Candles</th><th>Trend</th><th>RSI(14)</th><th>HA + 5 EMA</th></tr></thead><tbody data-draw='lv-tf'></tbody></table></div><p class='dk-sub'>Up means price is over the 20 EMA and the 20 is over the 50. Down is the reverse.</p></section>")
    open(os.path.join(PUB, name), 'w').write(h + style + top + blocks.replace('<!--CHART-->', chart).replace('<!--LEVELS-->', levels).replace('<!--TF-->', tf) + "<p class='dk-sub'>Read-only. Past results can fail to repeat. Not financial advice.</p></div>" + js('desk-core', 'plan-engine', 'signal-engine', 'nas-engine', 'desk-calc', 'desk-plan', 'desk-live') + "\n</div></body></html>\n")
live('nasdaq.html', 'XYZ100', 'Nasdaq (XYZ100)', "<a href='#trend'>Trend</a><a href='#score'>Scorecard</a>",
    "<section class='dk-card' id='setups'><h2 class='dk-h2'>Setups</h2><h3 class='dk-h3'>In the plan</h3><div class='pn-ts' data-draw='lv-plan' style='min-height:200px'></div><h3 class='dk-h3'>Tested, outside the plan</h3><p class='dk-note'>Each one passed a test on up to 41 years of prices. They all buy, because every Nasdaq short that was tested failed. The edges are small, so hold one Nasdaq position at most.</p><div class='pn-ts' data-draw='lv-setups' style='min-height:600px'></div></section>"
    "<!--CHART--><!--LEVELS--><!--TF-->"
    "<section class='dk-card' id='score'><h2 class='dk-h2'>Scorecard</h2><p class='dk-note'>16 readings on daily closes, weighted by how well each worked from 1988 to 2026. A low trend score means bigger drops are more likely. It isn't a reason to short.</p><div class='lv-2'><div><div class='pn-k'>Trend and risk</div><div data-draw='lv-trend'></div></div><div><div class='pn-k'>Bounce, next 5 days</div><div data-draw='lv-bounce'></div></div></div><div class='dk-tw'><table class='dk-table lv-t'><thead><tr><th>Reading</th><th>Now</th><th>Signal</th></tr></thead><tbody data-draw='lv-score'></tbody></table></div><p class='dk-sub' data-draw='lv-asof'></p></section>")
live('btc.html', 'BTC', 'Bitcoin', "<a href='#trend'>Trend</a>",
    "<section class='dk-card' id='setups'><h2 class='dk-h2'>Setups</h2><h3 class='dk-h3'>In the plan</h3><div class='pn-ts' data-draw='lv-plan' style='min-height:200px'></div><h3 class='dk-h3'>Tested, on paper</h3><p class='dk-note'>24 crypto ideas were tested and this is the only one that passed. <a href='research.html#ideas'>See the results</a>.</p><div class='pn-ts' data-draw='lv-brk'></div></section>"
    "<!--CHART--><!--LEVELS--><!--TF-->")
print("built", version, len(sources), "sources")
