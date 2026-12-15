// Node 24+, run with node tests/crew.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {dress}=await import(asset('src/crew.js'));
const {crowd}=await import(asset('src/crowd.js'));
const group=new T.Group(),c=crowd(group,true);
const meshes=dress(group,c.people,new Uint8Array(readFileSync(asset('assets/crew.bin'))).buffer);
for(let t=0;t<3;t++){
  c.people[0].locked=t===1;
  c.update(.1,new T.Vector3());
  for(const mesh of meshes){
    mesh.skeleton.update();
    mesh.computeBoundingBox();
    const height=mesh.boundingBox.getSize(new T.Vector3()).y;
    assert(height>1.1&&height<2.2,String(height));
  }
}
console.log('crew OK');
globalThis.window={};
const bytes=readFileSync(asset('assets/crew.bin'));
for(const ok of [false,true]){
  globalThis.fetch=async()=>({arrayBuffer:async()=>ok?new Uint8Array(bytes).buffer:new ArrayBuffer(0)});
  const scene=new T.Group();
  const batch=crowd(scene,true);
  assert.equal(batch.people.length,24);
  await new Promise(r=>setImmediate(r));
  assert.equal(scene.children.filter(m=>m.isSkinnedMesh).length,ok?10:0);
  assert.equal(scene.children[2].count,ok?28:48);
}

// The detailed figures follow the camera without losing a body, shadow
// or accessory when the quality setting changes.
for(const compact of [true,false]){
  const scene=new T.Group(),batch=crowd(scene,compact);
  const camera=new T.PerspectiveCamera(55,1,.1,600);
  const unit=new T.Vector3(),cap=compact?10:18;
  await new Promise(r=>setImmediate(r));
  const rigs=scene.children.filter(m=>m.isSkinnedMesh);
  assert.equal(rigs.length,cap);
  const total=batch.people.length;
  assert.equal(total,compact?24:48);
  const initial=scene.children.length;
  let previous=null;
  for(const [level,z] of [[2,37],[0,-37],[1,38]]){
    camera.position.set(0,1.7,z);camera.lookAt(unit);
    batch.setDetail(level);batch.update(.02,unit,[],1,null,false,camera);
    const models=rigs.filter(m=>m.visible),budget=level===0?cap/2:cap;
    const visible=batch.people.filter(p=>!p.culled);
    assert(visible.length>0&&visible.length<total);
    assert(models.length>0&&models.length<=budget);
    const close=visible.filter(p=>p.detail);
    assert.equal(close.length,models.length);
    assert(close.every(p=>models.some(m=>m.skeleton.bones[0]===p.hip)));
    assert.equal(scene.children[2].count,(visible.length-close.length)*2);
    assert.equal(scene.children[4].count,visible.length);
    assert.equal(scene.children.length,initial);
    assert.equal(batch.people.filter(p=>p.umbrella&&p.gear.scale.x>.01).length,0);
    if(previous)assert(previous!==models[0].skeleton.bones[0]);
    previous=models[0].skeleton.bones[0];
  }
}
{
  const scene=new T.Group(),batch=crowd(scene,true);
  await new Promise(r=>setImmediate(r));
  const camera=new T.PerspectiveCamera(2,1,.1,600);
  camera.position.set(0,4,0);
  const person=batch.people[0];
  person.root.position.set(0,0,-20);
  camera.lookAt(0,-2,-20);
  batch.reframe(camera,false);
  assert(person.culled);
  batch.reframe(camera,true);
  assert(!person.culled);
  camera.lookAt(0,1,-20);
  batch.reframe(camera,false);
  assert(!person.culled);
  const buffer=scene.children[4].instanceMatrix,version=buffer.version;
  batch.reframe(camera,false);
  assert.equal(buffer.version,version);
  camera.lookAt(0,4,20);
  const before=person.root.position.clone();
  batch.update(.02,new T.Vector3(),[],1,null,false,camera);
  assert(person.culled);
  assert(before.distanceTo(person.root.position)>0);
}
