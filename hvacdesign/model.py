"""Read a drawing (units and pipes) into a simulation model.

The pipes decide which heat pump charges which storage and which tap draws from which storage,
exactly as the browser version does: the nearest storage reachable through circulator pumps only.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field

from .constants import CPW, DEFAULTS, LOSS_DT, NOM_DT, PASS, ROLES, TYPE_DEFAULTS

ROLE_GLYPH = {"gas-oil-boiler": "boiler", "boiler": "boiler"}


def _blank(v):
    return v is None or v == ""


def _num(v, default):
    """JavaScript's `+v || default`: a missing, zero or non-numeric value falls back to the default."""
    try:
        n = float(v)
    except (TypeError, ValueError):
        return default
    return n if n == n and n != 0 else default


def _finite(v, default):
    """A finite number, or the default (JavaScript: Number.isFinite(+v) ? +v : default)."""
    try:
        n = float(v)
    except (TypeError, ValueError):
        return default
    return n if n == n and abs(n) != float("inf") else default


def _num0(v, default):
    """JavaScript num2(): a finite number, not below 0, else the default."""
    return max(0.0, _finite(v, default))


def rating(unit: dict, key: str):
    """The rating `key` of a unit, or its default."""
    s = unit.get("s") or {}
    v = s.get(key)
    if _blank(v) and key == "kwh":
        try:
            vol = float(s.get("vol", 0))
        except (TypeError, ValueError):
            vol = 0
        if vol > 0:                      # drawings from before kWh ratings stored litres
            return round(vol * CPW * NOM_DT * 10) / 10
    if _blank(v):
        return TYPE_DEFAULTS.get(unit.get("type"), {}).get(key, DEFAULTS.get(key))
    return v   # cop, head and eff have no default: blank means off


@dataclass
class Route:
    tank: int
    ids: list
    pipes: list


@dataclass
class HeatPump:
    id: str
    cap: float
    sb: float                 # standby, kW
    tank: int
    pipes: list
    ret: Route | None = None
    pump_ids: list = field(default_factory=list)
    stage: int = 0            # lead / lag order on a shared storage
    boiler: bool = False      # burns fuel instead of drawing electricity
    eff: float = 0.0          # boiler efficiency at 30 C return water, 0..1
    cop: float = 0.0          # rated COP at 7 C air, 35 C water; 0 keeps the model's own
    ep: tuple = (0.30, 0.30, 0.0, 0.0)   # electricity price: buy, cheaper, from hour, to hour
    gas: int = -1             # index of the gas grid that supplies a boiler, -1 = none (the boiler runs unmetered)
    circs: list = field(default_factory=list)   # indexes of the heating circuits piped to it


@dataclass
class Storage:
    id: str
    kwh: float
    vol: float                # litres, derived from kwh at the nominal swing
    loss: float
    UA: float                 # kW/K
    chg: float
    dis: float
    hys: float
    sensor: float
    ctl: str = "backup"      # heating control: backup, cost or temp
    swt: float = 0.0          # outdoor changeover temperature of 'temp', C


@dataclass
class Tap:
    id: str
    kind: str
    rank: int
    tank: int
    pipes: list


@dataclass
class PumpInfo:
    id: str
    pw: float                 # kW while running
    sb: float                 # standby, kW
    ks: list                  # indexes of the heat pumps whose circuit it belongs to
    cs: list = field(default_factory=list)   # indexes of the heating circuits it sits in


@dataclass
class Circuit:
    """A heating circuit (radiators or underfloor loop): a building model and a heat curve."""
    id: str
    ua: float                 # building heat loss, kW per K
    room: float               # room set-point, C
    fmax: float               # flow temperature at the design outdoor temperature, C
    fmin: float               # flow temperature at mild outdoor temperature and above, C
    srcs: list                # indexes of the heat sources it takes heat from, in the order they are reached
    pipes: list = field(default_factory=list)
    pump_ids: list = field(default_factory=list)


@dataclass
class GasGrid:
    id: str
    price: float              # per kWh
    co2: float                # kg per kWh


@dataclass
class Model:
    hps: list
    tanks: list
    pumps: list
    taps: list
    ok: bool
    why: str
    gas: list = field(default_factory=list)
    circs: list = field(default_factory=list)


