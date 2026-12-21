# check.py: price-level alert bot for Hyperliquid, run by GitHub Actions.
#   python3 alerts/check.py           check every armed alert, message only when one fires (silent otherwise)
#   python3 alerts/check.py --daily   send the 6 am CT morning summary
#   python3 alerts/check.py --test    send a test message
# Needs repo secrets TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. Without them it prints instead of sending.
import json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ALERTS, STATE = os.path.join(HERE, "alerts.json"), os.path.join(HERE, "state.json")
HL = "https://api.hyperliquid.xyz/info"
WALLET = "0xD6c315Baff6A0dAE85fce70A001C7445a86e9028"
CT = timezone(timedelta(hours=-6))  # US Central standard time (Nov-Mar); fine for labels
TF_MS = {"5m": 300_000, "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000}

def hl(body):
    for i in range(4):
        try:
            rq = urllib.request.Request(HL, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
            return json.load(urllib.request.urlopen(rq, timeout=20))
        except Exception as e:
            if i == 3: raise
            time.sleep(4 * (i + 1))

def send(text):
    tok, chat = os.environ.get("TELEGRAM_BOT_TOKEN"), os.environ.get("TELEGRAM_CHAT_ID")
    if not tok or not chat:
        print("[no Telegram secrets] would send:\n" + text); return
    data = urllib.parse.urlencode({"chat_id": chat, "text": text, "parse_mode": "HTML", "disable_web_page_preview": "true"}).encode()
    urllib.request.urlopen(urllib.request.Request(f"https://api.telegram.org/bot{tok}/sendMessage", data=data), timeout=20)

def candles(coin, tf, start_ms, end_ms):
    return hl({"type": "candleSnapshot", "req": {"coin": coin, "interval": tf, "startTime": start_ms, "endTime": end_ms}})

def mark(coin):
    dex = "xyz" if coin.startswith("xyz:") else ""
    m, ctx = hl({"type": "metaAndAssetCtxs", "dex": dex})
    return float(ctx[[u["name"] for u in m["universe"]].index(coin)]["markPx"])

def fmt(x): return f"{x:,.0f}" if x >= 1000 else f"{x:,.2f}"
def ct(ms): return datetime.fromtimestamp(ms / 1000, CT).strftime("%a %-I:%M %p CT")

def load(p, default):
    try: return json.load(open(p))
    except Exception: return default

def account():
    out = {"equity": None, "positions": []}
    sp = hl({"type": "spotClearinghouseState", "user": WALLET})
    out["equity"] = next((float(b["total"]) for b in sp["balances"] if b["coin"] == "USDC"), 0.0)
    for dex in ("", "xyz"):
        s = hl({"type": "clearinghouseState", "user": WALLET, "dex": dex})
        orders = hl({"type": "frontendOpenOrders", "user": WALLET, "dex": dex})
        for p in s["assetPositions"]:
            q = p["position"]; coin = q["coin"]
            stop = any(o["coin"] == coin and o.get("triggerPx") for o in orders)
            out["positions"].append({"coin": coin, "size": float(q["szi"]), "entry": float(q["entryPx"]), "upnl": float(q["unrealizedPnl"]),
                                     "liq": q.get("liquidationPx"), "value": float(q["positionValue"]), "stop": stop})
    return out

def check():
    cfg = load(ALERTS, {"alerts": []}); st = load(STATE, {"fired": {}, "nostop_warned": {}})
    before = json.dumps(st, sort_keys=True)
    now = int(time.time() * 1000)
    # look back a bit more than the schedule interval so a late run still sees every wick; fired ids stop repeats
    since = now - int(os.environ.get("LOOKBACK_MIN", "45")) * 60_000
    msgs = []
    for a in cfg.get("alerts", []):
        if not a.get("active", True) or a["id"] in st["fired"]: continue
        coin, lvl, side = a.get("coin", "BTC"), float(a["price"]), a["when"]       # when: above | below | close_above | close_below
        hit, how = False, ""
        if side in ("above", "below"):
            ks = candles(coin, "5m", since - 300_000, now)
            ks = [k for k in ks if k["T"] >= since]
            for k in ks:
                if side == "above" and float(k["h"]) >= lvl: hit, how = True, f"traded up to {fmt(float(k['h']))} at {ct(k['t'])}"; break
                if side == "below" and float(k["l"]) <= lvl: hit, how = True, f"traded down to {fmt(float(k['l']))} at {ct(k['t'])}"; break
        else:
            tf = a.get("tf", "1h"); ms = TF_MS[tf]
            ks = [k for k in candles(coin, tf, since - 2 * ms, now) if k["T"] < now and k["T"] >= since]   # candles that closed since last run
            for k in ks:
                c = float(k["c"])
                if (side == "close_above" and c > lvl) or (side == "close_below" and c < lvl):
                    hit, how = True, f"{tf} candle closed at {fmt(c)} ({ct(k['T'] + 1)})"; break
        if hit:
            st["fired"][a["id"]] = now
            name = coin.replace("xyz:", "")
            label = {"above": "hit", "below": "hit", "close_above": "closed above", "close_below": "closed below"}[side]
            msgs.append(f"🔔 <b>{name} {label} {fmt(lvl)}</b>\n{how}\n{a.get('note', '')}".strip())
    # positions without a stop: warn once per position
    try:
        acc = account(); seen = st.setdefault("nostop_warned", {})
        live = set()
        for p in acc["positions"]:
            key = f"{p['coin']}:{'L' if p['size'] > 0 else 'S'}:{p['entry']}"; live.add(key)
            if not p["stop"] and key not in seen:
                lev = abs(p["value"]) / acc["equity"] if acc["equity"] else 0
                msgs.append(f"⚠️ <b>No stop on {p['coin'].replace('xyz:', '')}</b>\n{'Long' if p['size'] > 0 else 'Short'} {abs(p['size'])} @ {fmt(p['entry'])}, {lev:.1f}x, uPnL {p['upnl']:+,.0f}. Liq {fmt(float(p['liq'])) if p['liq'] else 'none'}.")
                seen[key] = now
        for k in list(seen):
            if k not in live: del seen[k]
    except Exception as e:
        print("account check failed:", e)
    if json.dumps(st, sort_keys=True) != before:      # only touch the file (and the repo) when something changed
        json.dump(st, open(STATE, "w"), indent=1)
    if msgs: send("\n\n".join(msgs))
    else: print("no alerts fired")

def daily():
    cfg = load(ALERTS, {"alerts": []}); st = load(STATE, {"fired": {}})
    now = int(time.time() * 1000)
    lines = ["☀️ <b>Morning report</b> " + datetime.now(CT).strftime("%a %b %-d")]
    for coin in ("BTC", "xyz:XYZ100"):
        try:
            px = mark(coin); d = candles(coin, "1h", now - 25 * 3_600_000, now)
            chg = (px / float(d[0]["o"]) - 1) * 100 if d else 0
            hi = max(float(k["h"]) for k in d); lo = min(float(k["l"]) for k in d)
            # daily and weekly VWAP from 1h candles (UTC day / week from Monday)
            day0 = now - now % 86_400_000
            wk0 = day0 - datetime.now(timezone.utc).weekday() * 86_400_000
            wk = candles(coin, "1h", wk0, now)
            def vw(t0):
                ks = [k for k in wk if k["t"] >= t0]; v = sum(float(k["v"]) for k in ks)
                return sum((float(k["h"]) + float(k["l"]) + float(k["c"])) / 3 * float(k["v"]) for k in ks) / v if v else None
            dv, wv = vw(day0), vw(wk0)
            lines.append(f"\n<b>{coin.replace('xyz:', '')}</b> {fmt(px)} ({chg:+.1f}% 24h)\n24h range {fmt(lo)} – {fmt(hi)}"
                         + (f"\nVWAP day {fmt(dv)} · week {fmt(wv)}" if dv and wv else ""))
        except Exception as e:
            lines.append(f"\n{coin}: data error {e}")
    armed = [a for a in cfg.get("alerts", []) if a.get("active", True) and a["id"] not in st.get("fired", {})]
    if armed:
        lines.append("\n<b>Armed alerts</b>")
        for a in armed: lines.append(f"• {a.get('coin', 'BTC').replace('xyz:', '')} {a['when'].replace('_', ' ')} {fmt(float(a['price']))}" + (f" ({a.get('tf', '1h')})" if a['when'].startswith('close') else "") + (f": {a['note']}" if a.get('note') else ""))
    try:
        acc = account()
        lines.append(f"\n<b>Account</b> ${acc['equity']:,.0f}" + ("" if acc["positions"] else " · flat"))
        for p in acc["positions"]:
            lines.append(f"• {'Long' if p['size'] > 0 else 'Short'} {abs(p['size'])} {p['coin'].replace('xyz:', '')} @ {fmt(p['entry'])} · {p['upnl']:+,.0f} · {'stop set' if p['stop'] else 'NO STOP'}")
    except Exception as e:
        lines.append(f"\nAccount: error {e}")
    site = os.environ.get("SITE_URL") or "https://btc-desk-lime.vercel.app"
    if site: lines.append(f"\n<a href=\"{site}\">Open the desk</a>")
    send("\n".join(lines))

if __name__ == "__main__":
    if "--daily" in sys.argv: daily()
    elif "--test" in sys.argv: send("✅ BTC desk alert bot is connected.")
    else: check()
