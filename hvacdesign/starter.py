"""The built-in starter system: heat pump, charge pump, 300 L cylinder, kitchen tap and shower."""
from __future__ import annotations


def starter() -> dict:
    return {
        "name": "Heat-pump hot-water loop",
        "units": [
            {"id": "hp", "type": "air-to-water-heat-pump", "name": "Air-to-water heat pump", "s": {"cap": 3.5}},
            {"id": "pump", "type": "circulator-pump", "name": "Charge pump", "s": {}},
            {"id": "tank", "type": "hot-water-cylinder", "name": "Hot-water cylinder",
             "s": {"kwh": 16.4, "loss": 1.6, "chg": 0, "dis": 0}},
            {"id": "t1", "type": "hot-water-tap", "name": "Kitchen tap", "s": {"kind": "basin"}},
            {"id": "t2", "type": "hot-water-tap", "name": "Shower", "s": {"kind": "shower"}},
        ],
        "pipes": [
            {"id": "p1", "a": {"u": "hp"}, "b": {"u": "pump"}},
            {"id": "p2", "a": {"u": "pump"}, "b": {"u": "tank"}},
            {"id": "p3", "a": {"u": "tank"}, "b": {"u": "t1"}},
            {"id": "p4", "a": {"u": "tank"}, "b": {"u": "t2"}},
        ],
    }
