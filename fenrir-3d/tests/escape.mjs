// Node 24+, run with node tests/escape.mjs from the checkout.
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
const {escapeRun}=await import(asset('src/escape.js'));
for(const hz of [15,30,60,120])for(const side of [-1,1]){
  const dt=1/hz,run=escapeRun(side);
  run.sense(1,{x:0,z:0},0);assert.equal(run.time,90);
  run.locked=false;
  for(let i=0;i<hz*5;i++)run.pace(dt,true,true);
  assert(run.energy<.25);assert.equal(run.pace(dt,true,true),3.25);
  for(let i=0;i<hz*9;i++)run.pace(dt,false,false);
  assert.equal(run.energy,1);
  for(const next of run.stops){
    run.view(next.x,next.z,0,0);
    run.sense(dt,{x:next.x,z:next.z-4},0);
    assert(run.cover&&!run.visible);
  }
  assert.equal(run.result,'safe');
  const late=escapeRun();late.locked=false;late.sense(90,{x:0,z:-20},0);assert.equal(late.result,'late');
  function journey(walk){
    const run=escapeRun(side),parts=nodes.map(n=>{
      const b=new T.Bone();b.name=T.PropertyBinding.sanitizeNodeName(n.name);
      if(n.translation)b.position.fromArray(n.translation);
      if(n.rotation)b.quaternion.fromArray(n.rotation);
      return b;
    });
    nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
    const unit=new T.Group();unit.position.z=-10;unit.add(parts.find(b=>b.name==='Root'));
    const motion=createMotion(unit,()=>({hits:0}));
    run.locked=false;
    if(!walk)run.view(2,10,0,0);
    let rest=0;
    for(let i=0;i<hz*91&&!run.result;i++){
      if(rest>0){run.pace(dt,false,false);rest--;}else if(walk){
        const dx=run.goal.x-run.player.x,dz=run.goal.z-run.player.z;
        const f=dt*run.pace(dt,true,true)/Math.hypot(dx,dz);
        run.view(run.player.x+dx*f,run.player.z+dz*f,0,0);
      }
      const before=run.index;run.sense(dt,unit.position,unit.rotation.y);
      if(run.index!==before)rest=hz*7;
      motion.restore();motion.update(dt,{forward:0,turn:0,brain:run},false);
      assert(Number.isFinite(unit.position.z));
    }
    if(run.result==='caught'){
      motion.cancel();assert(motion.underfoot(()=>true,true));
    }
    return run.result;
  }
  assert.equal(journey(false),'caught');assert.equal(journey(true),'safe');
}
