# HVAC Design

An open-source schematic editor and day simulator for **HVAC and building energy systems**. Draw the parts of a system,
wire them, and run the whole thing through a 24-hour day in the **Live demo**: heat sources, storage, converters,
distribution and loads, with the heat and the electricity both animated on the schematic and charted underneath.
The run ends by itself at 24:00 with a summary.

Where it is going: generic HVAC systems (heating, hot water, cooling, ventilation) combined with **energy management**
(PV, batteries, the grid, a house that decides when to store and when to sell, and later control strategies and automation).
What is in today is a heat-pump hot-water system and a PV, battery and grid system, which you can also wire together.

**Try it: https://gridtherm.eu** (runs entirely in your browser; the Python engine is used when you run `serve.py` locally).

## The parts

The Parts library groups parts by what they do in a system, thermal and electrical together.

| Group | Parts |
| --- | --- |
| Sources | air-to-water heat pump, solar PV array, grid connection |
| Storage | hot-water cylinder, battery |
| Converters | inverter (DC to AC), rectifier (AC to DC) |
| Distribution | circulator pump, heat bus, AC bus, DC bus |
| Loads and draw-off | hot-water tap, house (building load) |

Three kinds of connection: **hot water** pipes (red), **AC** wires (blue) and **DC** wires (orange, dotted). A connection
never joins nozzles of different kinds; only a converter joins DC to AC. The buses are busbars with many nozzles that join
several parts at one point, so nothing has to be chained. Ratings of every part are set in the Inspect panel.
To make a new part type simulable, give its glyph a role in `LV_ROLE` in `js/live.js`.

## The Live demo

The demo simulates whatever is drawn, every part taking part. Choose the climate, set-point and demand, play, pause or
drag the chart to scrub. Starters: "Heat-pump hot-water loop" and "PV, battery with load" (PV, battery, inverter and rectifier joined on a DC bus, a house and the grid). The heat-pump and solar starters are separate drawings; wire a heat pump's power inlet
to an output of the house to put it on the solar system's network.

- **Arrows follow the flow.** Arrows on pipes, wires and nozzles show which way water or power goes. In the demo the actual
  flow decides: the grid wire turns toward the house while it imports and toward the grid while it exports, the battery's arrows
  turn with charging and discharging, a hot-water pipe follows the water. Without the demo the nozzles decide (a source
  pushes, a load pulls, parts that go both ways show a double arrow).
- Moving parts move: the charge pump's impeller and the heat pump's outdoor fan turn while they run. Calm mode (Options) freezes all motion.
  Rotors are drawn by `lvRotor()` in `js/live.js`, so a wind turbine or fan coil is one registry entry.

### Heat side (hot water)

- The pipes decide which heat pump charges which cylinder and which tap draws from which. A second heat pump on the same cylinder works as a lag unit.
- Heat pump (kW, standby W), circulator pump (W, standby W), cylinder (see below), tap profile. Outdoor temperature, compressor cycles, defrost, tank stratification and shower and tap draw-offs. Daily COP is a whole-system figure.
- Cylinder ratings: capacity in kWh, standing loss in kWh per 24 h, maximum charge and discharge power in kW (0 = no limit), hysteresis and control-sensor height. The capacity fixes the water volume and the stored-heat %, the charge limit throttles the heat pumps, the discharge limit cuts tap flow.
- Electricity is for the whole system: each heat pump's compressor (and defrost) plus every circulator pump, plus standby power.
- Any storage can show a gauge (tick it in the Inspect panel; off by default): a bar that rises and falls, with kWh and %. `lvStore()` in `js/live.js` defines it for thermal storage; the battery has the same option.

### Electricity side (energy management)

Everything wired together is one network, simulated minute by minute.

