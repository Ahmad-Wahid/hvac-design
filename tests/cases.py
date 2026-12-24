"""Drawings and settings used to check the Python engine against the browser version."""
import copy

from hvacdesign import starter


def _u(i, t, **s):
    return {"id": i, "type": t, "name": i, "s": s}


def _p(a, b, n, f=None):
    p = {"id": f"p{n}", "a": {"u": a}, "b": {"u": b}}
    if f:
        p["f"] = f
    return p


HP, PUMP, TANK, TAP = "air-to-water-heat-pump", "circulator-pump", "hot-water-cylinder", "hot-water-tap"
BOILER, GASGRID, GRID = "gas-oil-boiler", "gas-grid-connection", "grid-connection"
BUS, RAD, UFH = "heat-bus", "radiator-heating-circuit", "underfloor-heating-loop"


def with_units(base, set_=None, add_units=(), add_pipes=()):
    d = copy.deepcopy(base)
    for uid, s in (set_ or {}).items():
        next(u for u in d["units"] if u["id"] == uid)["s"].update(s)
    d["units"] += [copy.deepcopy(u) for u in add_units]
    d["pipes"] += [_p(a, b, len(d["pipes"]) + 1 + i, *f) for i, (a, b, *f) in enumerate(add_pipes)]
    return d


S = starter()
BOILER_ONLY = {
    "name": "Boiler hot-water loop",
    "units": [_u("boiler", BOILER, bcap=12, beff=98)] + [copy.deepcopy(u) for u in S["units"][1:]],
    "pipes": [_p("boiler", "pump", 1)] + copy.deepcopy(S["pipes"][1:]),
}
BOTH = with_units(S, None, [_u("boiler", BOILER, bcap=12, beff=98), _u("pump2", PUMP)], [("boiler", "pump2"), ("pump2", "tank")])
# heat pump on a heat bus feeding the cylinder (hot water) and a heating circuit
HEATED = {
    "name": "Heat pump with radiators and hot water",
    "units": [_u("hp", HP), _u("pump", PUMP), _u("bus", BUS), _u("tank", TANK), _u("t1", TAP), _u("rc", RAD)],
    "pipes": [_p("hp", "pump", 1), _p("pump", "bus", 2), _p("bus", "tank", 3), _p("tank", "t1", 4), _p("bus", "rc", 5)],
}
HEATING_ONLY = {
    "name": "Heat pump and underfloor loop",
    "units": [_u("hp", HP), _u("pump", PUMP), _u("uf", UFH)],
    "pipes": [_p("hp", "pump", 1), _p("pump", "uf", 2)],
}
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
    "boiler_gas_grid": {"drawing": with_units(BOILER_ONLY, None, [_u("gas", GASGRID, gasp=0.12, gasco2=0.25)],
                                              [("gas", "boiler", "g")]), "params": {}},
    "ctl_cost_default_prices": {"drawing": with_units(BOTH, {"tank": {"ctl": "cost"}}), "params": {"climate": "cold"}},
    "ctl_cost_dear_electricity": {"drawing": with_units(BOTH, {"tank": {"ctl": "cost"}}, [_u("grid", GRID, pbuy=0.5)], [("grid", "hp", "p")]),
                                  "params": {"climate": "winter"}},
    "ctl_cost_cheap_night": {"drawing": with_units(BOTH, {"tank": {"ctl": "cost"}}, [_u("grid", GRID, pbuy=0.4, pcheap=0.03, chfrom=22, chto=6)],
                                                   [("grid", "hp", "p")]), "params": {"climate": "mild"}},
    "ctl_temp_changeover_0": {"drawing": with_units(BOTH, {"tank": {"ctl": "temp", "swt": 0}}), "params": {"climate": "cold"}},
    "ctl_temp_changeover_5": {"drawing": with_units(BOTH, {"tank": {"ctl": "temp", "swt": 5}}), "params": {"climate": "winter"}},
    "ctl_ignored_without_boiler": {"drawing": with_units(S, {"tank": {"ctl": "cost"}}), "params": {}},
    "boiler_loose": {"drawing": with_units(S, None, [_u("boilerX", BOILER)]), "params": {}},
    "rated_cop": {"drawing": with_units(S, {"hp": {"cop": 3.2}}), "params": {"climate": "cold"}},
    "pump_head": {"drawing": with_units(S, {"pump": {"head": 20, "eff": 60}}), "params": {}},
    "pump_head_boiler": {"drawing": with_units(BOILER_ONLY, {"pump": {"head": 12, "eff": 45}}), "params": {}},
    "two_taps_same_kind": {"drawing": with_units(S, None, [_u("t3", TAP, kind="shower")], [("tank", "t3")]), "params": {}},
    "heating_dhw_winter": {"drawing": HEATED, "params": {}},
    "heating_dhw_cold_big_house": {"drawing": with_units(HEATED, {"rc": {"ua": 0.3, "room": 22, "fmax": 60, "fmin": 28}, "hp": {"cap": 6}}), "params": {"climate": "cold"}},
    "heating_dhw_mild": {"drawing": HEATED, "params": {"climate": "mild"}},
    "heating_off_in_summer": {"drawing": HEATED, "params": {"climate": "summer"}},
    "heating_only_underfloor": {"drawing": HEATING_ONLY, "params": {"climate": "cold"}},
    "heating_only_underfloor_weak_hp": {"drawing": with_units(HEATING_ONLY, {"hp": {"cap": 2}, "uf": {"ua": 0.25}}), "params": {"climate": "cold"}},
    "two_circuits_one_pump": {"drawing": with_units(HEATED, None, [_u("uf", UFH, ua=0.1)], [("bus", "uf")]), "params": {"climate": "winter"}},
    "pump_head_with_circuit": {"drawing": with_units(HEATED, {"pump": {"head": 4, "eff": 60}}, [_u("uf", UFH, ua=0.1)], [("bus", "uf")]), "params": {"climate": "winter"}},
    "boiler_heating_and_hot_water": {"drawing": with_units(BOILER_ONLY, None, [_u("bus", BUS), _u("rc", RAD, ua=0.2)], [("boiler", "bus"), ("bus", "rc")]),
                                     "params": {"climate": "cold"}},
}
