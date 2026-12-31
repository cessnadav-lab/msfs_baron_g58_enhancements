/**
 * TEMPORARY: finds the G58's hidden light circuits (number, name and amps). The stock systems.cfg is encrypted,
 * and overriding circuit.N needs its exact number and Name. Delete this file and its two lines in
 * Plugins/cessnadav-baron-engine-plugin.xml when the light loads are in systems.cfg.
 *
 * Shows a box on the MFD each time a circuit starts or stops drawing current. Reads only, writes nothing.
 * An unknown name reads like some other circuit, so a name counts only if its amps come on AND go off with
 * the numbered circuit: switch one light on, wait, then off again.
 */
(function () {
    'use strict';
    if (window.__CNAV_BARON_CIRCUIT_PROBE__) return;
    window.__CNAV_BARON_CIRCUIT_PROBE__ = true;
    var MAX = 100, ON = 0.02;
    var STATES = ['LANDING', 'TAXI', 'NAV', 'STROBE', 'BEACON', 'WING', 'RECOGNITION', 'LOGO', 'PANEL', 'CABIN'];

    function read(name, unit) {
        try { return Number(SimVar.GetSimVarValue(name, unit)) || 0; } catch (e) { return 0; }
    }
    function ampsOf(ref) { return read('ELECTRICAL CIRCUIT AMPS:' + ref, 'amperes'); }

    /** Likely names, from the spellings in Asobo's G36: LandingLight, CabinLight_1, Pedestal_Light... */
    function names() {
        var out = {}, bases = ['Landing', 'Taxi', 'Nav', 'Navigation', 'Strobe', 'Beacon', 'Wing', 'Ice', 'WingIce',
            'Recognition', 'Logo', 'Tail', 'TailFlood', 'Flood'];
        bases.forEach(function (b) {
            ['', 'Left', 'Right', 'L_', 'R_', 'Left_', 'Right_'].forEach(function (pre) {
                [b + 'Light', b + 'Lights', b + '_Light', b + '_Lights', 'Light_' + b, 'Lights_' + b, 'Light' + b].forEach(function (n) {
                    ['', '_1', '_2', '1', '2', '_L', '_R', 'L', 'R', '_Left', '_Right', 'Left', 'Right'].forEach(function (post) {
                        if (!(pre && post)) out[pre + n + post] = 1;
                    });
                });
            });
        });
        return Object.keys(out);
    }

    function createProbe(render) {
        var exists = null, last = null, found = {}, order = [], all = names();
        return {
            found: found,
            tick: function () {
                if (!exists) {
                    exists = [];
                    for (var i = 1; i <= MAX; i++) if (read('ELECTRICAL CIRCUIT EXISTS:' + i, 'bool')) exists.push(i);
                    if (!exists.length) for (i = 1; i <= MAX; i++) exists.push(i);
                }
                var now = {}, changed = [];
                exists.forEach(function (n) {
                    now[n] = ampsOf(n);
                    if (last && (last[n] > ON) !== (now[n] > ON)) changed.push(n);
                });
                var first = !last;
                last = now;
                // A master switch or an engine start changes many at once: not a light.
                if (first || !changed.length || changed.length > 4) return;
                var reads = {};
                all.forEach(function (name) { reads[name] = ampsOf("'" + name + "'_n"); });
                changed.forEach(function (n) {
                    var f = found[n] || (found[n] = { amps: 0, names: null, sure: false, lights: '' });
                    if (order.indexOf(n) < 0) order.push(n);
                    if (now[n] > ON) {
                        f.amps = now[n];
                        f.lights = STATES.filter(function (s) { return read('LIGHT ' + s, 'bool'); }).join('+').toLowerCase();
                        var hits = all.filter(function (name) { return Math.abs(reads[name] - now[n]) < 0.01; });
                        f.names = f.sure && hits.length ? f.names.filter(function (x) { return hits.indexOf(x) >= 0; }) : hits;
                    } else if (f.names) {
                        f.names = f.names.filter(function (name) { return reads[name] < ON; });
                        f.sure = true;
                    }
                });
                render(order.map(function (n) {
                    var f = found[n], names = f.names || [];
                    return 'circuit ' + n + '  ' + f.amps.toFixed(2) + ' A  lights on: ' + (f.lights || '-') + '  name: '
                        + (!f.sure ? 'switch it off to confirm' : names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') : 'not found');
                }), exists.length);
            }
        };
    }
    window.__CNAV_CREATE_PROBE__ = createProbe;     // for the test

    var box = null;
    function render(lines, count) {
        if (!box) {
            box = document.createElement('div');
            box.style.cssText = 'position:absolute;left:180px;top:90px;z-index:9999;padding:6px 10px;background:#000;'
                + 'color:#0ff;border:1px solid #0ff;font-size:14px;line-height:19px;white-space:pre;';
            document.body.appendChild(box);
        }
        box.textContent = 'LIGHT CIRCUITS: one light at a time, on 3 s, then off 3 s  (' + count + ' circuits)\n' + lines.slice(-16).join('\n');
    }

    var sdk = window.msfssdk, isMfd = !!window.g1000nximfd;
    if (!sdk || !isMfd) return;
    class CircuitProbe extends (window.g1000nximfd.G1000AvionicsPlugin || sdk.AvionicsPlugin) {
        onInstalled() {
            if (!/BARON\b.*\bENHANCED\b/i.test(String(SimVar.GetSimVarValue('TITLE', 'string')))) return;
            var probe = createProbe(render);
            setInterval(function () { try { probe.tick(); } catch (e) {} }, 1000);
        }
    }
    sdk.registerPlugin(CircuitProbe);
})();
