import assert from 'node:assert/strict';
import {T,asset,load} from './helpers/rig.mjs';
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {embodiment,pinnedCamera}=await import(asset('src/embodiment.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact}=await import(asset('src/contact.js'));
const {beginPinned,respondPinned,advancePinned,pinnedChoices,tryPinnedStruggle}=await import(asset('src/pinned.js'));

const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
assert.equal(shell.skeleton.bones.length,27,'Original 27-bone skeleton untouched');

function mkRun(temper){
  const run=escapeRun(),c=contact(run,true,()=>0);
  run.locked=false;run.hunt.temper=temper;run.player.x=1.5;run.player.z=8;
  beginPinned(run,new T.Vector3(0,0,0),0);
  return {run,c};
}

// 1. Calm branches: breakdown -> crush (no mercy); name + calm_yield -> escape + betrayArmed; stare -> seamless 23m pickup
{
  const {run,c}=mkRun('calm');
  assert.equal(pinnedChoices(c.pinned).length,4);
  assert(respondPinned(run,'break'));
  assert.equal(c.pinned.stage,'round2');assert.equal(c.pinned.armPose,'break');
  assert(respondPinned(run,'break'));
  assert.equal(c.pinned.stage,'crush','Calm crushes player who breaks down');
  advancePinned(run,2.5);
  assert.equal(c.pinned,null);assert.equal(c.ending,'signal');

  const r2=mkRun('calm');
  respondPinned(r2.run,'name');
  respondPinned(r2.run,'calm_yield');
  assert.equal(r2.c.pinned.stage,'escape');
  advancePinned(r2.run,1.5);
  assert.equal(r2.c.pinned,null);assert(r2.c.truce>=5&&r2.c.betrayArmed,'Calm mercy arms betray check');

  const r3=mkRun('calm');
  respondPinned(r3.run,'name');
  respondPinned(r3.run,'stare');
  advancePinned(r3.run,1.2);
  assert.equal(r3.c.pinned,null);
  assert.equal(r3.c.pickup?.stage,'lift','Calm stare chains seamlessly into 23m palm pickup');
}

// 2. Wry branches: fake lift gap -> crawl escapes; humiliating break/stay -> seamless 09 asphalt drag
{
  const {run,c}=mkRun('wry');
  respondPinned(run,'break');
  assert.equal(c.pinned.stage,'round2');
  assert(c.pinned.gapWindow>1,'Wry round 2 opens hydraulic fake-lift gap window');
  assert(pinnedChoices(c.pinned)[0].highlight,'Gap choice highlights crawl escape');
  respondPinned(run,'crawl');
  advancePinned(run,1.5);
  assert.equal(c.pinned,null);assert(c.truce>=4&&c.ending===null,'Crawling through wry gap escapes');

  const r2=mkRun('wry');
  respondPinned(r2.run,'break');
  respondPinned(r2.run,'break'); // Humiliating thanks -> trap triggers drag
  advancePinned(r2.run,1.3);
  assert.equal(r2.c.pinned,null);
  assert.equal(r2.c.hazard?.kind,'drag','Wry humiliating thanks chains seamlessly into asphalt drag');
}

// 3. Bold branches: push opens gap -> crawl escapes; pure breakdown -> shameful release; push then breakdown -> 23m pickup
{
  const {run,c}=mkRun('bold');
  respondPinned(run,'push');
  assert(c.pinned.gapWindow>.8,'Bold push opens weight-shift crawl window');
  respondPinned(run,'crawl');
  advancePinned(run,1.5);
  assert(c.truce>=3&&c.ending===null,'Bold crawl escape succeeds');

  const r2=mkRun('bold');
  respondPinned(r2.run,'break');
  respondPinned(r2.run,'break');
  advancePinned(r2.run,1.5);
  assert(r2.c.truce>=3&&r2.c.ending===null,'Bold pure breakdown gets shamed release');

  const r3=mkRun('bold');
  respondPinned(r3.run,'push');
  respondPinned(r3.run,'break');
  advancePinned(r3.run,1.2);
  assert.equal(r3.c.pickup?.stage,'lift','Bold push-then-break chains into 23m palm pickup');
}

// 4. Futile movement struggle: stick input yields zero translation + mudSlip cue + cooldown
{
  const {run,c}=mkRun('calm');
  assert.equal(run.pace(.1,true,true),0,'Movement pace locked to 0 while pinned');
  tryPinnedStruggle(run,0,1,.05);
  assert(c.pinned.strugglePulse>.9&&c.pinned.lastCue==='mudSlip','Struggle pulses & emits mudSlip');
  assert(c.hintText.includes('压住'),'Struggle shows silent pinned hint');
}

// 5. Multi-rate determinism (10/30/60/120 Hz) across full timeout crush
for(const hz of [10,30,60,120]){
  const dt=1/hz;
  const {run,c}=mkRun('calm');
  for(let i=0;i<Math.ceil(25*hz);i++){
    advancePinned(run,dt);
    if(c.ending)break;
  }
  assert.equal(c.pinned,null);
  assert(c.ending!==null,`Pinned timeout finishes deterministically at ${hz}Hz`);
}

// 6. 5-preset 3D leg IK, pinnedCamera clearance & embodiment arm poses
const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,16/9,.08,600);
scene.add(cam);
const canvas={style:{opacity:'1'}};
const visor={style:{setProperty(){}}};
const body=embodiment(cam,scene,()=>{},visor);
const drivePin=pinnedCamera(unit,()=>{});
const motion=createMotion(unit,()=>({hits:0}));
const rig=bodyRig(unit);

for(const [name,values] of Object.entries(profiles)){
  rig.resize(values,()=>{});rig.apply();
  for(const pose of ['brace','push','break','crawl']){
    unit.position.set(0,0,-10);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
    const {run,c}=mkRun('wry');
    c.pinned.armPose=pose;c.pinned.armTime=1.5;c.pinned.height=pose==='break'?.56:.78;
    motion.restore();
    motion.update(0,{turn:0,forward:0,brain:run,reduced:false},false);
    unit.updateMatrixWorld(true);
    assert(drivePin(cam,run,canvas,false),`${name}/${pose} pinned camera active`);
    assert(cam.position.toArray().every(Number.isFinite),`${name}/${pose} finite`);
    assert(cam.position.y>=.25&&cam.position.y<=.45,`${name}/${pose} supine height valid: ${cam.position.y}`);
    assert(Math.abs(cam.position.x)<=15.3,`${name}/${pose} inside boulevard`);
    const st=body.update(.05,run,false);
    assert(st.pin&&body.arms.mesh.visible,`${name}/${pose} first-person arms visible`);
    motion.cancel();
  }
  rig.restore();
}

console.log('V75.3 pinned underfoot multi-round plea, breakdown, struggle & 5-preset checks PASS');
