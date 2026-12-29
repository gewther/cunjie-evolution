// Node 24+, run with node tests/v71_weight.mjs from fenrir-3d/.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const asset = path => new URL('../dist/' + path, import.meta.url);
registerHooks({
  resolve(name, ctx, next) {
    if (name === 'three') return { shortCircuit: true, url: asset('vendor/three/three.module.js').href };
    return next(name, ctx);
  },
});

const T = await import('three');
const { GLTFLoader } = await import(asset('vendor/three/addons/loaders/GLTFLoader.js'));
const { createMotion } = await import(asset('src/motion.js'));
const { secondary } = await import(asset('src/secondary.js'));
const { linkage } = await import(asset('src/linkage.js'));
const { footShadows } = await import(asset('src/graphics.js'));
const { dialogue } = await import(asset('src/radio.js'));
const { writeComplicity } = await import(asset('src/complicity.js'));

const glb = readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));

function buildSkeleton() {
  const parts = nodes.map(n => {
    const b = new T.Bone();
    b.name = T.PropertyBinding.sanitizeNodeName(n.name);
    if (n.translation) b.position.fromArray(n.translation);
    if (n.rotation) b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n, i) => n.children?.forEach(j => parts[i].add(parts[j])));
  const unit = new T.Group();
  unit.add(parts.find(b => b.name === 'Root'));
  return unit;
}

// 1. Multi-rate V71 whole-body weight transfer, support lock, arm/tail/head secondary & post-stop settle.
for (const hz of [10, 30, 60, 120]) {
  const dt = 1 / hz;
  const unit = buildSkeleton();
  let uneven = () => 0;
  const motion = createMotion(unit, () => {}, {}, () => {}, (x, z) => uneven(x, z));
  const pos = name => unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  const pelvis = unit.getObjectByName('Pelvis');
  const basePelvisX = pelvis.position.x;

  // Step 1: Pre-step lateral shift before swing foot breaks ground.
  motion.restore();
  motion.update(0, { forward: 0, turn: 0, plaza: true }, false);
  const footL0 = pos('FootL'), footR0 = pos('FootR');
  let shiftedEarly = false, maxDrift = 0;
  for (let i = 1; i <= Math.ceil(0.2 * hz); i++) {
    motion.restore();
    motion.update(dt, { forward: 1, turn: 0, plaza: true }, false);
    if (i * dt <= 0.12 && Math.abs(pelvis.position.x - basePelvisX) > 0.08) shiftedEarly = true;
    maxDrift = Math.max(maxDrift, Math.min(pos('FootL').distanceTo(footL0), pos('FootR').distanceTo(footR0)));
  }
  assert(shiftedEarly, `${hz} Hz: pelvis must shift laterally before toe-off`);
  assert(maxDrift < 1e-9, `${hz} Hz: support foot slipped (${maxDrift})`);

  // Step 2: Walk then halt — verify grounded support stays locked while residual settle decays.
  for (let i = 0; i < 2 * hz; i++) {
    motion.restore();
    motion.update(dt, { forward: 1, turn: 0, plaza: true }, false);
  }
  let settledFrames = 0;
  let prevL = pos('FootL'), prevR = pos('FootR'), stopDrift = 0;
  for (let i = 0; i < 3 * hz; i++) {
    motion.restore();
    motion.update(dt, { forward: 0, turn: 0, plaza: true }, false);
    if (!motion.busy) {
      settledFrames++;
      if (settledFrames > 1) {
        stopDrift = Math.max(stopDrift, pos('FootL').distanceTo(prevL), pos('FootR').distanceTo(prevR));
      }
    }
    prevL = pos('FootL');
    prevR = pos('FootR');
  }
  assert(settledFrames > 4 && stopDrift < 1e-9, `${hz} Hz: post-stop settle moved planted feet (${stopDrift})`);

  // Step 3: Secondary V71 channels (arm follow-through, tail pitch dragX, head roll/yaw stab, stop pulse).
  const root = new T.Group(), pBone = new T.Bone(), spine = new T.Bone();
  const chest = new T.Bone(), head = new T.Bone();
  root.add(pBone); pBone.add(spine); spine.add(chest); chest.add(head);
  const tails = Array.from({ length: 5 }, () => new T.Bone());
  tails.forEach((b, i) => (tails[i - 1] ?? pBone).add(b));
  const arms = Array.from({ length: 4 }, () => new T.Bone());
  chest.add(arms[0], arms[2]); arms[0].add(arms[1]); arms[2].add(arms[3]);
  const layer = secondary({ root, pelvis: pBone, spine, chest, head, tails, arms });
  const all = [spine, chest, head, ...tails, ...arms];
  const clear = () => all.forEach(b => b.quaternion.identity());

  layer.apply(dt, 'walk');
  layer.impact(1.0);
  layer.apply(dt, 'walk');
  let armPeak = 0, tailXPeak = 0, headRollPeak = 0;
  for (let i = 0; i < 2 * hz; i++) {
    clear();
    if (i < Math.ceil(0.3 * hz)) root.rotation.y += 1.2 * dt;
    layer.apply(dt, i < Math.ceil(0.4 * hz) ? 'walk' : null);
    armPeak = Math.max(armPeak, Math.abs(arms[0].rotation.x));
    tailXPeak = Math.max(tailXPeak, Math.abs(tails[4].rotation.x));
    headRollPeak = Math.max(headRollPeak, Math.abs(head.rotation.z));
    for (const b of all) assert(b.quaternion.toArray().every(Number.isFinite));
  }
  assert(armPeak > 0.015 && armPeak < 0.16, `${hz} Hz: arm follow-through out of range (${armPeak})`);
  assert(tailXPeak > 0.005 && tailXPeak <= 0.056, `${hz} Hz: tail vertical dragX out of range (${tailXPeak})`);
  assert(headRollPeak > 0.001, `${hz} Hz: head roll stabilization missing`);

  // Reduced motion must silence secondary arm & tail drag cleanly.
  layer.reset();
  layer.impact(1.2);
  clear();
  layer.apply(dt, 'walk', { reduced: true });
  clear();
  layer.apply(dt, null, { reduced: true });
  assert(Math.abs(arms[0].rotation.x) < 1e-12);
  assert(Math.abs(tails[4].rotation.x) < 1e-12);

  // StoryFoot terrain conformance on sloped ground.
  uneven = (x, z) => 0.05 * z;
  motion.storyFoot('L', new T.Vector3(4.3, 0, 2.0), 0);
  const tiltedY = unit.getObjectByName('FootL').quaternion.x;
  assert(Number.isFinite(tiltedY) && Math.abs(tiltedY) > 0.001, `${hz} Hz: storyFoot should conform to slope`);
  console.log(`${hz} Hz V71 weight, support lock, arm/tail/head secondary & slope PASS`);
}

