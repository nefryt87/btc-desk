# check.py: price-level alert bot for Hyperliquid, run by GitHub Actions.
#   python3 alerts/check.py           check every armed alert, message only when one fires (silent otherwise)
#   python3 alerts/check.py --daily   send the 6 am CT morning summary
#   python3 alerts/check.py --test    send a test message
# Needs repo secrets TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. Without them it prints instead of sending.
import json, os, subprocess, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
ALERTS, STATE = os.path.join(HERE, "alerts.json"), os.path.join(HERE, "state.json")
HL = "https://api.hyperliquid.xyz/info"
WALLET = "0xD6c315Baff6A0dAE85fce70A001C7445a86e9028"
CT = ZoneInfo("America/Chicago")
REPO = os.environ.get("GITHUB_REPOSITORY", "nefryt87/btc-desk")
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
        print("::warning title=Telegram not connected::TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID secrets are missing, so nothing was sent")
        print("[no Telegram secrets] would send:\n" + text); return False
    data = urllib.parse.urlencode({"chat_id": chat, "text": text, "parse_mode": "HTML", "disable_web_page_preview": "true"}).encode()
    urllib.request.urlopen(urllib.request.Request(f"https://api.telegram.org/bot{tok}/sendMessage", data=data), timeout=20)
    return True

def gh(path):
    h = {"Accept": "application/vnd.github+json", "User-Agent": "btc-desk"}
    if os.environ.get("GITHUB_TOKEN"): h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    return json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.github.com/repos/{REPO}/{path}", headers=h), timeout=20))

iso_ms = lambda s: int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000)

def last_run_ms(now):
    """Start of the last successful check. GitHub can skip scheduled runs for hours, so each run looks back to there (48 h at most)."""
    if os.environ.get("LOOKBACK_MIN"): return now - int(os.environ["LOOKBACK_MIN"]) * 60_000
    try:
        r = gh("actions/workflows/alerts.yml/runs?status=success&per_page=1")["workflow_runs"]
        t = iso_ms(r[0]["run_started_at"]) - 5 * 60_000 if r else now - 45 * 60_000
    except Exception as e:
        print("last run unknown, looking back 12 h:", e); t = now - 12 * 3_600_000
    return max(now - 48 * 3_600_000, min(t, now - 20 * 60_000))

def alerts_edited_ms(now):
    try: return iso_ms(gh("commits?path=alerts/alerts.json&per_page=1")[0]["commit"]["committer"]["date"])
    except Exception: return now - 20 * 60_000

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
            stop = any(o["coin"] == coin and str(o.get("orderType")).lower().startswith("stop") and o.get("reduceOnly") is not False and (o["side"] == "B") == (float(q["szi"]) < 0) for o in orders)   # a take-profit is not a stop
            out["positions"].append({"coin": coin, "size": float(q["szi"]), "entry": float(q["entryPx"]), "upnl": float(q["unrealizedPnl"]),
                                     "liq": q.get("liquidationPx"), "value": float(q["positionValue"]), "stop": stop})
    return out

