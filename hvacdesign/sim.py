"""24 h minute-by-minute simulation of the heat-pump hot-water system (port of the browser's liveSim).

Every heat pump, storage, circulator pump and tap in the model takes part. The day is run twice and the
second pass is recorded, so the storages start the recorded day in their daily steady cycle.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from .constants import (CLIMATES, CP_KJ, CPW, DRAWS, LAYERS, OUTLETS, PHYSICS, T_AMB)
from .model import Model


def outdoor(hour: float, climate: dict) -> float:
    """Outdoor air temperature, C, at a given hour of the day."""
    o = PHYSICS["outdoor"]
    return (climate["mean"] + climate["amp"] * math.cos(2 * math.pi * (hour - o["peak_hour"]) / 24)
            + o["ripple_amp_c"] * math.sin(hour * o["ripple_rate"] + o["ripple_phase"]))


def hp_perf(t_out: float, t_water: float, cap_rated: float):
    """Heating output (kW) and COP of an air-to-water heat pump at outdoor and storage-water temperature."""
    p, a, w, c = PHYSICS["heat_pump"], PHYSICS["heat_pump"]["capacity_air"], PHYSICS["heat_pump"]["capacity_water"], PHYSICS["heat_pump"]["cop"]
    tc, te = t_water + p["condenser_approach_k"], t_out - p["evaporator_approach_k"]
    cap = (cap_rated * min(a["max_factor"], max(a["min_factor"], 1 + a["slope_per_c"] * (t_out - a["reference_c"])))
           * min(w["max_factor"], max(w["min_factor"], 1 - w["slope_per_c"] * (t_water - w["reference_c"]))))
    cop = min(c["max"], max(c["min"], c["factor"] * (tc + 273.15) / max(c["lift_floor_k"], tc - te)))
    return cap, cop


def _outlet(kind):
    return next((o for o in OUTLETS if o["kind"] == kind), OUTLETS[0])


def _round(x):          # JavaScript Math.round (halves go up), not Python's banker's rounding
    return math.floor(x + 0.5)


@dataclass
class Summary:
    electricity_kwh: float = 0.0       # total: compressors, defrost, pumps and standby
    pumps_kwh: float = 0.0
    standby_kwh: float = 0.0
    heat_kwh: float = 0.0              # heat delivered to the storages
    spf: float = 0.0                   # heat / electricity
    tap_water_l: float = 0.0
    tap_heat_kwh: float = 0.0
    starts: int = 0
    standing_loss_kwh: float = 0.0
    charge_limited_min: int = 0
    discharge_limited_tap_min: int = 0
    running_hours: float = 0.0         # heat-pump hours (each running heat pump counts)
    min_delivery_c: float | None = None
    lukewarm_tap_min: int = 0          # tap-minutes more than 3 K under the tap's target
    outdoor_min_c: float = 0.0
    outdoor_max_c: float = 0.0
    top_min_c: float = 0.0
    top_max_c: float = 0.0


@dataclass
class Result:
    model: Model
    climate: str
    setpoint: float
    mains: float
    summary: Summary
    trace: list = field(default_factory=list)      # one dict per minute

    def stored(self, minute: int, tank: int = 0):
        """(kWh stored above mains, rated kWh, percent of rated) for a storage at a minute of the day."""
        t = self.model.tanks[tank]
        k = CPW * t.vol / LAYERS
        kwh = max(0.0, sum(k * (x - self.mains) for x in self.trace[minute]["tk"][tank]))
        return kwh, t.kwh, kwh / t.kwh * 100


class _Tank:
    def __init__(self, t, i, hps):
        n = LAYERS
        self.m = t.vol / n
        self.UA = t.UA
        self.ci = min(n - 1, max(0, math.floor(n * t.sensor / 100)))
        self.hys = t.hys
        self.T = [float(PHYSICS["tank"]["initial_c"])] * n
        self.Tw = float(PHYSICS["tank"]["initial_c"])
        self.hps = [k for k, h in enumerate(hps) if h.tank == i]


class _Hp:
    __slots__ = ("on", "on_for", "off_for", "run_acc", "def_left")

    def __init__(self):
        self.on, self.on_for, self.off_for, self.run_acc, self.def_left = False, 0, 99, 0, 0


def simulate(model: Model, climate: str = "winter", setpoint: float = 55.0, demand: float = 1.0,
             extra=()) -> Result:
    """Run the day.  `extra` is a list of {'tap': id, 's': start minute, 'd': minutes} extra draw-offs."""
    if not model.ok:
        raise ValueError("cannot simulate: " + model.why)
    C = CLIMATES[climate]
    N, Tm, cp, Tamb = LAYERS, C["mains"], CPW, T_AMB
    CT, DF, TK = PHYSICS["control"], PHYSICS["defrost"], PHYSICS["tank"]
    nT, nH, nP = len(model.tanks), len(model.hps), len(model.taps)
    tot_vol = sum(t.vol for t in model.tanks) or 1
    tk = [_Tank(t, i, model.hps) for i, t in enumerate(model.tanks)]
    hs = [_Hp() for _ in model.hps]

    ev = []                           # (start, duration, tap index)
    for k, p in enumerate(model.taps):
        oi = next((i for i, o in enumerate(OUTLETS) if o["kind"] == p.kind), 0)
        for s, d, o in DRAWS:
            if o == oi:
                ev.append(((s + p.rank * PHYSICS["taps"]["stagger_min"]) % 1440, max(1, _round(d * demand)), k))
    for e in extra:
        k = next((i for i, t in enumerate(model.taps) if t.id == e["tap"]), -1)
        if k >= 0:
            ev.append((e["s"], e["d"], k))

    tr = []
    lim_chg = lim_dis = 0
    eel = eel_pump = eel_sb = qc = vt = ed = eloss = 0.0
    run_min = lukemin = 0
    min_del = 99.0
    hs_starts = [0] * nH

    for pass_ in range(2):
        rec = pass_ == 1
        lim_chg = lim_dis = 0
        eel = eel_pump = eel_sb = qc = vt = ed = eloss = 0.0
        run_min = lukemin = 0
        min_del = 99.0
        hs_starts = [0] * nH
        for i in range(1440):
            h = i / 60
            t_out = outdoor(h, C)
            fl, td, tgt = [0.0] * nP, [0.0] * nP, [0.0] * nP
            qhT = [0.0] * nT
            top0 = [t.T[N - 1] for t in tk]

            # draw-offs: what every open tap asks for, then each storage's discharge limit is applied
            act = []
            for s, d, k in ev:
                if (i - s) % 1440 < d:
                    p = model.taps[k]
                    if p.tank < 0:
                        continue
                    sp, t = _outlet(p.kind), p.tank
                    frac = min(1.0, max(0.0, (sp["T"] - Tm) / (max(top0[t], Tm + 1) - Tm)))
                    act.append((k, t, sp, frac, top0[t] if frac >= 1 else sp["T"]))
            ask = [0.0] * nT
            for k, t, sp, frac, td_ in act:
                ask[t] += sp["flow"] * frac * CP_KJ / 60 * max(0.0, top0[t] - Tm)
            dlim = [T.dis / ask[t] if (T.dis > 0 and ask[t] > T.dis) else 1.0 for t, T in enumerate(model.tanks)]
            for k, t, sp, frac, Td in act:
                q = sp["flow"] * dlim[t]
                qhT[t] += q * frac
                td[k] = (td[k] * fl[k] + Td * q) / (fl[k] + q) if fl[k] > 0 else Td
                fl[k] += q
                tgt[k] = sp["T"]
                if rec:
                    vt += q
                    ed += q * cp * (Td - Tm)
                    min_del = min(min_del, Td)
                    if Td < sp["T"] - PHYSICS["taps"]["lukewarm_k"]:
                        lukemin += 1
                    if dlim[t] < 1:
                        lim_dis += 1

            # control, once a minute: the lead heat pump of a storage starts first, lag pumps start at deeper dips
            qth, pel, cop, dfr = [0.0] * nH, [0.0] * nH, [0.0] * nH, [False] * nH
            for t in tk:
                ctrl = t.T[t.ci]
                t.Tw = sum(t.T[:TK["heat_layers"]]) / TK["heat_layers"]
                for stage, k in enumerate(t.hps):
                    s = hs[k]
                    if s.on:
                        s.on_for += 1
                        if s.on_for >= CT["min_on_min"] and (ctrl >= setpoint - CT["stop_stage_k"] * stage
                                                             or t.T[0] >= setpoint + CT["bottom_stop_offset_c"]
                                                             or t.T[0] >= CT["bottom_stop_c"]):
                            s.on, s.off_for, s.def_left, s.run_acc = False, 0, 0, 0
                    else:
                        s.off_for += 1
                        if s.off_for >= CT["min_off_min"] and ctrl < setpoint - t.hys - CT["start_stage_k"] * stage:
                            s.on, s.on_for = True, 0
                            if rec:
                                hs_starts[k] += 1
                    if s.on:
                        cap_k, cop_k = hp_perf(t_out, t.Tw, model.hps[k].cap)
                        Q, Pe = cap_k, cap_k / cop_k
                        cop[k] = cop_k
                        if t_out < DF["below_c"]:
                            s.run_acc += 1
                            if s.run_acc >= DF["after_run_min"]:
                                s.def_left, s.run_acc = DF["duration_min"], 0
                        if s.def_left > 0:
                            s.def_left -= 1
                            dfr[k] = True
                            Q, Pe = 0.0, DF["power_fraction_of_rated"] * model.hps[k].cap
                        qth[k], pel[k] = Q, Pe
                        if rec:
                            run_min += 1

            # charge limit: a storage can only take so much power, so the heat pumps feeding it are throttled
            chg_lim = [False] * nH
            for ti, t in enumerate(tk):
                T = model.tanks[ti]
                if not T.chg > 0:
                    continue
                Qt = sum(qth[k] for k in t.hps)
                if Qt > T.chg:
                    f = T.chg / Qt
                    for k in t.hps:
                        qth[k] *= f
                        pel[k] *= f
                        chg_lim[k] = True
                    if rec:
                        lim_chg += 1

            # physics, TK["substeps_per_minute"] sub-steps per minute per storage
            dt = 1 / TK["substeps_per_minute"]
            loss_kw = [0.0] * nT
            for ti, t in enumerate(tk):
                T, m = t.T, t.m
                Qt = sum(qth[k] for k in t.hps)
                for _ in range(TK["substeps_per_minute"]):
                    f = qhT[ti] * dt / m
                    if f > 0:
                        for k in range(N - 1, 0, -1):
                            T[k] += f * (T[k - 1] - T[k])
                        T[0] += f * (Tm - T[0])
                    if Qt > 0:
                        dT = Qt * dt / 60 / TK["heat_layers"] / (m * cp)
                        for k in range(TK["heat_layers"]):
                            T[k] += dT
                    loss_e = 0.0
                    for k in range(N):
                        l = t.UA / N * (T[k] - Tamb) * dt / 60
                        T[k] -= l / (m * cp)
                        loss_e += l
                    loss_kw[ti] += loss_e * 60
                    if rec:
                        eloss += loss_e
                    for _it in range(TK["mix_passes"]):                    # mix any inversion
                        for k in range(N - 1):
                            if T[k] > T[k + 1] + 1e-9:
                                a = (T[k] + T[k + 1]) / 2
                                T[k] = T[k + 1] = a
                    for k in range(N):
                        if T[k] > TK["max_c"]:
                            T[k] = float(TK["max_c"])

            if rec:
                pp = [pi.pw if any(hs[k].on for k in pi.ks) else 0.0 for pi in model.pumps]
                sum_pump = sum(pp)
                # standby: an idle heat pump and a pump that is not turning still draw standby power
                sum_sb = (sum(0.0 if hs[k].on else hh.sb for k, hh in enumerate(model.hps))
                          + sum(0.0 if any(hs[k].on for k in pi.ks) else pi.sb for pi in model.pumps))
                sum_q = sum(qth)
                sum_p = sum(pel) + sum_pump + sum_sb
                eel += sum_p / 60
                eel_pump += sum_pump / 60
                eel_sb += sum_sb / 60
                qc += sum_q / 60
                store = [sum(t.T[k] * model.tanks[ti].vol for ti, t in enumerate(tk)) / tot_vol for k in range(N)]
                tq = [{"chg": sum(qth[k] for k in t.hps),
                       "dis": qhT[ti] * CP_KJ / 60 * max(0.0, top0[ti] - Tm),
                       "loss": loss_kw[ti],
                       "chg_lim": any(chg_lim[k] for k in t.hps),
                       "dis_lim": dlim[ti] < 1} for ti, t in enumerate(tk)]
                hp_rec = []
                for k, hh in enumerate(model.hps):
                    w = tk[hh.tank].Tw if hh.tank >= 0 else None
                    hp_rec.append({"on": hs[k].on, "defrost": dfr[k], "q": qth[k], "p": pel[k], "cop": cop[k],
                                   "starts": hs_starts[k], "limited": chg_lim[k],
                                   "supply_c": (w + TK["supply_offset_c"] if hs[k].on else w) if w is not None else 20.0})
                tr.append({"minute": i, "outdoor": t_out, "store": store, "tk": [list(t.T) for t in tk],
                           "draw_lpm": qhT, "tq": tq, "hp": hp_rec,
                           "taps": [{"flow": fl[j], "temp": td[j], "target": tgt[j]} for j in range(nP)],
                           "pump_kw": sum_pump, "pump_kw_each": pp, "standby_kw": sum_sb, "heat_kw": sum_q, "elec_kw": sum_p,
                           "elec_kwh": eel, "heat_kwh": qc, "tap_l": vt, "tap_kwh": ed,
                           "starts": sum(hs_starts)})
    tops = [r["store"][N - 1] for r in tr]
    summary = Summary(
        electricity_kwh=eel, pumps_kwh=eel_pump, standby_kwh=eel_sb, heat_kwh=qc,
        spf=qc / eel if eel > 0 else 0.0, tap_water_l=vt, tap_heat_kwh=ed, starts=sum(hs_starts),
        standing_loss_kwh=eloss, charge_limited_min=lim_chg, discharge_limited_tap_min=lim_dis,
        running_hours=run_min / 60, min_delivery_c=None if min_del > 90 else min_del, lukewarm_tap_min=lukemin,
        outdoor_min_c=min(r["outdoor"] for r in tr), outdoor_max_c=max(r["outdoor"] for r in tr),
        top_min_c=min(tops), top_max_c=max(tops))
    return Result(model, climate, setpoint, Tm, summary, tr)
