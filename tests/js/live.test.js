/* The browser engine (app/js/live.js) against tests/golden.json, the browser results also used by the Python tests.
   Run with: npm test   (or: node --test tests/js/) */
const { test } = require('node:test');
const assert = require('node:assert');

const { createApi } = require('./harness');
const CASES = require('../cases.json');
const GOLDEN = require('../golden.json');

const REL = 2e-4; // the browser records layer temperatures as 32-bit floats
const api = createApi();

function close(got, want, what, rel = REL, abs = 1e-9) {
  if (got === null || want === null || got === undefined || want === undefined) {
    return assert.equal(got, want, what);
  }
  assert.ok(Math.abs(got - want) <= Math.max(abs, rel * Math.max(Math.abs(got), Math.abs(want))), `${what}: js=${got} browser=${want}`);
}

/* golden summary key -> LIVE.sum key */
const SUMMARY = {
  electricity_kwh: 'eel',
  pumps_kwh: 'eelPump',
  standby_kwh: 'eelSb',
  heat_kwh: 'qc',
  spf: 'spf',
  tap_water_l: 'vol',
  tap_heat_kwh: 'ed',
  starts: 'starts',
  standing_loss_kwh: 'loss',
  charge_limited_min: 'limChg',
  discharge_limited_tap_min: 'limDis',
  running_hours: 'runH',
  min_delivery_c: 'minDel',
  lukewarm_tap_min: 'luke',
  outdoor_min_c: 'toutMin',
  outdoor_max_c: 'toutMax',
  top_min_c: 'topMin',
  top_max_c: 'topMax',
};

for (const [name, c] of Object.entries(CASES)) {
  test(`matches the browser: ${name}`, () => {
    const g = GOLDEN[name];
    const out = api.run(
      c.drawing,
      c.params,
      g.samples.map((s) => s.minute),
    );
    assert.equal(out.ok, g.ok, `${name}: ok (${out.why})`);
    if (!g.ok) return;

    /* model: who feeds what */
    assert.deepEqual(
      out.model.hps.map((h) => [h.id, h.tank, h.stage, h.pumpIds, h.ret]),
      g.model.hps.map((h) => [h.id, h.tank, h.stage, h.pumpIds, h.ret]),
      `${name}: heat pumps`,
    );
    assert.deepEqual(
      out.model.taps.map((t) => [t.id, t.tank, t.rank]),
      g.model.taps.map((t) => [t.id, t.tank, t.rank]),
      `${name}: taps`,
    );
    out.model.tanks.forEach((t, i) => {
      for (const k of ['vol', 'UA', 'hys', 'sensor', 'kwh']) close(t[k], g.model.tanks[i][k], `${name}: tank ${k}`);
    });

    /* day totals */
    for (const [key, js] of Object.entries(SUMMARY)) close(out.summary[js], g.summary[key], `${name}: ${key}`);

    /* minute samples */
    for (const s of g.samples) {
      const r = out.samples.find((x) => x.minute === s.minute);
      close(r.outdoor, s.outdoor, `${name} outdoor @${s.minute}`);
      close(r.elec_kw, s.elec_kw, `${name} elec @${s.minute}`);
      close(r.heat_kw, s.heat_kw, `${name} heat @${s.minute}`);
      r.tk.forEach((layers, ti) => layers.forEach((v, k) => close(v, s.tk[ti][k], `${name} layer temp @${s.minute}`)));
      r.hp_q.forEach((q, k) => close(q, s.hp_q[k], `${name} hp q @${s.minute}`));
      assert.deepEqual(r.hp_on, s.hp_on, `${name} on/off @${s.minute}`);
      r.tap_flow.forEach((f, k) => {
        close(f, s.tap_flow[k], `${name} tap flow @${s.minute}`);
        close(r.tap_temp[k], s.tap_temp[k], `${name} tap temp @${s.minute}`);
      });
    }
  });
}
