/**
 * Engine plugin for the G1000 NXi: Baron G58 "Enhanced" variant, MSFS 2024.
 *
 * BUILD 8: priming, flooding and vapor lock, EGT and CHT for each cylinder, and spark plug fouling. Plugs foul at low RPM with a rich mixture. With one magneto off,
 * a fouled plug makes its cylinder miss, at random: rough running and a bigger mag drop. With
 * both on, only a cylinder with two bad plugs misses. Running lean at about 1500 RPM burns it off.
 * EGT and CHT: see the THERMAL table. The gauges read our L:vars; the sim's own values don't change.
 *
 * The MFD copy does all the work. It only READS the magnetos: a yoke with a magneto switch
 * overrides any write. For fouling it writes GENERAL ENG PCT MAX RPM; see START for what it may write
 * during a start. It reads no
 * aircraft file, so it works although the G58 files are encrypted. Forked from the G36 plugin
 * (msfs_bonanza_g36_enhancements, build 12) on 2026-12-30. Tuning is still the G36's: see docs/engine-plugin.md.
 *
 * Console (MFD): CNAV.fuel(), CNAV.temps(), CNAV.show(), CNAV.setFoul(level of the worst plug, 'L' or 'R' or nothing for
 * both), CNAV.clean(), CNAV.speed = 10 (fouling and burn-off run 10x faster). CNAV.tune holds the
 * FOUL table, CNAV.thermal the THERMAL table and CNAV.aircraft the aircraft's row, so any number can be changed live.
 *
 * Keep to syntax the sim's Coherent GT engine accepts: no "?." and no "??".
 */
