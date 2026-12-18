"""Read a drawing file saved by the app (version 3, readable names) into the short-key form the engine uses.

The browser owns the full table (`FILE_RATING` in app/js/dialogs.js). Here only the ratings the water simulation reads are
listed; any other rating passes through under its readable name and is ignored. tests/test_examples.py keeps both in step.
"""
from __future__ import annotations

RATING_NAMES = {
    "cap": "heat_output_kw_at_7c",
    "sb": "standby_power_w",
    "pw": "electric_power_kw",
    "sbp": "pump_standby_power_w",
    "kwh": "storage_capacity_kwh",
    "loss": "standing_loss_kwh_per_24h",
    "chg": "max_charge_power_kw",
    "dis": "max_discharge_power_kw",
    "hys": "hysteresis_k",
    "sensor": "sensor_height_percent",
    "kind": "draw_off_profile",
    "ua": "building_heat_loss_kw_per_k",
    "room": "room_setpoint_c",
    "fmax": "flow_temp_at_design_outdoor_c",
    "fmin": "flow_temp_when_mild_c",
}
MEDIUM_NAMES = {"w": "water", "p": "ac_power", "d": "dc_power"}

_SHORT = {v: k for k, v in RATING_NAMES.items()}
_MEDIUM = {v: k for k, v in MEDIUM_NAMES.items()}


def is_file_format(d) -> bool:
    return isinstance(d, dict) and "version" in d


def from_file(d: dict) -> dict:
    """Version 3 file -> the drawing dict the model reads (`v`, `units`, `pipes`, short rating keys)."""
    if d.get("version", 0) > 3:
        raise ValueError("this drawing comes from a newer version of HVAC Design")
    units, pipes = d.get("units"), d.get("pipes")
    if not isinstance(units, list) or not isinstance(pipes, list):
        raise ValueError("not a drawing (needs 'units' and 'pipes')")
    out_units = []
    for u in units:
        if not isinstance(u, dict):
            continue
        ratings = u.get("ratings") if isinstance(u.get("ratings"), dict) else {}
        c = {"id": u.get("id"), "type": u.get("type"), "name": u.get("name"), "x": u.get("x"), "y": u.get("y"),
             "rot": u.get("rotation_deg", 0), "mir": 1 if u.get("mirrored") else 0,
             "s": {_SHORT.get(k, k): v for k, v in ratings.items()}}
        for src, dst in (("width", "w"), ("height", "h")):
            if u.get(src):
                c[dst] = u[src]
        out_units.append(c)
    out_pipes = []
    for p in pipes:
        if isinstance(p, dict) and isinstance(p.get("from"), dict) and isinstance(p.get("to"), dict):
            out_pipes.append({"id": p.get("id"), "a": {"u": p["from"].get("unit"), "p": p["from"].get("port")},
                              "b": {"u": p["to"].get("unit"), "p": p["to"].get("port")},
                              "f": _MEDIUM.get(p.get("medium"), p.get("medium"))})
    return {"v": 2, "name": d.get("name", ""), "units": out_units, "pipes": out_pipes,
            "uid": d.get("next_unit_number", 1), "pid": d.get("next_pipe_number", 1)}
