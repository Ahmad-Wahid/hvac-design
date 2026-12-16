# Contributing to HVAC Design

Fork the repository and create a feature branch from upstream `main`. Keep the
pull request focused on one change and open it against `main`. The upstream
`main` branch is protected: submit changes through a pull request for the
repository owner to review. Use the bug or
feature form to explain the problem and link the issue in your pull request.
See the [Code of Conduct](CODE_OF_CONDUCT.md) for community expectations.

## License

By submitting a contribution you agree that it is licensed under the project's
[FSL-1.1-MIT license](LICENSE).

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
   and handle it in both `liveModel()` and `liveSim()` in
   [the browser simulator](app/js/live.js).
   Port physics changes to [the Python simulator](hvacdesign/sim.py).
3. Add a representative drawing to [the test cases](tests/cases.py) when
   simulation behavior changes, then regenerate the golden data below.


## Regenerate the browser golden data

Run these commands from the repository root with Python 3 and Node.js.
The generator runs the browser's JavaScript simulator on the drawings in
`tests/cases.py` without opening the app.

```sh
python3 -c 'import json; from tests.cases import CASES; print(json.dumps(CASES))' |
  node tests/generate_golden.cjs > tests/golden.json.new &&
  mv tests/golden.json.new tests/golden.json
python3 -m unittest tests.test_matches_browser -v
```

Review the resulting [golden data](tests/golden.json) diff before committing.
