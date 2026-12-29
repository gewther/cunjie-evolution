// Node 24+, run with node tests/director.mjs from fenrir-3d/.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

const asset = path => new URL('../dist/' + path, import.meta.url);
registerHooks({
  resolve(name, ctx, next) {
    if (name === 'three') return { shortCircuit: true, url: asset('vendor/three/three.module.js').href };
    return next(name, ctx);
  },
});

const T = await import('three');
const { CG_DURATION, SHOTS, CUES, shotAt, cueAt, sampleCamera } = await import(asset('src/director.js'));

// 1. Continuous 20-shot coverage across exact 180s timeline.
assert.equal(CG_DURATION, 180);
assert.equal(SHOTS.length, 20);
assert.equal(SHOTS[0].start, 0);
assert.equal(SHOTS.at(-1).end, CG_DURATION);
for (let i = 1; i < SHOTS.length; i++) {
  assert.equal(SHOTS[i].start, SHOTS[i - 1].end, `gap/overlap before ${SHOTS[i].id}`);
  assert(SHOTS[i].end > SHOTS[i].start, `non-positive duration in ${SHOTS[i].id}`);
}
// Bookend S02 and S20 share the exact same bus-shelter camera anchor.
assert.deepEqual(SHOTS[1].posA, SHOTS[19].posA);
assert.equal(SHOTS[1].fovA, SHOTS[19].fovA);

// 2. Dialogue cues ordered, bounded, and preserve both signature callbacks.
for (let i = 0; i < CUES.length; i++) {
  const c = CUES[i];
  assert(c.at >= 0 && c.end <= CG_DURATION && c.end > c.at, `invalid cue ${i}`);
  if (i > 0) assert(c.at >= CUES[i - 1].at, `out-of-order cue ${i}`);
}
assert.equal(
  CUES.filter(c => c.text.includes('我说了，这一脚不落你身上。')).length,
  2,
  'promise callback must appear twice',
);
assert(CUES.some(c => c.text.includes('上次是我点头放你走。这次换你点头，格维。')));
assert(CUES.some(c => c.text.includes('别装没看见——这次可是你点的头。')));

// 3. Deterministic 60fps camera sampling across all 10,800 frames.
const pos = new T.Vector3(), tgt = new T.Vector3();
for (let frame = 0; frame <= CG_DURATION * 60; frame++) {
  const t = frame / 60;
  const sample = sampleCamera(t, pos, tgt);
  assert(sample.shot && sample.shot.id === shotAt(t).id);
  assert(Number.isFinite(sample.fov) && sample.fov >= 28 && sample.fov <= 66);
  assert(pos.toArray().every(Number.isFinite));
  assert(tgt.toArray().every(Number.isFinite));
  assert(pos.distanceTo(tgt) > 0.5, `degenerate camera target at t=${t}`);
}
assert.equal(cueAt(0), null);
assert.equal(cueAt(23)?.speaker, '调度台');
assert.equal(cueAt(150), null); // 4.5s pure rain silence in S18

console.log('Director 20-shot 180s timeline, bookend framing, cues & 60fps sampling PASS');
