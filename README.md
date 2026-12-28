# BTC desk: seasonal map, live trade desk and alert bot

A static website (Vercel) plus two GitHub Actions jobs. No server, no database, no API keys except Telegram's.

| Part | Where it runs | How often |
|---|---|---|
| Dashboard page | Vercel, `public/` | Live price, VWAPs, timeframe trends and your account load in the browser from Hyperliquid every minute |
| Data refresh | GitHub Actions, `pipeline/run.sh` | Up to four times a day (about 5 am, 11 am, 5 pm and midnight CT). Rebuilds the cycle, valuation, levels, seasonal and macro data, commits it, and Vercel redeploys |
| Alert bot | GitHub Actions, `alerts/check.py` | Scheduled every 15 min, but GitHub can skip runs for hours. Each run looks back to the last good one, so a hit is never lost, only late. Silent unless a level is hit. 6 am CT: morning report |

## One-time setup (about 10 minutes)

### 1. Put the code on GitHub
1. On github.com, click **New repository**. Name it `btc-desk` and make it **Private**. Leave the README, .gitignore and license boxes unticked. Create it.
2. Easiest, with git installed: unzip `btc-desk.zip`, then in a terminal
   `cd btc-desk && git init -b main && git add -A && git commit -m init && git remote add origin https://github.com/<you>/btc-desk.git && git push -u origin main`
   - Without git: on the empty repo page click **uploading an existing file**. GitHub takes 100 files per upload, so do it twice: first drag the `public` folder plus the loose files and the `alerts` and `.github` folders, commit; then **Add file → Upload files** and drag the `pipeline` folder, commit. (Mac: press Cmd+Shift+. in Finder to see the hidden `.github` folder.)
3. Repo **Settings → Actions → General → Workflow permissions**: choose **Read and write permissions** and save. (The jobs need it to commit refreshed data.)

### 2. Deploy on Vercel
1. vercel.com → **Add New → Project** → import `btc-desk` from GitHub.
2. Framework preset **Other**. Leave Build command empty; Output directory is `public` (vercel.json sets it). **Deploy**.
3. You get a URL like `btc-desk-xyz.vercel.app`. Every data commit redeploys it automatically.
4. Live at **https://btc-desk-lime.vercel.app** (the morning report links there).

### 3. Telegram alerts
1. In Telegram, message **@BotFather** → `/newbot` → pick a name. Copy the token it gives you.
2. Send your new bot any message (e.g. "hi").
3. Open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser. Find `"chat":{"id":123456789` and copy the number.
4. GitHub repo **Settings → Secrets and variables → Actions → New repository secret**: add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.
5. **Actions** tab → **Price alerts** → **Run workflow** (mode `test`). You should get "BTC desk alert bot is connected".
6. **Actions** tab → **Refresh dashboard data** → **Run workflow** once, so the first refresh doesn't wait for the schedule.

## Changing alerts
Edit `alerts/alerts.json` on GitHub (pencil icon, works on the phone app too):

```json
{"id": "btc-48200-resistance", "coin": "BTC", "when": "above", "price": 48200, "note": "Swing-short zone", "active": true}
```

- `when`: `above` / `below` fire on any touch, wicks included. `close_above` / `close_below` fire when a candle of `tf` (`15m`, `1h`, `4h`, `1d`) closes past the level.
- `coin`: `BTC`, `ETH`, `SOL`, `xyz:XYZ100` (Nasdaq) or any Hyperliquid coin.
- Each alert fires once. To re-arm one, change its `id`. Set `"active": false` to pause it.
- The bot also warns you once whenever an open position has **no stop order**.

## Limits worth knowing
- Alerts can arrive up to ~15-20 minutes late (GitHub runs schedules best-effort). It's for swing levels, not scalps: use Hyperliquid's own price alerts for those.
- The repo is public, so Actions minutes are free and unlimited. Anyone can read the code, the alert levels and the trade plan files. If you make it private, set the alert cron back to `*/30` to stay inside the free 2,000 minutes a month.
- The page and the bot read your wallet from Hyperliquid's public API. Anyone with the site URL sees your equity, positions and orders. Vercel URLs aren't listed anywhere, but share the link only with people you'd show your account to. (To hide it, delete the `account` section in `build_site.py`.)
- There is one trade plan. Its rules live in `pipeline/plan.py`; `public/js/plan-engine.js` turns them into live entries, stops and sizes. The site, `public/tools/plan_status.py` and the morning report all use that engine. `node tests/plan-engine.test.js` checks the rules. The plan window ends Jan 31, 2027.
- Events after Feb 28 and the seasonal window (Nov 28 – Feb 28) don't extend themselves.
- The alert bot follows the plan by itself: entries, exits, cancellations and broken risk limits, each sent once. `alerts/alerts.json` is only for extra price levels you add.

## Run it yourself
```bash
bash pipeline/run.sh                # fetch everything, rebuild public/
python3 -m http.server -d public    # open http://localhost:8000
python3 alerts/check.py --daily     # prints the morning report if no Telegram secrets are set
```
- The Nasdaq seasonal calendar comes from `pipeline/nas_season.py`: daily highs, lows and closes since 1985 (`pipeline/raw/ndx_ohlc.csv`, topped up from Yahoo), with luck checks for days and date windows, and the January long tested with its stop.
- The main page is `src/desk.html`, `public/css/desk.css` and `public/js/desk-main.js`. `build_site.py` turns them into `index.html`, and builds `research.html` from the lower half of `public/index.src.html`.
- `pipeline/calendar_grades.py` grades every calendar day and swing window. It also writes each day's outlook: the odds of a green close and a usual and big-day range (tested in `research/day_outlook_test.py`: the range holds up, the odds don't).
- `research/` holds the Dec 28 re-test: the pass bar (`PROTOCOL.md`), the test (`node nas_retest.js <vix.json>`) and the setups that failed. `python3 research/setup_tests.py` updates the table on the site.
- BTC seasonal days are UTC days, so each one starts at 6 pm Central the evening before. The plan and Nasdaq dates use Central time.
- A plan trade with `"paper": True` in `pipeline/plan.py` is followed and scored but never becomes an order or an alert. BTC-JAN is one since Dec 28.
- Signals outside the plan come from `public/js/signal-engine.js` (20-day breakout, paper only) and `pipeline/nas_signal.py` (NQ Snapback). The page, `plan_status.py` and the alert bot share them. `python3 tests/alerts_test.py` checks the alerts.
- The line at the top of the page turns orange when a data source is old, even if the build itself is new.
- `nasdaq.html` and `btc.html` are the detail pages. Prices stream from Hyperliquid's websocket (every 5 seconds if it drops). `public/js/nas-engine.js` evaluates the tested Nasdaq setups and the scorecard from `nas_daily.json` plus XYZ100 candles, so it doesn't wait for the data refresh. `node tests/nas-engine.test.js` checks it against the backtest.
