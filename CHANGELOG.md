# Changelog

Each release is a git tag (`v0.1.0`, ...) with notes on the GitHub Releases page.

## Unreleased

- Return flows: every starter with a water, brine or refrigerant loop now draws the return as well as the supply, from the tank, radiators, pool or ground loop back to the heat source. Simulate shows the return moving, and the ground or collector side of a heat pump too. The results of these loops are unchanged.
- Room-air return: the "Chilled-water plant with dry cooler" and "Dehumidifying air handler" starters bring the room's air back through a damper to a mixing box. An Air mixing box with a room return on its ra nozzle now mixes in the simulation, the Results and the psychrometric chart: new rating Outdoor air (20 % by default). These two starters need less cooling than before, so their chillers are 20 kW instead of 45 kW. Without a room return a mixing box still passes outdoor air only.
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
- 3D model view of the system, with realistic parts, wall routing and live gauges.
