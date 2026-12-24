"""24 h minute-by-minute simulation of the heat-pump hot-water system (port of the browser's liveSim).

Every heat pump, storage, circulator pump and tap in the model takes part. The day is run twice and the
second pass is recorded, so the storages start the recorded day in their daily steady cycle.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from .constants import (CLIMATES, CPW, DEFAULTS, DRAWS, HC_DESIGN, HC_GAIN, HC_MILD, LAYERS, OUTLETS, T_AMB)
from .model import Model


def outdoor(hour: float, climate: dict) -> float:
    """Outdoor air temperature, C, at a given hour of the day."""
    return climate["mean"] + climate["amp"] * math.cos(2 * math.pi * (hour - 15) / 24) + 0.8 * math.sin(hour * 1.3 + 1)


COP_HOT = 0.006   # extra COP loss per K of water above 35 C (see LV_COP_HOT in app/js/live.js)
COP_REF = 0.42 * (35 + 5 + 273.15) / ((35 + 5) - (7 - 6))   # the model's COP at 7 C air and 35 C water


def hp_perf(t_out: float, t_water: float, cap_rated: float, cop_rated: float = 0.0):
    """Heating output (kW) and COP of an air-to-water heat pump at outdoor and storage-water temperature."""
    tc, te = t_water + 5, t_out - 6
    cap = (cap_rated * min(1.25, max(0.5, 1 + 0.028 * (t_out - 7)))
           * min(1.1, max(0.7, 1 - 0.008 * (t_water - 40))))
    cop = min(5.0, max(1.3, 0.42 * (tc + 273.15) / max(8.0, tc - te) * (1 - COP_HOT * max(0.0, t_water - 35))))
    return cap, cop * (cop_rated / COP_REF if cop_rated > 0 else 1.0)


def boiler_eff(t_return: float, rated: float) -> float:
    """Share of the fuel's heat that reaches the water: the rated value up to 30 C return, then 0.3 points per K less."""
    return max(0.75, rated - 0.003 * max(0.0, t_return - 30))


def _cheap(ep, hour):
    f, t = ep[2], ep[3]
    return (f <= hour < t) if f < t else (hour >= f or hour < t) if f > t else False


def eligible(model, ti, ks, t_out, t_water, hour):
    """Which sources of a storage may run this minute (see lvEligible in app/js/live.js)."""
    T = model.tanks[ti]
    has_b = any(model.hps[k].boiler for k in ks)
    has_h = any(not model.hps[k].boiler for k in ks)
    if T.ctl == "backup" or not (has_b and has_h):
        return [True] * len(ks)
    if T.ctl == "temp":
        return [(t_out < T.swt) if model.hps[k].boiler else (t_out >= T.swt) for k in ks]
    c = []
    for k in ks:
        h = model.hps[k]
        if h.boiler:
            price = model.gas[h.gas].price if h.gas >= 0 else DEFAULTS["gasp"]
            c.append(price / boiler_eff(t_water, h.eff))
        else:
            c.append((h.ep[1] if _cheap(h.ep, hour) else h.ep[0]) / hp_perf(t_out, t_water, h.cap)[1])
    lo = min(c)
    return [x <= lo * (1 + 1e-9) for x in c]


def _outlet(kind):
    return next((o for o in OUTLETS if o["kind"] == kind), OUTLETS[0])


def _round(x):          # JavaScript Math.round (halves go up), not Python's banker's rounding
    return math.floor(x + 0.5)


