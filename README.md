# HVAC Design

A source-available **HVAC** schematic editor and 24-hour simulator. Draw a system, wire its parts, and run it through a day
in **Simulate**, with heat and power animated on the schematic and charted underneath.
The run ends by itself at 24:00 with a summary.

**Try it: https://gridtherm.eu** (runs entirely in your browser; the Python engine is used when you run `serve.py` locally).

## The parts

The Parts library groups parts by what they do in a system: sources, storage, converters, distribution and loads.
Parts are joined by typed connections (pipes and wires); a connection never joins nozzles of different kinds, and only a
converter crosses between kinds. Buses join several parts at one point, so nothing has to be chained. Ratings of every part
are set in the Inspect panel. To make a new part type simulable, give its glyph a role in `LV_ROLE` in `app/js/live.js`.

## Simulate

Simulate runs whatever is drawn, every part taking part, minute by minute over 24 hours. Choose the conditions, play,
pause or drag the chart to scrub. Arrows on pipes, wires and nozzles follow the actual flow, every wire shows its power,
and charts and KPI tiles per part sit underneath. At 24:00 the run ends with a summary. Calm mode (Options) freezes all motion.

A heat source can be a heat pump or a gas / oil boiler. A boiler has a rated output and an efficiency that falls as the return
water gets hotter, and the results show fuel in kWh next to electricity. A gas grid connection joined to the gas inlet of a boiler,
CHP, gas genset or microturbine meters its gas and adds gas cost and CO2. When one cylinder has both a heat pump and a boiler, its Inspect panel sets the heating control: the first
source leads and the other helps (default), the cheapest heat wins (electricity price ÷ COP against gas price ÷ efficiency), or an
outdoor temperature decides which one runs.

Space heating: a radiator circuit or an underfloor loop piped to a heat pump or boiler (directly, or through a pump or heat bus)
heats a building. The building asks for its heat loss (kW per K) times the room set-point, less 3 K of free heat, minus the outdoor
temperature. The circuit's flow temperature follows a weather-compensation heat curve, a straight line from the flow temperature
at -3 °C outdoors to the one at 15 °C and warmer, so the heat pump works at the lowest flow temperature the day needs. A source
that is charging its cylinder serves hot water first; the heating circuit gets what is left, and the heating and hot-water charts
show how the output was shared. The Python engine runs the same heating.

Beyond heat pumps, boilers, cylinders, taps and the PV side, Simulate runs the part families too. Each family file says how
its parts run (`simParts`): heat sources (boilers, water and ground-source heat pumps, heat-network supply, CHP, solar
collectors), stores, radiators and other emitters, pumps, valves and exchangers on the water side; wind, generators, fuel
cells, electrolysers and EV posts on the electricity side. Chillers, their cooling loads and their dry coolers or towers,
and air systems (fans, recovery units, earth ducts, coils, duct heaters) run in their own day (`app/js/live-cool.js`).
Each of these parts gets a pill on the drawing with what it does that minute. Drawings with family parts always use the
browser engine.

### House or commercial building

Every drawing sits in a house or in a commercial building. Each starter opens in the one it fits best: small heat pumps, boilers,
solar and home ventilation in the house; chillers, VRF, air-handling units and other large plant in the commercial building. The
Building menu in the 3D view, or Options, moves a system to the other one. If it does not suit that building, the app says why and
asks before it switches, and a note stays on the drawing. The limits (`app/js/building.js`) are typical values for the two building
sizes, not a load calculation.

### Commercial systems

Choose **Options → Building type → Commercial building** to see these parts. Each has a starter.

- **VAV with reheat:** several zones on one air-handling unit, each with its own load and hours; minimum airflow, supply-air-temperature reset and duct static-pressure reset.
- **Outdoor-air system:** energy recovery wheel, and fresh air by people and floor area or by CO₂.
- **Room units:** 2-pipe and 4-pipe fan-coils, active and passive chilled beams, and VRF indoor units with a branch box for heat recovery.
- **Chilled-water plant:** primary-secondary or variable-primary pumping, chiller staging, cooling-tower fan staging and condenser-water reset.
- **Exhaust:** kitchen hood with make-up air, general exhaust with heat recovery, stair pressurization and smoke extract. The last two are **sizing only**, not a life-safety design.
- **Building automation:** occupied hours, night setback, optimum start and a demand limit that sheds HVAC power near the peak (short peaks can still pass it).

The room and plant models are simple minute-by-minute models for comparing options. They do not replace a load calculation or a code check.

## The editor

