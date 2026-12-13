// Node 24+, run with node tests/gait.mjs from the checkout.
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
  const gait=createMotion(unit,(foot,power)=>contacts.push({name:foot.name,power}));
  const pos=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  const feet=()=>[pos('FootL'),pos('FootR')];
  function frame(input={},dt=1/hz){
    gait.restore();gait.update(dt,{forward:0,turn:0,...input},false);
    unit.updateMatrixWorld(true);
    assert(parts.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
  }
  frame({},0);
  const rest=feet();
  for(const name of ['冲天欢呼','左右热身','歪头打量','招手致意']){
    assert.equal(gait.show(),name);
    let high=0,left=0,right=0,tilt=0;
    for(let i=0;i<3*hz;i++){
      frame();
      const l=pos('HandL'),r=pos('HandR');
      high=Math.max(high,l.y,r.y);left=Math.max(left,l.z);right=Math.max(right,r.z);
      tilt=Math.max(tilt,Math.abs(unit.getObjectByName('Head').rotation.z));
      feet().forEach((v,j)=>assert(v.distanceTo(rest[j])<.001));
      if(i===hz){
        const before=pos('HandR');frame({},0);
        assert(before.distanceTo(pos('HandR'))<1e-6);
      }
    }
    if(name==='冲天欢呼')assert(high>30);
    if(name==='左右热身')assert(Math.min(left,right)>7);
    if(name==='歪头打量')assert(tilt>.3);
    if(name==='招手致意')assert(high>25);
  }
  assert(!contacts.length);
  const observer=new T.Vector3(7,0,20);
  for(let i=0;i<hz;i++)frame({observer});
  assert(pos('HandL').y>24);
  assert(unit.getObjectByName('Head').rotation.y>.1);
  for(let i=0;i<Math.round(.17*hz);i++)frame({turn:1});
  assert(unit.getObjectByName('Head').rotation.y>.18&&unit.rotation.y<.02);
  for(let i=0;i<hz*3;i++)frame({run:true,forward:1});
  assert(gait.running);
  gait.command('heavy');
  for(let i=0;i<hz*5;i++)frame();
  assert(!gait.busy);
  assert(contacts.length>2);
  console.log(hz,'Hz: poses, pause, greet, turn, sprint and stop passed');
}
