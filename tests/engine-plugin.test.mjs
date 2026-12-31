// Runs the plugin outside the sim:  node tests/engine-plugin.test.mjs   (Node 18+, no install needed)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const code = fs.readFileSync(new URL('../PackageSources/html_ui/CessnadavBaronEnginePlugin/engine-plugin.js', import.meta.url), 'utf8');
const F = c => c * 1.8 + 32;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.01, `${m || ''} ${a} != ${b}`);

let seed = Number(process.env.SEED || 1);
/** One display (MFD or PFD). Displays given the same `vars` share L:vars, as in the sim. */
function display(kind, vars, clock, gaugeConfig, store = {}, copies = [code]) {
  const timers = [], classes = [];
  let Plugin = null;
  const inst = { airframeOptions: { gaugeConfig } };
  const w = {
    console: { log() {}, error(...a) { throw new Error(a.join(' ')); } },
    Date: { now: () => clock.ms }, setInterval: f => timers.push(f),
    document: { querySelector: s => (s === `wtg1000-${kind}` ? inst : null) },
    SimVar: {
      GetSimVarValue: (n, u) => { const v = vars[n] ?? 0; return /HEAD TEMP/.test(n) && u === 'fahrenheit' ? F(v) : v; },
      SetSimVarValue: (n, u, v) => { vars[n] = v; }
    },
    GetStoredData: k => store[k] || '', SetStoredData: (k, v) => { store[k] = v; },
    msfssdk: { AvionicsPlugin: class {}, registerPlugin: c => { Plugin = c; classes.push(c); } }
  };
  w[`g1000nxi${kind}`] = { G1000AvionicsPlugin: class {} };
  w.window = w;
  vm.createContext(w);
  // Fixed random sequence, so the same code always gives the same result.
  vm.runInContext(`{ let s = ${seed++}; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`, w);
  copies.forEach(c => vm.runInContext(c, w));
  const all = classes.map(C => new C()), p = all[all.length - 1];
  return { w, all, install: () => p.onInstalled(), menus: () => p.onMenuSystemInitialized(), created: p.onComponentCreated, tick: () => timers.forEach(f => f()), timers };
}
const cht = (vars, e, conv = c => c) => {
  const f = () => conv(vars[`ENG CYLINDER HEAD TEMPERATURE:${e}`]);
  return { getValue: f, getValueAsNumber: f, getValueAsString: () => String(f()) };
};
const gauge = (id, title, value1, value2) => ({ gaugeType: 'x', configuration: { id, title, value1, value2 } });
const run = d => { d.install(); d.menus(); };

/** A G36 on the ground. Its RPM returns to the set value the way David's did on 2026-12-29:
 *  3.2 RPM x 13.9 misses/s pulled it down 73 RPM, so the time constant is 1.64 s. */
function sim(store = {}) {
  const TAU = 73 / (3.2 * 13.9);
  const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'GENERAL ENG COMBUSTION:1': 1, 'GENERAL ENG RPM:1': 1000, 'E:SIMULATION TIME': 1, 'ENG CYLINDER HEAD TEMPERATURE:1': 186 };
  const clock = { ms: 1e12 }, writes = [];
  const d = display('mfd', vars, clock, {}, store);
  const set = d.w.SimVar.SetSimVarValue;
  d.w.SimVar.SetSimVarValue = (n, u, v) => { writes.push(n); set(n, u, v); if (n === 'GENERAL ENG PCT MAX RPM:1') vars['GENERAL ENG RPM:1'] = v * 27; };
  run(d);
  const mags = (l, r) => { vars['RECIP ENG LEFT MAGNETO:1'] = l; vars['RECIP ENG RIGHT MAGNETO:1'] = r; };
  mags(1, 1);
  const step = (rpm, paused) => {
    clock.ms += 20;
    if (!paused) { vars['E:SIMULATION TIME'] += 0.02; vars['GENERAL ENG RPM:1'] += (rpm - vars['GENERAL ENG RPM:1']) * 0.02 / TAU; }
    d.w.CNAV.tick();
  };
  return {
    vars, store, writes, api: () => d.w.CNAV, foul: () => d.w.CNAV.engines[0],
    go(sec, { rpm, fa, paused }) { vars['RECIP MIXTURE RATIO:1'] = fa; for (let i = 0; i < sec * 50; i++) step(rpm, paused); },
    /** Average RPM lost at 1800 over 40 s, at a mixture that neither fouls nor burns off. */
    drop(mag) {
      vars['RECIP MIXTURE RATIO:1'] = 0.078; vars['GENERAL ENG RPM:1'] = 1800;
      mags(mag !== 'R', mag !== 'L');
      let sum = 0;
      for (let i = 0; i < 2500; i++) { step(1800); if (i >= 500) sum += vars['GENERAL ENG RPM:1']; }
      mags(1, 1);
      return Math.round((1800 - sum / 2000) * 10) / 10;
    }
  };
}

const C = (f) => (f - 32) / 1.8;

