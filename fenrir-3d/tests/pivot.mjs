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