- 3D model (top-bar switch, or the 3D button on phones): every part at its real size in mm, pipes routed in 3D, clash check, size labels, iso/front/side/top cameras. Site placement (the default) puts each part where it really goes in and around a house: or a commercial building: outdoor units outside beside the plant room (on the flat roof of a commercial building), PV on the south roof slope, meter boxes on the front wall, plant in the plant room, taps and radiators in the rooms, ground loops underground; each part's Location can be changed in Inspect. Wall-mounted parts (inverters, batteries, buses, switchboards, radiators, split units…) hang flush on a wall at their mounting height. Parts are drawn as detailed models of the real equipment. Drag a part (Alt+drag or E/Q for height) and it keeps its new place; moving it out of its area, such as an outdoor heat pump into the house, shows an orange frame and a warning. A Building menu picks a house (pitched roof, living room, kitchen, bedroom, bathroom, hall) or a commercial building (flat roof, roof plant, offices). A Pipes menu chooses runs inside the walls (drawn see-through) or exposed runs. Pipes and wires are routed so they never run along or touch each other; they pass over or under instead. The Show menu also changes the background colour (light, white, grey, sky blue, dark, black). R turns a selected part a quarter turn and F mirrors it; the part then keeps that way (wall-mounted parts only mirror). While the simulation plays, fans, recovery wheels and wind rotors turn whenever their part is running. Flow arrows (Show menu) animate the flow only in pipes and wires that carry flow in the running simulation, as on the schematic. Concept placement follows the schematic. Each heat store carries a state-of-charge gauge on its front that the simulation fills (the same stored-heat % as the dashboard; a cold store on a chilled-water loop shows its cold charge, full at 6 °C and empty at 12 °C, with the loop temperature). The Show menu can also show a performance readout. three.js and three-mesh-bvh load from a CDN as ES modules the first time the view opens (the import map in `app/index.html` names the versions).
- Click two nozzles to connect; right-angle routing that goes around parts and gives every pipe and wire a line of its own, a jump wherever two of them cross without being joined, undo/redo, autosave.
- Save and open: the Save and Open buttons in the top bar (or <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>O</kbd>, or drop a file on the page) write and read a `.json` drawing with readable names (`storage_capacity_kwh`, `standing_loss_kwh_per_24h`, `medium: "water"`). Files from before this format (short keys such as `kwh`) still open. On a phone they sit in the **Starter system** menu. Opening is one undo step, and anything the app does not know is skipped and counted. `examples/` has files to try.
- Ratings in Inspect: rated capacity, COP, pump head and efficiency, fan air state, coil leaving air and water ΔT. Leave a field empty for its default.
- Results (rail button): a steady-state calculation from the ratings and the outdoor air. It gives coil loads, water flow, pump shaft power and plant power (load ÷ COP), shows them under Computed in Inspect, and downloads as CSV.
- Parts and Inspect panels can be hidden (top bar / rail buttons, or `\`) to see the whole schematic.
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
  js/core.js        model, quick routing, history
  js/route2d.js     schematic router: a line of its own for every pipe
  js/view2d.js      schematic view
  js/live.js        24 h live simulation
  js/building.js    house or commercial building: what fits, the warning and the switch
  js/live-com.js    commercial zones, air systems and plant control in the simulation
  js/panels.js      parts library (grouped by role) + inspector
  js/dialogs.js     options, guide, starter popup
  js/main.js        start-up, welcome, shortcuts
```

## Python engine

The simulation also exists as a Python package, `hvacdesign/` (standard library only, Python 3.9+),
so the same 24 h day can be run from scripts, notebooks or the command line without the browser. Parts of the model are browser-only for now.

```bash
python3 -m hvacdesign                              # the built-in starter system
python3 -m hvacdesign examples/starter.json --climate cold --setpoint 50
python3 -m hvacdesign my-drawing.json --csv day.csv    # a drawing saved from the app, minute-by-minute table
python3 -m hvacdesign --json                       # day summary as JSON
```

```python
from hvacdesign import build_model, simulate, starter

drawing = starter()                                   # or json.load(open("my-drawing.json"))
result = simulate(build_model(drawing), climate="winter", setpoint=55)
print(result.summary)
```

A drawing is the JSON the editor keeps: `units` (`id`, `type`, `s` ratings) and `pipes` (`a.u`, `b.u`). The engine is a
port of `app/js/live.js` and is checked against it: `tests/golden.json` holds the browser's results for a set of drawings.

```bash
python3 -m unittest discover -s tests -t .
```

If you change the physics in `app/js/live.js`, port the change to `hvacdesign/sim.py` and regenerate `tests/golden.json`.

### The app uses it

When the app is served by `serve.py`, the simulation asks the Python engine for the day (`POST /api/simulate`, answered
by `hvacdesign/api.py`) every time it starts or something changes, and the dock label says **Python engine**. If the page
is opened without `serve.py`, the endpoint is missing, or the server errors, the page calculates the day with its own
JavaScript copy (`liveSim` in `app/js/live.js`) and the label says **browser engine**. Options → "Calculate the day in
the Python engine" turns the server call off. The two engines give the same results (`tests/`).

## License

HVAC Design is source-available under the [Functional Source License, Version 1.1, MIT Future License](LICENSE) (FSL-1.1-MIT).

- **You can** use it, study it, modify it and share it, including inside your own company, for teaching and for research.
- **You can't** use it to offer a competing commercial product or service.
- **After two years**, each version becomes plain MIT, with no restrictions.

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

- [New systems](https://github.com/Ahmad-Wahid/hvac-design/labels/new-system): space heating, boiler, ground-source, solar thermal, cooling, ventilation, and more parts and control strategies.
- [Simulation](https://github.com/Ahmad-Wahid/hvac-design/labels/simulation): longer periods, real weather, custom demand, manufacturer data.
- [Results](https://github.com/Ahmad-Wahid/hvac-design/labels/results) and [demo](https://github.com/Ahmad-Wahid/hvac-design/labels/demo): save and open files, exports, cost and CO2, run comparison, tutorial.
- New here? Start with a [good first issue](https://github.com/Ahmad-Wahid/hvac-design/labels/good%20first%20issue).

## Releases

Download the app as a zip from the [Releases page](https://github.com/Ahmad-Wahid/hvac-design/releases). To cut a new one, merge to `main`, then:

```bash
git tag v0.1.0 && git push origin v0.1.0
```

The Release workflow zips `app/` and publishes it with auto-generated notes.