def build_model(drawing: dict) -> Model:
    units = drawing.get("units", [])
    by_id = {u["id"]: u for u in units}
    role = {u["id"]: ROLES.get(u.get("type")) for u in units}
    pick = lambda r: [u for u in units if role[u["id"]] == r]
    hp_u, tk_u, pm_u, tp_u = pick("src"), pick("store"), pick("mover"), pick("sink")

    adj = {u["id"]: [] for u in units}
    pipes, gpipes, wires = [], [], []
    for n, p in enumerate(drawing.get("pipes", [])):
        pid = p.get("id", f"p{n + 1}")
        a, b = p["a"]["u"], p["b"]["u"]
        pipes.append(pid)
        if p.get("f") == "g":          # a gas pipe is not part of the water circuits
            gpipes.append((a, b))
        elif p.get("f") in ("p", "d"):  # nor is a wire
            wires.append((a, b))
        elif a in adj and b in adj:
            adj[a].append((b, pid))
            adj[b].append((a, pid))

    tank_idx = {u["id"]: i for i, u in enumerate(tk_u)}

    def route(uid, ban=None):
        """Nearest storage reachable from a unit, passing only through circulator pumps."""
        prev = {uid: None}
        q = deque([uid])
        while q:
            i = q.popleft()
            if i != uid and i in tank_idx:
                ids, ps, c = [], [], i
                while c != uid:
                    ids.append(c)
                    ps.append(prev[c][1])
                    c = prev[c][0]
                ids.append(uid)
                return Route(tank_idx[i], ids[::-1], ps[::-1])
            if i != uid and role.get(i) not in PASS:
                continue
            for to, pid in adj[i]:
                if to not in prev and not (ban and pid in ban):
                    prev[to] = (i, pid)
                    q.append(to)
        return Route(-1, [uid], [])

    def flood(id0):
        """Everything reachable from a unit through circulator pumps only."""
        seen, q = {id0}, deque([id0])
        while q:
            i = q.popleft()
            if i != id0 and role.get(i) not in PASS:
                continue
            for to, _ in adj[i]:
                if to not in seen:
                    seen.add(to)
                    q.append(to)
        return seen

    hps = []
    for u in hp_u:
        r = route(u["id"])
        if ROLE_GLYPH.get(u.get("type")) == "boiler":
            h = HeatPump(u["id"], max(1.0, _num(rating(u, "bcap"), DEFAULTS["bcap"])), 0.0, r.tank, r.pipes,
                         boiler=True, eff=min(1.0, max(0.5, _num(rating(u, "beff"), DEFAULTS["beff"]) / 100)))
        else:
            h = HeatPump(u["id"], _num(rating(u, "cap"), DEFAULTS["cap"]),
                         max(0.0, _num(rating(u, "sb"), 0)) / 1000, r.tank, r.pipes)
            h.cop = max(0.0, _num(rating(u, "cop"), 0))
        if h.tank >= 0:
            r2 = route(u["id"], set(h.pipes))
            if r2.tank == h.tank:        # a second, separate path = the return leg
                h.ret = r2
            A, B = flood(u["id"]), flood(tk_u[h.tank]["id"])
            h.pump_ids = [m["id"] for m in pm_u if m["id"] in A and m["id"] in B]
        hps.append(h)

    # heating circuits: piped to heat sources directly or through pumps and heat buses; each takes heat from every source it reaches
    def routes_to(uid, goal):
        prev, q, out = {uid: None}, deque([uid]), []
        while q:
            i = q.popleft()
            if i != uid and goal(i):
                ps, c = [], i
                while c != uid:
                    ps.append(prev[c][1])
                    c = prev[c][0]
                out.append((i, ps))
                continue
            if i != uid and role.get(i) not in PASS:
                continue
            for to, pid in adj[i]:
                if to not in prev:
                    prev[to] = (i, pid)
                    q.append(to)
        return out

    hp_index = {h.id: k for k, h in enumerate(hps)}
    circs = []
    for j, u in enumerate([u for u in units if role[u["id"]] == "hcirc"]):
        fmax = max(25.0, min(80.0, _num(rating(u, "fmax"), DEFAULTS["fmax"])))
        fmin = max(20.0, min(fmax, _num(rating(u, "fmin"), DEFAULTS["fmin"])))
        found = routes_to(u["id"], lambda i: i in hp_index)
        reach = flood(u["id"])
        c = Circuit(u["id"], max(0.01, _num(rating(u, "ua"), DEFAULTS["ua"])), _finite(rating(u, "room"), DEFAULTS["room"]), fmax, fmin,
                    [hp_index[i] for i, _ in found], [pid for _, ps in found for pid in ps],
                    [m["id"] for m in pm_u if m["id"] in reach])
        for k in c.srcs:
            hps[k].circs.append(j)
        circs.append(c)

    tanks = []
    for u in tk_u:
        kwh = max(1.0, _num(rating(u, "kwh"), DEFAULTS["kwh"]))
        loss = max(0.0, _num(rating(u, "loss"), 0))
        tanks.append(Storage(
            u["id"], kwh, kwh / (CPW * NOM_DT), loss, loss / 24 / LOSS_DT,
            max(0.0, _num(rating(u, "chg"), 0)), max(0.0, _num(rating(u, "dis"), 0)),
            max(0.5, _num(rating(u, "hys"), DEFAULTS["hys"])),
            min(95.0, max(5.0, _num(rating(u, "sensor"), DEFAULTS["sensor"]))),
            str(rating(u, "ctl")) if str(rating(u, "ctl")) in ("cost", "temp") else "backup", _finite(rating(u, "swt"), 0.0)))

    taps, kc = [], {}
    for u in tp_u:
        kind = rating(u, "kind")
        rank = kc.get(kind, 0)
        kc[kind] = rank + 1
        r = route(u["id"])
        taps.append(Tap(u["id"], kind, rank, r.tank, r.pipes))

    gas = [GasGrid(u["id"], max(0.0, _num(rating(u, "gasp"), 0)), max(0.0, _num(rating(u, "gasco2"), 0)))
           for u in pick("gasgrid")]
    gadj = {}
    for a, b in gpipes:
        if a in adj and b in adj:
            gadj.setdefault(a, []).append(b)
            gadj.setdefault(b, []).append(a)
    for h in hps:                        # a boiler's fuel comes from the first gas grid reachable through gas pipes
        if not h.boiler:
            continue
        seen_g, q = {h.id}, deque([h.id])
        while q and h.gas < 0:
            i = q.popleft()
            for to in gadj.get(i, []):
                if to in seen_g:
                    continue
                seen_g.add(to)
                gi = next((k for k, g in enumerate(gas) if g.id == to), -1)
                if gi >= 0 and h.gas < 0:
                    h.gas = gi
                else:
                    q.append(to)

    # electricity price of a heat pump: the first grid connection on its wired network (in the browser's search order)
    eadj = {}
    for a, b in wires:
        if a in adj and b in adj:
            eadj.setdefault(a, []).append(b)
            eadj.setdefault(b, []).append(a)
    grid_ids = {u["id"] for u in units if role[u["id"]] == "grid"}
    done = set()
    for u0 in units:
        i0 = u0["id"]
        if i0 in done or (i0 not in eadj and i0 not in grid_ids):
            continue
        comp = [i0]
        done.add(i0)
        for c in comp:
            for to in eadj.get(c, []):
                if to not in done:
                    done.add(to)
                    comp.append(to)
        g0 = next((c for c in comp if c in grid_ids), None)
        if g0 is None:
            continue
        gu = by_id[g0]
        ep = (_num0(rating(gu, "pbuy"), DEFAULTS["pbuy"]), _num0(rating(gu, "pcheap"), DEFAULTS["pcheap"]),
              _num0(rating(gu, "chfrom"), DEFAULTS["chfrom"]), _num0(rating(gu, "chto"), DEFAULTS["chto"]))
        for h in hps:
            if h.id in comp:
                h.ep = ep

    seen = {}
    for h in hps:
        h.stage = seen.get(h.tank, 0)
        seen[h.tank] = h.stage + 1

    why = ""
    if not hps:
        why = "add an air-to-water heat pump or a boiler"
    elif not tanks and not circs:
        why = "add a hot-water cylinder or a heating circuit"
    elif not any(h.tank >= 0 or h.circs for h in hps):
        why = "pipe a heat pump or boiler to a cylinder, directly or through a circulator pump"

    pump_info = []
    for u in pm_u:
        ks = [k for k, h in enumerate(hps) if u["id"] in h.pump_ids]
        cs = [j for j, c in enumerate(circs) if u["id"] in c.pump_ids]
        head = max(0.0, _num(rating(u, "head"), 0))
        if head > 0:     # head turns the pump's power into hydraulic power: flow from its sources' rated output (each source once) at 5 K, over the efficiency
            eff = min(1.0, max(0.1, _num(rating(u, "eff"), 60) / 100))
            own = list(dict.fromkeys(ks + [k for j in cs for k in circs[j].srcs]))
            pw = 9.81 * head * sum(hps[k].cap for k in own) / (4186 * 5) / eff
        else:
            pw = max(0.0, _num(rating(u, "pw"), 0))
        pump_info.append(PumpInfo(u["id"], pw, max(0.0, _num(rating(u, "sbp"), 0)) / 1000, ks, cs))
    return Model(hps, tanks, pump_info, taps, not why, why, gas, circs)
