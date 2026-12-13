# HVAC Design

Draw an **air-source heat pump hot-water system** as a clean schematic, and run it through a
whole day in the **Live demo**: outdoor temperature, compressor cycles, defrost, tank stratification and shower /
tap draw-offs, animated on the schematic and charted underneath. The run ends by itself at 24:00 with a summary.

**Try it: https://ahmad-wahid.github.io/hvac-design/** (runs entirely in your browser; the Python engine is used when you run `serve.py` locally).

- 13 parts: air-to-water heat pump, circulator pump, heat bus, hot-water cylinder, hot-water tap, and the electrical parts solar PV array, battery, DC bus, AC bus, inverter, rectifier, grid connection, house (building load). The three buses (heat, AC, DC) are busbars with many nozzles that join several parts at one point; they have no rating and are not in the starters. The Parts library groups them by role: sources, storage, converters, distribution, loads
- **The Live demo simulates whatever is drawn**: every heat pump, cylinder, pump and tap takes part. The pipes decide which heat pump charges which cylinder and which tap draws from which. A second heat pump on the same cylinder works as a lag unit. Ratings (heat-pump kW, cylinder kWh, losses and limits, tap profile) are set per part in the Inspect panel. To make a new part type simulable, give its glyph a role in `LV_ROLE` in `js/live.js`.
- **Electricity networks** (Electricity category). Electrical parts have electricity nozzles drawn as dashed wires: **DC** (orange: PV and battery) and **AC** (blue: house, grid, heat pump and pump power inlets). A wire never joins nozzles of different kinds or to a hot-water nozzle, and the water routing ignores wires. The **DC bus** is a busbar with many DC nozzles: PV, battery, inverter and rectifier all wire to it, so none sits in series with another. Only a **converter** joins DC to AC: the **inverter** (DC to AC) takes PV and battery power to the house, the **rectifier** (AC to DC) charges a battery from the house. Each has a rated power and an efficiency (Inspect), and passes nothing above its rating. Everything wired together is one network, simulated minute by minute.
  - **The house is the hub**: it has many nozzles (three inputs on the left, three outputs on the right, one top, one bottom). It decides what happens to a PV surplus (Inspect): charge the battery first and then sell, sell first, or never sell. Its load is "Building use", kWh a day, with a morning and an evening peak, plus the electricity of every wired heat pump and circulator pump.
  - **Battery** (Inspect): capacity, a **separate max charge power and max discharge power**, a **minimum and a maximum charge (SOC)**, an **initial charge** at 00:00, and an optional **charge gauge** (bar, %, kWh and the limits) like the thermal storage has. It loses 3 % each way, on top of the converters. PV on the same DC side charges it directly; otherwise it is charged through a rectifier from PV power that the house does not use. It discharges only through an inverter.
  - **Grid connection** has capacities (Inspect): an import capacity (what the site can draw, default 10 kW) and an export limit (what it can feed in, default 3 kW). Beyond them, use is left unserved and PV is lost; with no grid connection both are 0.
