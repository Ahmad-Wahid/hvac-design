# Changelog

Each release is a git tag (`v0.1.0`, ...) with notes on the GitHub Releases page.

## Unreleased

- 3D: connected parts now stand close together. The plant room orders its floor parts by their connections, and wall parts, air splitters and roof plant take the free place nearest to what they serve. Over all starters, ducts are 13 % shorter, pipes 27 % and wires 24 %.
- 3D: a fresh-air intake sits on the wall beside the unit it feeds, also after you move that unit.
- 3D: slimmer lines. Air ducts are 250 mm across (was 384), water and refrigerant pipes 40 mm (was 60), wires 16 mm (was 24).
- Commercial kitchen starter: the general exhaust unit and the make-up air unit stand on the plant-room floor instead of hanging under the ceiling.
- 3D: a part added to a drawing no longer lands inside a part that was moved by hand.
- 3D: wires and pipes to a part under the ceiling, such as a VAV box, run in the walls and come out just below it. They no longer rise out of the floor in the middle of a room.

## v0.1.2 (2026-12-23)

- Splitters and combiners: new parts under Distribution that split one line into many or join many into one, for air (3 or 4 ways), water (3 or 6 ways) and refrigerant (3 or 4 ways).
- Starters: every nozzle now has one pipe, duct or wire. Lines that serve several parts go through a splitter, a combiner or an AC bus. The simulation results stay the same.
- 3D: air splitters hang under the plant-room ceiling, water and refrigerant ones on the wall. Wires leave an AC bus at the top, and the bus hangs higher on the wall.
- The AC, DC and heat bus are drawn thicker in the schematic.
- 3D: ducts and pipes no longer run along the floor. They go up beside their part, run under the ceiling or inside a wall, and come down beside the next part; only short links between neighbouring parts in the plant room stay low. Branches on the same nozzle share one riser. A few parts moved in three starters to make room.

## v0.1.1 (2026-12-23)

