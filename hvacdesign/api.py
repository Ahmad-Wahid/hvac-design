"""JSON interface used by serve.py: one request in, the simulated day out, in the shape the browser page draws."""
from __future__ import annotations

from .constants import CLIMATES
from .model import build_model
from .sim import simulate

MAX_UNITS, MAX_PIPES, MAX_EXTRA = 100, 300, 200


class BadRequest(ValueError):
    pass


def _num(v, name, lo, hi):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or not lo <= v <= hi:
        raise BadRequest(f"{name} must be a number between {lo} and {hi}")
    return v


def _validate(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("drawing"), dict):
        raise BadRequest("expected {'drawing': {...}, 'params': {...}}")
    d = payload["drawing"]
    units, pipes = d.get("units"), d.get("pipes")
    if not isinstance(units, list) or not isinstance(pipes, list):
        raise BadRequest("drawing needs 'units' and 'pipes' lists")
    if len(units) > MAX_UNITS or len(pipes) > MAX_PIPES:
        raise BadRequest("drawing is too large")
    ids = set()
    for u in units:
        if not isinstance(u, dict) or not isinstance(u.get("id"), str) or u["id"] in ids:
            raise BadRequest("every unit needs a unique string id")
        ids.add(u["id"])
        if not isinstance(u.get("s", {}), dict):
            raise BadRequest("unit ratings 's' must be an object")
    for p in pipes:
        try:
            ok = isinstance(p["a"]["u"], str) and isinstance(p["b"]["u"], str)
        except (KeyError, TypeError):
            ok = False
        if not ok:
            raise BadRequest("every pipe needs a.u and b.u")
    prm = payload.get("params") or {}
    if not isinstance(prm, dict):
        raise BadRequest("params must be an object")
    climate = prm.get("climate", "winter")
    if climate not in CLIMATES:
        raise BadRequest("unknown climate")
    sp = _num(prm.get("sp", 55), "sp", 30, 70)
    dem = _num(prm.get("dem", 1), "dem", 0.1, 5)
    extra = prm.get("extra") or []
    if not isinstance(extra, list) or len(extra) > MAX_EXTRA:
        raise BadRequest("extra must be a short list")
    clean = []
    for e in extra:
        if not isinstance(e, dict) or not isinstance(e.get("tap"), str):
            raise BadRequest("each extra draw-off needs a tap id")
        clean.append({"tap": e["tap"], "s": int(_num(e.get("s"), "extra.s", 0, 1439)), "d": int(_num(e.get("d"), "extra.d", 1, 1440))})
    return d, climate, sp, dem, clean


def _r(x, n=5):
    return round(x, n)


def to_browser(res) -> dict:
    """The result in the field names of the page's own simulation (see app/js/live.js)."""
    tr = []
    for r in res.trace:
        tr.append({
            "tout": _r(r["outdoor"]), "store": [_r(x) for x in r["store"]],
            "tk": [[_r(x) for x in t] for t in r["tk"]], "qh": [_r(x) for x in r["draw_lpm"]],
            "tq": [{"chg": _r(q["chg"]), "dis": _r(q["dis"]), "loss": _r(q["loss"]),
                    "chgLim": q["chg_lim"], "disLim": q["dis_lim"]} for q in r["tq"]],
            "hp": [{"on": h["on"], "def": h["defrost"], "q": _r(h["q"]), "qh": _r(h["heating_q"]), "p": _r(h["p"]), "cop": _r(h["cop"]), "eff": _r(h["eff"], 4), "fuel": _r(h["fuel"]),
                    "starts": h["starts"], "lim": h["limited"], "Tsup": _r(h["supply_c"])} for h in r["hp"]],
            "tp": [{"fl": _r(t["flow"]), "td": _r(t["temp"]), "tgt": t["target"]} for t in r["taps"]],
            "sh": [{"q": _r(c["heat_kw"]), "d": _r(c["asked_kw"]), "T": _r(c["flow_c"])} for c in r["circuits"]],
            "qsh": _r(r["space_heat_kw"]), "qdw": _r(r["hot_water_kw"]),
            "pp": [_r(x) for x in r["pump_kw_each"]],
            "pw": _r(r["pump_kw"]), "sb": _r(r["standby_kw"]), "q": _r(r["heat_kw"]), "p": _r(r["elec_kw"]), "fk": _r(r["fuel_kw"]),
            "eel": _r(r["elec_kwh"], 6), "fuel": _r(r["fuel_kwh"], 6), "qb": _r(r["boiler_heat_kwh"], 6), "qc": _r(r["heat_kwh"], 6), "vt": _r(r["tap_l"], 4),
            "ed": _r(r["tap_kwh"], 6), "starts": r["starts"]})
    s = res.summary
    summary = {"eel": s.electricity_kwh, "eelPump": s.pumps_kwh, "eelSb": s.standby_kwh, "fuel": s.fuel_kwh, "qb": s.boiler_heat_kwh, "gasKwh": s.gas_kwh, "gasCost": s.gas_cost, "gasCo2": s.gas_co2_kg, "qc": s.heat_kwh, "sh": s.space_heat_kwh, "shd": s.space_heat_demand_kwh, "spf": s.spf,
               "vol": s.tap_water_l, "ed": s.tap_heat_kwh, "starts": s.starts, "loss": s.standing_loss_kwh,
               "limChg": s.charge_limited_min, "limDis": s.discharge_limited_tap_min, "runH": s.running_hours,
               "minDel": s.min_delivery_c, "luke": s.lukewarm_tap_min, "toutMin": s.outdoor_min_c,
               "toutMax": s.outdoor_max_c, "topMin": s.top_min_c, "topMax": s.top_max_c}
    m = res.model
    return {"engine": "python", "n": {"hps": len(m.hps), "tanks": len(m.tanks), "taps": len(m.taps), "circs": len(m.circs)},
            "sum": summary, "tr": tr}


def handle(payload: dict) -> dict:
    """Validate a request, run the day, return the browser-shaped result.  Raises BadRequest for bad input."""
    drawing, climate, sp, dem, extra = _validate(payload)
    model = build_model(drawing)
    if not model.ok:
        raise BadRequest("cannot simulate: " + model.why)
    return to_browser(simulate(model, climate, sp, dem, extra))
