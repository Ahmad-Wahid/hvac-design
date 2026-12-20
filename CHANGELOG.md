# Changelog

Each release is a git tag (`v0.1.0`, ...) with notes on the GitHub Releases page.

## Unreleased

- Fix: a radiator piped to a tap cylinder no longer stops the simulation from drawing; the warning now counts the radiators in one line.

- Hot water and heating no longer share a tank: a radiator piped to a tap cylinder gets no heat and Simulate warns to add a buffer tank. New starter with a hot-water cylinder and a heating buffer on one heat pump.
- 3D model view of the system, with realistic parts, wall routing and live gauges.
