# python3 tests/alerts_test.py : plan alerts fire once per change
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "alerts"))
from check import plan_events
S = {"size": .06, "entry": 49000, "stop": 47000, "risk": 130, "t1": None, "t2": None}
def P(state, bad=False, **k): return {"trades": [{"id": "BTC-JAN", "name": "BTC New Year long", "side": "Long", "unit": "BTC", "state": state, "need": "n", "exit": "x", "starts": 10_000_000, "setup": S, **k}], "guard": [{"label": "Leverage", "ok": not bad, "value": "5x of 3x", "note": "Cut"}, {"label": "Stops", "ok": False, "value": "", "note": ""}]}
m, a = plan_events(P("wait"), {}, 0); assert m == [], m
m, a = plan_events(P("wait"), a, 9_000_000); assert len(m) == 1 and "Coming up" in m[0]
m, a = plan_events(P("wait"), a, 9_500_000); assert m == []
m, a = plan_events(P("go"), a, 10_000_001); assert len(m) == 1 and "Enter now" in m[0]
m, a = plan_events(P("go"), a, 10_000_002); assert m == []
m, a = plan_events(P("open", True), a, 0); assert len(m) == 1 and "Leverage" in m[0]
m, a = plan_events(P("open", True), a, 0); assert m == []
m, a = plan_events(P("open", exit_now="rule"), a, 0); assert len(m) == 1 and "Exit now" in m[0]
m, a = plan_events(P("off"), {"trade:BTC-JAN": "wait"}, 0); assert "Cancelled" in m[0]
m, a = plan_events(P("wait", paper=True), {}, 9_000_000); assert m == [], m
m, a = plan_events(P("paper", paper=True), a, 0); assert m == [], m   # paper trades stay silent
print("alert checks passed")