@dataclass
class Summary:
    electricity_kwh: float = 0.0       # total: compressors, defrost, pumps and standby
    pumps_kwh: float = 0.0
    standby_kwh: float = 0.0
    fuel_kwh: float = 0.0              # gas or oil burnt by boilers
    boiler_heat_kwh: float = 0.0       # heat the boilers delivered to the storages
    gas_kwh: float = 0.0               # fuel metered by gas grids
    gas_cost: float = 0.0              # that fuel times each grid's price
    gas_co2_kg: float = 0.0
    heat_kwh: float = 0.0              # heat delivered to the storages and heating circuits (heat pumps and boilers)
    space_heat_kwh: float = 0.0        # of that, delivered to heating circuits
    space_heat_demand_kwh: float = 0.0 # what the buildings asked for
    spf: float = 0.0                   # heat pump heat / electricity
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
        self.T = [48.0] * n
        self.Tw = 48.0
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
    nT, nH, nP, nC = len(model.tanks), len(model.hps), len(model.taps), len(model.circs)
    tot_vol = sum(t.vol for t in model.tanks) or 1
    tk = [_Tank(t, i, model.hps) for i, t in enumerate(model.tanks)]
    hs = [_Hp() for _ in model.hps]
    # a heat pump that also serves heating circuits frosts there as well; heat missed in a defrost is made up afterwards (owe, kW x minutes)
    hc_air = [not h.boiler and any(k in c.srcs for c in model.circs) for k, h in enumerate(model.hps)]
    owe = [0.0] * nC

    ev = []                           # (start, duration, tap index)
    for k, p in enumerate(model.taps):
        oi = next((i for i, o in enumerate(OUTLETS) if o["kind"] == p.kind), 0)
        for s, d, o in DRAWS:
            if o == oi:
                ev.append(((s + p.rank * 11) % 1440, max(1, _round(d * demand)), k))
    for e in extra:
        k = next((i for i, t in enumerate(model.taps) if t.id == e["tap"]), -1)
        if k >= 0:
            ev.append((e["s"], e["d"], k))

    tr = []
    lim_chg = lim_dis = 0
    eel = eel_pump = eel_sb = fuel = qb = gas_k = gas_c = gas_co = qc = vt = ed = eloss = 0.0
    run_min = lukemin = 0
    esh = eshd = 0.0
    min_del = 99.0
    hs_starts = [0] * nH

    for pass_ in range(2):
        rec = pass_ == 1
        lim_chg = lim_dis = 0
        eel = eel_pump = eel_sb = fuel = qb = gas_k = gas_c = gas_co = qc = vt = ed = eloss = 0.0
        run_min = lukemin = 0
        esh = eshd = 0.0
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
                ask[t] += sp["flow"] * frac * 4.186 / 60 * max(0.0, top0[t] - Tm)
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
                    if Td < sp["T"] - 3:
                        lukemin += 1
                    if dlim[t] < 1:
                        lim_dis += 1

            # control, once a minute: the lead heat pump of a storage starts first, lag pumps start at deeper dips
            qth, pel, cop, dfr = [0.0] * nH, [0.0] * nH, [0.0] * nH, [False] * nH
            eff, fuel_k = [0.0] * nH, [0.0] * nH
            for ti, t in enumerate(tk):
                ctrl = t.T[t.ci]
                t.Tw = (t.T[0] + t.T[1] + t.T[2] + t.T[3]) / 4
                ok_u = eligible(model, ti, t.hps, t_out, t.Tw, h)
                stg = 0
                for j, k in enumerate(t.hps):
                    s = hs[k]
                    ok, stage = ok_u[j], stg
                    if ok:
                        stg += 1
                    if s.on:
                        s.on_for += 1
                        if s.on_for >= 8 and (not ok or ctrl >= setpoint - 3 * stage or t.T[0] >= setpoint + 3 or t.T[0] >= 59):
                            s.on, s.off_for = False, 0
                            if not hc_air[k]:
                                s.def_left, s.run_acc = 0, 0
                    else:
                        s.off_for += 1
                        if ok and s.off_for >= 3 and ctrl < setpoint - t.hys - 4 * stage:
                            s.on, s.on_for = True, 0
                            if rec:
                                hs_starts[k] += 1
                    if s.on and model.hps[k].boiler:
                        eff[k] = boiler_eff(t.Tw, model.hps[k].eff)
                        qth[k] = model.hps[k].cap
                        if rec:
                            run_min += 1
                    elif s.on:
                        cap_k, cop_k = hp_perf(t_out, t.Tw, model.hps[k].cap, model.hps[k].cop)
                        Q, Pe = cap_k, cap_k / cop_k
                        cop[k] = cop_k
                        if t_out < 5:
                            s.run_acc += 1
                            if s.run_acc >= 45:
                                s.def_left, s.run_acc = 4, 0
                        if s.def_left > 0:
                            s.def_left -= 1
                            dfr[k] = True
                            Q, Pe = 0.0, 0.22 * model.hps[k].cap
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

            # space heating: a circuit asks for what the building loses (heat loss x set-point less free heat, minus outdoor) and runs at the
            # flow temperature of its heat curve, a straight line from fmax at the design outdoor temperature to fmin at HC_MILD. A source that is
            # charging its storage serves hot water first; the others give what they can at that flow temperature.
            # Circuits on one source share what it can give in proportion to what they ask for.
            qhc, peh, fuh, coh = [0.0] * nH, [0.0] * nH, [0.0] * nH, [0.0] * nH
            cq, cd, cT = [0.0] * nC, [0.0] * nC, [0.0] * nC
            asks = [c.ua * max(0.0, c.room - HC_GAIN - t_out) for c in model.circs]
            # defrost, as for a storage: 4 minutes after 45 minutes at full output below 5 C; at part load frost builds up more slowly
            hcd, avk = [False] * nH, [0.0] * nH
            for k, s in enumerate(hs):
                if hc_air[k] and not s.on and s.def_left > 0:
                    s.def_left -= 1
                    hcd[k] = dfr[k] = True
                    peh[k] += 0.22 * model.hps[k].cap
            for j, c in enumerate(model.circs):
                base, late = asks[j], any(hcd[k] for k in c.srcs)
                dem = base + (owe[j] / 10 if base > 0 and not late else 0.0)
                tf = c.fmin + (c.fmax - c.fmin) * min(1.0, max(0.0, (HC_MILD - t_out) / (HC_MILD - HC_DESIGN)))
                rem = dem
                cd[j], cT[j] = base, tf
                for k in c.srcs:
                    H = model.hps[k]
                    if rem <= 1e-9 or (H.tank >= 0 and hs[k].on) or hcd[k]:
                        continue
                    if H.boiler:
                        av, ef = H.cap, boiler_eff(tf - 10, H.eff)
                    else:
                        av, cp0 = hp_perf(t_out, tf, H.cap, H.cop)
                    avk[k] = av
                    later = sum(a for a, o in zip(asks[j + 1:], model.circs[j + 1:]) if k in o.srcs)
                    q = min(max(0.0, av - qhc[k]) * rem / (rem + later), rem)
                    rem -= q
                    qhc[k] += q
                    if H.boiler:
                        fuh[k] += q / ef
                    else:
                        peh[k] += q / cp0
                        coh[k] = cp0
                cq[j] = dem - rem
                owe[j] = min(30 * base, owe[j] + base - cq[j]) if late else max(0.0, owe[j] - max(0.0, cq[j] - base))
            if t_out < 5:
                for k, s in enumerate(hs):
                    if hc_air[k] and qhc[k] > 0:
                        s.run_acc += min(1.0, qhc[k] / avk[k])
                        if s.run_acc >= 45:
                            s.def_left, s.run_acc = 4, 0
            for k, hh in enumerate(model.hps):          # fuel burnt, after any charge limit
                pel[k] += peh[k]
                if not cop[k] > 0:
                    cop[k] = coh[k]
                if hh.boiler:
                    fuel_k[k] = (qth[k] / eff[k] if qth[k] > 0 else 0.0) + fuh[k]

            # physics, 4 sub-steps of a quarter minute per storage
            dt = 0.25
            loss_kw = [0.0] * nT
            for ti, t in enumerate(tk):
                T, m = t.T, t.m
                Qt = sum(qth[k] for k in t.hps)
                for _ in range(4):
                    f = qhT[ti] * dt / m
                    if f > 0:
                        for k in range(N - 1, 0, -1):
                            T[k] += f * (T[k - 1] - T[k])
                        T[0] += f * (Tm - T[0])
                    if Qt > 0:
                        dT = Qt * dt / 60 / 4 / (m * cp)
                        for k in range(4):
                            T[k] += dT
                    loss_e = 0.0
                    for k in range(N):
                        l = t.UA / N * (T[k] - Tamb) * dt / 60
                        T[k] -= l / (m * cp)
                        loss_e += l
                    loss_kw[ti] += loss_e * 60
                    if rec:
                        eloss += loss_e
                    for _it in range(6):                    # mix any inversion
                        for k in range(N - 1):
                            if T[k] > T[k + 1] + 1e-9:
                                a = (T[k] + T[k + 1]) / 2
                                T[k] = T[k + 1] = a
                    for k in range(N):
                        if T[k] > 62:
                            T[k] = 62.0

            if rec:
                run = lambda pi: any(hs[k].on for k in pi.ks) or any(cq[j] > 0 or any(hcd[k] for k in model.circs[j].srcs) for j in pi.cs)   # a pump turns while its source runs or its circuit is served
                pp = [pi.pw if run(pi) else 0.0 for pi in model.pumps]
                sum_pump = sum(pp)
                # standby: an idle heat pump and a pump that is not turning still draw standby power
                sum_sb = (sum(0.0 if (hs[k].on or qhc[k] > 0 or hcd[k]) else hh.sb for k, hh in enumerate(model.hps))
                          + sum(0.0 if run(pi) else pi.sb for pi in model.pumps))
                sum_q = sum(qth) + sum(qhc)
                sum_sh = sum(cq)
                sum_f = sum(fuel_k)
                sum_b = sum(q + qhc[k] for k, (q, hh) in enumerate(zip(qth, model.hps)) if hh.boiler)
                fuel += sum_f / 60
                qb += sum_b / 60
                for k, hh in enumerate(model.hps):
                    if hh.gas >= 0 and fuel_k[k] > 0:
                        g, e = model.gas[hh.gas], fuel_k[k] / 60
                        gas_k += e
                        gas_c += e * g.price
                        gas_co += e * g.co2
                sum_p = sum(pel) + sum_pump + sum_sb
                eel += sum_p / 60
                eel_pump += sum_pump / 60
                eel_sb += sum_sb / 60
                qc += sum_q / 60
                esh += sum_sh / 60
                eshd += sum(cd) / 60
                run_min += sum(1 for k in range(nH) if (qhc[k] > 0 or hcd[k]) and not hs[k].on)
                store = [sum(t.T[k] * model.tanks[ti].vol for ti, t in enumerate(tk)) / tot_vol for k in range(N)]
                tq = [{"chg": sum(qth[k] for k in t.hps),
                       "dis": qhT[ti] * 4.186 / 60 * max(0.0, top0[ti] - Tm),
                       "loss": loss_kw[ti],
                       "chg_lim": any(chg_lim[k] for k in t.hps),
                       "dis_lim": dlim[ti] < 1} for ti, t in enumerate(tk)]
                hp_rec = []
                for k, hh in enumerate(model.hps):
                    w = tk[hh.tank].Tw if hh.tank >= 0 else None
                    hp_rec.append({"on": hs[k].on or qhc[k] > 0 or hcd[k], "defrost": dfr[k], "q": qth[k] + qhc[k], "heating_q": qhc[k], "p": pel[k], "cop": cop[k],
                                   "starts": hs_starts[k], "limited": chg_lim[k], "eff": eff[k], "fuel": fuel_k[k],
                                   "supply_c": (w + 8 if hs[k].on else w) if w is not None else 20.0})
                tr.append({"minute": i, "outdoor": t_out, "store": store, "tk": [list(t.T) for t in tk],
                           "draw_lpm": qhT, "tq": tq, "hp": hp_rec,
                           "taps": [{"flow": fl[j], "temp": td[j], "target": tgt[j]} for j in range(nP)],
                           "circuits": [{"heat_kw": cq[j], "asked_kw": cd[j], "flow_c": cT[j]} for j in range(nC)],
                           "space_heat_kw": sum_sh, "hot_water_kw": sum(qth),
                           "pump_kw": sum_pump, "pump_kw_each": pp, "standby_kw": sum_sb, "heat_kw": sum_q, "elec_kw": sum_p,
                           "fuel_kw": sum_f, "fuel_kwh": fuel, "boiler_heat_kwh": qb, "elec_kwh": eel, "heat_kwh": qc, "tap_l": vt, "tap_kwh": ed,
                           "starts": sum(hs_starts)})
    tops = [r["store"][N - 1] for r in tr]
    summary = Summary(
        electricity_kwh=eel, pumps_kwh=eel_pump, standby_kwh=eel_sb, fuel_kwh=fuel, boiler_heat_kwh=qb, gas_kwh=gas_k, gas_cost=gas_c, gas_co2_kg=gas_co, heat_kwh=qc,
        space_heat_kwh=esh, space_heat_demand_kwh=eshd,
        spf=(qc - qb) / eel if eel > 0 else 0.0, tap_water_l=vt, tap_heat_kwh=ed, starts=sum(hs_starts),
        standing_loss_kwh=eloss, charge_limited_min=lim_chg, discharge_limited_tap_min=lim_dis,
        running_hours=run_min / 60, min_delivery_c=None if min_del > 90 else min_del, lukewarm_tap_min=lukemin,
        outdoor_min_c=min(r["outdoor"] for r in tr), outdoor_max_c=max(r["outdoor"] for r in tr),
        top_min_c=min(tops), top_max_c=max(tops))
    return Result(model, climate, setpoint, Tm, summary, tr)
