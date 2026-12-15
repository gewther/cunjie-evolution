// Node 24+, run with node tests/mischief.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const {judge}=await import(asset('src/photo.js'));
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
  const {mischief}=await import(asset('src/mischief.js'));
  const {crowd}=await import(asset('src/crowd.js'));
  const c=crowd(new T.Group(),true);
  let seed=123,wet=false;
  const logs=[],acts=[];
  const rng=()=>((seed=seed*16807%2147483647)/2147483647);
  const brain=mischief(c.people,hz===30?'calm':hz===60?'bold':'wry',()=>wet,
    line=>{logs.push(line);acts.push(brain.status);},rng);
  const ankle=new T.Vector3(),toe=new T.Vector3(0,0,3);
  c.people[0].root.position.set(0,0,2);
  c.peace=true;
  for(const slide of [true,false])assert.equal(c.strike(ankle,toe,1,1,1,slide),0);
  const motion=createMotion(unit,(foot,power)=>{
    const p=foot.getWorldPosition(new T.Vector3());
    const t=foot.children[0].getWorldPosition(new T.Vector3());
    contacts.push(power);
    assert.notEqual(brain.status,'假动作');
    const hits=c.strike(p,t,1,1,1,false,power);
    c.shock(p.x,p.z,power);
    return {hits};
  });
  const feet=['FootL','FootR'].map(name=>unit.getObjectByName(name));
  for(let i=0;i<hz*120;i++){
    if(i===hz*60){assert(!acts.includes('踩水'));wet=true;}
    motion.restore();
    motion.update(1/hz,{brain,plaza:!wet,turn:0,forward:0},false);
    const points=feet.map(b=>b.getWorldPosition(new T.Vector3()));
    assert(points.every(v=>Number.isFinite(v.y)));
    c.update(1/hz,unit.position,points,1);
  }
  assert(acts.length>10);
  assert.equal(new Set(acts).size,5);
  assert(contacts.includes(1));
  assert(!c.people.some(p=>p.press.scale.y!==1));
  assert(acts.every((v,i)=>!acts.slice(Math.max(0,i-2),i).includes(v)));
  assert(logs.every((v,i)=>!logs.slice(Math.max(0,i-5),i).includes(v)));
  assert(c.people.every(p=>!p.dead&&!p.locked));
  assert.equal(c.stats.deaths,0);
  motion.cancel();
  const viewer=new T.Object3D();
  viewer.position.copy(unit.position).add(new T.Vector3(0,1.7,24).applyAxisAngle(new T.Vector3(0,1,0),unit.rotation.y+Math.PI));
  brain.call(viewer);brain.dismiss();assert(!brain.calling);
  for(const label of ['向你挥手','俯身倾听','鞠躬致意','合影留念']){
    brain.call(viewer);brain.call(unit);
    let seen=false,best=0;
    const cam=new T.PerspectiveCamera(72,390/844,.08,600);
    for(let i=0;i<30*hz;i++){
      motion.restore();
      motion.update(1/hz,{brain,plaza:true,turn:0,forward:0},false);
      if(motion.responding){
        if(motion.photoPose.t>.49&&motion.photoPose.t<.52){
          cam.position.copy(viewer.position);cam.position.y=1.7;
          cam.lookAt(unit.position.x,15.6,unit.position.z);
          cam.updateMatrixWorld();
          const point=id=>unit.getObjectByName(id).getWorldPosition(new T.Vector3()).project(cam);
          const shot=judge(point('Head'),point('Chest'),motion.photoPose);
          best=Math.max(best,shot.score);
        }
        assert.equal(brain.status,label);
        assert(!brain.calling);
        seen=true;
        const dir=viewer.position.clone().sub(unit.position);
        dir.y=0;
        assert(dir.length()>10);
        assert(dir.normalize().dot(new T.Vector3(0,0,1).applyQuaternion(unit.quaternion))>.93);
      }else if(seen)break;
    }
    assert(best>=75,label);
    assert(seen&&!motion.responding);
  }
  const watcher={root:new T.Object3D()};
  watcher.root.position.z=7;
  const greet=mischief([watcher],'calm',()=>false,()=>{},()=>.78);
  const first=greet.decide(new T.Vector3(),0,1,4,false);
  assert(first.gesture.invitation&&watcher.greeting>2);
  motion.cancel();c.peace=false;
  c.people[0].root.position.set(0,0,2);
  assert(c.strike(ankle,toe,1,1,1)>0);
  console.log(hz,acts.length,[...new Set(acts)],contacts.length);
}
