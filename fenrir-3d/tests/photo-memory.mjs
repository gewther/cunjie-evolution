// Node 24+, run with node tests/photo-memory.mjs from the checkout.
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
const {mischief}=await import(asset('src/mischief.js'));
const {judge,photoBook,timing}=await import(asset('src/photo.js'));
const player=new T.Object3D();player.position.z=13;
const origin=new T.Vector3();
const make=()=>mischief([],'wry',()=>false,()=>{},()=>.2);
function request(brain){
  brain.call(player);
  return brain.decide(origin,0,1,5,false).gesture;
}
for(const condition of ['pause','expire','leave','miss','recover','album']){
  const brain=make();
  const first=request(brain);
  assert.equal(first.act,'wave');
  brain.rememberShot(first,{},{});assert(brain.retake);
  if(condition==='pause')brain.observe(0,null,origin,1);
  if(condition==='expire')brain.observe(30,player.position,origin,1);
  if(condition==='leave')brain.observe(.1,null,origin,1);
  if(condition==='recover'||condition==='album'){
    brain.rememberShot(first,{stamp:'wave'},{missing:condition==='album'?['pose']:['inspect']});
    brain.rememberShot(first,{},{});assert(!brain.retake);
  }
  const next=request(brain);
  if(condition==='pause'||condition==='miss'){
    assert(next.retry&&next.duration===6&&next.act==='wave');
    brain.rememberShot(next,{},{});assert(!brain.retake);
    assert.equal(request(brain).act,'inspect');
  }else assert.equal(next.act,condition==='album'?'pose':'inspect');
  brain.rememberShot(first,{},{});assert(!brain.retake);
}
for(const hz of [15,30,60,120]){
  const parts=nodes.map(n=>{
    const b=new T.Bone();b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group();unit.add(parts.find(b=>b.name==='Root'));
  const brain=make(),record=photoBook();
  const motion=createMotion(unit,()=>assert.fail('Unexpected footfall'));
  const cam=new T.PerspectiveCamera(72,390/844,.08,600);
  cam.position.set(0,1.7,13);cam.lookAt(0,15.6,0);cam.updateMatrixWorld();
  function tick(){
    motion.restore();
    brain.observe(1/hz,player.position,unit.position,1);
    motion.update(1/hz,{brain,turn:0,forward:0},false);
  }
  const at=id=>unit.getObjectByName(id).getWorldPosition(new T.Vector3());
  const point=id=>at(id).project(cam);
  for(const [i,id] of ['wave','wave','inspect','bow','pose'].entries()){
    brain.call(player);
    let ready=0,shot=false;
    for(let j=0;j<8*hz;j++){
      tick();
      const g=motion.photoPose;
      if(!g)break;
      assert.equal(g.act,id);
      assert.equal(g.retry,i===1);
      if(timing(g))ready++;
      if(!shot&&g.t>=(i===0?.05:.49)){
        const result=judge(point('Head'),point('Chest'),g);
        const book=record(result);
        assert.equal(book.count,i);
        brain.rememberShot(g,result,book);
        shot=true;
      }
    }
    assert(shot&&!motion.responding);
    assert(Math.abs(ready/hz-(i===1?6:4)*.41)<.1);
  }
  const start=at('FootL'),hand=at('HandL');
  let reach=0;
  for(let i=0;i<3.55*hz;i++){
    tick();assert.equal(brain.status,'格维专属谢幕');
    assert(!motion.photoPose);
    assert(at('FootL').distanceTo(start)<1e-5);
    reach=Math.max(reach,at('HandL').distanceTo(hand));
  }
  assert(reach>1);
  for(let i=0;i<hz;i++)tick();
  assert.notEqual(brain.status,'格维专属谢幕');
  console.log(hz,'Hz: retake, four real rig projections and encore passed');
}
