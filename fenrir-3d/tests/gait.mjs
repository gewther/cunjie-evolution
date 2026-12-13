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
  gait.update(0,{forward:0,turn:0},false);
  const leads=[];
  let previous=feet(), slip=0, min=Infinity,max=0;
  function run(seconds,forward=0,turn=0,auto=false,measure=false){
    for(let i=0;i<seconds*hz;i++){
      const z=unit.position.z;
      gait.restore();gait.update(1/hz,{forward,turn},auto);
      const now=feet();
      if(measure){
        const span=now[0].x-now[1].x;
        assert(Math.abs(span-4.58)<.01,'ankles must follow parallel tracks');
        for(const [j,side] of ['L','R'].entries()){
          const axis=pos('Toes'+side).sub(now[j]);
          assert(Math.abs(Math.atan2(axis.x,axis.z))<.03,'toe points off course');
        }
        if(i===hz-1 || i===2*hz-1)leads.push(now[0].z-now[1].z);
        const speed=(unit.position.z-z)*hz;
        min=Math.min(min,speed);max=Math.max(max,speed);
        slip=Math.max(slip,Math.min(...now.map((v,j)=>v.distanceTo(previous[j]))));
      }
      assert(now.every(p=>Number.isFinite(p.y)));
      previous=now;
    }
  }
  run(1,1);run(3,1,0,false,true);
  assert(leads[0]<-4 && leads[1]>4, "feet should pass one another");
  assert(min>3&&max-min<.001);
  assert(slip<.001);
  assert(contacts.length>=4&&contacts.every((v,i)=>v.name!==contacts[i-1]?.name));
  run(2);assert(!gait.busy);
  run(1,-1);run(2);run(1,0,1);run(2);
  assert(unit.rotation.y>.3);
  gait.command('double');
  const base=feet();
  run(1);
  const raised=feet(), index=raised[0].y>raised[1].y?0:1;
  assert(raised[index].y-base[index].y>9);
  assert(raised[index].distanceTo(base[index])>11);
  assert(raised[1-index].distanceTo(base[1-index])<.001);
  assert.equal(contacts.filter(x=>x.power===1).length,0);
  const toe=pos(index?'ToesR':'ToesL');
  assert(toe.y>raised[index].y,'toe should tilt upward');
  run(1);
  assert.equal(contacts.filter(x=>x.power===1).length,1);
  run(1);
  assert(feet()[1-index].y>8,'alternate the raised leg');
  run(2);
  assert(!gait.busy);
  assert(feet().every((p,i)=>p.distanceTo(base[i])<.001));
  assert.equal(contacts.filter(x=>x.power===1).length,2);
  run(18,0,0,true);
  assert(Math.abs(unit.position.x)<=8&&Math.abs(unit.position.z)<=22);
  console.log(hz,'Hz: speed',min.toFixed(3),'m/s; stance drift',slip.toExponential(2),'m');
}
