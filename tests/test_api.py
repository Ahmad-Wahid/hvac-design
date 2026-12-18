"""The JSON interface that serve.py exposes to the page."""
import json
import unittest

from hvacdesign import starter
from hvacdesign.api import BadRequest, handle


def req(**params):
    return {"drawing": starter(), "params": params}


class Api(unittest.TestCase):
    def test_shape_the_page_needs(self):
        d = handle(req())
        self.assertEqual(d["engine"], "python")
        self.assertEqual(d["n"], {"hps": 1, "tanks": 1, "taps": 2, "circs": 0})
        self.assertEqual(len(d["tr"]), 1440)
        r = d["tr"][700]
        self.assertEqual(sorted(r), sorted(["tout", "store", "tk", "qh", "tq", "hp", "tp", "pp", "pw", "sb", "q", "p",
                                           "eel", "qc", "vt", "ed", "starts", "fk", "fuel", "qb", "sh", "qsh", "qdw"]))
        self.assertEqual(len(r["tk"]), 1)
        self.assertEqual(len(r["tk"][0]), 12)
        self.assertEqual(sorted(r["hp"][0]), sorted(["on", "def", "q", "qh", "p", "cop", "eff", "fuel", "starts", "lim", "Tsup"]))
        self.assertEqual(sorted(d["sum"]), sorted(["eel", "eelPump", "eelSb", "fuel", "qb", "gasKwh", "gasCost", "gasCo2", "qc", "sh", "shd", "spf", "vol", "ed", "starts", "loss",
                                                  "limChg", "limDis", "runH", "minDel", "luke", "toutMin", "toutMax",
                                                  "topMin", "topMax"]))
        json.dumps(d, allow_nan=False)                        # valid JSON for the browser

    def test_heating_circuit_reaches_the_page(self):
        from tests.cases import HEATED
        d = handle({"drawing": HEATED, "params": {"climate": "cold"}})
        r = d["tr"][700]
        self.assertEqual(len(r["sh"]), 1)
        self.assertEqual(sorted(r["sh"][0]), ["T", "d", "q"])
        self.assertGreater(d["sum"]["sh"], 0)
        self.assertGreaterEqual(d["sum"]["shd"], d["sum"]["sh"])
        self.assertAlmostEqual(r["qsh"], r["sh"][0]["q"], places=4)

    def test_params_reach_the_engine(self):
        base = handle(req())["sum"]["eel"]
        self.assertGreater(handle(req(climate="cold"))["sum"]["eel"], base)
        self.assertGreater(handle(req(extra=[{"tap": "t2", "s": 100, "d": 20}]))["sum"]["vol"], 375)

    def test_bad_requests_are_refused(self):
        for bad in (None, {}, {"drawing": []}, {"drawing": {"units": [], "pipes": []}},
                    req(climate="mars"), req(sp="hot"), req(sp=500), req(dem=0), req(extra=[{"tap": "t1"}]),
                    req(extra=[{"tap": "t1", "s": 5000, "d": 5}]),
                    {"drawing": {"units": [{"id": "a"}, {"id": "a"}], "pipes": []}},
                    {"drawing": {"units": [{"id": "a"}], "pipes": [{"a": {}, "b": {}}]}},
                    {"drawing": {"units": [{"id": str(i)} for i in range(101)], "pipes": []}}):
            with self.subTest(bad=str(bad)[:60]), self.assertRaises(BadRequest):
                handle(bad)


if __name__ == "__main__":
    unittest.main()
