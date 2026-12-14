// Node 24+, run with node tests/footpaths.mjs from the checkout.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {crowd}=await import(asset('src/crowd.js'));
const {traffic}=await import(asset('src/traffic.js'));
for(const compact of [true,false]){
  const c=crowd(new T.Group(),compact),flow=traffic(compact),u=new T.Vector3();
  const distance=new Float32Array(c.people.length);
  let min=10,enter=0,leave=0;
  const hz=20;
  for(let i=0;i<130*hz;i++){
    for(const p of c.people)p.wasCrossing=p.cross;
    flow.update(1/hz,c.people,[],null);
    c.update(1/hz,u,[],1,flow);
    for(const p of c.people){
      const v=p.root.position;
      if(p.cross&&!p.wasCrossing)enter++;
      if(!p.cross&&p.wasCrossing)leave++;
      const step=Math.hypot(p.prevX-v.x,p.prevZ-v.z);
      distance[p.variant]+=step;
      assert(step<.14);
      assert(p.cross||Math.abs(v.x)>11.85);
      for(const q of c.people){
        if(p.variant>=q.variant)continue;
        min=Math.min(min,v.distanceTo(q.root.position));
      }
    }
  }
  assert(enter>10&&leave>10);
  assert(Math.min(...distance)>70&&min>.4);
  console.log(c.people.length,'people on street, transitions',enter,leave,'minimum spacing',min);
  c.map(true);
  for(let i=0;i<35*hz;i++){
    c.update(1/hz,u);
    for(const p of c.people){
      const v=p.root.position;
      assert(Math.abs(Math.max(Math.abs(v.x),Math.abs(v.z))-p.radius)<1e-5);
    }
  }
  c.map(false);c.peace=true;
  const viewer=c.people[0],walker=c.people[2];
  c.watch(new T.Vector3(0,46,53));
  assert(viewer.glance>0&&walker.cross&&walker.glance===0);
  for(let i=0;i<10;i++)c.update(1/hz,u,[],1,flow);
  assert(viewer.head.rotation.x<-.94&&viewer.limbs[0].arm.rotation.x<-.61);
  const remaining=viewer.glance;
  c.update(0,u,[],1,flow);
  assert(remaining===viewer.glance);
  c.shock(viewer.root.position.x,viewer.root.position.z,1);
  c.update(.04,u,[],1,flow);
  assert(viewer.panic>0&&!viewer.glance);
}
const solo=crowd(new T.Group(),true,true);
assert.equal(solo.people.length,1);
