"""One copy of the physics data: hvacdesign/physics.json feeds both engines (docs/physics.md)."""
import json
import os
import subprocess
import sys
import unittest

from hvacdesign import constants

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
with open(os.path.join(ROOT, "hvacdesign", "physics.json"), encoding="utf-8") as f:
    SPEC = json.load(f)


class PhysicsSpec(unittest.TestCase):
    def test_generated_javascript_matches_the_spec(self):
        with open(os.path.join(ROOT, "app", "js", "physics.js"), encoding="utf-8") as f:
            text = f.read()
        payload = text.split("const LV_PHYSICS = ", 1)[1].rstrip()
        self.assertTrue(payload.endswith(";"))
        self.assertEqual(json.loads(payload[:-1]), SPEC)

    def test_generator_check_passes(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "generate_physics.py"), "--check"],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_python_constants_come_from_the_spec(self):
        self.assertEqual(constants.DEFAULTS, SPEC["defaults"])
        self.assertEqual(constants.CPW, SPEC["water_cp_kj_per_litre_k"] / 3600)
        self.assertEqual(constants.NOM_DT, SPEC["nominal_dt_k"])
        self.assertEqual(constants.LOSS_DT, SPEC["loss_dt_k"])
        self.assertEqual(constants.LAYERS, SPEC["layers"])
        self.assertEqual(constants.T_AMB, float(SPEC["ambient_c"]))
        self.assertEqual(constants.PHYSICS, SPEC["physics"])
        self.assertEqual(constants.ROLES, SPEC["roles_by_type"])
        self.assertEqual([tuple(d) for d in SPEC["draws"]], constants.DRAWS)
        for key, c in SPEC["climates"].items():
            self.assertEqual(constants.CLIMATES[key],
                             {"name": c["name"], "mean": c["mean_c"], "amp": c["amp_c"], "mains": c["mains_c"]})
        for outlet, spec_outlet in zip(constants.OUTLETS, SPEC["outlets"]):
            self.assertEqual(outlet["flow"], spec_outlet["flow_lpm"])
            self.assertEqual(outlet["T"], spec_outlet["target_c"])
            self.assertEqual(outlet["color"], spec_outlet["color"])


if __name__ == "__main__":
    unittest.main()
