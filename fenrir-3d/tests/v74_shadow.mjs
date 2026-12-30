import assert from 'node:assert/strict';
import {T,load,asset} from './helpers/rig.mjs';
const {createMotion}=await import(asset('src/motion.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {clearance}=await import(asset('src/footprint.js'));
const {pursuit}=await import(asset('src/pursuit.js'));
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();
unit.add(model);
const rig=bodyRig(unit);
for(const [name,values] of Object.entries(profiles)){
  let motion,contacts=0;
  rig.resize(values,size=>{motion=createMotion(unit,()=>{contacts++;},size);});
  rig.apply();
  const handle=motion.suspend();
  const step=dt=>{motion.restore();motion.update(dt,{turn:0,forward:0},false);};
  for(let i=0;i<240;i++)step(1/60);
  assert.equal(contacts,0,name);
  assert.equal(motion.pressure,handle);
  const before=handle.land;
  step(0);assert.equal(before,handle.land);
  handle.held=false;
  for(let i=0;i<210;i++)step(1/60);
  assert.equal(contacts,1,name);
  motion.suspend();step(.1);motion.cancel();assert(!motion.busy);
  const run=escapeRun();
  run.locked=false;
  run.view(2*unit.scale.x,5*unit.scale.x,0,0);
  for(let i=0;i<180;i++){
    run.sense(1/60,unit.position,unit.rotation.y);
    motion.restore();motion.update(1/60,{turn:0,forward:0,brain:run},false);
  }
  assert(run.hunt.inside,name+' projected forefoot');
  assert.equal(run.hunt.attack.marks.length,5);
  motion.cancel();rig.restore();
}
rig.resize(profiles.标准,()=>{});rig.apply();
for(const hz of [30,60,120])for(const dodge of [false,true]){
  unit.position.set(0,0,0);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
  const run=escapeRun(),dt=1/hz;
  run.locked=false;run.view(2,5,0,0);
  const motion=createMotion(unit,()=>({hits:0}));
  for(let i=0;i<hz*7&&!run.result;i++){
    if(dodge&&i>=hz*5)run.view(2+(i/hz-5)*6.4,5,0,0);
    run.sense(dt,unit.position,unit.rotation.y);
    motion.restore();motion.update(dt,{turn:0,forward:0,brain:run},false);
    if(i===hz*3){
      assert(!run.result&&run.hunt.inside);
      const marks=run.hunt.attack.marks;
      assert.equal(marks.length,5);
      assert(clearance(run.player,marks).distance<0);
      assert(clearance({x:100,z:0},marks).distance>0);
    }
  }
  assert.equal(run.result,dodge?'':'caught',hz+' hz');
  motion.cancel();
}
const player={x:0,z:1},hunt=pursuit(player);
const a=hunt.plan({x:0,z:0},0,1);
const pads=[{x:0,z:1,w:1,d:1,y:0,yaw:0}];
hunt.sample(a,pads,5.5,5.9,false);
player.x=1.2;
hunt.sample(a,pads,5.7,5.9,false);
hunt.sample(a,pads,5.9,5.9,false);
assert(!hunt.caught&&hunt.nearMiss>0&&hunt.stagger>0);
console.log('V74 pressure, projection, pause, dodge, capture and near miss PASS');