- **Converters**: the inverter takes DC (PV, battery) to AC, the rectifier takes AC to DC to charge a battery. Each has a rated power and an efficiency, and passes nothing above its rating.
- **The house is the hub**: three inputs on the left, three outputs on the right, one top, one bottom. Its load is "Building use" (kWh a day, morning and evening peak) plus the electricity of every wired heat pump and pump. **The house decides** what happens to a PV surplus: charge the battery first and then sell, sell first, or never sell. It shows live whether it sells to or buys from the grid.
- **Battery**: capacity, **separate max charge and discharge power**, **minimum and maximum charge (SOC)**, **initial charge** at 00:00 and an optional **charge gauge**. It loses 3 % each way on top of the converters. PV on the same DC side charges it directly; otherwise it charges through a rectifier from PV power the house does not use. It discharges only through an inverter.
- **Grid connection** has capacities: an import capacity (what the site can draw, default 10 kW) and an export limit (what it can feed in, default 3 kW). Beyond them, use is unserved and PV is lost; with no grid connection both are 0.
- **Prices**: the grid has a buy price (import), a sell price (export) and an optional cheaper buy price between two hours (it can cross midnight; equal hours means no cheap period). Any currency; the summary adds the cost of grid import, the income from export and the net cost of the day.
- **Charge from the grid** (Inspect, battery): tick it and set a price limit. While the current buy price is at or below that limit, the battery charges through its rectifier from the grid (up to the rectifier rating and the grid import capacity left after the house's use) and holds its charge instead of serving the load; at other times it behaves as before. The summary shows how much of the import went to the battery and what it cost. It needs a rectifier and a grid connection, and it does not check whether the stored energy later earns more than it cost: set the prices to what your tariff is.
- Every wire shows its power in kW, animated. A converter's wires carry its own throughput; elsewhere a wire carries the net power of everything beyond it. The summary gives converter losses, generation, self-consumption, self-sufficiency, grid import and export, and how much of the heat pump's electricity came from PV and battery.
- A drawing with no heat pump but a powered network runs an electricity-only demo (solar and use, battery charge, grid flow). The logic is `livePv()` in `js/live.js`; it reads the heat-pump day, whichever engine calculated it (the Python engine knows only the water system and is sent no wires). A drawing with a heat bus runs on the browser engine.

## The editor

- Click two nozzles to connect; right-angle routing, crossing hops, undo/redo, autosave.
- Save and open: the Save and Open buttons in the top bar (or <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>O</kbd>, or drop a file on the page) write and read a `.json` drawing with readable names (`storage_capacity_kwh`, `standing_loss_kwh_per_24h`, `medium: "water"`). Files from before this format (short keys such as `kwh`) still open. On a phone they sit in the **Starter system** menu. Opening is one undo step, and anything the app does not know is skipped and counted. `examples/` has files to try.
- Parts and Inspect panels can be hidden (top bar / rail buttons, or `\`) to see the whole schematic.
- Air chart: heat-pump output and COP against outdoor air temperature.
- Responsive: desktop, tablet and phone (portrait and landscape). Below 900 px the Parts and Inspect panels become drawers over the canvas; on phones the tools move to a bottom bar, popups become sheets and the live dock stacks its charts above the tiles (fold it with the arrow). Touch: pinch to zoom, drag to pan, tap two nozzles to connect, long-press a part for its menu.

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
  js/templates.js   the starter systems
  js/core.js        model, routing, history
  js/view2d.js      schematic view
  js/live.js        24 h live simulation (hot water and electricity)
  js/panels.js      parts library (grouped by role) + inspector
  js/dialogs.js     options, air chart, guide, starter popup
  js/main.js        start-up, welcome, shortcuts
```

## Python engine

The hot-water part of the live-demo simulation also exists as a Python package, `hvacdesign/` (standard library only, Python 3.9+),
so the same 24 h day can be run from scripts, notebooks or the command line without the browser. The electricity side (PV, battery, converters, grid, house) is browser-only for now.

```bash
python3 -m hvacdesign                              # the built-in starter system
python3 -m hvacdesign examples/starter.json --climate cold --setpoint 50
python3 -m hvacdesign my-drawing.json --csv day.csv    # a drawing saved from the app, minute-by-minute table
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

- [New systems](https://github.com/Ahmad-Wahid/hvac-design/labels/new-system): space heating, boiler, ground-source, solar thermal, cooling, ventilation (a first PV, battery and grid system is in), and more parts for the energy side such as heat-pump-to-PV control, EV charging, thermal storage tariffs.
- [Simulation](https://github.com/Ahmad-Wahid/hvac-design/labels/simulation): longer periods, real weather, custom demand, manufacturer data.
- [Results](https://github.com/Ahmad-Wahid/hvac-design/labels/results) and [demo](https://github.com/Ahmad-Wahid/hvac-design/labels/demo): save and open files, exports, cost and CO2, run comparison, tutorial.
- New here? Start with a [good first issue](https://github.com/Ahmad-Wahid/hvac-design/labels/good%20first%20issue).