// 2. V71 Sole pad slope conformance & independent toe-claw load splay/airborne curl.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
const require = createRequire(import.meta.url);
const D = await require('../dist/vendor/three/draco/gltf/draco_wasm_wrapper.js')({
  wasmBinary: readFileSync(asset('vendor/three/draco/gltf/draco_decoder.wasm')),
});
const loader = new GLTFLoader().setDRACOLoader({
  preload() {},
  decodeDracoFile(data, done, ids, types) {
    const dec = new D.Decoder(), mesh = new D.Mesh(), g = new T.BufferGeometry();
    try {
      const status = dec.DecodeArrayToMesh(new Uint8Array(data), data.byteLength, mesh);
      assert(status.ok(), status.error_msg());
      for (const [key, id] of Object.entries(ids)) {
        const attr = dec.GetAttributeByUniqueId(mesh, id);
        const width = attr.num_components(), bytes = 4 * width * mesh.num_points();
        const ptr = D._malloc(bytes);
        dec.GetAttributeDataArrayForAllPoints(mesh, attr, D.DT_FLOAT32, bytes, ptr);
        g.setAttribute(key, new T.BufferAttribute(new globalThis[types[key]](new Float32Array(D.HEAPU8.buffer, ptr, bytes / 4)), width));
        D._free(ptr);
      }
      const bytes = mesh.num_faces() * 12, ptr = D._malloc(bytes);
      dec.GetTrianglesUInt32Array(mesh, bytes, ptr);
      g.setIndex(new T.BufferAttribute(new Uint32Array(D.HEAPU8.buffer, ptr, bytes / 4).slice(), 1));
      D._free(ptr);
      done(g);
    } finally {
      D.destroy(mesh); D.destroy(dec);
    }
  },
});
const load = name => loader.parseAsync(Uint8Array.from(readFileSync(asset('assets/' + name + '.glb'))).buffer, '');
const { scene: model } = await load('fenrir_v3_rigged_web');
const { scene: hardware } = await load('linkage');
const rigUnit = new T.Group(), cam = new T.PerspectiveCamera();
rigUnit.add(model);
let terrain = () => 0;
const refreshLink = linkage(rigUnit, model, hardware, (x, z) => terrain(x, z));
refreshLink(cam, 2, true);
const innerL = hardware.getObjectByName('InnerToePadL');
const outerL = hardware.getObjectByName('OuterToePadL');
const heelL = hardware.getObjectByName('HeelPadL');
assert(innerL.rotation.y < -0.02 && outerL.rotation.y > 0.02, 'grounded toe claws must splay symmetrically outward');
assert(Math.abs(innerL.position.y - 0.045) < 0.001, 'V70 vertical sole offset preserved');

