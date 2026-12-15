// Node 24+, run with node tests/natural.mjs from the checkout.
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
  const npc=(x,z)=>({root:{position:new T.Vector3(x,0,z)}});
  const a=npc(3,6),b=npc(4,6);
  const brain=hunt([a,b],false,'calm',{},()=>.01);
  brain.decide(unit.position,0,1,4.48,true);
  b.root.position.set(2.8,0,5);
  const held=brain.decide(unit.position,0,1,4.48,false).gesture.spectator===a;
  assert(held,'a small change in rank must not switch focus mid-brake');
  const leave=hunt([a,b],false,'calm',{},()=>.01);
  leave.decide(unit.position,0,1,4.48,true);
  b.root.position.z=10;
  assert.equal(leave.decide(unit.position,0,1,4.48,false).gesture.spectator,a);
  const atRest=hunt([a],false,'calm',{},()=>.01);
  const acts=[];
  const decide=atRest.decide;
  atRest.decide=(...args)=>{
    const choice=decide(...args);
    if(choice.gesture)acts.push(choice.gesture.act);
    return choice;
  };
  const gait=createMotion(unit,()=>contacts.push(1));
  const tick=(brain,dt=1/hz)=>{
    gait.restore();gait.update(dt,{brain,forward:0,turn:0},false);
    unit.updateMatrixWorld(true);
  };
  for(let i=0;i<17*hz;i++)tick(atRest);
  const repeats=acts.filter((v,i)=>v===acts[i-1]).length;
  assert.equal(repeats,0);
  assert(acts.includes('breathe')&&!acts.includes('turnAway'));
  assert(!contacts.length&&unit.position.length()<1e-6);
  gait.cancel();
  const head=unit.getObjectByName('Head');
  const goal=npc(0,-22);
  const turn=hunt([goal],false,'calm',{},()=>.5);
  let peak=0,lastYaw=0,headAt,bodyAt,finish;
  const neutral=head.quaternion.clone();
  for(let i=1;i<2*hz;i++){
    tick(turn);
    if(head.quaternion.angleTo(neutral)>.035)headAt??=i/hz;
    const y=unit.rotation.y;
    if(i===Math.round(hz*.28)){
      const q=head.quaternion.clone();
      tick(turn,0);
      assert(Math.abs(y-unit.rotation.y)<1e-8&&head.quaternion.angleTo(q)<1e-6);
    }
    if(Math.abs(y)>.035)bodyAt??=i/hz;
    peak=Math.max(peak,Math.abs(y-lastYaw)*hz);
    lastYaw=y;
    if(Math.abs(y-Math.PI)<1e-6){finish=i/hz;break;}
  }
  assert(bodyAt-headAt>=.14&&bodyAt-headAt<.28);
  assert(peak<5.4&&finish<1.2);
  assert.equal(contacts.length,2);
  assert(unit.position.length()<1e-6);
  console.log({hz,held,acts,repeats,peakDeg:Math.round(peak*180/Math.PI),leadMs:Math.round((bodyAt-headAt)*1000),finish});
}
