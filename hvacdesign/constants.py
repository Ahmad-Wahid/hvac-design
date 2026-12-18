"""Fixed data of the simulation: ratings defaults, climates, tap outlets and the daily draw-off schedule."""
from __future__ import annotations

# Ratings a part can carry. A part that has none of its own uses these.
#   cap   heat pump heating output at 7 C air, kW
#   kwh   storage capacity above mains temperature at the 47 K nominal swing (55 / 8 C), kWh
#   loss  storage standing loss, kWh per 24 h at 55 C store / 18 C room
#   chg / dis  maximum charge / discharge power of a storage, kW (0 = no limit)
#   hys   control hysteresis, K (heat pumps start this far below the set-point)
#   sensor  control sensor height, % of the storage
#   sb / sbp  standby power of a heat pump / a circulator pump, W
#   bcap  boiler rated output, kW
#   beff  boiler efficiency at 30 C return water, %
#   ctl   storage heating control when a heat pump and a boiler share it: 'backup', 'cost' or 'temp'
#   swt   outdoor changeover temperature of the 'temp' strategy, C
#   pbuy / pcheap / chfrom / chto  grid buy price, cheaper price, and the hours it applies (a heat pump's electricity price)
#   gasp  gas grid price per kWh
#   gasco2  gas grid CO2 emission, kg per kWh
#   pw    circulator pump electric power while running, kW
#   kind  tap kind: 'basin' or 'shower'
#   ua    heating circuit: building heat loss, kW per K (room set-point minus outdoor temperature)
#   room  heating circuit: room set-point, C
#   fmax  heating circuit: flow temperature at the design outdoor temperature HC_DESIGN, C
#   fmin  heating circuit: flow temperature at HC_MILD outdoor and warmer, C (the heat curve is a line between them)
DEFAULTS = {"cap": 3.5, "kwh": 16.4, "loss": 1.6, "chg": 0, "dis": 0, "hys": 7, "sensor": 30,
            "sb": 10, "sbp": 1, "kind": "basin", "pw": 0.05, "bcap": 12, "beff": 98, "gasp": 0.10, "gasco2": 0.20,
            "ctl": "backup", "swt": 0, "pbuy": 0.30, "pcheap": 0.12, "chfrom": 23, "chto": 7,
            "ua": 0.15, "room": 21, "fmax": 55, "fmin": 25}
# a part type that brings its own defaults (the browser's simParts)
TYPE_DEFAULTS = {"underfloor-heating-loop": {"fmax": 35}}

HC_DESIGN = -3         # outdoor temperature the heat curve's fmax belongs to, C
HC_MILD = 15           # outdoor temperature at and above which the flow temperature is fmin, C
HC_GAIN = 3            # free heat (sun, people): the building heats against the set-point less this, K

CPW = 4.186 / 3600     # kWh per litre per K
NOM_DT = 47            # nominal storage swing, K
LOSS_DT = 37           # 55 C store against 18 C room, K
LAYERS = 12            # stratification layers per storage
T_AMB = 18.0           # room temperature around the storage, C

CLIMATES = {
    "cold":   {"name": "Cold winter -4 C", "mean": -4, "amp": 4,   "mains": 6},
    "winter": {"name": "Winter 3 C",       "mean": 3,  "amp": 4.5, "mains": 8},
    "mild":   {"name": "Mild 10 C",        "mean": 10, "amp": 5,   "mains": 11},
    "summer": {"name": "Summer 23 C",      "mean": 23, "amp": 6,   "mains": 16},
}

OUTLETS = [
    {"kind": "basin",  "name": "Kitchen / basin", "flow": 5, "T": 45},
    {"kind": "shower", "name": "Shower",          "flow": 9, "T": 40},
]

# (start minute, duration min, outlet index). Each tap replays the schedule of its kind,
# staggered by 11 minutes for every extra tap of that kind.
DRAWS = [(400, 6, 1), (415, 6, 1), (435, 2, 0), (450, 3, 0), (730, 5, 0), (780, 1, 0),
         (1075, 6, 0), (1110, 7, 1), (1140, 8, 0), (1215, 6, 1), (1260, 3, 0), (1330, 2, 0)]

# unit type (as saved by the editor) -> role in the simulation
ROLES = {
    "air-to-water-heat-pump": "src", "ashp": "src", "gas-oil-boiler": "src", "boiler": "src",
    "gas-grid-connection": "gasgrid", "gasgrid": "gasgrid",
    "grid-connection": "grid", "grid": "grid",
    "hot-water-cylinder": "store", "tank": "store",
    "circulator-pump": "mover", "pump": "mover",
    "hot-water-tap": "sink", "dhw": "sink",
    "heat-bus": "hbus", "hbus": "hbus",
    "radiator-heating-circuit": "hcirc", "underfloor-heating-loop": "hcirc",
}
PASS = ("mover", "hbus")      # water flows through these on its way between a source, a store and a load
