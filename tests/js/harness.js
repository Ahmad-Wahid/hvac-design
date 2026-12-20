/* Runs the browser scripts (app/js/catalog.js, core.js, live.js) in a Node vm so liveModel() and liveSim()
   can be checked against the browser results in tests/golden.json, without a browser or a build step. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', 'app', 'js');
const FILES = ['catalog.js', 'core.js', 'live.js'];

function createApi() {
  const sandbox = { console };
  sandbox.window = { addEventListener() {} };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(APP, f), 'utf8'), sandbox, { filename: `app/js/${f}` });
  }
  /* S and LIVE are top-level bindings of the scripts, so the calls that touch them run inside the context too. */
  return vm.runInContext(
    `
    globalThis.__api = {
      run(drawing, params, minutes) {
        params = params || {};
        S = drawing;
        LIVE.params = { climate: params.climate || 'winter', sp: params.sp || 55, dem: params.dem || 1, hys: 7 };
        LIVE.extra = params.extra || [];
        const M = liveModel();
        const out = {
          ok: M.ok,
          why: M.why,
          model: {
            hps: M.hps.map(h => ({ id: h.id, tank: h.tank, stage: h.stage, pumpIds: h.pumpIds, ret: h.ret !== null, cap: h.cap })),
            tanks: M.tanks.map(t => ({ id: t.id, vol: t.vol, UA: t.UA, hys: t.hys, sensor: t.sensor, kwh: t.kwh })),
            taps: M.taps.map(t => ({ id: t.id, tank: t.tank, rank: t.rank })),
          },
        };
        if (M.ok) {
          const tr = liveSim(M);
          out.summary = JSON.parse(JSON.stringify(LIVE.sum));
          out.samples = minutes.map(m => {
            const r = tr[m];
            return {
              minute: m, outdoor: r.tout, elec_kw: r.p, heat_kw: r.q,
              tk: r.tk.map(a => Array.from(a)),
              hp_q: r.hp.map(h => h.q), hp_on: r.hp.map(h => h.on),
              tap_flow: r.tp.map(t => t.fl), tap_temp: r.tp.map(t => t.td),
            };
          });
        }
        return out;
      },
    };
    __api;
  `,
    sandbox,
  );
}

module.exports = { createApi };
