# nas_signal.py: Tom's NQ Snapback system on Nasdaq-100 cash closes. usage: python3 nas_signal.py <ndx.csv> <out_dir>
# Long when Wilder RSI(2) closes under 10; exit on a close above the 5-day average or after 10 sessions; 12% stop; double size when RSI(2) < 5 under the 200-day.
import csv, json, sys
k = [(r[0], float(r[1])) for r in csv.reader(open(sys.argv[1])) if r[0][:1].isdigit() and len(r) > 1 and r[1] not in ("", ".")]
c = [x[1] for x in k]; au = ad = 0.0; rsi = [None]; op = None
for i in range(1, len(c)):
    d = c[i] - c[i - 1]
    au, ad = (max(d, 0), max(-d, 0)) if i == 1 else ((au + max(d, 0)) / 2, (ad + max(-d, 0)) / 2)
    rsi.append(100 - 100 / (1 + au / ad) if ad else 100.0)
sma = lambda i, n: sum(c[i - n + 1:i + 1]) / n
for i in range(200, len(c)):
    if op:
        why = "12% stop" if c[i] <= op["px"] * 0.88 else "close above the 5-day average" if c[i] > sma(i, 5) else "10 sessions" if i - op["i"] >= 10 else None
        last_exit = (k[i][0], why) if why else None
        if why: op = None; continue
    if not op and rsi[i] < 10: op = {"i": i, "date": k[i][0], "px": c[i], "tier": "double size" if rsi[i] < 5 and c[i] < sma(i, 200) else "normal size"}
n = len(c) - 1
row = {"date": k[n][0], "close": round(c[n], 2), "rsi2": round(rsi[n], 1), "sma5": round(sma(n, 5), 1), "sma200": round(sma(n, 200), 1), "above_200d": c[n] > sma(n, 200),
       "trigger_close": round(c[n] + ad - 9 * au, 1) if c[n] + ad - 9 * au < c[n] + ad else None,   # the next close under this puts RSI(2) under 10
       "exit_close": round(sum(c[n - 3:n + 1]) / 4, 1), "stop": round(op["px"] * 0.88, 1) if op else None, "days": n - op["i"] if op else None, "new": bool(op and op["i"] == n),
       "in_trade": bool(op), "entry_date": op["date"] if op else None, "entry": op["px"] if op else None, "size": op["tier"] if op else None,
       "status": (f"In a long since {op['date']} at {op['px']:,.0f} ({op['tier']})" if op else "No signal")}
json.dump({"rows": [row], "meta": [{"label": "Source", "value": f"FRED NASDAQ100 closes to {k[n][0]}"}]}, open(sys.argv[2] + "/nas_signal.json", "w"))
print(row)
