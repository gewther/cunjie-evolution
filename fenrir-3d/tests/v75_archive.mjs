import assert from 'node:assert/strict';
import {T,asset,load} from './helpers/rig.mjs';
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact,endings}=await import(asset('src/contact.js'));
const {ARCHIVE_CATALOG,ARCHIVE_IDS,HAZARD_KINDS,readArchive,recordArchive,beginHazard,advanceHazard,nearestCar}=await import(asset('src/fatalities.js'));
const {hazardCamera}=await import(asset('src/embodiment.js'));
const {FEED_LINES}=await import(asset('src/dialogueBank.js'));

const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
assert.equal(shell.skeleton.bones.length,27,'Original 27-bone skeleton untouched');

// 1. Archive catalog integrity: 10 distinct entries, complete endings & feed lines.
assert.equal(ARCHIVE_CATALOG.length,10,'Archive has exactly 10 fatalities');
assert.equal(new Set(ARCHIVE_IDS).size,10,'All 10 archive IDs are unique');
for(const item of ARCHIVE_CATALOG){
  assert(item.title.length>=2&&item.clue.length>=8&&item.note.length>=8,item.id+' metadata complete');
  if(item.id!=='stomp'){
    assert(endings[item.id],`${item.id} exists in endings`);
    assert(FEED_LINES[item.id]?.length===2,`${item.id} has 2 post-death feed lines`);
  }
}

// 2. Archive storage: unlock all 10 + count increment + hostile storage resilience.
const store=new Map();
const mock={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
for(const id of ARCHIVE_IDS)recordArchive(id,mock);
recordArchive('tail',mock);
const summary=readArchive(mock);
assert.equal(summary.unlocked.length,10,'All 10 fatalities unlocked');
assert.equal(summary.counts.tail,2,'Repeated fatality increments count');
assert.equal(summary.counts.betray,1);
assert.deepEqual(recordArchive('tail',{getItem(){throw Error('denied');}}),[]);

// 3. Windup dodge interrupts hazard cleanly for windup-enabled hazards.
for(const kind of ['tail','kick','car','drag']){
  const run=escapeRun(),c=contact(run,false,()=>0);
  run.locked=false;run.player.x=0;run.player.z=6;
  beginHazard(run,kind,new T.Vector3(0,0,0),0);
  assert.equal(c.hazard.stage,'windup');
  advanceHazard(run,.3);
  run.player.x=5; // Dodge > 3.4m away from start
  advanceHazard(run,.1);
  assert.equal(c.hazard,null,`${kind} windup interrupted by dodge`);
  assert.equal(c.dodges,1);
}

// 4. Betrayal trap: mercy truce triggers behind-the-back name call; looking back kills, ignoring survives.
{
  const run=escapeRun(),c=contact(run,false,()=>0);
  run.locked=false;run.hunt.temper='wry';run.player.x=0;run.player.z=10;run.yaw=0;
  c.talk('yield');
  assert(c.truce>0&&c.betrayArmed);
  // Advance until truce drops below 3.6s -> behind call fires
  for(let i=0;i<25;i++)c.tick(.1,new T.Vector3(0,0,0),0);
  assert(c.betrayWindow>0,'Betrayal look-back window armed');
  // Looking away survives the whole window
  for(let i=0;i<40;i++)c.tick(.1,new T.Vector3(0,0,0),0);
  assert.equal(c.hazard,null,'Not looking back survives betrayal trap');
  assert.equal(c.ending,null);

  // Now test looking back toward Fenrir -> triggers betray fatality
  const run2=escapeRun(),c2=contact(run2,false,()=>0);
  run2.locked=false;run2.hunt.temper='calm';run2.player.x=0;run2.player.z=10;run2.yaw=0;
  c2.talk('yield');
  for(let i=0;i<45;i++)c2.tick(.1,new T.Vector3(0,0,0),0);
  assert(c2.betrayWindow>0);
  run2.yaw=Math.PI; // Turn directly back toward Fenrir at origin
  for(let i=0;i<10;i++)c2.tick(.1,new T.Vector3(0,0,0),0);
  assert.equal(c2.hazard?.kind,'betray','Looking back triggers betray fatality');
  advanceHazard(run2,3);
  assert.equal(c2.ending,'betray');
}

// 5. All 6 new hazards run deterministically across 10/30/60/120 Hz and finish with exact ending.
for(const kind of HAZARD_KINDS){
  for(const hz of [10,30,60,120]){
    const dt=1/hz;
    const run=escapeRun(),c=contact(run,true,()=>0);
    run.locked=false;run.player.x=0;run.player.z=8;
    beginHazard(run,kind,new T.Vector3(0,0,0),0,{rehearsal:true});
    for(let i=0;i<Math.ceil(4.5*hz);i++){
      advanceHazard(run,dt);
      if(c.ending)break;
    }
    assert.equal(c.ending,kind,`${kind}@${hz}Hz ends cleanly`);
    assert.equal(c.hazard,null);
  }
}

// 6. Crash car geometry budget & camera bounds across all 6 new fatalities and 5 body presets.
const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,16/9,.08,600);
const canvas={style:{opacity:'1'}};
const vars={};
const visor={style:{setProperty(k,v){vars[k]=v;}}};
const hCam=hazardCamera(unit,scene,visor);
const carTris=hCam.car.mesh.geometry.index.count/3;
assert(carTris>0&&carTris<=240,`Crash car tris ${carTris} within budget 240`);
assert(!hCam.car.mesh.visible,'Crash car hidden at rest');

const motion=createMotion(unit,()=>({hits:0}));
const rig=bodyRig(unit);
for(const [name,values] of Object.entries(profiles)){
  rig.resize(values,()=>{});rig.apply();
  for(const kind of HAZARD_KINDS){
    unit.position.set(0,0,-10);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
    const run=escapeRun(),c=contact(run,true,()=>0);
    run.locked=false;run.player.x=0;run.player.z=2;
    const h=beginHazard(run,kind,unit.position,0,{instant:true,rehearsal:true});
    h.time=1.05;
    motion.restore();
    motion.update(0,{turn:0,forward:0,brain:run,reduced:false},false);
    unit.updateMatrixWorld(true);
    assert(hCam.render(cam,run,canvas,false,.016),`${name}/${kind} camera renders`);
    assert(cam.position.toArray().every(Number.isFinite),`${name}/${kind} camera finite`);
    assert(cam.position.y>=.24,`${name}/${kind} camera above floor: ${cam.position.y}`);
    assert(Math.abs(cam.position.x)<=15.8,`${name}/${kind} camera inside boulevard`);
    assert.equal(hCam.car.mesh.visible,kind==='car',`${kind} crash car visibility exact`);
    if(kind==='reactor'){
      assert(Number(vars['--overheat'])>.3,'Reactor drives visor overheat');
      const chestPos=model.getObjectByName('Chest').getWorldPosition(new T.Vector3());
      assert(cam.position.distanceTo(chestPos)>=6.2*unit.scale.x,`${name} reactor camera clears outer chest hull`);
    }
    motion.cancel();
  }
  rig.restore();
}

// 7. Nearest parked car helper sanity.
assert(nearestCar({x:-9.2,z:7.5}).dist<.5);
console.log(`V75.2 ten-death archive, 6 new fatalities (${carTris} car tris) and 5-preset checks PASS`);
