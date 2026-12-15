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
  const {crowd}=await import(asset('src/crowd.js'));
  const {scuffs}=await import(asset('src/scuff.js'));
  const scene=new T.Group(), c=crowd(scene,true), fx=scuffs(scene);
  const v=new T.Vector3();
  fx.update(1/hz);
  assert(scene.children.slice(-2).every(o=>o.count===0),'empty effects must stay inactive');
  let n=0,firsts=0,span=0;
  const gait=createMotion(unit,(foot,power)=>{
    const a=foot.getWorldPosition(v.clone());
    const toe=foot.children[0].getWorldPosition(v.clone());
    const hits=c.strike(a,toe,1,1,1);
    c.shock(a.x,a.z,power);
    if(!n){
      assert.equal(hits,1);
      assert.equal(c.people[0].panic,0);
      assert(c.people[1].panic>0);
    }
    fx.hit(a,1,false);n++;
    return {hits};
  },{},(foot,a,b,first)=>{
    if(first)firsts++;
    assert(Math.abs(a.y-b.y)<.001);
    span=Math.max(span,b.x);
    fx.drag(a,b,1,false,0);
    const toe=foot.children[0].getWorldPosition(v.clone());
    c.strike(b,toe,1,1,1,true,1,b.clone().sub(a));
  });
  c.people[0].root.position.set(2.29,0,4.1);
  c.people[1].root.position.set(4.85,0,4.1);
  gait.command('double');
  for(let i=0;i<hz*6;i++){
    gait.restore();gait.update(1/hz,{forward:0,turn:0},false);
    fx.update(1/hz);
    if(i===hz*2){
      const x=span;
      gait.restore();gait.update(0,{forward:0,turn:0},false);assert.equal(span,x);
    }
  }
  assert.equal(n,2);assert.equal(firsts,1);assert.equal(c.stats.steps,2);
  assert.equal(c.stats.deaths,2);assert(span>3.7);assert(!gait.busy);
  assert(c.people[0].drag.length()>0);
  gait.command('heavy');
  for(let i=0;i<hz*3;i++){
    gait.restore();gait.update(1/hz,{forward:0,turn:0},false);
    c.update(1/hz,unit.position);
    fx.update(1/hz);
  }
  assert(!gait.busy);
  assert.equal(n,3);
  assert.equal(c.stats.deaths,2);
  fx.clear();
  assert(scene.children.slice(-2).every(o=>o.count===0));
  console.log(hz,'Hz: slide, miss, pause, sweep, cleanup PASS');
}
