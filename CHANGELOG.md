# Changelog

Each release is a git tag (`v0.1.0`, ...) with notes on the GitHub Releases page.

## Unreleased

- Return flows: every starter with a water, brine or refrigerant loop now draws the return as well as the supply, from the tank, radiators, pool or ground loop back to the heat source. Simulate shows the return moving, and the ground or collector side of a heat pump too. Results are unchanged.
- Fix: nozzles named "out" or "in" point the right way on heat pumps, chillers, radiators, exchangers and recovery units; some starters were piped to the wrong nozzle.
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
