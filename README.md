# HVAC Design

Draw an **air-source heat pump hot-water system** as a clean schematic, and run it through a
whole day in the **Live demo**: outdoor temperature, compressor cycles, defrost, tank stratification and shower /
tap draw-offs, animated on the schematic and charted underneath. The run ends by itself at 24:00 with a summary.

- 4 parts: air-to-water heat pump, circulator pump, hot-water cylinder, hot-water tap
- **The Live demo simulates whatever is drawn**: every heat pump, cylinder, pump and tap takes part. The pipes decide which heat pump charges which cylinder and which tap draws from which. A second heat pump on the same cylinder works as a lag unit. Ratings (heat-pump kW, cylinder litres, tap profile) are set per part in the Inspect panel. To make a new part type simulable, give its glyph a role in `LV_ROLE` in `js/live.js`.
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

## History

The project started as a much wider tool. That version — 150 parts, 13 starter systems, floor plan, connection
checks, duty cases, steady-state results, psychrometric chart, 3D model, and figure export — is kept in git:

```bash
git checkout full-v1        # browse the full feature set
git diff full-v1 main --stat   # what was removed
```
