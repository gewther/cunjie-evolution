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
  crowd(scene,true);
  await new Promise(r=>setImmediate(r));
  assert.equal(scene.children.filter(m=>m.isSkinnedMesh).length,ok?10:0);
  assert.equal(scene.children[2].count,ok?0:20);
}
