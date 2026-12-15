// Node 24+, run with node tests/pivot.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {createMotion}=await import(asset('src/motion.js'));
const file=readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
for(const hz of [30,60,120]){
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group(),contacts=[];
  unit.add(parts.find(b=>b.name==='Root'));
  for(const steering of ['classic','quick','fast']){
    unit.rotation.y=0;
    const gait=createMotion(unit,()=>{});
    const feet=()=>['FootL','FootR'].map(name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3()));
    gait.update(0,{turn:0,forward:0},false);
    let slip=0;
    for(let i=0;i<hz*4;i++){
      const before=feet();
      gait.restore();gait.update(1/hz,{steering,turn:1,forward:0},false);
      const after=feet();
      slip=Math.max(slip,Math.min(...after.map((p,j)=>p.distanceTo(before[j]))));
    }
    console.log(hz,steering,unit.rotation.y.toFixed(3),slip);
    assert(slip<.01);
    assert(unit.rotation.y>({classic:1,quick:2.5,fast:3.5})[steering]);
    gait.restore();
  }
}
for(const hz of [10,30,60,120])for(const steering of ['quick','fast']){
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group(),events=[];
  unit.add(parts.find(b=>b.name==='Root'));
  const gait=createMotion(unit,(foot,power,kind)=>events.push(kind));
  function tick(turn=0,forward=0,dt=1/hz){
    gait.restore();gait.update(dt,{steering,turn,forward},false);
  }
  function finish(){
    for(let i=0;i<hz*3&&gait.busy;i++)tick();
    assert(!gait.busy);
  }
  const near=angle=>assert(Math.abs(unit.rotation.y-angle)<1e-6,unit.rotation.y+' vs '+angle);
  tick(1);const yaw=unit.rotation.y;tick(-1,0,0);near(yaw);finish();near(Math.PI/2);
  assert(unit.position.length()<.001);
  tick(-.5);finish();near(Math.PI*3/8);
  gait.command('about');finish();near(Math.PI*11/8);
  assert.deepEqual(events,['leap','leap']);
  tick(0,1);tick(-1);finish();near(Math.PI*7/8);
  tick(1);gait.command('heavy',0);finish();near(Math.PI*11/8);
  gait.command('about');tick(0,0,.4);assert(gait.airborne);
  gait.cancel();tick();assert(!gait.busy&&!gait.airborne);
}
console.log('Quarter turn, fine input, reverse, walk flick, chained stomp and cancel PASS');
