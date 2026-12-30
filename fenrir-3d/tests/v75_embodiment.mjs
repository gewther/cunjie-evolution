import assert from 'node:assert/strict';
import {T,asset,load} from './helpers/rig.mjs';
const {embodiment}=await import(asset('src/embodiment.js'));
const {handRig}=await import(asset('src/handRig.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact}=await import(asset('src/contact.js'));
const {beginPickup,pickupPose}=await import(asset('src/pickupPlayer.js'));

const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
assert.equal(shell.skeleton.bones.length,27,'Original 27-bone skeleton must remain untouched');

const scene=new T.Scene();
const camera=new T.PerspectiveCamera(45,16/9,.08,600);
scene.add(camera);
const hands=handRig(unit);
const events=[];
const vars={};
const visor={style:{setProperty(k,v){vars[k]=v;}}};
const body=embodiment(camera,scene,(cue,power)=>events.push([cue,power]),visor);

// Verify strict geometry and draw-call budget (<= 2200 tris, <= 6 draw calls).
const meshes=[body.arms.mesh,body.legs.mesh,hands.hands.L.mesh,hands.hands.R.mesh];
let totalTris=0;
for(const mesh of meshes){
  const pos=mesh.geometry.attributes.position;
  assert(pos.count>0&&pos.array.every(Number.isFinite),mesh.name+' vertices finite');
  totalTris+=mesh.geometry.index.count/3;
}
assert(meshes.length<=6,`Draw calls ${meshes.length} exceeded budget 6`);
assert(totalTris<=2200,`Triangles ${totalTris} exceeded budget 2200`);
console.log('V75 geometry budget:',totalTris,'tris /',meshes.length,'draw calls');

const run=escapeRun(),c=contact(run,true);
run.locked=false;
camera.position.set(0,1.7,10);camera.rotation.set(0,0,0,'YXZ');

// Neutral standing view hides arms and boots so main view stays clean.
body.update(.016,run,false);
assert(!body.arms.mesh.visible,'Arms hidden when idle');
assert(!body.legs.mesh.visible,'Boots hidden when looking level');

// Looking down reveals boots; looking back up hides them.
camera.rotation.x=-.72;
body.update(.016,run,false);
assert(body.legs.mesh.visible,'Boots visible when looking down');
camera.rotation.x=.1;
body.update(.016,run,false);
assert(!body.legs.mesh.visible,'Boots hidden again when looking up');

// Radio call brings up left arm with radio and emits PTT beep; wave hides radio.
c.talk('call');
body.update(.05,run,false);
assert(body.arms.mesh.visible&&body.arms.radio.scale.x===1,'Radio raised on call');
assert(events.some(([cue])=>cue==='ptt'),'PTT cue emitted');

c.talk('wave');
body.update(.05,run,false);
assert(body.arms.mesh.visible&&body.arms.radio.scale.x===0,'Radio stowed on wave');

// Low energy fatigue triggers breathing cue and reduced-motion damps bob amplitude.
events.length=0;
run.energy=.18;run.moving=true;run.running=true;c.actionTime=0;
let fullBob=0,redBob=0;
for(let i=0;i<24;i++){
  camera.position.y=1.7;
  const r=body.update(.08,run,false);
  fullBob=Math.max(fullBob,Math.abs(r.bob));
}
assert(events.some(([cue])=>cue==='breath'),'Breath cue emitted under fatigue');
assert(fullBob>0&&fullBob<=.012,'Breath bob bounded within 1.2 cm');
for(let i=0;i<24;i++){
  camera.position.y=1.7;
  const r=body.update(.08,run,true);
  redBob=Math.max(redBob,Math.abs(r.bob));
}
assert(redBob<fullBob*.25,'Reduced motion damps breathing bob');

// Downed brace shows arms, visor rain splash and emits tinnitus.
events.length=0;
c.down=true;c.fall=1;
const braceState=body.update(.05,run,false);
assert(braceState.brace&&body.arms.mesh.visible,'Brace posture active when down');
assert(Number(vars['--splash'])>.9,'Visor splash set on knockdown');
assert(events.some(([cue])=>cue==='tinnitus'),'Tinnitus emitted on knockdown');

// Carried devour state drives visor steam fog and hides limbs once dead.
c.down=false;c.fall=0;
const p=beginPickup(run,new T.Vector3(0,0,0),0);
p.stage='devour';p.time=2.5;p.pose=pickupPose(p,false);
body.update(.05,run,false);
assert(Number(vars['--steam'])>.5,'Devour drives visor steam');
assert(body.arms.mesh.visible&&body.legs.mesh.visible,'Carried limbs visible midair');

c.die('devour');
body.update(.05,run,false);
assert(!body.arms.mesh.visible&&!body.legs.mesh.visible,'Limbs hidden after death');
assert(Number(vars['--crack'])>.8,'Visor crack present immediately after death');

console.log('V75 embodiment PASS');
