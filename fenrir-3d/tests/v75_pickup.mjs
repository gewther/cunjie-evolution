import assert from 'node:assert/strict';
import {T,asset,load} from './helpers/rig.mjs';
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {fitJaw}=await import(asset('src/jaw.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {handRig}=await import(asset('src/handRig.js'));
const {pickupCamera}=await import(asset('src/embodiment.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact}=await import(asset('src/contact.js'));
const {beginPickup,advancePickup,respond,pickupPose,deathArchive,holdTime}=await import(asset('src/pickupPlayer.js'));

const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
fitJaw(model);
const jaw=model.getObjectByName('Mandible');
const hands=handRig(unit);
const motion=createMotion(unit,()=>({hits:0}));
const rig=bodyRig(unit);

// 1. Low quality hides gauntlets at rest, but active pickup side stays visible.
hands.update(0,null,.016);
assert(!hands.hands.L.mesh.visible&&!hands.hands.R.mesh.visible);
hands.update(0,'R',.016);
assert(!hands.hands.L.mesh.visible&&hands.hands.R.mesh.visible);
hands.update(2,null,.016);
assert(hands.hands.L.mesh.visible&&hands.hands.R.mesh.visible);

// 2. Stoop dodge cancels pickup into miss and increments dodges.
{
  const run=escapeRun(),c=contact(run,false);
  run.locked=false;run.player.x=0;run.player.z=10;
  beginPickup(run,new T.Vector3(0,0,0),0);
  advancePickup(run,.5);
  assert.equal(c.pickup.stage,'stoop');
  run.player.x=6; // Dodge clear of the palm footprint.
  advancePickup(run,.1);
  assert.equal(c.pickup.stage,'miss');
  assert.equal(c.dodges,1);
  advancePickup(run,1.2);
  assert.equal(c.pickup,null);
}

// 3. Personality branches (calm, wry, bold): survival putdown & distinct physical deaths.
for(const [temper,survive,failDeath] of [
  ['calm',['look','look'],'devour'],
  ['wry',['grip','look'],'drop'],
  ['bold',['look','grip'],'crush']
]){
  // Survival branch across 10/30/60/120 Hz
  for(const hz of [10,30,60,120]){
    const dt=1/hz;
    const run=escapeRun(),c=contact(run,true);
    run.locked=false;run.hunt.temper=temper;run.player.x=0;run.player.z=10;
    beginPickup(run,new T.Vector3(0,0,0),0);
    for(let i=0;i<Math.ceil(4.2*hz);i++)advancePickup(run,dt);
    assert.equal(c.pickup?.stage,'hold',`${temper}@${hz}Hz reached hold`);
    for(const act of survive)assert(respond(run,act),`${temper} accepted ${act}`);
    assert.equal(c.pickup.stage,'putdown',`${temper}@${hz}Hz entered putdown`);
    for(let i=0;i<Math.ceil(4.5*hz);i++)advancePickup(run,dt);
    assert.equal(c.pickup,null,`${temper}@${hz}Hz returned cleanly`);
    assert(c.truce>4&&c.ending===null,`${temper}@${hz}Hz granted post-putdown grace`);
  }
  // Timeout failure branch -> exact personality death (step smoothly to observe death stage)
  const run=escapeRun(),c=contact(run,false);
  run.locked=false;run.hunt.temper=temper;run.player.x=0;run.player.z=10;
  beginPickup(run,new T.Vector3(0,0,0),0);
  let sawDeathStage=false;
  for(let i=0;i<Math.ceil((1.4+2.4+holdTime[temper]+5)*20);i++){
    advancePickup(run,.05);
    if(c.pickup?.stage===failDeath)sawDeathStage=true;
    if(c.ending)break;
  }
  assert(sawDeathStage,`${temper} timeout enters ${failDeath}`);
  assert.equal(c.pickup,null);
  assert.equal(c.ending,failDeath,`${temper} ends with ${failDeath}`);
}

// 4. Bold loose-window struggle escape vs early struggle crush.
{
  const run=escapeRun(),c=contact(run,false);
  run.locked=false;run.hunt.temper='bold';run.player.x=0;run.player.z=10;
  beginPickup(run,new T.Vector3(0,0,0),0);
  advancePickup(run,1.4+2.4+.5);
  assert(!c.pickup.loose);
  respond(run,'fight');
  assert.equal(c.pickup.stage,'crush','Struggling during tight grip triggers crush');

  const run2=escapeRun(),c2=contact(run2,false);
  run2.locked=false;run2.hunt.temper='bold';run2.player.x=0;run2.player.z=10;
  beginPickup(run2,new T.Vector3(0,0,0),0);
  advancePickup(run2,1.4+2.4+1.95);
  assert(c2.pickup.loose,'Bold enters loose grip window');
  respond(run2,'fight');
  assert.equal(c2.pickup.stage,'putdown');assert(c2.pickup.escape);
}

// 5. 360-degree & 5-preset clearance verification across palm hold, crush, drop & devour.
const cam=new T.PerspectiveCamera(45,16/9,.08,600);
const canvas={style:{opacity:'1'}};
const driveCam=pickupCamera(unit,hands);
const chest=model.getObjectByName('Chest'),head=model.getObjectByName('Head');
const cPos=new T.Vector3(),hPos=new T.Vector3(),anchor=new T.Vector3(),q=new T.Quaternion();

for(const [name,values] of Object.entries(profiles)){
  rig.resize(values,()=>{});rig.apply();
  for(const yaw of [0,Math.PI/2,-Math.PI/3,Math.PI]){
    unit.position.set(0,0,0);unit.rotation.set(0,yaw,0);unit.updateMatrixWorld(true);
    const run=escapeRun(),c=contact(run,true);
    run.locked=false;run.player.set?.(0,10);
    run.player.x=Math.sin(yaw)*10;run.player.z=Math.cos(yaw)*10;
    const p=beginPickup(run,unit.position,yaw);
    for(const [stage,time] of [['hold',1],['crush',2.1],['devour',2.6],['drop',2.1]]){
      p.stage=stage;p.time=time;p.pose=pickupPose(p,false);
      motion.restore();
      motion.update(0,{turn:0,forward:0,brain:run,reduced:false},false);
      unit.updateMatrixWorld(true);
      hands.setPose(p.side,p.pose);hands.update(2,p.side,1);
      hands.palmAnchor(p.side,anchor,q);
      assert(anchor.toArray().every(Number.isFinite),`${name} ${stage} anchor finite`);
      chest.getWorldPosition(cPos);head.getWorldPosition(hPos);
      cam.position.set(run.player.x,1.7,run.player.z);
      driveCam(cam,run,canvas,false);
      assert(cam.position.toArray().every(Number.isFinite),`${name} ${stage} cam finite`);
      if(stage==='hold'||stage==='crush'){
        assert(cam.position.distanceTo(cPos)>2.8*unit.scale.x,`${name} ${stage} clears chest`);
        assert(cam.position.distanceTo(hPos)>2.5*unit.scale.x,`${name} ${stage} clears head`);
      }
      if(stage==='devour'){
        assert(jaw.rotation.x>.35,`${name} jaw open during devour`);
        assert(cam.position.distanceTo(hPos)>1.6*unit.scale.x,`${name} devour cam clears head core`);
      }
      if(stage==='drop'){
        assert(cam.position.y>=.239,`${name} drop never clips under floor: ${cam.position.y}`);
      }
    }
    motion.cancel();
  }
  rig.restore();
}

// 6. Death archive persistence & hostile-storage resilience.
const store=new Map();
const mock={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
assert.deepEqual(deathArchive('drop',mock),['drop']);
assert.deepEqual(deathArchive('crush',mock),['drop','crush']);
assert.deepEqual(deathArchive('drop',mock),['drop','crush']);
assert.deepEqual(deathArchive('devour',mock),['drop','crush','devour']);
assert.deepEqual(deathArchive('invalid',mock),['drop','crush','devour']);
assert.deepEqual(deathArchive('drop',{getItem(){throw Error('blocked');}}),[]);

console.log('V75 pickup, gauntlet rig, 5-preset clearance and archive PASS');