// Sloped pavement pitches grounded heel/toe pads cleanly.
terrain = (x, z) => 0.08 * z;
refreshLink(cam, 2, true);
assert(Math.abs(heelL.rotation.x) > 0.02 && Math.abs(heelL.rotation.x) <= 0.141, 'heel pad must conform to terrain pitch');

// Raised foot releases load and curls toes downward in air.
terrain = () => -2.0;
refreshLink(cam, 2, true);
assert(innerL.rotation.x > 0.04 && outerL.rotation.x > 0.04, 'airborne toe claws must relax downward');
console.log('V71 sole slope conformance & independent toe-claw articulation PASS');

// 3. V71 Sculpted contact shadows + tail proximity shadow.
const mockCtx = () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} });
const savedDoc = globalThis.document;
const savedStorage = globalThis.localStorage;
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const makeEl = () => ({
  textContent: '', hidden: false, dataset: {},
  setAttribute() {}, querySelector: () => ({ textContent: '' }),
  getContext: mockCtx, width: 0, height: 0,
});
globalThis.document = {
  createElement: makeEl,
  getElementById: makeEl,
};
const shadowGroup = new T.Group();
const updateShadows = footShadows(shadowGroup);
const ankle = new T.Object3D(), toe = new T.Object3D();
ankle.name = 'FootL'; toe.name = 'ToesL'; ankle.add(toe); toe.position.z = 3;
const anklePos = new T.Vector3(0, 2.55, 0), tailNear = new T.Vector3(0, 2.0, -4.0), tailHigh = new T.Vector3(0, 14.0, -4.0);
updateShadows([ankle], [anklePos], { foot: 1, scale: 1 }, false, tailNear);
const core = shadowGroup.children[0], penumbra = shadowGroup.children[2], tailMesh = shadowGroup.children[4];
assert(core.material.opacity > 0.85, 'planted contact shadow core must be dense at night');
assert(tailMesh.visible && tailMesh.material.opacity > 0.1, 'low tail must cast proximity shadow');
const plantedCoreOpacity = core.material.opacity;
const plantedPenumbraScale = penumbra.scale.x;
anklePos.y = 8.55;
updateShadows([ankle], [anklePos], { foot: 1, scale: 1 }, false, tailHigh);
assert(core.material.opacity < plantedCoreOpacity * 0.25, 'core shadow must drop sharply when foot lifts');
assert(penumbra.scale.x > plantedPenumbraScale + 2, 'overhead penumbra must swell as foot rises');
assert(!tailMesh.visible, 'high tail shadow must hide');
console.log('V71 sculpted contact shadow & tail proximity shadow PASS');

// 4. Phase 1 live complicity refresh in radio.js without reload.
const radio = dialogue({ speak() {}, stop() {} });
assert.equal(radio.dispatch('格维，报一下位置。'), '格维，报一下位置。');
writeComplicity('silent_accomplice', globalThis.localStorage);
assert.equal(radio.dispatch('格维，报一下位置。'), '07，报一下位置。');
globalThis.document = savedDoc;
globalThis.localStorage = savedStorage;
console.log('Phase 1 live complicity refresh in radio.js PASS');