def plan_events(p, seen, now_ms):
    """Compare the live plan with what was last reported. Returns (messages, new memory). A state is reported once, when it starts."""
    msgs, cur = [], {}
    f = lambda v: "$" + fmt(float(v))
    for t in p.get("trades", []):
        s, k = t.get("setup") or {}, "trade:" + t["id"]
        cur[k] = st = "exit" if t.get("exit_now") else t["state"]
        if st == seen.get(k): continue
        if t.get("paper"): continue                            # paper trades never alert as trades
        name = f"{t['name']} ({t['id']})"
        if st == "go":
            tp = f"\nTargets {f(s['t1'])}, then {f(s['t2'])}" if s.get("t1") else ""
            msgs.append(f"🟢 <b>Enter now: {name}</b>\n{t['side']} {s['size']:.3f} {t['unit']} at about {f(s['entry'])}, stop {f(s['stop'])}{tp}\nRisk ${s['risk']:,.0f}. {t['exit']}")
        elif st == "exit": msgs.append(f"🔴 <b>Exit now: {name}</b>\n{t['exit_now']}")
        elif st == "blocked": msgs.append(f"🟡 <b>Blocked: {name}</b>\n{t['need']}")
        elif st == "off" and k in seen: msgs.append(f"⚪ <b>Cancelled: {name}</b>\n{t['need']}")
        elif st == "missed" and seen.get(k) in ("wait", "blocked"): msgs.append(f"⚪ <b>Missed: {name}</b>\n{t['need']}")
        # a timed entry gets one reminder in the two hours before it
    for t in p.get("trades", []):
        k = "soon:" + t["id"]
        if t["state"] == "wait" and t["id"] == "BTC-JAN" and not t.get("paper") and 0 < t["starts"] - now_ms <= 2 * 3_600_000:
            cur[k] = "sent"
            if seen.get(k) != "sent": msgs.append(f"⏰ <b>Coming up: {t['name']}</b>\n{t['need']}")
        elif k in seen: cur[k] = seen[k]
    # tested signals outside the plan: NQ Snapback (his system) and the 20-day breakout (paper only)
    q = p.get("nq_snapback") or {}; k = "snapback"; cur[k] = f"in {q.get('entry_date')}" if q.get("in_trade") else "flat"
    if q and cur[k] != seen.get(k):
        if q.get("new"): msgs.append(f"🟢 <b>NQ Snapback: buy signal</b>\nRSI(2) closed at {q['rsi2']}. {q['size'].capitalize()}, entry about {f(q['entry'])}, stop {f(q['stop'])}. Exit on a close above the 5-day average or after 10 sessions")
        elif not q.get("in_trade") and str(seen.get(k, "")).startswith("in "): msgs.append("🔴 <b>NQ Snapback: exit</b>\nThe exit rule was met at the last Nasdaq close")
    for s in p.get("nas_setups") or []:
        if s["id"] == "SNAP": continue                         # covered above
        k = "nas:" + s["id"]; cur[k] = f"in {s['since']}" if s.get("since") else "flat"
        if cur[k] != seen.get(k):
            if s["state"] == "signal": msgs.append(f"🟢 <b>Nasdaq setup: {s['name']}</b>\nEntry about {f(s['entry'])}, stop {f(s['stop'])}, {s['risk_pct']}% risk. Outside the plan, one Nasdaq position at most")
            elif s["state"] == "wait" and str(seen.get(k, "")).startswith("in "): msgs.append(f"🔴 <b>Nasdaq exit: {s['name']}</b>\nThe exit rule was met at the last close")
    for s in p.get("signals") or []:
        k = "signal:" + s["id"]; cur[k] = f"in {s['since']}" if s.get("since") else "wait"
        if cur[k] != seen.get(k):
            if s["state"] == "signal": msgs.append(f"📝 <b>Paper signal: {s['coin']} 20-day breakout</b>\nEntry {f(s['entry'])}, stop {f(s['stop'])}. Track it, don't trade it yet")
            elif s["state"] == "wait" and str(seen.get(k, "")).startswith("in "): msgs.append(f"📝 <b>Paper exit: {s['coin']} 20-day breakout</b>")
    for g in p.get("guard", []):
        if g["label"] == "Stops": continue                     # the no-stop warning below covers it
        k = "guard:" + g["label"]; cur[k] = "ok" if g["ok"] else "bad"
        if not g["ok"] and seen.get(k) != "bad": msgs.append(f"⚠️ <b>{g['label']}: {g['value']}</b>\n{g['note']}".strip())
    return msgs, cur

def plan_status():
    r = subprocess.run([sys.executable, "-I", os.path.join(HERE, "..", "public", "tools", "plan_status.py")], capture_output=True, text=True, timeout=240)
    if r.returncode: raise RuntimeError(r.stderr[-300:])
    return json.loads(r.stdout)

