// Node 24+, run with node tests/under.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))
    return {shortCircuit:true,url:asset('vendor/'+(name==='three'?'three/three.module.js':name)).href};
  return next(name,ctx);
}});
const T=await import('three');
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const raw=new Uint8Array(await blob.arrayBuffer());
 assert.equal(raw[0],137);assert.equal(raw[19],12);
 return {width:12,height:1};
};
const bytes=readFileSync(asset('assets/courier07.glb'));
const model=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene;
const {clone}=await import('three/addons/utils/SkeletonUtils.js');
const actor=new T.Group(),skin=clone(model);skin.position.y=-.935;actor.add(skin);
const {createMotion}=await import(asset('src/motion.js'));
const file=readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
const {film,signalDialogue,footsteps}=await import(asset('src/finale.js'));
assert.match(signalDialogue(11)[2],/求你/);
assert.equal(signalDialogue(15)[1],"芬里尔");
assert.equal(signalDialogue(24)[2],"嗯？");
assert.equal(signalDialogue(34.75)[2],"生命信号中断");
assert.equal(signalDialogue(44)[1],"调度台");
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
    let previous=0;
    assert(last.lane>0&&last.lane<=1.561);
    const head=unit.getObjectByName('Head');
    let beforeCall;
    for(let i=0;i<45*hz;i++){
      motion.restore();motion.update(1/hz,input,false);
      const ankle=last.foot.getWorldPosition(new T.Vector3());
      frameUnder(last,ankle,scale,0,camera,target,canvas);
      camera.aspect=retry?390/844:16/9;camera.fov=72;camera.updateProjectionMatrix();
      film(last,actor,scale,0,camera,target,canvas,false);
      const steps=footsteps(last.clock);
      assert(steps>=previous&&steps<=3);
      previous=steps;
      if(last.clock<34){
        const shift=camera.position.clone().sub(last.point).dot(last.across);
        assert(Math.abs(shift-last.lane*(steps/3-1))<1e-6);
      }
      if(i===22*hz)beforeCall=head.quaternion.clone();
      if(i===23*hz)assert(head.quaternion.angleTo(beforeCall)>.08);
      if(last.clock>22.4)assert.equal(steps,3);
      if(last.elapsed>8.9&&last.elapsed<17){
        camera.updateMatrixWorld();
        const q=actor.position.clone().project(camera);
        assert(Math.abs(q.x)<1&&Math.abs(q.y)<1&&Math.abs(q.z)<1,JSON.stringify([hz,scale,retry,last.elapsed,q]));
      }
      if(last.elapsed>6.15&&last.elapsed<6.43&&scale===1)assert(canvas.style.filter&&+canvas.style.opacity>0);
      assert(Number.isFinite(camera.position.x));
      if(last.clock<34.749)assert(!last.contact);
      if(last.clock>34.751)assert(last.contact);
      if(last.clock>19&&last.clock<24)assert(last.time<.3&&!last.hits);
      if(last.elapsed<7.74)assert(!last.contact);
      if(last.elapsed>8.95&&last.elapsed<17)assert.equal(+canvas.style.opacity,1);
      if(last.elapsed>9.88&&last.elapsed<10.02)assert(last.actorPos.y>scale*2);
      if(last.elapsed>11.1)assert(last.actorPos.distanceTo(last.landing)<1e-6);
      if(last.elapsed>17.99)assert(last.contact&&+canvas.style.opacity===0);
      if(i===11*hz){
        const a=last.elapsed;
        motion.restore();motion.update(0,input,false);
        assert.equal(a,last.elapsed);
      }
    }
    assert(!motion.busy&&last.contact);
    assert.equal(last.hits,3);
    assert.equal(contacts.length,5+retry*4);
    unit.position.copy(last.start);motion.cancel();
  }
  motion.underfoot(()=>true,true);motion.update(3,input,false);motion.cancel();
  assert(!motion.busy);
}
console.log('Immersive view: scale, occlusion, contact, pause, abort and recovery PASS');
