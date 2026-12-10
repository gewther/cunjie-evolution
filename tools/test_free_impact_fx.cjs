'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/free-impact-v6.js', 'utf8');
const match = source.match(/function freeImpactFxEnabled\(\)\s*\{[\s\S]*?\n\}/);
assert(match, 'Free/Fenrir impact runtime must define a shared effects preference gate');

const sandbox = {
 window: {__xlImmersionPrefs: {}},
 realmPrefs: {impactFx: true},
 realmMood: {}
};
vm.runInNewContext(match[0] + '\nthis.enabled = freeImpactFxEnabled;', sandbox);
assert.equal(sandbox.enabled(), true, 'default settings preserve visual effects');
sandbox.window.__xlImmersionPrefs.lowEffects = true;
assert.equal(sandbox.enabled(), false, 'lowEffects disables optional impact visuals');
sandbox.window.__xlImmersionPrefs.lowEffects = false;
sandbox.window.__xlImmersionPrefs.reduceMotion = true;
assert.equal(sandbox.enabled(), false, 'reduceMotion disables optional impact visuals');
sandbox.window.__xlImmersionPrefs.reduceMotion = false;
sandbox.realmPrefs.impactFx = false;
assert.equal(sandbox.enabled(), false, 'impactFx preference disables optional impact visuals');
sandbox.realmPrefs.impactFx = true;
sandbox.realmMood.lowEffects = true;
assert.equal(sandbox.enabled(), false, 'realm low-effects mode disables optional impact visuals');

assert.match(source, /if\(impactFx&&freeIsFenrir&&fState&&fState\.grinding/);
assert.match(source, /if\(impactFx\)for\(const d of freeSpray\)/);
assert.match(source, /if\(impactFx\)for\(const p of freePuffs\)/);
assert.match(source, /!freeImpactFxEnabled\(\)\)\{oc\.style\.transform='';oc\.style\.transformOrigin='';freeOldSetYoff\(!freeImpactFxEnabled\(\)\?0:off\)/,
 'lowEffects must zero out legacy --yoff camera shake in addition to clearing transform');
assert.match(source, /if\(fState&&typeof fState\.onLanding==='function'\)fState\.onLanding\(event\)/,
 'disabling visuals must preserve the Fenrir landing/gameplay event');

const bridgeSource = fs.readFileSync('src/fenrir-scene-bridge.js', 'utf8');
assert.match(bridgeSource, /suppressShake\s*=\s*!!\(prefs\?\.reduceMotion\s*\|\|\s*prefs\?\.lowEffects/,
 'Fenrir scene bridge must suppress impactKick camera shake in lowEffects mode');
const immersionSource = fs.readFileSync('src/immersion-v1.js', 'utf8');
assert.match(immersionSource, /if\(pause\|\|slow\|\|isReducedMotion\(\)\|\|isLowEffects\(\)/,
 'Immersion breathing zoom / hit-stop micro-jolt must be suppressed in lowEffects mode');
console.log('Free/Fenrir low-effects tests passed: shared preference gate, rain/spray/ripple/shake suppression, gameplay events preserved.');