/** The thermal model at fixed conditions (deg F, in Hg, KIAS). warm: start settled, as when loading in flight. */
function rig(o, warm = true) {
  const v = { TITLE: 'Beechcraft Baron G58 Enhanced', 'GENERAL ENG COMBUSTION:1': warm ? 1 : 0, 'GENERAL ENG RPM:1': o.rpm,
    'RECIP ENG MANIFOLD PRESSURE:1': o.mp, 'RECIP MIXTURE RATIO:1': o.fa, 'AIRSPEED INDICATED': o.ias || 0,
    'AMBIENT TEMPERATURE': (o.oat - 32) / 1.8, 'AMBIENT DENSITY': (o.sigma || 1) * 0.0023769, 'RECIP ENG COWL FLAP POSITION:1': o.flaps || 0,
    'RECIP ENG LEFT MAGNETO:1': 1, 'RECIP ENG RIGHT MAGNETO:1': o.right === undefined ? 1 : o.right };
  const clock = { ms: 1e12 }, d = display('mfd', v, clock, {});
  run(d);
  v['GENERAL ENG COMBUSTION:1'] = 1;
  if (o.deadL !== undefined) d.w.CNAV.engines[0].L[o.deadL] = 1;
  const h = {
    vars: v,
    run(sec) { for (let i = 0; i < sec * 4; i++) { clock.ms += 250; d.timers[0](); } },
    f: (k) => [1, 2, 3, 4, 5, 6].map(i => F(v[`L:CNAV_ENG_${k}_C_1_${i}`]))
  };
  return h;
}
/** A stopped G36 and a crude engine: it catches after 1 s of cranking with mixture, spark and an open fuel valve. */
function starter({ method = 'rpm', cht: c, oat = 20, running = 0 } = {}) {
  const v = { TITLE: 'Beechcraft Baron G58 Enhanced', 'AMBIENT TEMPERATURE': oat, 'SIM ON GROUND': 1, 'GENERAL ENG FUEL VALVE:1': 1,
    'GENERAL ENG COMBUSTION:1': running, 'GENERAL ENG RPM:1': running ? 900 : 0, 'RECIP ENG LEFT MAGNETO:1': 1, 'RECIP ENG RIGHT MAGNETO:1': 1 };
  const clock = { ms: 1e12 }, d = display('mfd', v, clock, {});
  const set = d.w.SimVar.SetSimVarValue;
  d.w.SimVar.SetSimVarValue = (n, u, x) => {
    if (n === 'GENERAL ENG COMBUSTION EX1:1') v['GENERAL ENG COMBUSTION:1'] = x;
    else if (/^K:/.test(n)) throw new Error('no key events expected: ' + n);
    else if (n === 'GENERAL ENG PCT MAX RPM:1') v['GENERAL ENG RPM:1'] = x * 27;
    else set(n, u, x);
  };
  const made = { n: 0, last: null };
  d.w.document.body = { appendChild() {} };
  d.w.document.createElement = () => { made.n++; return made.last = { style: {} }; };
  run(d);
  const start = d.w.CNAV.starting; d.w.CNAV.start.method = method;
  const s = {
    vars: v, en: () => start.engines[0], cht: c, sw: 0, power: true, dies: true, box: () => made, cnav: () => d.w.CNAV, tickClock: ms => { clock.ms += ms; }, setWarm: c => { d.w.CNAV.start.warmC = c; },
    go(sec, { pump = 0, mix = 0, thr = 0, crank = 0 }, dt = 0.05) {
      Object.assign(v, { 'B:FUEL_Pump_1': pump ? s.sw : 2, 'GENERAL ENG FUEL PRESSURE:1': pump && s.power ? 25 : 0, 'GENERAL ENG MIXTURE LEVER POSITION:1': mix, 'GENERAL ENG THROTTLE LEVER POSITION:1': thr, 'GENERAL ENG STARTER ACTIVE:1': crank });
      dt = Math.min(dt, 0.5); let cranked = 0;
      for (let t = 0; t < sec; t += dt) {
        clock.ms += dt * 1000;
        const f = s.cht === undefined ? oat : s.cht;
        d.w.CNAV.thermalModel.engines()[0].cht.fill(F(f));
        if (crank) cranked += dt;
        if (crank && cranked > 1 && mix > 10) v['GENERAL ENG COMBUSTION:1'] = 1;
        if (mix === 0 || (s.dies && !crank && v['GENERAL ENG RPM:1'] < 100)) v['GENERAL ENG COMBUSTION:1'] = 0;
        const to = v['GENERAL ENG COMBUSTION:1'] ? 900 : crank ? 180 : 0;
        v['GENERAL ENG RPM:1'] += (to - v['GENERAL ENG RPM:1']) * Math.min(dt / 0.3, 1);
        start.tick();
      }
    },
    /** Normal start: mixture rich, throttle cracked, crank 3 s, release. */
    tryStart() { s.go(3, { mix: 100, thr: 10, crank: 1 }); s.go(2, { mix: 100, thr: 10 }); return v['GENERAL ENG RPM:1'] > 600; }
  };
  return s;
}
const temps = (o) => { const h = rig(o); h.run(60); return { cht: h.f('CHT'), egt: h.f('EGT') }; };

