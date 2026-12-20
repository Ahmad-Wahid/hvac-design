# One physics, two engines

Decision note for issue #22. Before this change, `app/js/live.js` and
`hvacdesign/sim.py` each held a copy of the same 24 h model: default ratings,
climates, tap outlets, the draw-off schedule, the heat-pump performance curve,
the defrost and control thresholds, and the tank layer constants. The tests in
`tests/` kept the two copies equal, but changing one number meant editing it in
two places and hoping nothing was missed.

## Options considered

Python only would keep one implementation in `hvacdesign/` and delete the
JavaScript copy. The page then cannot calculate the day on its own. On GitHub
Pages there is no server behind the page, so the day would have to run through
Pyodide in the browser or wait for a server that static hosting does not
provide. That adds a large WebAssembly download and a slow first run to a page
that currently works offline from `file://`, and it ties the editor, which is
plain JavaScript, to a Python runtime just to replay a day.

JavaScript only would keep one implementation in `app/js/live.js` and delete
the Python copy. The page keeps working exactly as it does now, including on
GitHub Pages. The cost is the Python package documented in the README: the
command line (`python3 -m hvacdesign`), notebook and script use, and the
`POST /api/simulate` endpoint behind `serve.py` would all lose their engine.
That is a breaking change for people who run the day without a browser.

A shared spec that generates one side keeps both runtimes and removes the
duplication where it is easiest to drift. Every number that defines the physics
lives once in `hvacdesign/physics.json`. Python loads that file directly. A
small standard-library script, `tools/generate_physics.py`, writes the same
data as `app/js/physics.js`, a plain script the page loads before `live.js`.
No build step is added for users or for GitHub Pages: the generated file is
checked in, and Pages keeps publishing the static `app/` directory as before.

## Decision

Use the shared spec. `hvacdesign/physics.json` is now the single copy of the
fixed data and of every physics coefficient and threshold: rating defaults,
climates, outlets, the daily draw-off schedule, glyph and unit-type roles,
water heat capacity, layer count, the outdoor-temperature curve, the
heat-pump capacity and COP formulas, defrost rules, control hysteresis steps,
tank sub-steps and mixing passes, and the lukewarm-water threshold. Both
engines read their values from it, so a change to any of those numbers is one
edit to the JSON file plus a regeneration of the JavaScript copy.

To change the physics:

1. Edit `hvacdesign/physics.json`.
2. Run `python3 tools/generate_physics.py`.
3. Run `python3 -m unittest discover -s tests -t .`

A test in `tests/test_physics_spec.py` fails if `app/js/physics.js` is out of
date, so a forgotten regeneration does not slip through.

## What is still duplicated

The minute loop and the graph routing still exist in both languages, because
there is no common runtime to run one copy in both places. Their numbers now
come from the spec, but the loop order itself is still mirrored in
`liveSim()`/`simulate()` and in `liveModel()`/`build_model()`. Removing that
last duplication is planned as smaller follow-up work rather than one large
change: first a Node script that regenerates `tests/golden.json` from
`live.js` without a browser, then an evaluation of generating the Python
minute loop from the JavaScript one (or the reverse). Until then, structural
changes still need a mirrored edit on both sides, and the golden tests remain
the check that the copies agree.

## GitHub Pages

The published site is unchanged in kind: `app/` is served as static files,
`physics.js` is a normal script tag with no fetch and no module loading, and
the page still calculates the day in the browser when no engine answers. The
site works with no server, as before.