(function () {
    'use strict';

    // ---- Per-aircraft settings. The code below is shared; only this table differs. ----------
    // Cylinders 1 to 6. air: cooling air compared with the average. mix: mixture compared with the average.
    // 6 and 4 tend to run hottest (David, 2026-12-29). One frame of a G36 NXi video showed 2, so it's
    // third. To be checked against more videos. The sizes are guesses.
    var AIR = [1.10, 0.93, 1.12, 0.85, 1.15, 0.80];
    var MIX = [1.02, 0.98, 1.025, 0.99, 1.005, 0.985];
    // EGT probes never read alike: fixed differences in deg F. Guesses.
    var PROBE = [10, -30, 25, -10, 35, -25];
    // kick: RPM lost per missed firing. Measured on the G36 at 1800 RPM (2026-12-29): 3.2 gave a
    // 73 RPM drop for one dead plug, so 4.4 gives about 100. The G58 value is a copy, not measured.
    var AIRCRAFT = [
        { name: 'G58', title: /BARON\b.*\bENHANCED\b/i, engines: 2, cylinders: 6, maxRpm: 2700, kick: 4.4, air: AIR, mix: MIX }
    ];

    // Fouling tuning. Levels run from 0 (clean) to 1 (dead).
    // Fuel/air ratios measured in the G36 (2026-12-29). Van Nuys, 15 C: 0.0930 full rich at any RPM,
    // 0.0848 at 72 % lever, 0.0720 at 49 %. Full rich at 33 C: 0.0996. Full rich in Denver: 0.108.
    // The ratio already follows air density, so hot or high needs no OAT term here.
    var FOUL = {
        rpmFull: 800, rpmNone: 1200,        // full rate at or below rpmFull, fading to none at rpmNone
        richFrom: 0.078, richFull: 0.093,   // fuel/air ratio, not lever. None at best power (about 0.078);
                                            // rate 1 at richFull (full rich, standard day, sea level); no upper limit
        ratioMax: 0.15,
        minutes: 18,                // rate 1: minutes for a typical lower plug to go from clean to dead
        coldBelow: 60, warmAbove: 120, cold: 1.5,   // cold engine (CHT, deg C) fouls this many times faster
        pace: 0.3,                  // overall luck, shared by both magnetos. Redrawn with the plug rates
        upper: 0.15,                // upper plugs foul at this fraction of that. Hardly changes the mag check, but makes a
                                    // cylinder with both plugs dead rare: about an hour of cold, full-rich idle
        spread: 0.4,                // how uneven the plugs are. Redrawn each time they start from clean
        missFrom: 0.4,              // no misfires below this level, then rising evenly to always at 1
        burnRpm: 1400,              // burns off above this RPM...
        leanFrom: 0.076, leanFull: 0.070,   // ...and below this fuel/air ratio (full rate at leanFull)
        burnSeconds: 45,            // full rate: seconds from dead to clean
        powerRpm: 2000, powerSeconds: 180   // at power it burns off slowly at any mixture
    };
    var SET_PATTERN = [1, 0.4, 0.7, 0.4, 0.55, 0.3];    // plug levels relative to the worst, for CNAV.setFoul

    // EGT and CHT, in deg F inside the model. x is the fuel/air ratio in both curves.
    var THERMAL = {
        // EGT: a peak that grows with airflow through the engine, less a drop for distance from peak mixture.
        // 36 F (20 C) either side of peak is 0.0615 and 0.0725: from the A36 POH lean and rich cruise fuel flows.
        // 1520 F peak: Continental's IO-550 test stand chart, at cruise power. That's for the hottest cylinder's
        // probe, which reads 45 F above this base (it peaked at 1565 in David's flight, 2026-12-30).
        egtPeak: 1475, egtPerAir: 130, egtRefAir: 0.65,
        // Rich side: equilibrium cycle calculation (Cantera). Puts a climb leaned to the Garmin pointer at about
        // 1250 F, the target pilots report for the IO-550.
        egtDrop: [[0.045, 400], [0.050, 250], [0.055, 130], [0.058, 75], [0.062, 30], [0.067, 0],
            [0.074, 45], [0.078, 90], [0.093, 221], [0.108, 333], [0.13, 478]],
        egtOneMag: 60,          // rise when one plug per cylinder burns the charge later
        egtSeconds: 3,
        // CHT: (CHT - OAT) / (gas - CHT) = k * engineAir^n / coolingAir^m (form: NACA Report 612).
        // The gas temperature peaks a little rich of peak EGT, as CHT does.
        gas: [[0.045, 700], [0.050, 800], [0.055, 950], [0.060, 1060], [0.067, 1165], [0.0725, 1180],
            [0.078, 1170], [0.093, 1110], [0.108, 1045], [0.13, 950]],
        k: 0.445, n: 0.6, m: 0.30,
        propwash: 0.25,         // cooling air from the prop at 2700 RPM, standing still (1 = 150 KIAS)
        still: 0.04,            // cooling with no airflow at all
        cowlFlaps: 0.65,        // extra cooling air with the flaps fully open
        // Time constant in cruise. Longer when there's less airflow, but no longer than chtSecondsMax
        // while running, so the engine still warms up on the ground in reasonable time.
        chtSeconds: 240, chtSecondsMax: 240,
        // Two parts: the probe sits near the combustion chamber and follows a change of power or mixture in
        // chtFastSeconds; the fins and barrel behind it take chtSeconds. A change of cooling air only reaches the
        // probe through them, so it's always slow. chtInner: how far the probe runs ahead of the fins (about 200 F
        // at full power). 0.35 until build 7: warmed up too slowly with power in the Baron (David, 2026-12-30). It doesn't change where the temperature settles.
        chtInner: 0.6, chtFastSeconds: 30
    };

    // Priming. Fuel in the cylinders is counted in seconds of priming at full rich, full throttle, pump on HI.
    // 2 to 6 s for a cold engine: David, 2026-12-30. The rest are guesses.
    var START = {
        // How a start is held off: 'rpm' keeps it at cranking speed, 'watch' never interferes.
        // Tried 2026-12-30: GENERAL ENG COMBUSTION EX1 doesn't stop a start (G36). The fuel valve commands do nothing
        // here: the G58 has three-way selectors (off, on, crossfeed). An RPM limit that drops to 0 stops the prop
        // dead, so it coasts down.
        method: 'rpm',
        crankRpm: 200, coastSeconds: 0.7,   // the prop takes about 2 s to stop
        needCold: 2, coldC: 20,     // fuel needed at this head temperature...
        warmC: 70,                  // ...falling to none here, and rising below coldC at the same rate
        span: 4,                    // flooded above the need plus this
        show: true,                 // TEST BUILD: a readout on the MFD while the pump runs or the engine cranks
        primeGph: 16.8,             // shown on the fuel flow gauge: pump HI, full rich, full throttle (the G36's, 2026-12-30)
        log: false,                 // print a line every second while the pump runs or the engine cranks
        lowPump: 0.16,              // LO flow compared with HI. Guess
        idleFlow: 0.1,              // share of full flow that gets past a closed throttle
        crankFlow: 0.15,            // the engine's own pump while cranking, compared with HI
        clearRate: 0.8,             // cleared per second of cranking, throttle open, until the engine can fire
        dryColdS: 240, dryHotS: 40, // fuel evaporates with this time constant, cold and at 150 C
        // Vapor in the lines, 0 to 1. Builds after a hot engine stops, and goes as it cools.
        vaporAboveC: 110, vaporMinutes: 10, vaporGoneC: 80, vaporFadeMinutes: 10,
        purgeSeconds: 40,           // HI pump time to clear it (AVweb: 30 to 60 s, mixture at cutoff)
        vaporMax: 0.35              // won't start above this
    };
    var TICK_MS = 20;       // misfire loop
    var SAVE_S = 30;        // how often fouling is saved, if it changed

    var WRITE_MS = 250;     // how often the MFD publishes
    var STALE_S = 5;        // no heartbeat for this long: gauges go back to the sim's own CHT

    var LV_ALIVE = 'L:CNAV_ENG_ALIVE';      // plugin build number, set by the MFD
    var LV_PRIME = 'L:CNAV_ENG_PRIME_GPH_';         // + engine: fuel flow from the electric pump into a stopped engine
    var LV_BEAT = 'L:CNAV_ENG_BEAT';        // wall clock seconds of the last MFD write
    var LV_GAUGES_MFD = 'L:CNAV_ENG_GAUGES_MFD';    // EGT and CHT values redirected on the MFD
    var LV_GAUGES_PFD = 'L:CNAV_ENG_GAUGES_PFD';    // EGT and CHT values redirected on the PFD
    var LV_UNMATCHED = 'L:CNAV_ENG_UNMATCHED';      // 1: a gauge isn't showing the sim's value in C, F or R
    var BUILD = 8;

    // Hottest cylinder: L:CNAV_ENG_CHT_C_1. One cylinder: L:CNAV_ENG_CHT_C_1_4 (engine 1, cylinder 4).
    function lvTemp(kind, engine, cylinder) {
        return 'L:CNAV_ENG_' + kind + '_C_' + engine + (cylinder ? '_' + cylinder : '');
    }
    var SIM = { CHT: 'ENG CYLINDER HEAD TEMPERATURE:', EGT: 'GENERAL ENG EXHAUST GAS TEMPERATURE:' };

    var sdk = window.msfssdk;
    if (!sdk || typeof sdk.registerPlugin !== 'function') return;
    if (window.__CNAV_BARON_ENGINE_PLUGIN__) return;      // registered under two targets: load once

    var isMfd = !!window.g1000nximfd;
    var g1000 = window.g1000nximfd || window.g1000nxipfd || {};
    var Base = g1000.G1000AvionicsPlugin || sdk.AvionicsPlugin;
    if (!Base) return;

    function get(name, unit) { return Number(SimVar.GetSimVarValue(name, unit)); }
    function set(name, value) { SimVar.SetSimVarValue(name, 'number', value); }
    function nowS() { return Date.now() / 1000; }

    // The G36 and G58 packages each carry their own copy of this plugin, and both load. Only one is ours.
    var ours = false;

    function findAircraft() {
        var title = String(SimVar.GetSimVarValue('TITLE', 'string') || '');
        for (var i = 0; i < AIRCRAFT.length; i++) {
            if (AIRCRAFT[i].title.test(title)) { ours = true; return AIRCRAFT[i]; }
        }
        return null;
    }

    // ---- Producer (MFD only, so nothing is calculated twice) --------------------------------

    function lookup(table, x) {
        if (x <= table[0][0]) return table[0][1];
        for (var i = 1; i < table.length; i++) {
            var a = table[i - 1], b = table[i];
            if (x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
        }
        return table[table.length - 1][1];
    }

    /** Engine conditions, shared by its cylinders. */
    function readEngine(e) {
        var oatF = get('AMBIENT TEMPERATURE', 'celsius') * 1.8 + 32;
        var rpm = get('GENERAL ENG RPM:' + e, 'rpm');
        var sigma = get('AMBIENT DENSITY', 'slugs per cubic feet') / 0.0023769;
        if (!(sigma > 0.1)) sigma = 1;
        var ias = Math.max(get('AIRSPEED INDICATED', 'knots'), 0);
        var t = THERMAL;
        var wash = t.propwash * Math.pow(rpm / 2700, 2) * Math.max(0, 1 - ias / 250);
        return {
            oatF: oatF,
            burning: !!get('GENERAL ENG COMBUSTION:' + e, 'bool') && rpm > 300,
            ratio: get('RECIP MIXTURE RATIO:' + e, 'ratio'),
            // Air through the engine: 1 = 29 in Hg, 2700 RPM, 59 F.
            engineAir: Math.max(get('RECIP ENG MANIFOLD PRESSURE:' + e, 'inHG'), 0) / 29 * rpm / 2700 * Math.sqrt(519 / (oatF + 460)),
            coolingAir: (((ias * ias) / 22500 + wash) * sigma + t.still)
                * (1 + t.cowlFlaps * clamp01(get('RECIP ENG COWL FLAP POSITION:' + e, 'percent') / 100))
        };
    }

    /** Where one cylinder is heading, in deg F, and how fast. firing: share of cycles that burn. */
    function cylinderTarget(aircraft, eng, c, firing, oneMag) {
        var t = THERMAL, ratio = eng.ratio * aircraft.mix[c];
        var air = eng.burning ? Math.max(eng.engineAir, 0.02) : 0;
        var egt = eng.oatF;
        if (air > 0) {
            var burn = t.egtPeak + t.egtPerAir * Math.log(air / t.egtRefAir) - lookup(t.egtDrop, ratio) + (oneMag ? t.egtOneMag : 0) + PROBE[c];
            egt = firing * burn + (1 - firing) * (eng.oatF + 200);
        }
        var heat = t.k * Math.pow(air * firing, t.n);
        var cool = Math.pow(eng.coolingAir * aircraft.air[c], t.m);
        var gas = lookup(t.gas, ratio), cht = (cool * eng.oatF + heat * gas) / (cool + heat), lead = t.chtInner * heat;
        return {
            egt: egt,
            cht: cht,
            fins: cht * (1 + lead) - lead * gas,        // the fins when it has settled
            gas: gas, lead: lead,
            chtSeconds: Math.min(t.chtSeconds * 1.4 / (cool + heat), eng.burning ? t.chtSecondsMax : Infinity)
        };
    }

    function createThermal(aircraft, fouling) {
        var engines = null, last = nowS();
        function firing(e, c) {
            var en = fouling.engines[e - 1];
            var l = get('RECIP ENG LEFT MAGNETO:' + e, 'bool') ? missChance(en.L[c]) : 1;
            var r = get('RECIP ENG RIGHT MAGNETO:' + e, 'bool') ? missChance(en.R[c]) : 1;
            return 1 - l * r;
        }
        var api = {
            average: function (e) {
                return engines ? toC(engines[e - 1].cht.reduce(function (a, b) { return a + b; }, 0) / aircraft.cylinders, 'F') : NaN;
            },
            engines: function () { return engines; },
            tick: function () {
                var now = nowS(), dt = Math.min(Math.max(now - last, 0), 1);
                last = now;
                if (fouling.paused(now)) dt = 0;
                dt *= Math.max(get('SIMULATION RATE', 'number') || 1, 0);
                var first = !engines;
                if (first) engines = [];
                for (var e = 1; e <= aircraft.engines; e++) {
                    var eng = readEngine(e);
                    if (first) engines.push({ egt: [], cht: [], fins: [] });
                    var en = engines[e - 1];
                    var oneMag = !!get('RECIP ENG LEFT MAGNETO:' + e, 'bool') !== !!get('RECIP ENG RIGHT MAGNETO:' + e, 'bool');
                    for (var c = 0; c < aircraft.cylinders; c++) {
                        var to = cylinderTarget(aircraft, eng, c, firing(e, c), oneMag);
                        // Loading in with the engine running: start warm. Otherwise start at air temperature.
                        if (first) { en.egt[c] = to.egt; en.cht[c] = to.cht; en.fins[c] = to.fins; }
                        en.egt[c] += (to.egt - en.egt[c]) * (1 - Math.exp(-dt / (eng.burning ? THERMAL.egtSeconds : 30)));
                        en.fins[c] += (to.fins - en.fins[c]) * (1 - Math.exp(-dt / to.chtSeconds));
                        en.cht[c] += ((en.fins[c] + to.lead * to.gas) / (1 + to.lead) - en.cht[c]) * (1 - Math.exp(-dt / THERMAL.chtFastSeconds));
                        set(lvTemp('EGT', e, c + 1), toC(en.egt[c], 'F'));
                        set(lvTemp('CHT', e, c + 1), toC(en.cht[c], 'F'));
                    }
                    set(lvTemp('EGT', e), toC(Math.max.apply(null, en.egt), 'F'));
                    set(lvTemp('CHT', e), toC(Math.max.apply(null, en.cht), 'F'));
                }
                set(LV_BEAT, now);
            },
            print: function () {
                engines.forEach(function (en, i) {
                    var eng = readEngine(i + 1);
                    console.log('Engine ' + (i + 1) + ' deg F, cylinders 1-6: EGT [' + en.egt.map(Math.round).join(', ') + '] CHT ['
                        + en.cht.map(Math.round).join(', ') + '] heading for ['
                        + en.cht.map(function (_, c) { return Math.round(cylinderTarget(aircraft, eng, c, firing(i + 1, c), false).cht); }).join(', ')
                        + '] | F/A ' + eng.ratio.toFixed(4) + ' engine air ' + eng.engineAir.toFixed(2) + ' cooling air ' + eng.coolingAir.toFixed(2)
                        + ' | sim CHT ' + Math.round(fromC(get(SIM.CHT + (i + 1), 'celsius'), 'F')) + ' EGT ' + Math.round(fromC(get(SIM.EGT + (i + 1), 'celsius'), 'F')));
                });
            }
        };
        return api;
    }

    // ---- Spark plug fouling (MFD only) ------------------------------------------------------

    function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

    /** How much a plug's level changes per second, for a plug with rate 1. */
    function foulRate(rpm, ratio, chtC) {
        var f = FOUL;
        if (rpm < f.rpmNone) {
            // Richer than ratioMax doesn't burn: a reading above it is the sim, not the engine.
            var rich = Math.max((Math.min(ratio, f.ratioMax) - f.richFrom) / (f.richFull - f.richFrom), 0);
            var slow = clamp01((f.rpmNone - rpm) / (f.rpmNone - f.rpmFull));
            var cold = 1 + (f.cold - 1) * clamp01((f.warmAbove - chtC) / (f.warmAbove - f.coldBelow));
            return rich * slow * cold / (f.minutes * 60);
        }
        var burn = 0;
        if (rpm > f.burnRpm) burn = clamp01((f.leanFrom - ratio) / (f.leanFrom - f.leanFull)) / f.burnSeconds;
        if (rpm > f.powerRpm) burn = Math.max(burn, 1 / f.powerSeconds);
        return -burn;
    }

    /** Chance that a plug at this level doesn't light its cylinder. */
    function missChance(level) { return clamp01((level - FOUL.missFrom) / (1 - FOUL.missFrom)); }

    function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }

    /** A fouling rate per plug. Each magneto fires three lower plugs (which foul faster) and three upper. */
    function drawRates() {
        var pace = Math.exp(FOUL.pace * gauss());
        function side(offset) {
            return [0, 1, 2, 3, 4, 5].map(function (c) {
                return pace * ((c + offset) % 2 ? FOUL.upper : 1) * Math.exp(FOUL.spread * gauss());
            });
        }
        return { L: side(0), R: side(1) };
    }

    /** How many of a magneto's six cylinders aren't firing, on average. */
    function plugsOut(levels) { return levels.reduce(function (n, l) { return n + missChance(l); }, 0); }

    function createFouling(aircraft) {
        var key = 'CNAV_ENG_FOUL_3_' + aircraft.name;
        var engines = [];
        for (var e = 0; e < aircraft.engines; e++) {
            engines.push({ L: [0, 0, 0, 0, 0, 0], R: [0, 0, 0, 0, 0, 0], rates: drawRates(), carry: 0, missed: 0, ratioPeak: 0 });
        }
        var saved = '', lastSave = nowS(), last = nowS(), simT = NaN, simSeen = nowS();

        function pack() {
            return JSON.stringify(engines.map(function (en) {
                return { L: en.L.map(round3), R: en.R.map(round3), rates: { L: en.rates.L.map(round3), R: en.rates.R.map(round3) } };
            }));
        }
        function round3(x) { return Math.round(x * 1000) / 1000; }

        try {
            if (typeof GetStoredData === 'function') {
                var data = JSON.parse(GetStoredData(key) || '[]');
                data.forEach(function (d, i) {
                    if (!engines[i]) return;
                    ['L', 'R'].forEach(function (m) {
                        for (var c = 0; c < 6; c++) {
                            engines[i][m][c] = clamp01(Number(d[m][c]) || 0);
                            engines[i].rates[m][c] = Number(d.rates[m][c]) || 1;
                        }
                    });
                });
            }
        } catch (e) { console.log('Engine plugin: no saved fouling, starting clean'); }
        saved = pack();

        function save(force) {
            var s = pack();
            if (typeof SetStoredData === 'function' && (force || s !== saved)) { SetStoredData(key, s); saved = s; }
            lastSave = nowS();
        }

        /** The sim's own clock stands still while paused, so nothing should foul or misfire then. */
        function paused(now) {
            var t = get('E:SIMULATION TIME', 'seconds');
            if (t !== simT) { simT = t; simSeen = now; }
            return t > 0 && now - simSeen > 0.5;
        }

        function tick() {
            var now = nowS();
            var dt = Math.min(Math.max(now - last, 0), 0.5);
            last = now;
            if (paused(now)) return;
            for (var e = 1; e <= aircraft.engines; e++) {
                var en = engines[e - 1];
                if (!get('GENERAL ENG COMBUSTION:' + e, 'bool')) continue;
                var rpm = get('GENERAL ENG RPM:' + e, 'rpm');
                if (!(rpm > 300)) continue;
                var ratio = get('RECIP MIXTURE RATIO:' + e, 'ratio');
                if (ratio > en.ratioPeak) en.ratioPeak = ratio;
                var d = foulRate(rpm, ratio, api.chtC(e)) * dt * (api.speed || 1);
                if (d > 0 && !api.started(e)) d = 0;    // a start that's being held off isn't a running engine
                if (d > 0 && Math.max.apply(null, en.L.concat(en.R)) === 0) en.rates = drawRates();
                for (var c = 0; c < 6; c++) {
                    // Burn-off isn't scaled by the plug's rate: a slow fouler cleans as fast as the others.
                    en.L[c] = clamp01(en.L[c] + d * (d > 0 ? en.rates.L[c] : 1));
                    en.R[c] = clamp01(en.R[c] + d * (d > 0 ? en.rates.R[c] : 1));
                }
                var left = !!get('RECIP ENG LEFT MAGNETO:' + e, 'bool');
                var right = !!get('RECIP ENG RIGHT MAGNETO:' + e, 'bool');
                if (!left && !right) { en.carry = 0; continue; }
                // A cylinder misses when none of its live plugs lights it. With both magnetos on that takes two bad plugs.
                var chance = en.L.map(function (l, c) { return (left ? missChance(l) : 1) * (right ? missChance(en.R[c]) : 1); });
                if (!(Math.max.apply(null, chance) > 0)) { en.carry = 0; continue; }
                // Four stroke: each cylinder fires every other turn.
                en.carry += rpm / 120 * aircraft.cylinders * dt;
                var misses = 0;
                while (en.carry >= 1) {
                    en.carry--;
                    if (Math.random() < chance[Math.floor(Math.random() * 6)]) misses++;
                }
                if (misses) {
                    en.missed += misses;
                    SimVar.SetSimVarValue('GENERAL ENG PCT MAX RPM:' + e, 'percent',
                        Math.max(rpm - misses * aircraft.kick, 300) / aircraft.maxRpm * 100);
                }
            }
            if (now - lastSave > SAVE_S) save(false);
        }

        var api = {
            speed: 1,
            started: function () { return true; },      // replaced by the priming model
            /** Cylinders with no spark from either magneto's plug, on average. */
            dead: function (e) {
                var en = engines[e - 1];
                return en.L.reduce(function (n, l, c) { return n + missChance(l) * missChance(en.R[c]); }, 0);
            },
            tune: FOUL,
            start: START,
            aircraft: aircraft,
            thermal: THERMAL,
            paused: paused,
            chtC: function (e) { return get(SIM.CHT + e, 'celsius'); },     // replaced by the model
            tick: tick,
            engines: engines,
            show: function () {
                engines.forEach(function (en, i) {
                    var n = i + 1;
                    console.log('Engine ' + n + ': L [' + en.L.map(round3).join(', ') + '] R [' + en.R.map(round3).join(', ')
                        + '] F/A ' + get('RECIP MIXTURE RATIO:' + n, 'ratio').toFixed(4)
                        + ' RPM ' + Math.round(get('GENERAL ENG RPM:' + n, 'rpm')) + ' misses ' + en.missed
                        + ' rate ' + (foulRate(get('GENERAL ENG RPM:' + n, 'rpm'), get('RECIP MIXTURE RATIO:' + n, 'ratio'),
                            api.chtC(n)) * FOUL.minutes * 60).toFixed(2)
                        + ' | cylinders out: L ' + plugsOut(en.L).toFixed(2) + ' R ' + plugsOut(en.R).toFixed(2));
                });
            },
            setFoul: function (level, mag) {
                engines.forEach(function (en) {
                    ['L', 'R'].forEach(function (m) {
                        if (mag && mag !== m) return;
                        for (var c = 0; c < 6; c++) en[m][c] = clamp01(level * SET_PATTERN[c]);
                    });
                });
                save(true); api.show();
            },
            clean: function () { api.setFoul(0); }
        };
        return api;
    }

    // ---- Priming, flooding and vapor lock (MFD only) -----------------------------------------

    /** How much fuel an engine at this head temperature needs, and how much floods it. */
    function primeRange(chtC) {
        var need = Math.max(0, START.needCold * (START.warmC - chtC) / (START.warmC - START.coldC));
        return { need: need, flood: need + START.span };
    }

    function createStarting(aircraft, fouling, thermal) {
        var engines = [], last = nowS();
        for (var i = 0; i < aircraft.engines; i++) engines.push({ busy: false, fuel: 0, vapor: 0, running: null, held: false, cap: null, gph: null });

        function verdict(en, chtC) {
            var r = primeRange(chtC);
            if (en.vapor > START.vaporMax) return 'vapor lock';
            if (en.fuel < r.need) return 'needs prime';
            if (en.fuel > r.flood) return 'flooded';
            return 'ready';
        }

        /**
         * 0 off, 1 HI, START.lowPump LO, from the cockpit switch: 0 HI, 1 LO, 2 OFF (David's test in the G58,
         * 2026-12-30). Fuel pressure tells whether the pump really runs, so a switch left on with no power
         * doesn't prime. GENERAL ENG FUEL PUMP ON can't: in the G58 it stays 0 with the pump at 25 psi.
         */
        function pumpFlow(e) {
            var sw = get('B:FUEL_Pump_' + e, 'number');
            if (sw === 2 || !(get('GENERAL ENG FUEL PRESSURE:' + e, 'psi') > 1)) return 0;
            return sw === 1 ? START.lowPump : 1;
        }

        /**
         * Holds off a start by keeping the RPM at cranking speed, then letting the prop coast to a stop when the
         * key is released. The G58 ignores the fuel valve commands that work in the G36 (2026-12-30), and its
         * RPM does follow this write: the misfires use it too.
         * Once held, it stays held until the sim's engine stops burning or the starter is used again, so an
         * engine can't start by itself when the prime is added.
         */
        function hold(e, on, rpm, dt) {
            var en = engines[e - 1], s = START;
            en.held = on;
            if (!on) { en.cap = null; return; }
            if (get('GENERAL ENG STARTER ACTIVE:' + e, 'bool')) en.cap = s.crankRpm;
            else en.cap = (en.cap === null ? Math.min(rpm, s.crankRpm) : en.cap) * Math.exp(-dt / s.coastSeconds);
            if (rpm > en.cap + 5) {
                SimVar.SetSimVarValue('GENERAL ENG PCT MAX RPM:' + e, 'percent', en.cap / aircraft.maxRpm * 100);
            }
        }

        /** What the fuel flow gauge shows for a stopped engine: see flowLogic. */
        function primeFlow(e, gph) {
            var en = engines[e - 1];
            gph = Math.round(gph * 10) / 10;
            if (gph !== en.gph) { en.gph = gph; set(LV_PRIME + e, gph); }
        }

        function step(e, dt) {
            var s = START, en = engines[e - 1];
            var burning = !!get('GENERAL ENG COMBUSTION:' + e, 'bool'), rpm = get('GENERAL ENG RPM:' + e, 'rpm');
            var chtC = thermal.average(e);
            // Loading in with the engine running, or restarting in the air: never interfere.
            if (en.running === null) en.running = burning;
            if (!get('SIM ON GROUND', 'bool')) { en.running = burning; en.fuel = 0; hold(e, false); primeFlow(e, 0); return; }
            if (en.running) {
                en.busy = false;
                if (!burning) en.running = false;
                en.fuel = 0; en.vapor = 0;
                hold(e, false);
                primeFlow(e, 0);
                return;
            }
            var mix = clamp01(get('GENERAL ENG MIXTURE LEVER POSITION:' + e, 'percent') / 100);
            var thr = clamp01(get('GENERAL ENG THROTTLE LEVER POSITION:' + e, 'percent') / 100);
            var open = s.idleFlow + (1 - s.idleFlow) * thr;
            var pump = pumpFlow(e);
            var cranking = rpm > 50;
            primeFlow(e, s.primeGph * pump * mix * open);
            en.busy = pump > 0 || cranking;
            // Vapor: heat soak after shutdown, purged by the pump, which sends fuel back to the tank at cutoff.
            if (chtC > s.vaporAboveC && pump < 1) en.vapor += dt / (s.vaporMinutes * 60);
            if (chtC < s.vaporGoneC) en.vapor -= dt / (s.vaporFadeMinutes * 60);
            en.vapor = clamp01(en.vapor - pump * dt / s.purgeSeconds);
            // Fuel into the cylinders, less what evaporates and what cranking blows out.
            en.fuel += (pump + (cranking ? s.crankFlow : 0)) * mix * open * (1 - en.vapor) * dt;
            var hot = clamp01((chtC - s.coldC) / (150 - s.coldC));
            en.fuel *= Math.exp(-dt / (s.dryColdS + (s.dryHotS - s.dryColdS) * hot));
            // Clearing stops at the middle of the range that starts: a real engine fires on the way down, so with
            // the magnetos on it can't be cranked dry. The sim won't fire at cutoff; it does once the mixture comes up.
            var spark = !!get('RECIP ENG LEFT MAGNETO:' + e, 'bool') || !!get('RECIP ENG RIGHT MAGNETO:' + e, 'bool');
            var floor = spark ? primeRange(chtC).need + s.span / 2 : 0;
            if (cranking && en.fuel > floor) en.fuel = Math.max(floor, en.fuel - s.clearRate * open * (1 - mix) * dt);
            en.fuel = Math.max(en.fuel, 0);

            var starter = !!get('GENERAL ENG STARTER ACTIVE:' + e, 'bool');
            var blocked = s.method === 'rpm' && (verdict(en, chtC) !== 'ready' || (en.held && burning && !starter));
            hold(e, blocked && (rpm > 5 || starter), rpm, dt);
            if (!blocked && burning && rpm > 400) en.running = true;
        }

        /** One line per engine at the bottom of the MFD, and for a minute after, or while a cylinder is dead. No console needed. */
        var box = null, showUntil = 0, lastShow = 0;
        function show(now) {
            if (now - lastShow < 0.25) return;
            lastShow = now;
            if (engines.some(function (en, i) { return en.busy || fouling.dead(i + 1) > 0.2; })) showUntil = now + 60;
            var on = START.show && now < showUntil;
            if (!box) {
                if (!on) return;
                box = document.createElement('div');
                box.style.cssText = 'position:absolute;left:180px;bottom:70px;z-index:9999;padding:6px 10px;background:#000;'
                    + 'color:#0f0;border:1px solid #0f0;font-size:14px;line-height:19px;white-space:pre;';
                document.body.appendChild(box);
            }
            box.style.display = on ? 'block' : 'none';
            if (!on) return;
            var lines = engines.map(function (en, i) {
                var e = i + 1, chtC = thermal.average(e), r = primeRange(chtC), pump = pumpFlow(e);
                return 'ENG ' + e + '  ' + (en.running ? 'running' : verdict(en, chtC)) + (en.held ? '  HOLDING' : '')
                    + '  fuel ' + en.fuel.toFixed(1) + ' (' + r.need.toFixed(1) + ' to ' + r.flood.toFixed(1) + ')  CHT ' + Math.round(chtC)
                    + ' C  pump ' + (pump === 0 ? 'off' : pump === 1 ? 'HI' : 'LO') + '  psi ' + Math.round(get('GENERAL ENG FUEL PRESSURE:' + e, 'psi'))
                    + '  RPM ' + Math.round(get('GENERAL ENG RPM:' + e, 'rpm')) + '  burning ' + get('GENERAL ENG COMBUSTION:' + e, 'bool')
                    + '  starter ' + get('GENERAL ENG STARTER ACTIVE:' + e, 'bool');
            });
            fouling.engines.forEach(function (en, i) {
                lines.push('ENG ' + (i + 1) + '  plugs out L ' + plugsOut(en.L).toFixed(1) + ' R ' + plugsOut(en.R).toFixed(1) + '  dead cylinders ' + fouling.dead(i + 1).toFixed(1)
                    + '  F/A ' + get('RECIP MIXTURE RATIO:' + (i + 1), 'ratio').toFixed(3) + ' (highest ' + en.ratioPeak.toFixed(3) + ')');
            });
            box.textContent = lines.join('\n') + '\n(build ' + BUILD + ')';
        }

        var lastLog = 0;
        var api = {
            engines: engines,
            tick: function () {
                var now = nowS(), dt = Math.min(Math.max(now - last, 0), 0.5);
                last = now;
                if (fouling.paused(now)) return;
                for (var e = 1; e <= aircraft.engines; e++) step(e, dt);
                try { show(now); } catch (err) { START.show = false; }
                if (START.log && now - lastLog >= 1 && engines.some(function (en) { return en.busy; })) { lastLog = now; api.print(); }
            },
            print: function () {
                engines.forEach(function (en, i) {
                    var e = i + 1, chtC = thermal.average(e), r = primeRange(chtC);
                    console.log('Engine ' + e + ': ' + (en.running ? 'running' : verdict(en, chtC)) + ' | fuel ' + en.fuel.toFixed(1)
                        + ' (needs ' + r.need.toFixed(1) + ', floods at ' + r.flood.toFixed(1) + ') vapor ' + en.vapor.toFixed(2)
                        + ' CHT ' + Math.round(chtC) + ' C | method ' + START.method + (en.held ? ', holding' : '')
                        + ' | pump ' + (pumpFlow(e) === 0 ? 'off' : pumpFlow(e) === 1 ? 'HI' : 'LO') + ' (B ' + get('B:FUEL_Pump_' + e, 'number') + ')'
                        + ' mixture ' + Math.round(get('GENERAL ENG MIXTURE LEVER POSITION:' + e, 'percent')) + '% throttle ' + Math.round(get('GENERAL ENG THROTTLE LEVER POSITION:' + e, 'percent')) + '%'
                        + ' psi ' + get('GENERAL ENG FUEL PRESSURE:' + e, 'psi').toFixed(1) + ' GPH ' + get('ENG FUEL FLOW GPH:' + e, 'gallons per hour').toFixed(1)
                        + ' | RPM ' + Math.round(get('GENERAL ENG RPM:' + e, 'rpm')) + ' burning ' + get('GENERAL ENG COMBUSTION:' + e, 'bool')
                        + ' valve ' + get('GENERAL ENG FUEL VALVE:' + e, 'bool'));
                });
            }
        };
        return api;
    }

    // ---- Consumer (MFD and PFD) -------------------------------------------------------------

    function toC(v, unit) { return unit === 'F' ? (v - 32) / 1.8 : unit === 'R' ? v / 1.8 - 273.15 : v; }
    function fromC(c, unit) { return unit === 'F' ? c * 1.8 + 32 : unit === 'R' ? (c + 273.15) * 1.8 : c; }

    /**
     * Stands in for a gauge's value logic (hottest cylinder). We can't read which unit the G58's gauge
     * uses (its panel.xml is encrypted), so compare what the stock logic returns with the sim's value
     * in each unit and keep the match. No match, or no heartbeat: return the stock value.
     */
    function tempLogic(stock, kind, engine) {
        var unit = null;
        function findUnit(v) {
            var c = get(SIM[kind] + engine, 'celsius');
            var best = null, bestErr = 2;       // deg C
            ['C', 'F', 'R'].forEach(function (u) {
                var err = Math.abs(toC(v, u) - c);
                if (err < bestErr) { best = u; bestErr = err; }
            });
            return best;
        }
        /** Our value in the gauge's unit, or the stock value if we have none. */
        function read(v, cylinder) {
            try {
                if (!unit) {
                    unit = findUnit(v);
                    if (!unit) { set(LV_UNMATCHED, 1); return v; }
                    set(LV_UNMATCHED, 0);
                }
                if (!(Math.abs(nowS() - get(LV_BEAT, 'number')) < STALE_S)) return v;
                var ours = get(lvTemp(kind, engine, cylinder), 'number');
                return isFinite(ours) ? fromC(ours, unit) : v;
            } catch (e) {
                return v;
            }
        }
        var out = {
            __cnavTemp: true,
            cylinder: function (n) { return read(Number(stock.getValueAsNumber()), n); },
            getValueAsNumber: function (context) { return read(Number(stock.getValueAsNumber(context))); },
            getValue: function (context) { return out.getValueAsNumber(context); },
            getValueAsString: function (context) { return String(out.getValueAsNumber(context)); }
        };
        return out;
    }

    /**
     * WT's bar graph (CylinderSet) takes one value and multiplies it by a random factor per cylinder.
     * Give each bar its own cylinder instead. Recognised by its fields: class names may be minified.
     */
    function takeOverBars(bars) {
        var logic = bars && bars.props && bars.props.value;
        if (!logic || !logic.__cnavTemp || !Array.isArray(bars.columnMap)
            || typeof bars.updateValue !== 'function' || typeof bars.onAfterRender !== 'function') return;
        var afterRender = bars.onAfterRender, update = bars.updateValue, select = bars.setSelectedCylinder;
        var follow = true;      // the hottest cylinder stays selected until the pilot picks one
        function temp(i) { return logic.cylinder(i + 1); }
        function hottest() {
            var best = bars.selectedCyl || 0;
            for (var i = 0; i < bars.columnMap.length; i++) if (temp(i) > temp(best) + 0.5) best = i;
            return best;
        }
        bars.getHottestCylinder = hottest;
        bars.setSelectedCylinder = function (n) { follow = false; select.call(bars, n); };
        bars.updateValue = function () {
            if (!bars.columnMap.length) return;
            if (follow && !bars.leanAssist) select.call(bars, hottest());
            update.call(bars, Math.round(temp(bars.selectedCyl)));
        };
        bars.onAfterRender = function (node) {
            afterRender.call(bars, node);
            bars.columnMap.forEach(function (column, i) {
                var cyl = { factor: 1, lastReading: 0, setTarget: function () { return cyl.lastReading = Math.round(temp(i)); } };
                column.cylinder = cyl;
            });
            bars.updateValue();
            setInterval(function () { try { bars.updateValue(); } catch (e) {} }, WRITE_MS);
        };
    }

    /**
     * Fuel flow gauge: adds the flow from the electric pump into a stopped engine, which the POH start
     * procedure watches. The sim's volumetric flow is engine air x mixture, so it's 0 without RPM.
     */
    function flowLogic(stock, engine) {
        var out = {
            __cnavFlow: true,
            getValueAsNumber: function (context) {
                var v = Number(stock.getValueAsNumber(context));
                try {
                    if (!(Math.abs(nowS() - get(LV_BEAT, 'number')) < STALE_S)) return v;
                    var ours = get(LV_PRIME + engine, 'number');
                    return ours > v ? ours : v;
                } catch (e) { return v; }
            },
            getValue: function (context) { return out.getValueAsNumber(context); },
            getValueAsString: function (context) { return String(out.getValueAsNumber(context)); }
        };
        return out;
    }

    function isFuelFlow(cfg) {
        return /fuel_?flow/i.test(String(cfg.id || '')) || /\bF(UEL )?FLOW\b/i.test(String(cfg.title || ''));
    }

    function gaugeKind(cfg) {
        var id = String(cfg.id || ''), title = String(cfg.title || '');
        if (/cht|cylinder_?head/i.test(id) || /\bCHT\b/i.test(title)) return 'CHT';
        if (/egt|exhaust_?gas/i.test(id) || /\bEGT\b/i.test(title)) return 'EGT';
        return null;
    }

    /** Redirects every EGT and CHT gauge in a page, including those inside columns. Returns how many values. */
    function redirect(specs, aircraft) {
        var n = 0;
        (specs || []).forEach(function (spec) {
            var cfg = spec && (spec.configuration || spec);     // columns in a group are bare
            if (!cfg) return;
            n += redirect(cfg.columns, aircraft) + redirect(cfg.gauges, aircraft);
            if (isFuelFlow(cfg)) {
                for (var f = 1; f <= aircraft.engines; f++) {
                    var v = cfg['value' + f];
                    if (v && !v.__cnavFlow) cfg['value' + f] = flowLogic(v, f);
                }
                return;
            }
            var kind = gaugeKind(cfg);
            if (!kind) return;
            // The G1000 plugin labels the G36's CHT pointer "1". It shows the hottest cylinder.
            if (kind === 'CHT' && aircraft.engines === 1 && cfg.cursorText1 === '1') {
                cfg.cursorText1 = String(aircraft.air.indexOf(Math.min.apply(null, aircraft.air)) + 1);
            }
            for (var e = 1; e <= aircraft.engines; e++) {
                var key = 'value' + e;
                if (cfg[key] && !cfg[key].__cnavTemp) { cfg[key] = tempLogic(cfg[key], kind, e); n++; }
            }
        });
        return n;
    }

    class EnginePlugin extends Base {
        onInstalled() {
            try {
                this.aircraft = findAircraft();
                if (!this.aircraft || !isMfd) return;
                var aircraft = this.aircraft;
                set(LV_ALIVE, BUILD);
                var fouling = window.CNAV = createFouling(aircraft);
                var thermal = createThermal(aircraft, fouling);
                fouling.temps = thermal.print;
                fouling.thermalModel = thermal;
                fouling.chtC = thermal.average;
                thermal.tick();
                setInterval(function () { try { thermal.tick(); } catch (e) {} }, WRITE_MS);
                setInterval(function () { try { fouling.tick(); } catch (e) {} }, TICK_MS);
                var starting = createStarting(aircraft, fouling, thermal);
                fouling.fuel = starting.print;
                fouling.starting = starting;
                fouling.started = function (e) { return starting.engines[e - 1].running !== false; };
                setInterval(function () { try { starting.tick(); } catch (e) {} }, TICK_MS);
            } catch (e) {
                console.error('Engine plugin: onInstalled', e);
            }
        }

        // WT calls this without `this`.
        onComponentCreated(component) {
            try { if (ours) takeOverBars(component); } catch (e) { console.error('Engine plugin: bars', e); }
        }

        // Runs after every plugin's onInstalled and before the EIS is drawn (WTG1000_MFD.tsx and
        // WTG1000_PFD.tsx). So the Lean page that slavadon's plugin adds is already there,
        // whichever plugin loads first.
        onMenuSystemInitialized() {
            try {
                if (!this.aircraft) return;
                var inst = document.querySelector(isMfd ? 'wtg1000-mfd' : 'wtg1000-pfd');
                var gc = inst && inst.airframeOptions && inst.airframeOptions.gaugeConfig;
                var n = 0;
                if (gc) {
                    n = redirect(gc.enginePage, this.aircraft)
                        + redirect(gc.leanPage, this.aircraft)
                        + redirect(gc.systemPage, this.aircraft);
                }
                set(isMfd ? LV_GAUGES_MFD : LV_GAUGES_PFD, n);
                console.log('Engine plugin build ' + BUILD + ': ' + this.aircraft.name + ', '
                    + n + ' EGT/CHT value(s) redirected on the ' + (isMfd ? 'MFD' : 'PFD'));
            } catch (e) {
                console.error('Engine plugin: onMenuSystemInitialized', e);
            }
        }
    }

    window.__CNAV_BARON_ENGINE_PLUGIN__ = BUILD;
    sdk.registerPlugin(EnginePlugin);
})();
