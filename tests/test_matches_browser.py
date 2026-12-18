"""The Python engine must reproduce the browser version (app/js/live.js).

tests/golden.json holds results of the browser simulation for the drawings in tests/cases.py.
Regenerate it by running the same cases through liveModel()/liveSim() in the browser.
"""
import json
import os
import unittest

from hvacdesign import build_model, simulate
from tests.cases import CASES

HERE = os.path.dirname(os.path.abspath(__file__))
GOLDEN = json.load(open(os.path.join(HERE, "golden.json")))
REL = 2e-4        # the browser records layer temperatures as 32-bit floats


def close(a, b, rel=REL, abs_=1e-9):
    if a is None or b is None:
        return a is b
    return abs(a - b) <= max(abs_, rel * max(abs(a), abs(b)))


class MatchesBrowser(unittest.TestCase):
    def test_cases(self):
        for name, c in CASES.items():
            with self.subTest(case=name):
                g = GOLDEN[name]
                m = build_model(c["drawing"])
                self.assertEqual(m.ok, g["ok"], name)
                if not m.ok:
                    continue
                p = dict(c["params"])
                r = simulate(m, climate=p.get("climate", "winter"), setpoint=p.get("sp", 55),
                             demand=p.get("dem", 1), extra=p.get("extra", ()))
                # model: who feeds what
                self.assertEqual([(h.id, h.tank, h.stage, h.pump_ids, h.ret is not None) for h in m.hps],
                                 [(h["id"], h["tank"], h["stage"], h["pumpIds"], h["ret"]) for h in g["model"]["hps"]])
                self.assertEqual([h.boiler for h in m.hps], [h["boiler"] for h in g["model"]["hps"]])
                self.assertEqual([(t.id, t.tank, t.rank) for t in m.taps],
                                 [(t["id"], t["tank"], t["rank"]) for t in g["model"]["taps"]])
                self.assertEqual([(c.id, c.srcs, c.pump_ids) for c in m.circs],
                                 [(c["id"], c["srcs"], c["pumpIds"]) for c in g["model"]["circs"]])
                for c, gc in zip(m.circs, g["model"]["circs"]):
                    for k in ("ua", "room", "fmax", "fmin"):
                        self.assertTrue(close(getattr(c, k), gc[k]), f"{name} circuit {k}")
                for t, gt in zip(m.tanks, g["model"]["tanks"]):
                    for k in ("vol", "UA", "hys", "sensor", "kwh"):
                        self.assertTrue(close(getattr(t, k), gt[k]), f"{name} tank {k}")
                # day totals
                for k, v in g["summary"].items():
                    got = getattr(r.summary, k)
                    self.assertTrue(close(got, v), f"{name}: {k} python={got} browser={v}")
                # minute samples
                for s in g["samples"]:
                    rec = r.trace[s["minute"]]
                    self.assertTrue(close(rec["outdoor"], s["outdoor"]), f"{name} outdoor @{s['minute']}")
                    self.assertTrue(close(rec["elec_kw"], s["elec_kw"]), f"{name} elec @{s['minute']}")
                    self.assertTrue(close(rec["heat_kw"], s["heat_kw"]), f"{name} heat @{s['minute']}")
                    self.assertTrue(close(rec["fuel_kw"], s["fuel_kw"]), f"{name} fuel @{s['minute']}")
                    for a, b in zip(rec["tk"], s["tk"]):
                        for x, y in zip(a, b):
                            self.assertTrue(close(x, y), f"{name} layer temp @{s['minute']}: {x} vs {y}")
                    self.assertTrue(close(rec["space_heat_kw"], s["space_heat_kw"]), f"{name} space heat @{s['minute']}")
                    self.assertTrue(close(rec["hot_water_kw"], s["hot_water_kw"]), f"{name} hot water @{s['minute']}")
                    for c, f, a in zip(rec["circuits"], s["flow_c"], s["asked_kw"]):
                        self.assertTrue(close(c["flow_c"], f) and close(c["asked_kw"], a), f"{name} circuit @{s['minute']}")
                    self.assertEqual([h["on"] for h in rec["hp"]], s["hp_on"], f"{name} on/off @{s['minute']}")
                    for t, f, T in zip(rec["taps"], s["tap_flow"], s["tap_temp"]):
                        self.assertTrue(close(t["flow"], f) and close(t["temp"], T), f"{name} tap @{s['minute']}")


class Basics(unittest.TestCase):
    def test_incomplete_drawings_are_reported(self):
        self.assertFalse(build_model({"units": [], "pipes": []}).ok)
        d = {"units": [{"id": "h", "type": "air-to-water-heat-pump"}, {"id": "t", "type": "hot-water-cylinder"}], "pipes": []}
        m = build_model(d)
        self.assertFalse(m.ok)
        with self.assertRaises(ValueError):
            simulate(m)


if __name__ == "__main__":
    unittest.main()