- **Starters**: "Heat-pump hot-water loop", "Solar PV with battery and grid" (DC bus) and "Solar PV, AC-coupled battery" (PV with its own inverter; the battery with its own inverter and rectifier). The heat-pump and solar starters are separate drawings. A drawing with no heat pump but a powered network runs an electricity-only Live demo (solar and use, battery charge, grid flow). Wire a heat pump's power inlet (AC) to an output of the house to have it join the network. The house shows live whether it is selling to or buying from the grid.
- **Arrows follow the flow.** The arrows on pipes, wires and at nozzles show which way water or power goes. In the Live demo the actual flow decides: the grid wire's arrows turn toward the house while it imports and toward the grid while it exports, the battery's arrows turn with charging and discharging, and a hot-water pipe's arrows follow the water. Without the demo, the nozzles decide: a source pushes, a load pulls, and parts that go both ways (house, grid, battery, buses) show a double arrow. A nozzle with no wire shows no arrow if it can go either way.
- **Electricity flow**: in the Live demo every wire shows the power on it (kW, animated, reversing with the direction of flow). A converter's wires carry its own throughput; elsewhere the flow on a wire is the net power of everything beyond it. The summary adds converter losses, generation, self-consumption, self-sufficiency, grid import and export, and how much of the heat pump's electricity came from PV and battery. The heat-pump day itself never changes. The logic is `livePv()` in `js/live.js`; it reads the heat-pump day, whichever engine calculated it (the Python engine knows only the water system and is sent no wires).
- Moving parts move: the charge pump's impeller and the heat pump's outdoor fan turn while they run, faster under load, and stop when they stop. Rotors are drawn by `lvRotor()` in `js/live.js`, so a wind turbine or fan coil is one registry entry. Calm mode (Options) freezes all motion.
- Any storage can show a stored-heat gauge (tick "Show stored-heat gauge" in the Inspect panel; off by default): a bar beside it that rises and falls, plus kWh and % (0 % = all water at mains temperature, 100 % = all of it at the set-point). `lvStore()` in `js/live.js` is the one place that defines it, so any future storage gets the same gauge.
- Electricity is for the whole system: each heat pump's compressor (and defrost) plus every circulator pump, which draws its own rated power (Inspect panel, default 50 W) while a heat pump in its circuit runs. Daily COP is therefore a whole-system figure.
- Responsive: desktop, tablet and phone (portrait and landscape). Below 900 px the Parts and Inspect panels become drawers over the canvas; on phones the tools move to a bottom bar, popups become sheets and the live dock stacks its charts above the tiles (fold it with the arrow to give the drawing the room). Touch: pinch to zoom, drag to pan, tap two nozzles to connect, long-press a part for its menu.
- Storage ratings (Inspect panel): capacity in kWh, standing loss in kWh per 24 h, and maximum charge and discharge power in kW (0 = no limit). All four are used by the simulation: the capacity fixes the water volume and the stored-heat %, the loss rate sets the standby losses, the charge limit throttles the heat pumps feeding the storage, and the discharge limit cuts tap flow when the storage cannot give that much power.
- Control ratings per storage: hysteresis (how far below the set-point the heat pumps start) and control-sensor height. Standby electricity (heat pump and circulator pump, in W) is drawn whenever they are not running, and is added to the day's electricity. The cylinder's standing loss runs all day, running or not.
- Click two nozzles to connect; right-angle routing, crossing hops, undo/redo, autosave
- Parts and Inspect panels can be hidden (top bar / rail buttons, or `\`) to see the whole schematic
- Air chart: heat-pump output and COP against outdoor air temperature

## Run it

```bash
python3 serve.py        # then open http://127.0.0.1:8766
```

No build step. The page loads the Inter / JetBrains Mono fonts from a CDN (it falls back to system fonts offline).

## Layout

```
app/
  index.html        app shell
  css/style.css     visual system
  js/catalog.js     parts, fluid, symbol drawing
  js/templates.js   the starter system
  js/core.js        model, routing, history
  js/view2d.js      schematic view
  js/live.js        24 h live simulation    js/panels.js   parts library + inspector
  js/dialogs.js     options, air chart, guide, starter popup
  js/main.js        start-up, welcome, shortcuts
```

## Python engine

The live-demo simulation also exists as a Python package, `hvacdesign/` (standard library only, Python 3.9+),
so the same 24 h day can be run from scripts, notebooks or the command line without the browser.

```bash
python3 -m hvacdesign                              # the built-in starter system
python3 -m hvacdesign examples/starter.json --climate cold --setpoint 50
python3 -m hvacdesign my-drawing.json --csv day.csv    # minute-by-minute table
python3 -m hvacdesign --json                       # day summary as JSON
```

```python
from hvacdesign import build_model, simulate, starter

drawing = starter()                                   # or json.load(open("my-drawing.json"))
drawing["units"][2]["s"].update(chg=2, hys=5)         # any rating of any part
result = simulate(build_model(drawing), climate="winter", setpoint=55)
print(result.summary.electricity_kwh, result.summary.starts)
print(result.stored(minute=700))                      # (kWh stored, rated kWh, % of rated)
```

A drawing is the JSON the editor keeps: `units` (`id`, `type`, `s` ratings) and `pipes` (`a.u`, `b.u`). The pipes
decide which heat pump charges which cylinder and which tap draws from which, as in the browser. The engine is a
port of `app/js/live.js` and is checked against it: `tests/golden.json` holds the browser's results for 15 drawings
(two heat pumps on one cylinder, a return pump, two cylinders, charge/discharge limits, standby, extra draw-offs, ...). The electricity networks are browser-only for now.

```bash
python3 -m unittest discover -s tests -t .
```

If you change the physics in `app/js/live.js`, port the change to `hvacdesign/sim.py` and regenerate `tests/golden.json`.

### The app uses it

When the app is served by `serve.py`, the live demo asks the Python engine for the day (`POST /api/simulate`, answered
by `hvacdesign/api.py`) every time it starts or something changes, and the dock label says **Python engine**. If the page
is opened without `serve.py`, the endpoint is missing, or the server errors, the page calculates the day with its own
JavaScript copy (`liveSim` in `app/js/live.js`) and the label says **browser engine**. Options → "Calculate the day in
the Python engine" turns the server call off. The two engines give the same results (`tests/`).

## License

[MIT](LICENSE). Use it, learn from it, change it, share it.

## Contributing

`main` is protected: changes go in through a pull request, never a direct push. The app is published to GitHub Pages
from `app/` every time `main` changes (`.github/workflows/pages.yml`).

```bash
git switch -c my-change
# edit, then
python3 -m unittest discover -s tests -t .
git push -u origin my-change     # and open a pull request
```

## Roadmap

The plan lives in the [issues](https://github.com/Ahmad-Wahid/hvac-design/issues). Pick one and say so in a comment.

- [New systems](https://github.com/Ahmad-Wahid/hvac-design/labels/new-system): space heating, boiler, ground-source, solar thermal, PV and battery, cooling, ventilation.
- [Simulation](https://github.com/Ahmad-Wahid/hvac-design/labels/simulation): longer periods, real weather, custom demand, manufacturer data.
- [Results](https://github.com/Ahmad-Wahid/hvac-design/labels/results) and [demo](https://github.com/Ahmad-Wahid/hvac-design/labels/demo): save and open files, exports, cost and CO2, run comparison, tutorial.
- New here? Start with a [good first issue](https://github.com/Ahmad-Wahid/hvac-design/labels/good%20first%20issue).
