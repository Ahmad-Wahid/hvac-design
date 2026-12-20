# HVAC Design

Draw an **air-source heat pump hot-water system** as a clean schematic, and run it through a
whole day in the **Live demo**: outdoor temperature, compressor cycles, defrost, tank stratification and shower /
tap draw-offs, animated on the schematic and charted underneath. The run ends by itself at 24:00 with a summary.

**Try it: https://ahmad-wahid.github.io/hvac-design/** (runs entirely in your browser; the Python engine is used when you run `serve.py` locally).

- 4 parts: air-to-water heat pump, circulator pump, hot-water cylinder, hot-water tap
- **The Live demo simulates whatever is drawn**: every heat pump, cylinder, pump and tap takes part. The pipes decide which heat pump charges which cylinder and which tap draws from which. A second heat pump on the same cylinder works as a lag unit. Ratings (heat-pump kW, cylinder kWh, losses and limits, tap profile) are set per part in the Inspect panel. To make a new part type simulable, give its glyph a role in `roles_by_glyph` in `hvacdesign/physics.json` (then run `python3 tools/generate_physics.py`).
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
  js/live.js        24 h live simulation    js/physics.js  generated physics data (from hvacdesign/physics.json)
  js/panels.js      parts library + inspector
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
(two heat pumps on one cylinder, a return pump, two cylinders, charge/discharge limits, standby, extra draw-offs, ...).

```bash
python3 -m unittest discover -s tests -t .
```

The fixed data and physics coefficients live in one place, `hvacdesign/physics.json` (see `docs/physics.md` for why). Python reads it directly; `python3 tools/generate_physics.py` writes the same values to `app/js/physics.js`, which the page loads before `live.js`. To change a number, edit the JSON file, run the generator, and run the tests. Structural changes to the minute loop still need a mirrored edit in `app/js/live.js` and `hvacdesign/sim.py`, checked against `tests/golden.json`.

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
