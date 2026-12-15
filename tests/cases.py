"""Drawings and settings used to check the Python engine against the browser version."""
import copy

from hvacdesign import starter


def _u(i, t, **s):
    return {"id": i, "type": t, "name": i, "s": s}


def _p(a, b, n):
    return {"id": f"p{n}", "a": {"u": a}, "b": {"u": b}}


HP, PUMP, TANK, TAP = "air-to-water-heat-pump", "circulator-pump", "hot-water-cylinder", "hot-water-tap"
BOILER = "gas-oil-boiler"


def with_units(base, set_=None, add_units=(), add_pipes=()):
    d = copy.deepcopy(base)
    for uid, s in (set_ or {}).items():
        next(u for u in d["units"] if u["id"] == uid)["s"].update(s)
    d["units"] += [copy.deepcopy(u) for u in add_units]
    d["pipes"] += [_p(a, b, len(d["pipes"]) + 1 + i) for i, (a, b) in enumerate(add_pipes)]
    return d


S = starter()
BOILER_ONLY = {
    "name": "Boiler hot-water loop",
    "units": [_u("boiler", BOILER, bcap=12, beff=98)] + [copy.deepcopy(u) for u in S["units"][1:]],
    "pipes": [_p("boiler", "pump", 1)] + copy.deepcopy(S["pipes"][1:]),
}
BOTH = with_units(S, None, [_u("boiler", BOILER, bcap=12, beff=98), _u("pump2", PUMP)], [("boiler", "pump2"), ("pump2", "tank")])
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
    "boiler_only": {"drawing": BOILER_ONLY, "params": {}},
    "boiler_cold_sp60": {"drawing": with_units(BOILER_ONLY, {"boiler": {"bcap": 6, "beff": 92}}), "params": {"climate": "cold", "sp": 60}},
    "boiler_charge_limited": {"drawing": with_units(BOILER_ONLY, {"tank": {"chg": 4}}), "params": {}},
    "heat_pump_and_boiler": {"drawing": BOTH, "params": {"climate": "cold"}},
    "boiler_loose": {"drawing": with_units(S, None, [_u("boilerX", BOILER)]), "params": {}},
    "rated_cop": {"drawing": with_units(S, {"hp": {"cop": 3.2}}), "params": {"climate": "cold"}},
    "pump_head": {"drawing": with_units(S, {"pump": {"head": 20, "eff": 60}}), "params": {}},
    "pump_head_boiler": {"drawing": with_units(BOILER_ONLY, {"pump": {"head": 12, "eff": 45}}), "params": {}},
    "two_taps_same_kind": {"drawing": with_units(S, None, [_u("t3", TAP, kind="shower")], [("tank", "t3")]), "params": {}},
}
