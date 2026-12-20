"""Generate app/js/physics.js from hvacdesign/physics.json (the single copy of the physics data).

The page is published to GitHub Pages from app/ with no build step, so the
generated file is checked in. Run this after editing hvacdesign/physics.json:

    python3 tools/generate_physics.py

Use --check to fail (exit 1) when app/js/physics.js is out of date.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPEC_PATH = ROOT / "hvacdesign" / "physics.json"
OUT_PATH = ROOT / "app" / "js" / "physics.js"

HEADER = """/* Generated from hvacdesign/physics.json by tools/generate_physics.py. Do not edit by hand.
   Edit the JSON file, run the generator, and commit both. See docs/physics.md. */
"""


def load_spec(path=SPEC_PATH):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def render(spec) -> str:
    body = json.dumps(spec, ensure_ascii=False, indent=2)
    return HEADER + "const LV_PHYSICS = " + body + ";\n"


def main(argv=None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    text = render(load_spec())
    if "--check" in args:
        current = OUT_PATH.read_text(encoding="utf-8") if OUT_PATH.exists() else ""
        if current != text:
            print("app/js/physics.js is out of date; run: python3 tools/generate_physics.py", file=sys.stderr)
            return 1
        return 0
    OUT_PATH.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
