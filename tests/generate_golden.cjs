const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
const browser = vm.createContext({ cases, window: { addEventListener() {} } });

for (const name of ['catalog', 'core', 'parts/emitters', 'live']) {
  const filename = path.join(__dirname, '..', 'app', 'js', name + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), browser, { filename });
}

const golden = vm.runInContext(`
  Object.fromEntries(Object.entries(cases).map(([name, { drawing, params }]) => {
    S = drawing;
    LIVE.params = { climate: 'winter', sp: 55, dem: 1, ...params };
    LIVE.extra = params.extra || [];
    const model = liveModel();
    if (!model.ok) return [name, { ok: false }];

    const trace = liveSim(model);
    const s = LIVE.sum;
    return [name, {
      ok: true,
      model: {
        hps: model.hps.map(({ id, tank, stage, pumpIds, ret, cap, boiler }) =>
          ({ id, tank, stage, pumpIds, ret: ret !== null, cap, boiler })),
        tanks: model.tanks.map(({ id, vol, UA, hys, sensor, kwh }) =>
          ({ id, vol, UA, hys, sensor, kwh })),
        taps: model.taps.map(({ id, tank, rank }) => ({ id, tank, rank })),
        circs: model.circs.map(({ id, ua, room, fmax, fmin, srcs, pumpIds }) =>
          ({ id, ua, room, fmax, fmin, srcs: srcs.map(x => x.k), pumpIds }))
      },
      summary: {
        electricity_kwh: s.eel, pumps_kwh: s.eelPump, standby_kwh: s.eelSb,
        fuel_kwh: s.fuel, boiler_heat_kwh: s.qb, gas_kwh: s.gasKwh, gas_cost: s.gasCost, gas_co2_kg: s.gasCo2, heat_kwh: s.qc, spf: s.spf, tap_water_l: s.vol, tap_heat_kwh: s.ed,
        space_heat_kwh: s.sh, space_heat_demand_kwh: s.shd,
        starts: s.starts, standing_loss_kwh: s.loss, charge_limited_min: s.limChg,
        discharge_limited_tap_min: s.limDis, running_hours: s.runH,
        min_delivery_c: s.minDel, lukewarm_tap_min: s.luke,
        outdoor_min_c: s.toutMin, outdoor_max_c: s.toutMax,
        top_min_c: s.topMin, top_max_c: s.topMax
      },
      samples: [0, 300, 430, 700, 1000, 1439].map(minute => {
        const row = trace[minute];
        return {
          minute, outdoor: row.tout, elec_kw: row.p, heat_kw: row.q, fuel_kw: row.fk,
          space_heat_kw: row.qsh, hot_water_kw: row.qdw, flow_c: row.sh.map(c => c.T), asked_kw: row.sh.map(c => c.d),
          tk: row.tk.map(layer => Array.from(layer)),
          hp_q: row.hp.map(hp => hp.q), hp_on: row.hp.map(hp => hp.on),
          tap_flow: row.tp.map(tap => tap.fl), tap_temp: row.tp.map(tap => tap.td)
        };
      })
    }];
  }));
`, browser);

process.stdout.write(JSON.stringify(golden) + '\n');