- Commercial systems (#117 to #122): 20 new parts and six starters, in the library only when the building type is Commercial. Every part can be placed, wired and simulated, has its own 3D model and has its ratings in Inspect.
  - Zones and VAV (#117): a Commercial zone with its own area, people, loads, hours and set-points, and VAV boxes with hot-water or electric reheat and a minimum airflow. The commercial air-handling unit can reset its supply-air temperature and its duct static pressure.
  - Dedicated outdoor-air system (#118): energy recovery wheel, and fresh air from people plus floor area (ASHRAE 62.1 style) or cut back by CO₂.
  - Room units (#119): 2-pipe and 4-pipe fan-coils, active and passive chilled beams, ducted VRF indoor units, and a refrigerant branch box that moves heat from rooms that cool to rooms that heat.
  - Chilled-water plant (#120): hydraulic decoupler for primary-secondary loops, variable-primary pumping, chiller staging, a cooling tower with staged or variable-speed fan cells, and condenser-water reset.
  - Exhaust and smoke (#121): kitchen hood, kitchen exhaust fan, make-up air unit and general exhaust with heat recovery. The stair pressurization and smoke-extract fans are sizing only: a first airflow and power, not a life-safety design.
  - Building automation (#122): occupied hours, night setback, optimum start, and a demand limit that sheds HVAC power at the peak.
  - Simulate adds tiles and charts for zone temperature, CO₂, zone airflow, HVAC power, stages and condenser water, a Commercial building part in the day summary, and columns in the CSV export.
- Starters: every starter that heats, cools or ventilates rooms now serves the open office, the reception and the meeting room, each with its own named radiator, panel, beam, indoor unit or zone. The total load of the older starters stays the same, shared over the rooms. "Split cooling, two rooms" is now "Split cooling, three rooms".
- Fix: several heating circuits on one heat source each could take its full output. They now share what it can give in proportion to what they ask for (browser and Python engine).
- Fix: with several zones on one fan, each zone's badge showed the whole airflow; it now shows the zone's share.
- Schematic: every pipe and wire now has a line of its own, also when several start at the same nozzle: they share only a short stub in front of it, and a dot marks where they part. Pipes go around parts instead of through them and, where there is room, keep 10 units apart. While you drag a part its pipes follow on a quick path; all of them are laid out again when you let go. Fit and the preview on the welcome page include pipes that run outside the parts.
- Starters: in the primary-secondary plant the grid wires leave from two sides of the grid connection, and in the commercial air-handling unit the exhaust-air outlet no longer sits behind the chiller.
- 3D: a kitchen. A drawing with a kitchen hood, a zone named Kitchen or a part whose Room is set to Kitchen gets a separate kitchen in the back corner beside the plant room. The kitchen starter has a kitchen zone with its hood in it. A smoke-extract fan now stands on the roof unless you choose another place; in the starter it draws from the kitchen.
- 3D: pipes have one size for each kind in every drawing: air ducts 384 mm, water and refrigerant pipes 60 mm, wires 24 mm across. Before, a duct's size followed the airflow, so it ranged from 140 to 384 mm in the starters. In five starters some parts moved to make room for the ducts.
- Schematic: every place where two pipes or wires cross without being joined now shows a jump (a small arch). Before, a crossing got one only when the level pipe was drawn after the upright one, about one in four in the starters. The moving flow of the simulation follows the jumps, and the flow arrows keep clear of them.
- Faster 3D view (#135 to #141): dragging or nudging a part moves only that part and the pipes joined to it, and the whole model is built once when you let go. Show-menu boxes and selecting a part no longer rebuild anything. Parts share their geometry and pipes are drawn as instances, so there are fewer draw calls. Shadows are gone from the 3D view: they were only for looks. three.js goes from r128 to r188, loaded as ES modules, with three-mesh-bvh for picking. Pipe routes are worked out about ten times faster, with the same result, so the pause after each edit in 3D is gone.
- 3D: new Show-menu option: Performance (build time, frame time, draw calls, triangles, meshes). Clicking a pipe selects it. Clicking a part without dragging it no longer fixes its position.
- Return flows: every starter with a water, brine or refrigerant loop now draws the return as well as the supply, from the tank, radiators, pool or ground loop back to the heat source. Simulate shows the return moving, and the ground or collector side of a heat pump too. The results of these loops are unchanged.
- Room-air return: the "Chilled-water plant with dry cooler" and "Dehumidifying air handler" starters bring the room's air back through a damper to a mixing box. An Air mixing box with a room return on its ra nozzle now mixes in the simulation, the Results and the psychrometric chart: new rating Outdoor air (20 % by default). These two starters need less cooling than before, so their chillers are 20 kW instead of 45 kW. Without a room return a mixing box still passes outdoor air only.
- Every starter that uses electricity now has a grid connection, wired to each electric part: heat pumps, pumps, chillers, dry coolers, fans, duct heaters, split and VRF outdoor units, server racks and the server-room air handler. The grid import now shows what the whole system draws. Only the Solar-to-hydrogen island stays off the grid. The commercial starter's chilled return pump and the CHP starter's pump are wired too.
- New power nozzles, so these parts can be wired in any drawing: water-loop, water-to-water and CO₂ heat pumps, split and VRF outdoor units, air-cooled, absorption and adsorption chillers, dry coolers and cooling towers, fans, duct heaters, immersion heaters, server racks, the server-room air handler, and inverter-driven and submersible pumps. A split system's indoor units get their fan power from the outdoor unit.
- Fix: wires to a chiller or an air-handling unit showed no power while simulating.
- Fix: a pump that feeds radiators was charged its standby power while running, in the grid import and the export file.
- 3D: parts of the living space are placed by room instead of side by side next to the plant room. A part whose name says its room (Reception, Meeting room, Office 2) goes there; other radiators, indoor units, chilled beams, zones and grilles are shared out over the open office, the reception and the meeting room. Radiators sit under windows, indoor units on the inner walls clear of the doors, zones and beams in the middle of the room. New Room setting in Inspect. Save and open now keep the 3D placement (location, room, position and size). Duct heaters, humidifiers and fuel cells now stand in the plant room.
- 3D: zoom buttons as in the schematic (−, the zoom in %, +). Click the % to fit the model in the view. The + and − keys now zoom the 3D view when it is open; before, they zoomed the hidden schematic.
- 3D: doors between rooms are 2.1 m high with a frame, a door leaf and a handle, and the wall closes above them. Before, the opening went up to the ceiling.
- Pumps on return flows: seven starters had a water loop with no pump (radiators fed from a buffer vessel, the solar-assisted heat pump's heating side, and the chilled water of the dehumidifying and commercial air handlers). Each now has a pump on its return, so every closed water loop in the starters has a pump. The pump electricity counts in the day.
- Fix: in drawings with an air-handling unit or a heat-recovery unit, a chart with a dashed line stopped the charts after it from drawing.
- Fix: opening a saved drawing no longer drops pipes between chilled water or glycol nozzles and a pump, tank or fitting.
- Fix: nozzles named "out" or "in" point the right way on heat pumps, chillers, radiators, exchangers, recovery units and the fuel cell; some starters were piped to the wrong nozzle.
- Commercial air-handling unit (#116): mixing box with dry-bulb or enthalpy free-cooling changeover, filter bank, heating and cooling coils, supply and return fans and an optional heat wheel in one part, with section pressure drops, coil loads, a badge, a chart and a starter. New Building type option (House or Commercial) in Options; the unit is in the library only for a commercial building. The starter has four zones: two in the open office, one in the reception and one in the meeting room. A grid connection powers the unit's fans and the chiller; a chiller and the unit now have a power inlet, and the grid import counts what they draw. An Exhaust-air outlet part takes the unit's exhaust to the roof. In 3D the Fresh-air intake is a louvre fixed flat on the outside of the plant-room wall nearest to the part it feeds and the exhaust outlet stands on the roof, instead of both being inside the plant room.
- Psychrometric chart with state points: automatic points along the air path (fans, coils, heaters, mixing boxes, room), points on an air pipe (Inspect, + State point) and chart-only points; an editable table with processes, chart range, value table, SVG/PNG download at a set width, and optional labels and process tint on the air pipes (#95).
- 3D building: rooms (reception, meeting room, open office, plant room) with fixed walls and doors that always show (pipes and wires run inside them, over or under doors and windows, or below the floor), framed windows on three sides, an entrance door under a canopy, plant-room louvres, a plinth, a paved apron and the underground box for buried parts.
- 3D model: the house is gone; every system sits in the commercial building (flat roof, 4 m storeys, plant on the roof). The Building selector is removed.
- Hot water and heating no longer share a tank: a radiator piped to a tap cylinder gets no heat and Simulate warns to add a buffer tank. New starter with a hot-water cylinder and a heating buffer on one heat pump.
- Several days: choose 1 day, 7 days, 30 days or a year in Simulate. Weather changes day by day; the summary adds period totals and a daily table, with a chart that zooms and scrolls (#12). Browser engine only.
- Psychrometric chart of the running air system, humidity charts, and a heat recovery ventilator with a starter (#11).
- Chilled-water buffer tank, supply and return temperature chart, chiller electricity and COP chart, and a starter (#10).
- Split and VRF cooling: outdoor and indoor units with an EER that falls as the air warms, a room load, and charts and summary for cooling, electricity and COP (#9).
- Solar hot-water starter: collector heat in the summary, with the heat-pump running time it saved (#7).
- Ground-source hot-water starter to compare with the air-source loop in the same climate (#6).
- Fix: a radiator piped to a tap cylinder no longer stops the simulation from drawing; the warning now counts the radiators in one line.
- One heat source can now charge several tanks. It serves the hot-water cylinder first, then the heating buffer, and the stored-heat gauge of a heating-only tank counts heat above 22 °C.
- The heat-network and solar-assisted heat-pump starters now call their heating-only tank a "Buffer vessel" instead of "Hot-water cylinder".

## v0.1.0 (2026-12-19)

- 3D model view of the system, with realistic parts, wall routing and live gauges.
