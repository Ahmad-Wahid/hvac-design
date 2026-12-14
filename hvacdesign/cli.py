"""Command line: python3 -m hvacdesign [drawing.json] [options]"""
from __future__ import annotations

import argparse
import csv
import dataclasses
import json
import sys

from .constants import CLIMATES
from .drawing_file import from_file, is_file_format
from .model import build_model
from .sim import simulate
from .starter import starter


def load_drawing(path: str | None) -> dict:
    """A drawing saved by the editor (JSON with `units` and `pipes`), or the built-in starter system."""
    if not path:
        return starter()
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    if isinstance(d, dict) and "data" in d and "units" not in d:      # an autosave / backup wrapper
        d = d["data"]
    if is_file_format(d):                                              # saved by the app, readable names
        try:
            d = from_file(d)
        except ValueError as e:
            raise SystemExit(f"{path}: {e}")
    if not isinstance(d, dict) or "units" not in d or "pipes" not in d:
        raise SystemExit(f"{path}: not a drawing (needs 'units' and 'pipes')")
    return d


def report(res) -> str:
    m, s = res.model, res.summary
    L = [f"{len(m.hps)} heat pump(s) {sum(h.cap for h in m.hps):.1f} kW rated | "
         f"{len(m.tanks)} cylinder(s) {sum(t.kwh for t in m.tanks):.1f} kWh | {len(m.taps)} tap(s)",
         f"climate: {CLIMATES[res.climate]['name']} | set-point {res.setpoint:g} C", ""]
    for i, t in enumerate(m.tanks):
        lo = min(res.stored(k, i)[2] for k in range(1440))
        hi = max(res.stored(k, i)[2] for k in range(1440))
        L.append(f"cylinder {t.id}: {t.kwh:.1f} kWh (~{t.vol:.0f} L), stored heat {lo:.0f}-{hi:.0f} %")
    L += ["",
          f"electricity        {s.electricity_kwh:6.2f} kWh   (pumps {s.pumps_kwh:.2f}, standby {s.standby_kwh:.2f})",
          f"heat delivered     {s.heat_kwh:6.2f} kWh",
          f"COP over the day  {s.spf:6.2f}",
          f"tap water          {s.tap_water_l:6.0f} L     ({s.tap_heat_kwh:.1f} kWh of heat)",
          f"compressor starts  {s.starts:6d}",
          f"running            {s.running_hours:6.2f} h",
          f"standing loss      {s.standing_loss_kwh:6.2f} kWh",
          f"outdoor air        {s.outdoor_min_c:.1f} to {s.outdoor_max_c:.1f} C",
          f"cylinder top       {s.top_min_c:.1f} to {s.top_max_c:.1f} C"]
    if s.min_delivery_c is not None:
        L.append(f"lowest tap temp    {s.min_delivery_c:6.1f} C")
    if s.lukewarm_tap_min:
        L.append(f"WARNING: taps ran lukewarm for {s.lukewarm_tap_min} tap-minutes")
    if s.charge_limited_min:
        L.append(f"WARNING: a charge limit held the heat pumps back for {s.charge_limited_min} min")
    if s.discharge_limited_tap_min:
        L.append(f"WARNING: a discharge limit cut tap flow for {s.discharge_limited_tap_min} tap-minutes")
    return "\n".join(L)


def write_csv(res, path: str) -> None:
    m = res.model
    head = ["minute", "outdoor_c", "heat_kw", "electric_kw", "draw_lpm"]
    for t in m.tanks:
        head += [f"{t.id}_top_c", f"{t.id}_bottom_c", f"{t.id}_stored_pct"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(head)
        for r in res.trace:
            row = [r["minute"], round(r["outdoor"], 3), round(r["heat_kw"], 4), round(r["elec_kw"], 4),
                   round(sum(r["draw_lpm"]), 3)]
            for i, t in enumerate(m.tanks):
                row += [round(r["tk"][i][-1], 2), round(r["tk"][i][0], 2), round(res.stored(r["minute"], i)[2], 2)]
            w.writerow(row)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="hvacdesign", description="Run the 24 h heat-pump hot-water simulation.")
    ap.add_argument("drawing", nargs="?", help="drawing JSON saved by the editor (default: the built-in starter system)")
    ap.add_argument("--climate", choices=sorted(CLIMATES), default="winter")
    ap.add_argument("--setpoint", type=float, default=55.0, help="cylinder set-point, C (default 55)")
    ap.add_argument("--demand", type=float, default=1.0, help="draw-off duration multiplier (default 1.0)")
    ap.add_argument("--json", action="store_true", help="print the day summary as JSON")
    ap.add_argument("--csv", metavar="FILE", help="write the minute-by-minute day to a CSV file")
    a = ap.parse_args(argv)
    model = build_model(load_drawing(a.drawing))
    if not model.ok:
        print("Cannot simulate: " + model.why, file=sys.stderr)
        return 2
    res = simulate(model, a.climate, a.setpoint, a.demand)
    if a.csv:
        write_csv(res, a.csv)
    print(json.dumps(dataclasses.asdict(res.summary), indent=2) if a.json else report(res))
    return 0
