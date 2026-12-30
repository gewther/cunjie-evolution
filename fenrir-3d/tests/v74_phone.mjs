import assert from 'node:assert/strict';
import {T,load,asset} from './helpers/rig.mjs';
const {createMotion}=await import(asset('src/motion.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {pursuit,styles}=await import(asset('src/pursuit.js'));
const {contact,mobileControls,dodgeSide}=await import(asset('src/contact.js'));
const {tiltInput,phoneControls}=await import(asset('src/phone.js'));
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const endings=new Set();
for(const hz of [20,60,120])for(const [temper,land,grace] of [['calm',5.9,7],['wry',7.2,5],['bold',5.1,4]]){
  const dt=1/hz;
  unit.position.set(0,0,0);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
  const run=escapeRun(),c=contact(run,true);
  run.locked=false;run.view(2,5,0,0);
  run.touch=mobileControls(run);run.touch.track=true;
  run.hunt.temper=temper;c.talk('challenge');
  const motion=createMotion(unit,()=>({hits:0}));
  for(let i=0;i<(land+.35)*hz;i++){
    run.sense(dt,unit.position,0);
    motion.restore();motion.update(dt,{turn:0,forward:0,brain:run},false);
    const a=run.hunt.attack;
    if(!i)assert(Math.abs(a.remaining+dt-land)<1e-5);
    if(a?.remaining>0)assert(!c.ending);
  }
  assert(c.ending&&c.lastWords,temper);
  assert.equal(c.last.gazeTemper,temper);
  endings.add(c.lastWords);
  motion.cancel();
  const spared=escapeRun(),life=contact(spared,true);
  spared.hunt.temper=temper;spared.locked=false;
  const attack=spared.hunt.plan({x:spared.player.x,z:spared.player.z-6},0,1);
  spared.hunt.temper='calm'; // mid-attack changes apply only to the next step
  life.talk('yield');assert(attack.retract);assert.equal(life.truce,grace);
}
assert.equal(endings.size,3);
// Wry holds the world-space footprint, then makes one bounded correction.
for(const hz of [20,60,120]){
  unit.position.set(0,0,0);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
  const run=escapeRun(),motion=createMotion(unit,()=>({hits:0}));
  run.locked=false;run.hunt.temper='wry';
  let start,shift;
  for(let i=0;i<7*hz;i++){
    run.view(i<2*hz?2:i<6.5*hz?5:1,5,0,0);
    run.sense(1/hz,unit.position,0);motion.restore();
    motion.update(1/hz,{turn:0,forward:0,brain:run},false);
    const foot=run.hunt.attack.marks[1].x;
    if(i===2*hz)start=foot;
    if(i===4*hz)assert(Math.abs(foot-start)<.02);
    if(i===6.5*hz){
      shift=foot;
      assert(shift-start>1.9&&shift-start<2.5);
    }
    if(i>6.5*hz)assert(Math.abs(foot-shift)<.05);
  }
  motion.cancel();
}
const origin={x:0,z:0},player={x:0,z:5},hunt=pursuit(player);
hunt.temper='wry';
for(let i=0;i<3;i++){
  const a=hunt.plan(origin,0,1);
  assert.equal(a.anticipating,i===2);
  if(i===2)assert(a.biasX>0);
  player.x+=i===2?-2:2;
  hunt.sample(a,[{x:a.startX,z:5,y:0,w:1,d:1,yaw:0}],7.2,7.2,false);
  player.x=a.startX;hunt.finish();
  hunt.advance(styles.wry.wait/2);assert(!hunt.plan(origin,0,1));hunt.advance(styles.wry.wait/2);
}
assert(!hunt.plan(origin,0,1).anticipating);
assert(!pursuit(player).plan(origin,0,1).anticipating);
const route=escapeRun();route.view(0,0,0,0);contact(route,true);
assert.equal(dodgeSide(route,x=>x<=.1),-1);
route.hunt.inside=true;
route.hunt.attack={marks:[{x:.8,z:0,y:1,w:2,d:2,yaw:0}]};
assert.equal(dodgeSide(route,()=>true),-1);
const tilt=tiltInput(T);
const sample=(alpha,beta=90,gamma=0,angle=0)=>tilt.sample({alpha,beta,gamma},angle);
assert(!sample(null,null,null));sample(359);sample(1);
const first=tilt.consume(1);assert(first.yaw>.03&&first.yaw<.04);
sample(1,96);assert(tilt.consume(1).pitch>.1);
sample(0,0,0,90);assert(Math.abs(tilt.consume(1).pitch)<1e-6);
tilt.reset();sample(0,0,0,90);sample(0,0,-5,90);
assert(Math.abs(tilt.consume(1).pitch)>.08);
tilt.reset();assert.deepEqual(tilt.consume(1),{yaw:0,pitch:0});
const pulses=[],host=Object.assign(new EventTarget(),{
  isSecureContext:true,DeviceOrientationEvent:{requestPermission:async()=>'denied'},
  navigator:{vibrate:value=>{pulses.push(value);return true;}}
});
const gyro={setAttribute(){}},buzz={setAttribute(){}};
const ui=phoneControls(T,route,id=>id==='runGyro'?gyro:buzz,host);
route.touch=mobileControls(route);route.locked=false;
await gyro.onclick();assert.match(gyro.textContent,/未授权/);
host.DeviceOrientationEvent.requestPermission=async()=>'granted';
await gyro.onclick();
host.dispatchEvent(Object.assign(new Event('deviceorientation'),{alpha:0,beta:80,gamma:0}));
assert(route.touch.tilt);ui.reset();await gyro.onclick();assert(!route.touch.tilt);
buzz.onclick();route.hunt.attack.remaining=2;ui.tick();ui.tick();
route.hunt.attack.remaining=.7;ui.tick();ui.tick();
route.hunt.attack.hit=true;route.hunt.stagger=.4;ui.tick();ui.tick();ui.reset();
assert.deepEqual(pulses,[18,18,[22,45,22],45,0]);
console.log('Pursuit styles, gaze, mercy, lane memory, dodge, tilt permission and haptics PASS');
