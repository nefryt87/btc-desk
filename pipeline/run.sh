#!/usr/bin/env bash
# run.sh: refresh every dataset, then rebuild the site. Each step that fails keeps the last good file.
set -u
cd "$(dirname "$0")"
export TZ=UTC
RAW=raw; WORK=work; OUT=out
rm -rf "$WORK" "$OUT"; mkdir -p "$RAW" "$WORK" "$OUT"
cp static/*.json "$OUT"/                     # last published data is the fallback for every dataset

step() { local name="$1"; shift; echo "== $name"; if "$@"; then echo "ok: $name"; else echo "FAILED: $name (keeping last good data)"; echo "::warning title=Data step failed::$name failed, the site keeps its last good data"; fi; }

step fetch       python3 -I fetch_all.py "$RAW" || true
step events      python3 -I events.py "$WORK"
step season      python3 -I season.py "$RAW" "$WORK" "$WORK/events.json"
[ -f "$WORK/windows_feb.json" ] && mv "$WORK/windows_feb.json" "$WORK/windows.json"
step path        python3 -I seasonal_path.py "$RAW" "$WORK"
step desk        python3 -I desk_data.py "$RAW/cm_all.json" "$RAW/bitstamp.csv" "$RAW/hl.json" "$RAW/dxy.csv" "$WORK"
step ytd         python3 -I ytd.py "$RAW/ytd_hl.json" "$RAW/spx.csv" "$RAW/dxy.csv" "$WORK"
# cycle_plan and plan_levels read datasets from the folder they write to: give them the fresh ones over the fallback
cp "$WORK"/*.json "$OUT"/ 2>/dev/null || true
step cycle_plan  python3 -I cycle_plan.py "$RAW/cm_all.json" "$OUT"
step plan_levels python3 -I plan_levels.py "$OUT"
step nas_season  python3 -I nas_season.py "$RAW/ndx_ohlc.csv" "$OUT"
step calendar     python3 -I calendar_grades.py "$RAW" "$OUT"
step season_track python3 -I season_track.py "$RAW" "$OUT"
step plan        python3 -I plan.py "$OUT"            # the trade rules live in plan.py; prices are computed live on the page
step nas_signal  python3 -I nas_signal.py "$RAW/ndx.csv" "$OUT"
step nas_daily   python3 -I nas_daily.py "$RAW/ndx_ohlc.csv" "$OUT"

# a fresh file only replaces the old one if it parses and has rows
python3 -I - "$OUT" <<'EOF'
import json, os, sys
out = sys.argv[1]
for f in sorted(os.listdir(out)):
    p = os.path.join(out, f)
    try:
        j = json.load(open(p)); assert isinstance(j, list) or j.get("rows") is not None
    except Exception as e:
        print("bad file, restoring last good:", f, e); os.replace(os.path.join("static", f), p)
EOF
cd .. && python3 -I build_site.py pipeline/out
# promote this run's output to the new fallback
cp pipeline/out/*.json pipeline/static/
