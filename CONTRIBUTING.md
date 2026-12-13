# Contributing to HVAC Design

Fork the repository and create a feature branch from upstream `main`. Keep the
pull request focused on one change and open it against `main`. Use the bug or
feature form to explain the problem and link the issue in your pull request.
See the [Code of Conduct](CODE_OF_CONDUCT.md) for community expectations.

## Run and test the project

The Python engine and local server use the standard library. From the repository root:

```sh
python3 -m unittest discover -s tests -t . -v
python3 -m hvacdesign --json
python3 serve.py
```

The last command starts the app at <http://127.0.0.1:8766>. Open a starter
drawing, exercise the changed behavior, and stop the server with Ctrl+C.

## Add a part type

1. Add a part entry in [the catalog](app/js/catalog.js). Reuse a glyph if it has
   the right ports and appearance. For a new glyph, add its drawing, dimensions
   and ports to `GL`. Check that the part appears in the palette, can be placed,
   and connects at the expected ports.
2. If the part participates in the live simulation, map its glyph in `LV_ROLE`
   and implement any new model behavior in [the browser simulator](app/js/live.js).
   Port physics changes to [the Python simulator](hvacdesign/sim.py).
3. Add a representative drawing to [the test cases](tests/cases.py) when
   simulation behavior changes. Use the browser results to update
   [the golden data](tests/golden.json), then rerun the Python comparison tests.