const tests = {
  'G36: the CHT gauge reads our L:var, other gauges untouched'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 15 };
    const oil = cht(vars, 1);
    const gc = { enginePage: [gauge('Piston_ChtGauge', 'CHT', cht(vars, 1)), gauge('Piston_OilTempGauge', 'OIL TEMP', oil)] };
    run(display('mfd', vars, { ms: 1e12 }, gc));
    vars['L:CNAV_ENG_CHT_C_1'] = 200;
    near(gc.enginePage[0].configuration.value1.getValueAsNumber(), 200);
    assert.equal(gc.enginePage[1].configuration.value1, oil);
    assert.equal(vars['L:CNAV_ENG_GAUGES_MFD'], 1);
  },
  'G58: left 200 C, right 220 C, shown in the gauge\'s own unit (F and R)'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 15, 'ENG CYLINDER HEAD TEMPERATURE:2': 16 };
    const R = c => (c + 273.15) * 1.8;
    const gc = { enginePage: [gauge('Piston_CylinderHeadTemp', 'CHT', cht(vars, 1, F), cht(vars, 2, F))], leanPage: [gauge('x', 'CHT', cht(vars, 1, R), cht(vars, 2, R))] };
    run(display('mfd', vars, { ms: 1e12 }, gc));
    vars['L:CNAV_ENG_CHT_C_1'] = 200; vars['L:CNAV_ENG_CHT_C_2'] = 220;
    const c = gc.enginePage[0].configuration, l = gc.leanPage[0].configuration;
    near(c.value1.getValueAsNumber(), 392); near(c.value2.getValueAsNumber(), 428);
    near(l.value1.getValueAsNumber(), R(200)); near(l.value2.getValueAsNumber(), R(220));
  },
  'two engines: each keeps its own temperatures, plugs and prime'() {
    const v = { TITLE: 'Beechcraft Baron G58 Enhanced', 'AMBIENT TEMPERATURE': 2, 'AMBIENT DENSITY': 0.0019, 'AIRSPEED INDICATED': 160, 'E:SIMULATION TIME': 1 };
    for (const e of [1, 2]) Object.assign(v, { [`GENERAL ENG COMBUSTION:${e}`]: 1, [`GENERAL ENG RPM:${e}`]: 2500, [`RECIP ENG MANIFOLD PRESSURE:${e}`]: 23,
      [`RECIP MIXTURE RATIO:${e}`]: 0.073, [`RECIP ENG LEFT MAGNETO:${e}`]: 1, [`RECIP ENG RIGHT MAGNETO:${e}`]: 1 });
    const clock = { ms: 1e12 }, d = display('mfd', v, clock, {});
    run(d);
    const fly = (sec) => { for (let i = 0; i < sec * 4; i++) { clock.ms += 250; v['E:SIMULATION TIME'] += 0.25; d.timers.forEach(f => f()); } };
    fly(60);
    const T = (k, e) => v[`L:CNAV_ENG_${k}_C_${e}`];
    near(T('CHT', 1), T('CHT', 2), 'same conditions, same temperature');
    // Right engine: leaned past peak, cowl flaps open. Left engine: left alone.
    const left = T('CHT', 1);
    v['RECIP MIXTURE RATIO:2'] = 0.058; v['RECIP ENG COWL FLAP POSITION:2'] = 100;
    fly(1200);
    assert.ok(Math.abs(T('CHT', 1) - left) < 1 && T('CHT', 2) < left - 15, `${T('CHT', 1)} ${T('CHT', 2)}`);
    // Foul the right engine only, then check its left magneto: only that engine loses RPM.
    d.w.CNAV.engines[1].L.fill(1);
    const writes = []; const set = d.w.SimVar.SetSimVarValue;
    d.w.SimVar.SetSimVarValue = (n, u, x) => { writes.push(n); set(n, u, x); };
    for (const e of [1, 2]) { v[`GENERAL ENG RPM:${e}`] = 1700; v[`RECIP ENG RIGHT MAGNETO:${e}`] = 0; }
    fly(5);
    assert.ok(writes.includes('GENERAL ENG PCT MAX RPM:2') && !writes.includes('GENERAL ENG PCT MAX RPM:1'));
    assert.ok(T('EGT', 2) < T('EGT', 1) - 200, 'dead cylinders go cold on that engine only');
  },
  'start card: cold needs a prime; 3 s on HI starts it; 3 s on LO is not enough; 10 s on HI floods'() {
    assert.equal(starter().tryStart(), false);
    const go = (sec, sw = 0) => { const s = starter(); s.sw = sw; s.go(sec, { pump: 1, mix: 100, thr: 100 }); const ok = s.tryStart(); return ok; };
    assert.equal(go(3), true); assert.equal(go(3, 1), false); assert.equal(go(10), false);
    const again = starter(); again.tryStart(); again.go(3, { pump: 1, mix: 100, thr: 100 }); assert.equal(again.tryStart(), true);
    const d = display('mfd', { TITLE: 'Beechcraft Baron G58 Enhanced' }, { ms: 1e12 }, {});
    run(d); assert.equal(d.w.CNAV.start.method, 'rpm');
  },
  'held start: cranking speed while the key is held, then a coast-down, and no start by itself when primed'() {
    const s = starter(); const rpm = () => s.vars['GENERAL ENG RPM:1'];
    s.dies = false;     // worst case: the sim's engine keeps burning at any RPM
    s.go(4, { mix: 100, thr: 10, crank: 1 }); assert.ok(rpm() > 120 && rpm() < 330, `cranking ${rpm()}`);
    const seen = []; for (let i = 0; i < 4; i++) { s.go(0.5, { mix: 100, thr: 10 }); seen.push(rpm()); }
    assert.ok(seen[0] > 60 && seen[0] < 250 && seen[1] < seen[0] && seen[3] < 80, `coast ${seen.map(Math.round)}`);
    s.go(3, { pump: 1, mix: 100, thr: 100 }); s.go(5, { mix: 100, thr: 10 }); assert.ok(rpm() < 100, `by itself ${rpm()}`);
    assert.equal(s.tryStart(), true);
  },
  'a start being held off, or a wild mixture reading, does not foul the plugs'() {
    const s = starter(), c = s.cnav();
    Object.assign(s.vars, { 'GENERAL ENG COMBUSTION:1': 0, 'E:SIMULATION TIME': 1 });
    s.go(1, { mix: 100, thr: 10, crank: 1 });
    const foul = (sec, fa) => { for (let i = 0; i < sec * 50; i++) { s.tickClock(20); Object.assign(s.vars, { 'GENERAL ENG COMBUSTION:1': 1, 'GENERAL ENG RPM:1': 600, 'RECIP MIXTURE RATIO:1': fa }); s.vars['E:SIMULATION TIME'] += 0.02; c.tick(); } return Math.max(...c.engines[0].L, ...c.engines[0].R); };
    assert.equal(s.en().running, false); assert.equal(foul(10, 15), 0);
    s.en().running = true; const wild = foul(10, 15); assert.ok(wild > 0 && wild < 0.2, `wild ${wild}`);
    assert.equal(c.engines[0].ratioPeak, 15);
    c.engines[0].L.fill(1); c.engines[0].R.fill(0); near(c.dead(1), 0); c.engines[0].R[2] = 1; near(c.dead(1), 1);
  },
  'fuel flow gauge: shows the pump filling a stopped engine, otherwise the sim value'() {
    const s = starter(); const P = 'L:CNAV_ENG_PRIME_GPH_1';
    s.go(1, { pump: 1, mix: 100, thr: 100 }); near(s.vars[P], 16.8);
    s.go(1, { pump: 1, mix: 0, thr: 100 }); near(s.vars[P], 0);
    s.go(2, { pump: 1, mix: 100, thr: 100 }); assert.ok(s.tryStart()); near(s.vars[P], 0);
    const v = { TITLE: 'Beechcraft Baron G58 Enhanced', flow: 0 }, clock = { ms: 1e12 }, L = { getValueAsNumber: () => v.flow };
    const gc = { leanPage: [gauge('Piston_FuelFlow', 'FFLOW GPH', L, L), gauge('Piston_FuelGauge', 'FUEL QTY', L, L)] };
    const d = display('mfd', v, clock, gc); run(d);
    const c = gc.leanPage[0].configuration; v['L:CNAV_ENG_BEAT'] = clock.ms / 1000; v['L:CNAV_ENG_PRIME_GPH_2'] = 5;
    near(c.value1.getValueAsNumber(), 0); near(c.value2.getValueAsNumber(), 5);
    v.flow = 14; near(c.value2.getValueAsNumber(), 14);
    assert.equal(gc.leanPage[1].configuration.value1, L);
  },
  'readout on the MFD: appears with the pump on, names the state, goes away'() {
    const s = starter({ html: true }); const el = s.box();
    s.go(1, {}); assert.equal(el.n, 0);
    s.go(1, { pump: 1, mix: 100, thr: 100 }); assert.match(el.last.textContent, /ENG 1  needs prime  fuel 0\.\d \(2\.0 to 6\.0\).*pump HI/);
    s.go(3, { mix: 100, thr: 10, crank: 1 }); assert.match(el.last.textContent, /HOLDING/);
    s.go(80, {}); assert.equal(el.last.style.display, 'none');
  },
  'circuit probe: finds number, name and amps of a light, and is not fooled by unknown names'() {
    // Names an unknown component falls back to circuit 1, which always draws current.
    const cs = { 1: ['GeneralPanel', 0.7, 1], 17: ['LandingLight_L', 0.7, 0], 18: ['LandingLight_R', 0.7, 0], 22: ['Oddly_Named', 1.4, 0] };
    const byName = n => Object.keys(cs).find(i => cs[i][0].toLowerCase() === n.toLowerCase()) || 1;
    const regs = [], timers = []; let text = '';
    const w = { console, setInterval: f => timers.push(f), document: { body: { appendChild() {} }, createElement: () => ({ style: {}, set textContent(t) { text = t; } }) },
      SimVar: { GetSimVarValue: n => { if (n === 'TITLE') return 'Beechcraft Baron G58 Enhanced';
        const m = /^ELECTRICAL CIRCUIT (EXISTS|AMPS):(?:'(.*)'_n|(\d+))$/.exec(n); if (!m) return 0;
        const i = m[2] ? byName(m[2]) : m[3]; if (m[1] === 'EXISTS') return cs[i] ? 1 : 0; return cs[i] && cs[i][2] ? cs[i][1] : 0; },
        SetSimVarValue() { throw new Error('the probe must not write'); } },
      msfssdk: { AvionicsPlugin: class {}, registerPlugin: c => regs.push(c) }, g1000nximfd: {} };
    w.window = w; vm.createContext(w);
    vm.runInContext(fs.readFileSync(new URL('../PackageSources/html_ui/CessnadavBaronEnginePlugin/circuit-probe.js', import.meta.url), 'utf8'), w);
    new regs[0]().onInstalled(); const tick = () => timers[0]();
    tick(); assert.equal(text, '');
    for (const i of [17, 18, 22]) { cs[i][2] = 1; tick(); assert.match(text, /switch it off to confirm/); tick(); cs[i][2] = 0; tick(); }
    assert.match(text, /circuit 17  0.70 A .*name: LandingLight_L\b/); assert.match(text, /circuit 18  0.70 A .*name: LandingLight_R\b/);
    assert.match(text, /circuit 22  1.40 A .*name: not found/);
    const before = text; for (const i in cs) cs[i][2] ^= 1; cs[30] = ['x', 1, 1]; tick(); assert.ok(text.length >= before.length);
  },
  'both packages installed: only the copy for this airplane touches anything'() {
    const store = {}, vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 90 }, clock = { ms: 1e12 };
    const other = code.replace(/title: \/BARON.*?\/i/, "title: /BONANZA/i").replace(/__CNAV_\w+PLUGIN__/g, '__CNAV_OTHER_PLUGIN__');
    assert.notEqual(other, code);
    for (const order of [[code, other], [other, code]]) {
      const d = display('mfd', vars, clock, { enginePage: [gauge('x', 'CHT', cht(vars, 1))] }, store, order);
      const gc = d.w.document.querySelector('wtg1000-mfd').airframeOptions.gaugeConfig;
      d.all.forEach(p => p.onInstalled()); d.all.forEach(p => p.onMenuSystemInitialized());
      assert.equal(d.timers.length, 3, 'one model running');
      let wrapped = 0;
      const bars = { props: { value: gc.enginePage[0].configuration.value1 }, columnMap: [], updateValue() {}, onAfterRender() {}, setSelectedCylinder() {} };
      const watched = new Proxy(bars, { set(o, k, v) { if (k === 'updateValue') wrapped++; o[k] = v; return true; } });
      d.all.forEach(p => { const f = p.onComponentCreated; f(watched); });
      assert.equal(wrapped, 1, 'bars taken over once');
    }
  },
  'gauges inside columns are found'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 15 };
    const g = gauge('', 'CHT', cht(vars, 1));
    run(display('mfd', vars, { ms: 1e12 }, { enginePage: [{ configuration: { columns: [{ gauges: [g] }] } }] }));
    vars['L:CNAV_ENG_CHT_C_1'] = 200;
    near(g.configuration.value1.getValueAsNumber(), 200);
  },
  'PFD reads what the MFD publishes, and falls back when the MFD stops'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 90 }, clock = { ms: 1e12 };
    const g = gauge('Piston_ChtGauge', 'CHT', cht(vars, 1));
    const mfd = display('mfd', vars, clock, {}), pfd = display('pfd', vars, clock, { enginePage: [g] });
    run(pfd);
    assert.equal(pfd.timers.length, 0);
    near(g.configuration.value1.getValueAsNumber(), 90, 'before the MFD starts');
    run(mfd);
    vars['L:CNAV_ENG_CHT_C_1'] = 200;
    near(g.configuration.value1.getValueAsNumber(), 200);
    clock.ms += 6000;
    near(g.configuration.value1.getValueAsNumber(), 90, 'MFD silent for 6 s');
    mfd.tick();
    vars['L:CNAV_ENG_CHT_C_1'] = 201;
    near(g.configuration.value1.getValueAsNumber(), 201, 'MFD back');
  },
  'a gauge in an unknown unit keeps its stock value and raises the flag'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 90 };
    const g = gauge('Piston_ChtGauge', 'CHT', cht(vars, 1, c => c / 250));
    run(display('mfd', vars, { ms: 1e12 }, { enginePage: [g] }));
    near(g.configuration.value1.getValueAsNumber(), 0.36);
    assert.equal(vars['L:CNAV_ENG_UNMATCHED'], 1);
  },
  'fouling: rich idle builds it, one mag shows it, the measured lean mixture clears it, and it is saved'() {
    const s = sim();
    s.go(2 * 60, { rpm: 600, fa: 0.093 });
    assert.ok(s.drop('L') < 40 && s.drop('R') < 40, '2 min full rich: passes (110 clean + 40 = 150 limit)');
    s.go(18 * 60, { rpm: 600, fa: 0.093 });
    const l = s.drop('L'), r = s.drop('R');
    assert.ok(Math.max(l, r) > 60, `20 min full rich fails: L ${l} R ${r}`);
    assert.ok(s.drop('BOTH') < 1, 'no effect on both');
    const s2 = sim(s.store);
    assert.ok(Math.max(...s2.foul().L, ...s2.foul().R) > 0.6, 'restored next flight');
    assert.ok(Math.abs(s2.foul().rates.L[0] - s.foul().rates.L[0]) < 0.001, 'same plugs keep fouling');
    s2.go(90, { rpm: 1465, fa: 0.0720 });
    assert.equal(Math.max(...s2.foul().L, ...s2.foul().R), 0, 'burned off');
  },
  'fouling: setFoul on one side leaves the other clean'() {
    const s = sim();
    s.api().setFoul(0.8, 'R');
    assert.ok(s.drop('L') < 1);
    const r = s.drop('R');
    assert.ok(r > 70 && r < 130, `right: ${r}`);
  },
  'fouling: leaned taxi stays clean; a paused sim does nothing'() {
    const s = sim();
    s.go(20 * 60, { rpm: 1000, fa: 0.0775 });
    assert.equal(Math.max(...s.foul().L), 0);
    s.go(20 * 60, { rpm: 600, fa: 0.093, paused: true });
    assert.ok(Math.max(...s.foul().L) < 0.002);
  },
  'fouling rate: follows mixture, hot or high air, RPM and a cold engine'() {
    const s = sim(), rates = { L: [1, 1, 1, 1, 1, 1], R: [1, 1, 1, 1, 1, 1] };
    const rate = (rpm, fa, cht = 186) => {
      s.api().chtC = () => cht;
      s.foul().L.fill(0.1); s.foul().R.fill(0.1); s.foul().rates = rates;
      s.go(10, { rpm, fa });      // let the RPM settle
      const before = s.foul().L[0];
      s.go(60, { rpm, fa });
      return (s.foul().L[0] - before) * 18;
    };
    const ok = (a, b, m) => assert.ok(Math.abs(a - b) < 0.03, `${m}: ${a} != ${b}`);
    ok(rate(600, 0.0930), 1, 'full rich at idle, standard day');
    ok(rate(600, 0.0848), 0.45, 'partly leaned');
    ok(rate(600, 0.0996), 1.44, 'hot day');
    ok(rate(600, 0.108), 2, 'Denver');
    ok(rate(600, 0.123), 3, 'higher still: no cap');
    ok(rate(1000, 0.0930), 0.5, 'taxi at 1000');
    ok(rate(1200, 0.0930), 0, '1200 RPM');
    ok(rate(600, 0.0930, 40), 1.5, 'cold engine');
  },
  'fouling: one dead plug costs about 100 RPM; the plugin never writes a magneto'() {
    const s = sim();
    s.foul().L[0] = 1;
    const d = s.drop('L');
    assert.ok(d > 85 && d < 115, `dead plug: ${d}`);
    assert.ok(!s.writes.some(n => /MAGNETO/.test(n)));
  },
  'CHT: believable in every phase, and cowl flaps keep a hot climb under 400 F'() {
    const avg = (o) => { const x = temps(o).cht; return x.reduce((a, b) => a + b) / 6; };
    const inside = (v, lo, hi, m) => assert.ok(v >= lo && v <= hi, `${m}: ${v.toFixed(0)} F not in ${lo}-${hi}`);
    const cruise = { mp: 23, rpm: 2500, fa: 0.078, ias: 150, oat: 35, sigma: 0.81 };
    inside(avg(cruise), 340, 365, 'cruise');
    // Shakedown flight, 2026-12-30: 182 C on the gauge at 23.1 in Hg, 2300 RPM (speed, height and air temperature assumed).
    inside(C(Math.max(...temps({ mp: 23.1, rpm: 2300, fa: 0.074, ias: 155, oat: 35, sigma: 0.81 }).cht)), 178, 187, 'shakedown cruise');
    inside(avg({ ...cruise, fa: 0.060 }), 310, 335, 'cruise, lean of peak');
    const hot = { mp: 29, rpm: 2700, fa: 0.0996, ias: 100, oat: 95, sigma: 0.935 };
    inside(avg(hot), 415, 435, 'hot climb, flaps closed');
    inside(avg({ ...hot, flaps: 100 }), 380, 400, 'hot climb, flaps open');
    assert.ok(Math.max(...temps({ ...hot, ias: 120, flaps: 100 }).cht) < 400, 'hottest cylinder below 400 at 120 KIAS with flaps open');
    assert.ok(avg({ ...hot, ias: 90 }) > avg(hot) + 5, 'slower is hotter');
    inside(avg({ mp: 12, rpm: 600, fa: 0.093, oat: 59 }), 240, 310, 'idle');
    inside(avg({ mp: 15, rpm: 2300, fa: 0.085, ias: 170, oat: 45, sigma: 0.9 }), 200, 290, 'descent');
    for (const o of [hot, { ...hot, flaps: 100 }, cruise, { ...cruise, fa: 0.060 }, { mp: 12, rpm: 600, fa: 0.093, oat: 59 }]) {
      const h = temps(o).cht, order = [1, 2, 3, 4, 5, 6].sort((a, b) => h[b - 1] - h[a - 1]);
      if (process.env.SHOW) console.log(order.join(' '), h.map(Math.round));
      assert.equal(order[0], 6, 'cylinder 6 is hottest');
    }
  },
  'EGT: peaks near 0.067, takeoff is about 250 F rich of peak'() {
    const c = { mp: 23, rpm: 2500, ias: 150, oat: 35, sigma: 0.81 };
    const e = (fa) => temps({ ...c, fa }).egt[0];
    assert.ok(e(0.067) > e(0.078) && e(0.067) > e(0.060));
    assert.ok(e(0.067) > 1490 && e(0.067) < 1560, e(0.067));
    const to = temps({ mp: 29, rpm: 2700, fa: 0.093, ias: 80, oat: 59 }).egt[0];
    assert.ok(to > 1250 && to < 1360, to);
  },
  'EGT on one mag: all rise, and the cylinder with the dead plug goes cold'() {
    const o = { mp: 16, rpm: 1700, fa: 0.093, oat: 59 };
    const both = temps(o).egt, left = temps({ ...o, right: 0 }).egt, dead = temps({ ...o, right: 0, deadL: 3 }).egt;
    both.forEach((v, i) => near(left[i] - v, 60));
    assert.ok(dead[3] < 400 && dead[2] > 1000, dead);
    near(temps({ ...o, deadL: 3 }).egt[3], both[3], 'on both mags nothing changes');
  },
  'a cylinder with both plugs dead runs rough on both magnetos; one bad plug does not'() {
    const s = sim(); s.go(1, { rpm: 1800, fa: 0.078 });
    s.foul().L[2] = 1; assert.ok(s.drop('BOTH') < 1);
    s.foul().R[2] = 1; const one = s.drop('BOTH'); assert.ok(one > 70 && one < 140, `one dead ${one}`);
    s.foul().L[4] = s.foul().R[4] = 1; const two = s.drop('BOTH'); assert.ok(two > one * 1.6, `two dead ${two}`);
    s.foul().L.fill(0); s.foul().R.fill(0); assert.ok(s.drop('BOTH') < 1);
  },
  'half an hour of cold rich idle: fails the mag check, but no cylinder is dead'() {
    let dead = 0;
    for (let k = 0; k < 12; k++) {
      const s = sim(); s.vars['ENG CYLINDER HEAD TEMPERATURE:1'] = 60; s.api().speed = 10;
      s.go(180, { rpm: 700, fa: 0.089 });
      const e = s.foul(); if (e.L.some((l, c) => Math.min(l, e.R[c]) >= 1)) dead++;
      assert.ok(Math.max(...e.L, ...e.R) > 0.7);
    }
    assert.ok(dead <= 2, `${dead} of 12`);
  },
  'CHT takes minutes to warm up at idle and much less in a climb'() {
    const warm = (o, sec) => { const h = rig(o, false); h.run(sec); return h.f('CHT')[0]; };
    const idle = { mp: 12, rpm: 600, fa: 0.093, oat: 59 }, climb = { mp: 29, rpm: 2700, fa: 0.093, ias: 100, oat: 59 };
    assert.ok(warm(idle, 60) > 110 && warm(idle, 60) < 145, warm(idle, 60));
    assert.ok(warm(idle, 600) > 180, warm(idle, 600));
    assert.ok(warm(climb, 300) > 270, warm(climb, 300));
    const o = { mp: 23, rpm: 2500, fa: 0.078, ias: 150, oat: 35, sigma: 0.81 }, h = rig(o);
    h.run(1); const before = h.f('CHT')[5]; h.vars['RECIP ENG COWL FLAP POSITION:1'] = 50;
    h.run(20); const early = before - h.f('CHT')[5]; h.run(1200); const late = before - h.f('CHT')[5];
    if (process.env.SHOW) console.log('cowl flaps half open in cruise: C after 20 s', early / 1.8, 'settled', late / 1.8);
    assert.ok(early / 1.8 < 1 && late / 1.8 > 8, `${early} ${late}`);
    // Power acts fast, cooling air slowly: compare the share of the way there after 40 s.
    const share = (from, to) => { const r = rig(from); r.run(1); const a = r.f('CHT')[5];
      Object.assign(r.vars, to); r.run(40); const b = r.f('CHT')[5]; r.run(3000); return (b - a) / (r.f('CHT')[5] - a); };
    const taxi = { mp: 12, rpm: 1000, fa: 0.093, ias: 10, oat: 59 };
    const power = share({ ...o, ias: 110 }, { 'RECIP ENG MANIFOLD PRESSURE:1': 16 }), air = share({ ...o, ias: 110 }, { 'AIRSPEED INDICATED': 160 });
    if (process.env.SHOW) console.log('share after 40 s: power', power, 'airspeed', air, 'takeoff', share(taxi, { 'GENERAL ENG RPM:1': 2700, 'RECIP ENG MANIFOLD PRESSURE:1': 29 }));
    assert.ok(power > 0.25 && air < 0.1 && power > 3 * air, `${power} ${air}`);
  },
  'bar graphs show each cylinder, follow the hottest, and keep a manual choice'() {
    const vars = { TITLE: 'Beechcraft Baron G58 Enhanced', 'ENG CYLINDER HEAD TEMPERATURE:1': 90 }, clock = { ms: 1e12 };
    const g = gauge('WTE_G36_CHT', 'CHT', cht(vars, 1)), d = display('mfd', vars, clock, { leanPage: [g] });
    run(d);
    for (let i = 1; i <= 6; i++) vars[`L:CNAV_ENG_CHT_C_1_${i}`] = 150 + i * (i === 4 ? 10 : 1);
    const shown = [];
    class CylinderSet {      // WT's logic, without the drawing
      constructor() {
        this.props = { value: g.configuration.value1 }; this.columnMap = []; this.selectedCyl = 0; this.leanAssist = false;
      }
      onAfterRender() { for (let i = 0; i < 6; i++) this.columnMap[i] = { cylinder: { setTarget: () => assert.fail('random factor used') } }; }
      setSelectedCylinder(n) { this.selectedCyl = n; }
      getHottestCylinder() { return 0; }
      updateValue(v) { this.value = v; this.columnMap.forEach((c, i) => { shown[i] = c.cylinder.setTarget(v); }); }
    }
    const bars = new CylinderSet();
    (0, d.created)(bars);
    bars.onAfterRender();
    assert.deepEqual(shown, [151, 152, 153, 190, 155, 156]);
    assert.equal(bars.selectedCyl, 3); assert.equal(bars.value, 190);
    bars.setSelectedCylinder(0); bars.updateValue();
    assert.equal(bars.selectedCyl, 0); assert.equal(bars.value, 151);
    (0, d.created)({ props: { value: {} } }); (0, d.created)({});     // other components are ignored
  },
  'priming: 2 to 6 s cold, slower with less throttle or mixture, none when warm'() {
    const verdict = (sec, o = {}) => { const s = starter(o); s.go(sec, { pump: 1, mix: 100, thr: 100, ...o }); return s.tryStart(); };
    assert.equal(verdict(1), false, '1 s: not enough');
    assert.equal(verdict(3), true, '3 s: starts');
    assert.equal(verdict(8), false, '8 s: flooded');
    assert.equal(verdict(3, { mix: 50 }), false, 'half mixture: half the fuel');
    assert.equal(verdict(5, { mix: 50 }), true);
    assert.equal(verdict(3, { thr: 0 }), false, 'throttle closed: hardly any');
    assert.equal(verdict(0, { cht: 90 }), true, 'warm: no prime needed');
    assert.equal(verdict(3, { oat: -10 }), false, 'freezing: needs more');
  },
  'pump on LO primes about six times slower than HI; a pump without power does not prime'() {
    const lo = starter(); lo.sw = 1; lo.go(3, { pump: 1, mix: 100, thr: 100 });
    const hi = starter(); hi.go(3, { pump: 1, mix: 100, thr: 100 });
    near(lo.en().fuel / hi.en().fuel, 0.16);
    assert.ok(hi.en().fuel > 2.9);
    const dead = starter(); dead.power = false; dead.go(3, { pump: 1, mix: 100, thr: 100 });
    assert.equal(dead.en().fuel, 0);
  },
  'flight card step 9: a warm engine starts unprimed; with warmC raised to 300 it is held off'() {
    assert.ok(starter({ cht: 90 }).tryStart());
    const s = starter({ cht: 90 }); s.setWarm(300);
    assert.ok(!s.tryStart());
  },
  'flooded: cranking with the throttle open and mixture at cutoff clears it; closed throttle barely does'() {
    const s = starter(); s.go(9, { pump: 1, mix: 100, thr: 100 });
    s.go(5, { mix: 0, thr: 0, crank: 1 });
    assert.equal(s.tryStart(), false, 'throttle closed');
    s.go(5, { mix: 0, thr: 100, crank: 1 });
    assert.equal(s.tryStart(), true, 'throttle open');
    const long = starter(); long.go(9, { pump: 1, mix: 100, thr: 100 });
    long.go(25, { mix: 0, thr: 100, crank: 1 });
    assert.equal(long.tryStart(), true, 'cranked too long: still starts, no new prime');
    const off = starter(); off.vars['RECIP ENG LEFT MAGNETO:1'] = off.vars['RECIP ENG RIGHT MAGNETO:1'] = 0;
    off.go(9, { pump: 1, mix: 100, thr: 100 }); off.go(25, { mix: 0, thr: 100, crank: 1 });
    assert.ok(off.en().fuel < 0.1, 'magnetos off: cranks dry');
  },
  'vapor lock: hot, after 10 min off; cleared by the pump at cutoff, which does not prime'() {
    const s = starter({ cht: 180 });
    assert.equal(s.tryStart(), true, 'straight after shutdown it restarts');
    const t = starter({ cht: 180 }); t.go(600, {}, 1); t.cht = 180;
    assert.equal(t.tryStart(), false);
    t.go(35, { pump: 1, mix: 0, thr: 100 });
    assert.ok(t.en().fuel < 0.01); assert.equal(t.tryStart(), true);
  },
  'starting: a held start stops, and starts once primed; watch-only and in-flight never interfere'() {
    const s = starter();
    s.go(1, { pump: 1, mix: 100, thr: 100 });
    assert.equal(s.tryStart(), false); assert.ok(s.vars['GENERAL ENG RPM:1'] < 60, 'stops when the key is released');
    s.go(1, {});
    s.go(3, { pump: 1, mix: 100, thr: 100 });
    assert.equal(s.tryStart(), true);
    s.go(10, { mix: 100, thr: 10 }); assert.equal(s.vars['GENERAL ENG COMBUSTION:1'], 1, 'keeps running');
    assert.equal(starter({ method: 'watch' }).tryStart(), true);
    const f = starter(); f.vars['SIM ON GROUND'] = 0; assert.equal(f.tryStart(), true);
    const r = starter({ running: 1 }); r.go(5, { mix: 100, thr: 50 }); assert.equal(r.vars['GENERAL ENG COMBUSTION:1'], 1);
  },
  'stock variants and other aircraft: nothing written, nothing changed'() {
    for (const TITLE of ['Beechcraft Bonanza', 'Beechcraft Baron G58', 'Cessna Skyhawk G1000', 'Black Square Bonanza A36']) {
      const vars = { TITLE }, v = cht(vars, 1), g = gauge('Piston_ChtGauge', 'CHT', v);
      const d = display('mfd', vars, { ms: 1e12 }, { enginePage: [g] });
      run(d);
      assert.deepEqual(Object.keys(vars), ['TITLE']);
      assert.equal(g.configuration.value1, v);
      assert.equal(d.timers.length, 0);
    }
  }
};
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('PASS', name); } catch (e) { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; }
}
