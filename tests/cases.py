"""Drawings and settings used to check the Python engine against the browser version."""
import copy

from hvacdesign import starter


def _u(i, t, **s):
    return {"id": i, "type": t, "name": i, "s": s}


def _p(a, b, n):
    return {"id": f"p{n}", "a": {"u": a}, "b": {"u": b}}


HP, PUMP, TANK, TAP = "air-to-water-heat-pump", "circulator-pump", "hot-water-cylinder", "hot-water-tap"


def with_units(base, set_=None, add_units=(), add_pipes=()):
    d = copy.deepcopy(base)
    for uid, s in (set_ or {}).items():
        next(u for u in d["units"] if u["id"] == uid)["s"].update(s)
    d["units"] += [copy.deepcopy(u) for u in add_units]
    d["pipes"] += [_p(a, b, len(d["pipes"]) + 1 + i) for i, (a, b) in enumerate(add_pipes)]
    return d


S = starter()
CASES = {
    "starter": {"drawing": S, "params": {}},
    "cold_sp50_dem15": {"drawing": S, "params": {"climate": "cold", "sp": 50, "dem": 1.5}},
    "summer": {"drawing": S, "params": {"climate": "summer"}},
    "loss4": {"drawing": with_units(S, {"tank": {"loss": 4}}), "params": {}},
    "chg1_5": {"drawing": with_units(S, {"tank": {"chg": 1.5}}), "params": {}},
    "dis4": {"drawing": with_units(S, {"tank": {"dis": 4}}), "params": {}},
    "cap30_hys3_sensor10": {"drawing": with_units(S, {"tank": {"kwh": 30, "hys": 3, "sensor": 10}}), "params": {}},
    "standby": {"drawing": with_units(S, {"hp": {"sb": 50}, "pump": {"sbp": 5}}), "params": {}},
    "legacy_vol": {"drawing": with_units(S, {"tank": {"kwh": "", "vol": 450}}), "params": {}},
    "second_hp": {"drawing": with_units(S, {"hp2": {"cap": 7}} if False else None,
                                        [_u("hp2", HP, cap=7), _u("pump2", PUMP, pw=0.2)],
                                        [("hp2", "pump2"), ("pump2", "tank")]), "params": {}},
    "return_pump": {"drawing": with_units(S, None, [_u("pump2", PUMP, pw=0.12)],
                                          [("hp", "pump2"), ("pump2", "tank")]), "params": {"climate": "mild"}},
    "two_cylinders": {"drawing": with_units(S, None,
                                            [_u("hpB", HP, cap=3.5), _u("pumpB", PUMP), _u("tankB", TANK, kwh=8),
                                             _u("t3", TAP, kind="shower")],
                                            [("hpB", "pumpB"), ("pumpB", "tankB"), ("tankB", "t3")]),
                      "params": {"climate": "cold"}},
    "loose_hp": {"drawing": with_units(S, None, [_u("hpX", HP)]), "params": {}},
    "extra_draws": {"drawing": S, "params": {"extra": [{"tap": "t1", "s": 100, "d": 30}, {"tap": "t2", "s": 1430, "d": 25}]}},
    "two_taps_same_kind": {"drawing": with_units(S, None, [_u("t3", TAP, kind="shower")], [("tank", "t3")]), "params": {}},
}

if __name__ == "__main__":
    # The JavaScript tests (tests/js) read the same drawings from cases.json.
    import json
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cases.json")
    with open(path, "w") as f:
        json.dump(CASES, f, indent=2)
        f.write("\n")