def check():
    cfg = load(ALERTS, {"alerts": []}); st = load(STATE, {"fired": {}, "nostop_warned": {}})
    before = json.dumps(st, sort_keys=True)
    now = int(time.time() * 1000)
    # look back to the last successful run so a late run still sees every wick; fired ids stop repeats
    run_since = last_run_ms(now); print("checking since", ct(run_since))
    armed = st.setdefault("armed", {}); edited = None
    ids = {a["id"] for a in cfg.get("alerts", [])}
    for k in list(armed):
        if k not in ids: del armed[k]
    msgs, hits, warned = [], [], {}
    for a in cfg.get("alerts", []):
        if not a.get("active", True) or a["id"] in st["fired"]: continue
        coin, lvl, side = a.get("coin", "BTC"), float(a["price"]), a["when"]       # when: above | below | close_above | close_below
        # a price move from before the alert existed must not fire it
        if a["id"] not in armed:
            if edited is None: edited = alerts_edited_ms(now)
            armed[a["id"]] = edited
        since = max(run_since, armed[a["id"]])
        hit, how, at = False, "", now
        if side in ("above", "below"):
            ks = candles(coin, "5m", since - 300_000, now)
            ks = [k for k in ks if k["t"] >= since - 60_000 or k["T"] >= now]
            for k in ks:
                if side == "above" and float(k["h"]) >= lvl: hit, how, at = True, f"traded up to {fmt(float(k['h']))} at {ct(k['t'])}", k["T"]; break
                if side == "below" and float(k["l"]) <= lvl: hit, how, at = True, f"traded down to {fmt(float(k['l']))} at {ct(k['t'])}", k["T"]; break
        else:
            tf = a.get("tf", "1h"); ms = TF_MS[tf]
            ks = [k for k in candles(coin, tf, since - 2 * ms, now) if k["T"] < now and k["T"] >= since]   # candles that closed since last run
            for k in ks:
                c = float(k["c"])
                if (side == "close_above" and c > lvl) or (side == "close_below" and c < lvl):
                    hit, how, at = True, f"{tf} candle closed at {fmt(c)} ({ct(k['T'] + 1)})", k["T"]; break
        if hit:
            hits.append(a["id"])
            late = (now - at) / 3_600_000
            if late >= 0.75:
                try: how += f"\n⏱ Seen {late:.1f} h late, price now {fmt(mark(coin))}"
                except Exception: how += f"\n⏱ Seen {late:.1f} h late"
            name = coin.replace("xyz:", "")
            label = {"above": "hit", "below": "hit", "close_above": "closed above", "close_below": "closed below"}[side]
            msgs.append(f"🔔 <b>{name} {label} {fmt(lvl)}</b>\n{how}\n{a.get('note', '')}".strip())
    # the plan itself: entries, exits, cancellations and broken risk limits, from the same engine as the site
    plan_new = status = None
    try:
        status = plan_status(); pm, plan_new = plan_events(status, st.get("plan", {}), now); msgs += pm
    except Exception as e:
        print("::warning title=Plan check failed::" + str(e)[:200])
    # positions without a stop: warn once per position
    try:
        acc = account(); seen = st.setdefault("nostop_warned", {})
        live = set()
        for p in acc["positions"]:
            key = f"{p['coin']}:{'L' if p['size'] > 0 else 'S'}:{p['entry']}"; live.add(key)
            for q in (status or {}).get("positions", []):          # the engine also checks that the stop covers the whole size
                if q["coin"] == p["coin"]: p["stop"] = q.get("has_stop", p["stop"])
            if not p["stop"] and key not in seen:
                lev = abs(p["value"]) / acc["equity"] if acc["equity"] else 0
                msgs.append(f"⚠️ <b>No full stop on {p['coin'].replace('xyz:', '')}</b>\n{'Long' if p['size'] > 0 else 'Short'} {abs(p['size'])} @ {fmt(p['entry'])}, {lev:.1f}x, uPnL {p['upnl']:+,.0f}. Liq {fmt(float(p['liq'])) if p['liq'] else 'none'}.")
                warned[key] = now
        for k in list(seen):
            if k not in live: del seen[k]
    except Exception as e:
        print("account check failed:", e)
    # an alert only counts as fired once Telegram has accepted it; a failed send is retried on the next run
    try:
        if msgs:
            if send("\n\n".join(msgs)):
                st["fired"].update({i: now for i in hits}); st["nostop_warned"].update(warned)
                if plan_new is not None: st["plan"] = plan_new
        else:
            print("no alerts fired")
            if plan_new is not None: st["plan"] = plan_new
    finally:
        if json.dumps(st, sort_keys=True) != before:      # only touch the file (and the repo) when something changed
            json.dump(st, open(STATE, "w"), indent=1)
    # GitHub often skips the 6 am run: send the report from the first check after 6 am CT instead
    c = datetime.now(CT)
    if 6 <= c.hour < 12: daily()

def daily():
    cfg = load(ALERTS, {"alerts": []}); st = load(STATE, {"fired": {}})
    today = datetime.now(CT).strftime("%Y-%m-%d")
    if st.get("daily") == today: print("morning report already sent"); return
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
    try:
        p = plan_status(); lines.insert(1, "<b>" + p["call"] + "</b>")
        lines.append("\n<b>Plan trades</b>")
        for t in p["trades"]:
            if t["state"] != "done" and not t.get("paper"): lines.append(f"• {t['name']}: {t['need']}")
    except Exception as e:
        lines.append(f"\nPlan: error {str(e)[:120]}")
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
    if send("\n".join(lines)):
        st["daily"] = today; json.dump(st, open(STATE, "w"), indent=1)

if __name__ == "__main__":
    if "--daily" in sys.argv: daily()
    elif "--test" in sys.argv: send("✅ BTC desk alert bot is connected.")
    else: check()
