# plan_status.py: prints the live plan status as JSON, from the same engine the website uses. Read-only; needs python3 and node.
#   curl -fsSO https://btc-desk-lime.vercel.app/tools/plan_status.py && python3 -I plan_status.py
import json, os, subprocess, sys, tempfile, time, urllib.request
SITE = os.environ.get("SITE_URL", "https://btc-desk-lime.vercel.app"); HL = "https://api.hyperliquid.xyz/info"
W = "0xD6c315Baff6A0dAE85fce70A001C7445a86e9028"; UA = {"User-Agent": "Mozilla/5.0 (btc-desk status)"}
def get(url, body=None):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url, data=body, headers={**UA, **({"Content-Type": "application/json"} if body else {})}), timeout=30).read()
        except Exception:
            if i == 4: raise
            time.sleep(8 * (i + 1))
hl = lambda b: json.loads(get(HL, json.dumps(b).encode()))
site = lambda n: json.loads(get(f"{SITE}/data/{n}.json"))["rows"]
now = int(time.time() * 1000); H = 3600000
def market(coin):
    m, c = hl({"type": "metaAndAssetCtxs", "dex": "xyz" if ":" in coin else ""}); px = float(c[[u["name"] for u in m["universe"]].index(coin)]["markPx"]); out = {"px": px}
    for k, iv, n, ln in (("h1", "1h", 400, H), ("h4", "4h", 200, 4 * H), ("d1", "1d", 60, 24 * H)):
        out[k] = [{"t": x["t"], **{f: float(x[f]) for f in "ohlcv"}} for x in hl({"type": "candleSnapshot", "req": {"coin": coin, "interval": iv, "startTime": now - n * ln, "endTime": now}})]
    a = [x for x in out["h1"] if x["t"] >= now - 24 * H]; out["chg24"] = (px / a[0]["o"] - 1) * 100; return out
ct = now - 6 * H; day = ct // 86400000 * 86400000; wk = day - (time.gmtime(day / 1000).tm_wday) * 86400000
def pages(kind, cap):   # the API returns a limited batch at a time
    out, t = [], wk + 6 * H
    for _ in range(6):
        x = hl({"type": kind, "user": W, "startTime": t, "endTime": now}); out += x
        if len(x) < cap: break
        t = x[-1]["time"] + 1
    return out
fills, fund = pages("userFillsByTime", 2000), pages("userFunding", 500)
net = lambda t: sum(float(f["closedPnl"]) - float(f["fee"]) for f in fills if f["time"] >= t) + sum(float(f["delta"]["usdc"]) for f in fund if f["time"] >= t)   # after fees and funding
pos, orders = [], []
for dex in ("", "xyz"):
    s, o = hl({"type": "clearinghouseState", "user": W, "dex": dex}), hl({"type": "frontendOpenOrders", "user": W, "dex": dex})
    for p in s["assetPositions"]:
        q = p["position"]; pos.append({"coin": q["coin"], "size": float(q["szi"]), "entry": float(q["entryPx"]), "upnl": float(q["unrealizedPnl"]), "liq": q.get("liquidationPx"), "value": float(q["positionValue"])})
    orders += [{"coin": x["coin"], "side": "Buy" if x["side"] == "B" else "Sell", "size": float(x["sz"]), "type": x.get("orderType"), "trigger": float(x.get("triggerPx") or 0), "reduce": x.get("reduceOnly"), "tpsl": bool(x.get("isPositionTpsl"))} for x in o]
eq = next((float(b["total"]) for b in hl({"type": "spotClearinghouseState", "user": W})["balances"] if b["coin"] == "USDC"), 0)
real = next((r["value"] for r in site("valuation") if r["slug"] == "realized"), None)
inp = {"rules": site("plan_rules")[0], "market": {"BTC": market("BTC"), "XYZ100": market("xyz:XYZ100")}, "now": now, "realized": real, "account": {"equity": eq, "positions": pos, "orders": orders, "pnl": {"day": net(day + 6 * H), "week": net(wk + 6 * H)}}}
with tempfile.TemporaryDirectory() as d:
    open(d + "/e.js", "wb").write(get(f"{SITE}/js/plan-engine.js")); json.dump(inp, open(d + "/i.json", "w"))
    open(d + "/s.js", "wb").write(get(f"{SITE}/js/signal-engine.js"))
    open(d + "/n.js", "wb").write(get(f"{SITE}/js/nas-engine.js")); open(d + "/nd.json", "wb").write(get(f"{SITE}/data/nas_daily.json"))
    k = {c: [{"t": x["t"], **{f: float(x[f]) for f in "ohlc"}} for x in hl({"type": "candleSnapshot", "req": {"coin": c, "interval": "1d", "startTime": now - 300 * 24 * H, "endTime": now}})] for c in ("BTC", "ETH", "SOL")}
    json.dump(k, open(d + "/k.json", "w"))
    js = "const E=require('./e.js'),S=require('./s.js'),i=require('./i.json'),k=require('./k.json'),r=E.evaluate(i);r.positions=i.account.positions;r.signals=Object.keys(k).map((c)=>Object.assign({id:'BREAKOUT-'+c,coin:c,paper_only:true},S.breakout(k[c],i.now,k[c][k[c].length-1].c)));const X=i.market.XYZ100,n=require('./n.js').run({daily:require('./nd.json').rows,m15:null,h1:X.h1,px:X.px,vix:null,now:i.now});r.nas_setups=n.setups.map((s)=>({id:s.id,name:s.name,state:s.state,would_trigger_now:!!s.would,need:s.need,entry:s.entry,stop:s.stop,risk_pct:s.risk,since:s.since||null}));r.nas_last_session=n.last.d;console.log(JSON.stringify(r))"
    r = json.loads(subprocess.run(["node", "-e", js], check=True, capture_output=True, text=True, cwd=d).stdout)
if "--save" in sys.argv: json.dump(inp, open("plan_input.json", "w"))
t0 = time.strftime("%Y-%m-%d", time.gmtime(ct / 1000))
r["nq_snapback"] = site("nas_signal")[0]; r["days"] = [x for x in site("week_ahead") if x["date"] >= t0][:4]; r["season"] = [{k: x[k] for k in ("date", "season_points", "bias")} for x in site("confluence_days") if x["date"] >= t0][:7]
r["site_version"] = json.loads(get(f"{SITE}/data/version.json"))["version"]
print(json.dumps(r, indent=1))
