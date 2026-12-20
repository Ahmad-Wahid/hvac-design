"""Fixed data of the live demo, loaded from physics.json (the single copy shared with the browser).

physics.json holds the rating defaults, climates, tap outlets, the daily draw-off
schedule, the unit-type to role map, and every physics coefficient and threshold
under the "physics" key. The browser reads the same values from app/js/physics.js,
generated from physics.json by tools/generate_physics.py. See docs/physics.md.

Rating keys (defaults for a part that carries none of its own):
  cap   heat pump heating output at 7 C air, kW
  kwh   storage capacity above mains temperature at the 47 K nominal swing (55 / 8 C), kWh
  loss  storage standing loss, kWh per 24 h at 55 C store / 18 C room
  chg / dis  maximum charge / discharge power of a storage, kW (0 = no limit)
  hys   control hysteresis, K (heat pumps start this far below the set-point)
  sensor  control sensor height, % of the storage
  sb / sbp  standby power of a heat pump / a circulator pump, W
  pw    circulator pump electric power while running, kW
  kind  tap kind: 'basin' or 'shower'
"""
from __future__ import annotations

import json
from pathlib import Path

SPEC = json.loads(Path(__file__).with_name("physics.json").read_text(encoding="utf-8"))

DEFAULTS = SPEC["defaults"]

CP_KJ = SPEC["water_cp_kj_per_litre_k"]   # kJ per litre per K
CPW = CP_KJ / 3600                        # kWh per litre per K
NOM_DT = SPEC["nominal_dt_k"]             # nominal storage swing, K
LOSS_DT = SPEC["loss_dt_k"]               # 55 C store against 18 C room, K
LAYERS = SPEC["layers"]                   # stratification layers per storage
T_AMB = float(SPEC["ambient_c"])          # room temperature around the storage, C

CLIMATES = {key: {"name": c["name"], "mean": c["mean_c"], "amp": c["amp_c"], "mains": c["mains_c"]}
            for key, c in SPEC["climates"].items()}

OUTLETS = [{"kind": o["kind"], "name": o["name"], "flow": o["flow_lpm"], "T": o["target_c"],
            "color": o["color"]} for o in SPEC["outlets"]]

# (start minute, duration min, outlet index). Each tap replays the schedule of its kind,
# staggered by PHYSICS["taps"]["stagger_min"] minutes for every extra tap of that kind.
DRAWS = [tuple(row) for row in SPEC["draws"]]

# unit type (as saved by the editor) -> role in the simulation
ROLES = SPEC["roles_by_type"]

# physics coefficients and thresholds (see docs/physics.md)
PHYSICS = SPEC["physics"]
