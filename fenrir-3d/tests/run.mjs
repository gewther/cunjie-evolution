// Node 24+, run with node tests/run.mjs from the checkout.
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
  const {hunt}=await import(asset('src/hunt.js'));
  const {crowd}=await import(asset('src/crowd.js'));
  const gait=createMotion(unit,(foot,power)=>contacts.push([foot.name,power]));
  function advance(input,seconds){
    for(let i=0;i<seconds*hz;i++){
      gait.restore();gait.update(1/hz,input,false);
    }
  }
  const input={forward:1,turn:0,run:true,plaza:true};
  advance(input,2);
  assert(gait.running&&contacts.length===4);
  assert(contacts.every(([name,power],i)=>power===.56&&name!==contacts[i-1]?.[0]));
  const z=unit.position.z;
  advance({...input,forward:0},2);
  assert(!gait.busy&&z>16);
  console.log(hz,'Hz',z,'m in 2 s');
  gait.cancel();
  for(const plaza of [true,false]){
    unit.position.set(0,0,0);unit.rotation.y=0;
    const c=crowd(new T.Group(),true),brain=hunt(c.people,false,hz===30?'bold':hz===60?'calm':'wry',c,()=>.54);
    let steps=0;
    const ai=createMotion(unit,(f,power)=>{
      if(power===.56)steps++;
      return {hits:c.strike(f.getWorldPosition(new T.Vector3()),f.children[0].getWorldPosition(new T.Vector3()),1,1,1)};
    });
    for(let i=0;i<90*hz&&!brain.done;i++){
      ai.restore();ai.update(1/hz,{brain,plaza,forward:0,turn:0},false);
      c.update(1/hz,unit.position,['FootL','FootR'].map(name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3())),1);
    }
    assert(steps>0&&c.stats.deaths>0);
    assert(Math.abs(unit.position.x)<=(plaza?32:8)+.001);
    console.log(brain.temper,plaza,steps,c.stats.deaths,brain.status);
    ai.cancel();
  }
}
