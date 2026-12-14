"""The drawings in examples/ are valid app files: the Open button reads them and the command line runs the water ones."""
import glob
import json
import math
import os
import re
import tempfile
import unittest

from hvacdesign.cli import load_drawing
from hvacdesign.drawing_file import MEDIUM_NAMES, RATING_NAMES
from hvacdesign.model import build_model
from hvacdesign.sim import simulate

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = sorted(glob.glob(os.path.join(HERE, "examples", "*.json")))


class Examples(unittest.TestCase):
    def test_there_are_examples(self):
        self.assertGreaterEqual(len(FILES), 2)

    def test_each_file_has_the_saved_shape(self):
        for path in FILES:
            with self.subTest(file=os.path.basename(path)):
                d = load_drawing(path)
                self.assertEqual(d["v"], 2)
                ids = [u["id"] for u in d["units"]]
                self.assertEqual(len(ids), len(set(ids)), "unit ids repeat")
                for u in d["units"]:
                    self.assertTrue(all(math.isfinite(u[k]) for k in ("x", "y")))
                pipe_ids = [p["id"] for p in d["pipes"]]
                self.assertEqual(len(pipe_ids), len(set(pipe_ids)), "pipe ids repeat")
                for p in d["pipes"]:
                    self.assertIn(p["a"]["u"], ids)
                    self.assertIn(p["b"]["u"], ids)

    def test_the_water_example_runs_in_python(self):
        d = load_drawing(os.path.join(HERE, "examples", "starter.json"))
        r = simulate(build_model(d), "winter")
        self.assertAlmostEqual(r.summary.electricity_kwh, 6.28, places=2)

    def test_electric_drawing_is_refused_with_a_clear_message(self):
        d = load_drawing(os.path.join(HERE, "examples", "pv-battery.json"))
        m = build_model(d)
        self.assertFalse(m.ok)
        self.assertIn("heat pump", m.why)

    def test_files_use_readable_names(self):
        for path in FILES:
            with self.subTest(file=os.path.basename(path)):
                with open(path, encoding="utf-8") as f:
                    raw = json.load(f)
                self.assertEqual((raw["format"], raw["version"]), ("hvac-design-drawing", 3))
                for u in raw["units"]:
                    for k in u["ratings"]:
                        self.assertGreater(len(k), 6, f"{k!r} is not a readable name")
                for p in raw["pipes"]:
                    self.assertIn(p["medium"], MEDIUM_NAMES.values())

    def test_python_names_match_the_browser_table(self):
        js = open(os.path.join(HERE, "app", "js", "dialogs.js"), encoding="utf-8").read()
        body = re.search(r"const FILE_RATING=\{(.*?)\};", js, re.S).group(1)
        browser = dict(re.findall(r"(\w+):'([a-z0-9_]+)'", body))
        for short, readable in RATING_NAMES.items():
            self.assertEqual(browser.get(short), readable, short)
        medium = re.search(r"const FILE_MEDIUM=\{(.*?)\};", js).group(1)
        self.assertEqual(dict(re.findall(r"(\w):'(\w+)'", medium)), MEDIUM_NAMES)

    def test_an_older_file_with_short_keys_still_loads(self):
        new = load_drawing(os.path.join(HERE, "examples", "starter.json"))
        self.assertEqual(new["units"][0]["s"], {"cap": 3.5})
        with tempfile.TemporaryDirectory() as tmp:
            old_path = os.path.join(tmp, "old.json")
            with open(old_path, "w", encoding="utf-8") as f:
                json.dump(new, f)
            old = load_drawing(old_path)
        self.assertEqual(old, new)


if __name__ == "__main__":
    unittest.main()
