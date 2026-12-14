// Node 24+, run with node tests/under.mjs from the checkout.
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
const input={forward:0,turn:0};
const {frameUnder}=await import(asset('src/under.js'));
for(const hz of [10,30,60,120])for(const scale of [.34,1,2]){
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
  unit.scale.setScalar(scale);unit.rotation.y=.94;
  const motion=createMotion(unit,(foot,p,event)=>contacts.push(event));
  const camera=new T.PerspectiveCamera(),target=new T.Vector3(),canvas={style:{}};
  assert.equal(motion.underfoot(()=>false),null);
  const view=motion.underfoot(()=>true);
  function step(dt){
    motion.restore();motion.update(dt,input,false);
    const ankle=view.foot.getWorldPosition(new T.Vector3());
    frameUnder(view,ankle,scale,0,camera,target,canvas);
    assert(camera.position.y>.1);
    if(view.time>=5.25&&view.time<=6.05)assert.equal(+canvas.style.opacity,0);
    if(view.time>2&&view.time<6.9&&ankle.y-view.ankle<=camera.position.y+.08)
      assert.equal(+canvas.style.opacity,0);
  }
  for(let i=0;i<hz*8;i++){
    step(1/hz);
    if(i===hz*4){
      const time=view.time;step(0);assert.equal(view.time,time);
    }
  }
  assert(!motion.busy);
  assert.deepEqual(contacts,['under']);
  assert.equal(+canvas.style.opacity,1);
  for(let retry=0;retry<2;retry++){
    const last=motion.underfoot(()=>true,true);
    for(let i=0;i<18*hz;i++){
      motion.restore();motion.update(1/hz,input,false);
      const ankle=last.foot.getWorldPosition(new T.Vector3());
      frameUnder(last,ankle,scale,0,camera,target,canvas);
      if(last.elapsed<15.49)assert(!last.contact);
      if(last.elapsed>15.51)assert(last.contact&&+canvas.style.opacity===0);
      if(i===11*hz){
        const a=last.elapsed;
        motion.restore();motion.update(0,input,false);
        assert.equal(a,last.elapsed);
      }
    }
    assert(!motion.busy&&last.contact);
    assert.equal(contacts.length,2+retry);
  }
  motion.underfoot(()=>true,true);motion.update(3,input,false);motion.cancel();
  assert(!motion.busy);
}
console.log('Immersive view: scale, occlusion, contact, pause, abort and recovery PASS');
