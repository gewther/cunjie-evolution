// Node 24+, run with node tests/tease.mjs from the checkout.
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
  const {crowd}=await import(asset('src/crowd.js'));
  const {hunt}=await import(asset('src/hunt.js'));
  const c=crowd(new T.Group(),true);
  const victim=c.people[0];
  const side=hz===60?-1:1;
  victim.root.position.set(side*3,0,6);
  const brain=hunt([victim],true);
  const gait=createMotion(unit,foot=>{
    const hits=c.strike(foot.getWorldPosition(new T.Vector3()),foot.children[0].getWorldPosition(new T.Vector3()),1,1,1);
    contacts.push(hits);return {hits};
  });
  const tick=dt=>{
    gait.restore();
    gait.update(dt,{brain,turn:0,forward:0},false);
    c.update(dt,unit.position,[new T.Vector3(),new T.Vector3()],1);
  };
  for(let i=0;i<3*hz;i++)tick(1/hz);
  assert(victim.locked&&victim.root.position.y>16);
  const pos=victim.root.position.clone();
  tick(0);
  assert(victim.root.position.distanceTo(pos)<1e-6);
  gait.cancel();
  assert(!victim.locked&&victim.root.position.y===0);
  victim.root.position.set(side*3,0,6);
  for(let i=1;i<=14*hz;i++){
    tick(1/hz);
    if(i===4*hz)assert(victim.root.position.y>19);
    if(i===11*hz)assert(victim.locked&&!victim.dead&&victim.root.position.y===0);
    if(i<12*hz)assert.equal(contacts.length,0);
  }
  assert(brain.done&&victim.dead&&!victim.locked);
  assert.equal(contacts.length,1);
  console.log(hz,'Hz pickup, pause, cancel, slow contact PASS');
}
